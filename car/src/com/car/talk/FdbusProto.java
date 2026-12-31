package com.car.talk;

import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * 纯 Java 只读 FDBus 协议编解码（零 JNI 依赖，兼容离线单元测试）。
 *
 * 对照 FDBus 源码（v4.2/v4.3 与 v5.x）实现 CFdbSimpleSerializer 二进制帧格式：
 *  - 8 字节小端前缀：[totalLen: u32][headLen: u32]
 *  - v4.2/v4.3（长城 SA8155 Android 9 实机库版本）：22 字节定长头 + 可选过滤串/时间戳
 *  - v5.x：23 字节定长头（多 1 字节 QoS）+ 可选字段
 *  - 字符串编码：u16 含尾零长度 + UTF-8 字节 + 0x00；数组编码：u16 数量 + 连续元素
 *  - MCU CAN 广播事件 0x0100：protobuf field 1 (0x0a) 内嵌 [channel, flags, dlc, flags, BE24 canId, data...]
 *
 * 严格只做查询服务清单（REQ_QUERY_SERVICE=3）与只读订阅（FDB_MT_SUBSCRIBE_REQ=3），
 * 绝不拼装或发送任何写/控车指令。
 */
final class FdbusProto {
    private FdbusProto() { }

    static final int MT_UNKNOWN = 0;
    static final int MT_REQUEST = 1;
    static final int MT_REPLY = 2;
    static final int MT_SUBSCRIBE_REQ = 3;
    static final int MT_BROADCAST = 4;
    static final int MT_SIDEBAND_REQUEST = 5;
    static final int MT_SIDEBAND_REPLY = 6;
    static final int MT_STATUS = 7;

    static final int SIDEBAND_SESSION_INFO = 2;
    static final int CODE_SUBSCRIBE = 0;
    static final int REQ_QUERY_SERVICE = 3;

    /** MCU IPC 原始 CAN 广播事件码（Haval H9 / 长城 SA8155 实车验证） */
    static final int MCU_CAN_EVENT = 0x0100;
    static final int CAN_ENGINE_RPM = 0x111;
    static final int CAN_ABS3_SPEED = 0x265;
    static final int CAN_ECM2_FUEL = 0x271;
    static final int ABS3_CHANNEL = 0;

    /** 单帧上限，防止误连非 FDBus 端口时分配大内存 */
    static final int MAX_FRAME = 1 << 20;
    static final int MAX_HEAD = 4096;

    static final class Header {
        int type;
        int sn;
        int code;
        int flag;
        int objId;
        int payloadSize;
        int qos;
        int options;
        String filter = "";
        boolean v5;
    }

    static final class ServiceInfo {
        String serviceName = "";
        String hostName = "";
        boolean local;
        String hostIp = "";
        String nsUrl = "";
        final List<String> urls = new ArrayList<String>();
    }

    static final class CanFrame {
        final int channel;
        final int id;
        final byte[] data;

        CanFrame(int channel, int id, byte[] data) {
            this.channel = channel;
            this.id = id;
            this.data = data;
        }
    }

    // ---------------------------------------------------------------- 组帧（发送）

    /** 构造 FDBus 完整消息帧（8 字节前缀 + CFdbMessageHeader + payload） */
    static byte[] buildFrame(int type, int sn, int code, int flag, int objId,
                             byte[] payload, String filter, boolean v5) {
        byte[] body = payload == null ? new byte[0] : payload;
        Writer hw = new Writer();
        hw.u8(type);
        hw.i32(sn);
        hw.i32(code);
        hw.i32(flag);
        hw.i32(objId);
        hw.i32(body.length);
        if (v5) hw.u8(0); // EFdbQOS.FDB_QOS_RELIABLE
        int opts = filter != null && filter.length() > 0 ? (1 << 1) : 0;
        hw.u8(opts);
        if ((opts & (1 << 1)) != 0) hw.str(filter);
        byte[] head = hw.toBytes();

        int total = 8 + head.length + body.length;
        byte[] out = new byte[total];
        putI32(out, 0, total);
        putI32(out, 4, head.length);
        System.arraycopy(head, 0, out, 8, head.length);
        if (body.length > 0) System.arraycopy(body, 0, out, 8 + head.length, body.length);
        return out;
    }

    /** 发送给 name_server 的 REQ_QUERY_SERVICE (3) 查询包（只读枚举所有在线 FDBus 服务） */
    static byte[] encodeQueryServices(int sn, boolean v5) {
        return buildFrame(MT_REQUEST, sn, REQ_QUERY_SERVICE, 0, 0, null, null, v5);
    }

    /** 发送给服务端（如 fdbus_mcu_ipc）的只读事件订阅包 */
    static byte[] encodeSubscribe(int sn, int eventCode, String filter, boolean v5) {
        Writer w = new Writer();
        w.u16(1); // subscribe_tbl count = 1
        w.i32(eventCode);
        int opts = filter != null && filter.length() > 0 ? 1 : 0;
        w.u8(opts);
        if ((opts & 1) != 0) w.str(filter);
        return buildFrame(MT_SUBSCRIBE_REQ, sn, CODE_SUBSCRIBE, 0, 0, w.toBytes(), null, v5);
    }

    /** 发送客户端会话信息（部分服务端在收到订阅前会记录客户端名称） */
    static byte[] encodeSessionInfo(int sn, String senderName, int pid, boolean v5) {
        Writer w = new Writer();
        w.str(senderName == null ? "cartalk_ro" : senderName);
        if (v5) {
            w.i32(pid);
            w.u8(0); // options: no udp_port
        }
        return buildFrame(MT_SIDEBAND_REQUEST, sn, SIDEBAND_SESSION_INFO, 0, 0, w.toBytes(), null, v5);
    }

    // ---------------------------------------------------------------- 解帧（接收）

    /** 从流中读取一帧完整 FDBus 消息；若流关闭返回 null，若格式非法抛 IOException */
    static Header readFrame(InputStream in, byte[][] payloadOut) throws IOException {
        byte[] prefix = new byte[8];
        if (!readFully(in, prefix, 0, 8, true)) return null;
        int total = getI32(prefix, 0);
        int headLen = getI32(prefix, 4);
        if (total < 8 + 22 || total > MAX_FRAME || headLen < 22 || headLen > MAX_HEAD || 8 + headLen > total) {
            throw new IOException("非法 FDBus 帧长度 total=" + total + " head=" + headLen);
        }
        byte[] head = new byte[headLen];
        readFully(in, head, 0, headLen, false);
        int bodyLen = total - 8 - headLen;
        byte[] body = new byte[bodyLen];
        if (bodyLen > 0) readFully(in, body, 0, bodyLen, false);
        Header h = parseHeader(head, bodyLen);
        if (payloadOut != null && payloadOut.length > 0) payloadOut[0] = body;
        return h;
    }

    /** 解析消息头；自动区分 v4.2/4.3（无 QoS 字段）与 v5.x（多 1 字节 QoS） */
    static Header parseHeader(byte[] head, int bodyLen) throws IOException {
        Header v4 = tryParseHeader(head, false, bodyLen);
        if (v4 != null) return v4;
        Header v5 = tryParseHeader(head, true, bodyLen);
        if (v5 != null) return v5;
        throw new IOException("无法解析 FDBus 消息头 len=" + head.length);
    }

    private static Header tryParseHeader(byte[] head, boolean v5, int bodyLen) {
        Reader r = new Reader(head);
        Header h = new Header();
        h.v5 = v5;
        h.type = r.u8();
        h.sn = r.i32();
        h.code = r.i32();
        h.flag = r.i32();
        h.objId = r.i32();
        h.payloadSize = r.i32();
        if (v5) h.qos = r.u8();
        h.options = r.u8();
        if (r.err || h.type < 0 || h.type > 12) return null;
        if (v5 && (h.qos < 0 || h.qos > 2)) return null;
        if ((h.options & (1 << 1)) != 0) h.filter = r.str();
        if ((h.options & (1 << 2)) != 0) r.i64();
        if ((h.options & (1 << 3)) != 0) r.i64();
        if (v5 && (h.options & (1 << 4)) != 0) r.str();
        if (r.err || r.pos != head.length) return null;
        if (bodyLen >= 0 && h.payloadSize != bodyLen) return null;
        return h;
    }

    /** 解析 name_server 返回的 FdbMsgServiceTable（兼容 v4 字符串列表与 v5 FdbMsgAddressItem 列表） */
    static List<ServiceInfo> parseServiceTable(byte[] payload, boolean preferV5) {
        if (payload == null || payload.length < 2) return new ArrayList<ServiceInfo>();
        List<ServiceInfo> first = tryParseServiceTable(payload, preferV5);
        if (first != null) return first;
        List<ServiceInfo> second = tryParseServiceTable(payload, !preferV5);
        return second != null ? second : new ArrayList<ServiceInfo>();
    }

    private static List<ServiceInfo> tryParseServiceTable(byte[] payload, boolean v5) {
        Reader r = new Reader(payload);
        int count = r.u16();
        if (r.err || count > 2048) return null;
        List<ServiceInfo> list = new ArrayList<ServiceInfo>(Math.min(count, 64));
        for (int i = 0; i < count; i++) {
            ServiceInfo info = new ServiceInfo();
            info.serviceName = r.str();
            info.hostName = r.str();
            info.local = r.u8() != 0;
            int addrCount = r.u16();
            if (r.err || addrCount > 128) return null;
            for (int j = 0; j < addrCount; j++) {
                if (v5) {
                    String addr = r.str();
                    int port = r.i32();
                    r.u8(); // socket type
                    String url = r.str();
                    int itemOpts = r.u8();
                    if ((itemOpts & 1) != 0) r.i32(); // udp_port
                    if (url.length() > 0) info.urls.add(url);
                    else if (addr.length() > 0) info.urls.add(addr + (port > 0 ? ":" + port : ""));
                } else {
                    String url = r.str();
                    if (url.length() > 0) info.urls.add(url);
                }
            }
            int svcOpts = r.u8();
            if ((svcOpts & 1) != 0) skipTokens(r);

            info.hostIp = r.str();
            info.nsUrl = r.str();
            String hName = r.str();
            if (info.hostName.length() == 0) info.hostName = hName;
            int hostOpts = r.u8();
            if ((hostOpts & 1) != 0) skipTokens(r);
            if ((hostOpts & 2) != 0) r.str(); // cred
            if (r.err) return null;
            if (info.serviceName.length() > 0 || !info.urls.isEmpty()) list.add(info);
        }
        return r.pos == payload.length ? list : null;
    }

    private static void skipTokens(Reader r) {
        int n = r.u16();
        if (r.err || n > 64) { r.err = true; return; }
        for (int i = 0; i < n; i++) r.str();
    }

    // ---------------------------------------------------------------- MCU CAN (0x0100) 解析

    /** 解析事件 0x0100 的 protobuf 包裹原始 CAN 帧（参考 H9-cluster McuCanFrame） */
    static CanFrame parseMcuCanFrame(byte[] payload) {
        if (payload == null || payload.length < 9 || payload[0] != 0x0a) return null;
        int cursor = 1;
        long length = 0;
        boolean complete = false;
        for (int shift = 0; shift <= 28 && cursor < payload.length; shift += 7) {
            int value = payload[cursor++] & 0xff;
            length |= (long) (value & 0x7f) << shift;
            if ((value & 0x80) == 0) {
                complete = true;
                break;
            }
        }
        if (!complete || length < 7 || length > 71 || length > payload.length - cursor) return null;
        int dlc = payload[cursor + 2] & 0xff;
        if (dlc != length - 7) return null;
        int id = ((payload[cursor + 4] & 0xff) << 16)
                | ((payload[cursor + 5] & 0xff) << 8)
                | (payload[cursor + 6] & 0xff);
        byte[] data = new byte[dlc];
        System.arraycopy(payload, cursor + 7, data, 0, dlc);
        return new CanFrame(payload[cursor] & 0xff, id, data);
    }

    /** ABS3 (0x265, channel 0) 车速解码：Motorola 13 位 × 0.05625 km/h，无效返回 -1 */
    static float decodeSpeedKph(CanFrame f) {
        if (f == null || f.channel != ABS3_CHANNEL || f.id != CAN_ABS3_SPEED || f.data == null) return -1f;
        if (f.data.length != 8 && f.data.length != 16) return -1f;
        if ((f.data[1] & 0x20) == 0) return -1f;
        int raw = ((f.data[1] & 0x1f) << 8) | (f.data[2] & 0xff);
        if (raw > 5333) return -1f;
        return raw * 0.05625f;
    }

    /** ECM1 (0x111) 发动机转速解码：bytes 5-6 大端 16 位 / 8，无效返回 -1 */
    static int decodeRpm(CanFrame f) {
        if (f == null || f.id != CAN_ENGINE_RPM || f.data == null || f.data.length < 8) return -1;
        int raw = ((f.data[5] & 0xff) << 8) | (f.data[6] & 0xff);
        if (raw == 0xffff) return -1;
        int rpm = Math.round(raw / 8.0f);
        return rpm >= 0 && rpm <= 8000 ? rpm : -1;
    }

    // ---------------------------------------------------------------- 小端读写辅助

    private static boolean readFully(InputStream in, byte[] b, int off, int len, boolean allowEofAtStart) throws IOException {
        int got = 0;
        while (got < len) {
            int n = in.read(b, off + got, len - got);
            if (n < 0) {
                if (allowEofAtStart && got == 0) return false;
                throw new EOFException("FDBus 连接中断");
            }
            got += n;
        }
        return true;
    }

    static int getI32(byte[] b, int o) {
        return (b[o] & 0xff) | ((b[o + 1] & 0xff) << 8) | ((b[o + 2] & 0xff) << 16) | ((b[o + 3] & 0xff) << 24);
    }

    static void putI32(byte[] b, int o, int v) {
        b[o] = (byte) (v & 0xff);
        b[o + 1] = (byte) ((v >>> 8) & 0xff);
        b[o + 2] = (byte) ((v >>> 16) & 0xff);
        b[o + 3] = (byte) ((v >>> 24) & 0xff);
    }

    static final class Writer {
        private final ByteArrayOutputStream out = new ByteArrayOutputStream(64);
        void u8(int v) { out.write(v & 0xff); }
        void u16(int v) { out.write(v & 0xff); out.write((v >>> 8) & 0xff); }
        void i32(int v) {
            out.write(v & 0xff);
            out.write((v >>> 8) & 0xff);
            out.write((v >>> 16) & 0xff);
            out.write((v >>> 24) & 0xff);
        }
        void str(String s) {
            byte[] b = (s == null ? "" : s).getBytes(StandardCharsets.UTF_8);
            int len = Math.min(b.length, 65534);
            u16(len + 1);
            out.write(b, 0, len);
            out.write(0);
        }
        byte[] toBytes() { return out.toByteArray(); }
    }

    static final class Reader {
        private final byte[] b;
        int pos;
        boolean err;
        Reader(byte[] b) { this.b = b == null ? new byte[0] : b; }
        int u8() {
            if (err || pos + 1 > b.length) { err = true; return 0; }
            return b[pos++] & 0xff;
        }
        int u16() {
            if (err || pos + 2 > b.length) { err = true; return 0; }
            int v = (b[pos] & 0xff) | ((b[pos + 1] & 0xff) << 8);
            pos += 2;
            return v;
        }
        int i32() {
            if (err || pos + 4 > b.length) { err = true; return 0; }
            int v = getI32(b, pos);
            pos += 4;
            return v;
        }
        long i64() {
            long lo = i32() & 0xffffffffL;
            long hi = i32() & 0xffffffffL;
            return lo | (hi << 32);
        }
        String str() {
            int len = u16();
            if (err || len == 0 || pos + len > b.length || b[pos + len - 1] != 0) {
                err = true;
                return "";
            }
            String s = new String(b, pos, len - 1, StandardCharsets.UTF_8);
            pos += len;
            return s;
        }
    }
}
