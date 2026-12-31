package com.car.talk;


import com.car.talk.link.Guard;
import com.car.talk.link.Log;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;

/**
 * QNX root telnet 客户端（纯自研实现）。
 *
 * 原理（坦克400 实机验证，其它车型由 ChannelProbe 探测后写入 ChannelConfig）：
 *  1. QNX 侧默认 193.18.1.200:23 是标准 telnetd，root 无密码；
 *     换车型后地址/用户名/密码可在界面「车外通道」里探测并保存。
 *  2. telnet 握手：对服务端 DO 回 WONT、WILL 回 DONT（全部拒绝选项），
 *     daemon 即给出 login: 提示（此前回 WILL/SB 会卡死）
 *  3. 传声音：终端切到 raw，把 WAV 变成十六进制文字发过去，那边用 awk 还原成文件。
 *     直接传二进制不行，终端会吞掉控制字节和 0xFF
 *  4. 播放：/bin/wave -a0:4 -p100 <path>，只结束自己启动的那个进程
 *
 * 严格只做「送 WAV + wave 播放」，不碰系统分区、不覆盖任何系统音频、
 * 不 slay 任何进程、不引用任何第三方标识。
 */
public class QnxClient {
    private static final String TAG = "QnxClient";
    /* 默认地址保留在 ChannelConfig（坦克400 实车值），这里不再写死：
       换车型后地址/登录方式由「车外通道」探测决定。 */

    public static final String SHARE_DIR = "/usr/nfs_share/common/";

    // telnet 协议字节
    private static final int IAC = 0xFF, DONT = 0xFE, DO = 0xFD, WONT = 0xFC, WILL = 0xFB;
    private static final int SB = 0xFA, SE = 0xF0;

    private final String host;
    private final int port;
    private Socket sock;
    private InputStream in;
    private OutputStream out;
    /** 保存握手/命令阶段收到的明文，用于等待提示符 */
    private final ByteArrayOutputStream plain = new ByteArrayOutputStream();
    /** 每次传输/播放的唯一标记序号，防止 waitFor 命中上一次的残留回显 */
    private int uploadSeq = 0;

    public QnxClient() { this(ChannelConfig.host(), ChannelConfig.port()); }
    public QnxClient(String host, int port) {
        this.host = host;
        this.port = port;
    }

    /**
     * 连接并完成 telnet 握手 + root 登录。
     * 带重试：QNX telnetd 在快速重连时偶发提前断开（Broken pipe），重试 2 次。
     */
    public void connect() throws IOException {
        IOException last = null;
        int tries = 3;
        for (int attempt = 1; attempt <= tries; attempt++) {
            close();
            long began = System.nanoTime();
            try {
                connectOnce();
                if (current()) {
                    ChannelConfig.record(ChannelConfig.Result.OK, (System.nanoTime() - began) / 1000000);
                    ChannelConfig.worked();
                }
                return;
            } catch (IOException e) {
                last = e;
                boolean full = tail().contains("in use");
                ChannelConfig.Result result = e instanceof Authentication ? ((Authentication) e).reason
                        : full ? ChannelConfig.Result.FULL : reached() ? ChannelConfig.Result.NO_REPLY
                        : String.valueOf(e.getMessage()).matches("(?is).*refused.*") ? ChannelConfig.Result.REFUSED : ChannelConfig.Result.UNREACHABLE;
                if (current()) ChannelConfig.record(result, (System.nanoTime() - began) / 1000000);
                if (e instanceof Authentication) { close(); throw e; }
                /* 系统写的原因里有每次都变的本机端口，去掉它，运行记录里一样的才能合并 */
                Log.w(TAG, "连接第 " + attempt + " 次失败: " + String.valueOf(e.getMessage()).replaceFirst(" from /\\S+ \\(port \\d+\\)", ""));
                if (full) { close(); throw new Full(); }
                if (!reached()) tries = 2;      // 地址根本不通，多试没用
                if (attempt < tries) {
                    try { Thread.sleep(800 * attempt); }
                    catch (InterruptedException ie) { Thread.currentThread().interrupt(); }
                }
            }
        }
        /* 这句话会直接给用户看，系统给的英文原因只留在日志里 */
        throw new IOException(!reached() ? "车外系统" + (String.valueOf(last.getMessage()).matches("(?is).*refused.*") ? "拒绝连接" : "没有应答") + "（" + host + ":" + port + "）"
                : "连上了车外系统，但登录不进去：" + last.getMessage());
    }

    /** 连的还是现在设置的那个地址 */
    boolean current() { return host.equals(ChannelConfig.host()) && port == ChannelConfig.port(); }

    /** 地址是通的（登不登得进去另说） */
    boolean reached() { return sock != null && sock.isConnected(); }

    /**
     * 车外系统同时登录的数量满了。每次登录占一个终端，QNX 默认只开 8 个，
     * 满了会回一句 All network ports in use 然后断开。
     */
    static final class Full extends IOException {
        Full() { super("车外系统同时登录的数量满了，关掉别的用车外喇叭的软件再试"); }
    }

    private static final class Authentication extends IOException {
        final ChannelConfig.Result reason;
        Authentication(ChannelConfig.Result reason) { super(reason.text); this.reason = reason; }
    }
    /** 有的车机把账户名放在提示中间。仅识别失败类别，不保存或显示对端返回的文字。 */
    static boolean asksForAuth(String s) {
        return java.util.regex.Pattern.compile("(?i)\\bpassword(?:[ \\t]+for[ \\t]+[^\\r\\n:]{1,96})?[ \\t]*:").matcher(s).find();
    }

    /** 现在开着的连接。完全退出时只留下收拾用的那一条，见 Rescue */
    private static final java.util.Set<Socket> OPEN = java.util.Collections.newSetFromMap(new java.util.concurrent.ConcurrentHashMap<Socket, Boolean>());
    static volatile QnxClient last;

    /** 除了这一条，别的全断开，也不许再连 */
    static void only(QnxClient q) {
        last = q;
        for (Socket s : OPEN) if (s != q.sock) try { s.close(); } catch (IOException ignore) { }
    }

    private void connectOnce() throws IOException {
        varsSet = flowSet = false;
        if (last != null && last != this) throw new IOException("软件正在退出");
        sock = new Socket();
        OPEN.add(sock);
        sock.connect(new InetSocketAddress(host, port), 3000);
        sock.setTcpNoDelay(true);
        sock.setSoTimeout(20000);
        in = sock.getInputStream();
        out = sock.getOutputStream();

        // 等 login:（个别车型直接给 root shell，没有 login 提示，这里先看一眼）
        if (!waitFor("login:", 25000)) {
            if (!waitFor("#", 500)) {
                throw new IOException("未收到登录提示");
            }
            Log.d(TAG, "telnet 直接进入 root shell");
            return;
        }
        // 车机用户名/密码可配置：坦克400 是 root 无密码，其它车型可能不同
        sendLine(ChannelConfig.user());
        if (!waitForAny(new String[]{"#", "Password:", "password:", "incorrect", "denied"}, 12000)) {
            throw new IOException("未收到完整的登录响应");
        }
        String seen = new String(plain.toByteArray(), StandardCharsets.ISO_8859_1);
        if (asksForAuth(seen)) {
            if (ChannelConfig.pass().isEmpty()) {
                throw new Authentication(ChannelConfig.Result.AUTH);
            }
            plain.reset();
            sendLine(ChannelConfig.pass());
            if (!waitForAny(new String[]{"#", "incorrect", "denied", "failed", "login:"}, 12000)) {
                throw new Authentication(ChannelConfig.Result.REJECTED);
            }
            String after = new String(plain.toByteArray(), StandardCharsets.ISO_8859_1);
            if (!after.contains("#")) {
                throw new Authentication(ChannelConfig.Result.REJECTED);
            }
        } else if (!seen.contains("#")) {
            throw new Authentication(ChannelConfig.Result.REJECTED);
        }
        Log.d(TAG, "telnet root 登录成功 " + host + ":" + port);
    }

    /** 明文缓冲最后一段（去掉控制字符），用于把远端真实提示带给用户 */
    private String tail() {
        String s = new String(plain.toByteArray(), StandardCharsets.ISO_8859_1)
                .replace("\r", " ").replace("\n", " ").replace("\0", "");
        s = s.replaceAll("\\s+", " ").trim();
        if (s.length() > 120) s = s.substring(s.length() - 120);
        return s;
    }

    private boolean waitForAny(String[] markers, int timeoutMs) throws IOException {
        long deadline = System.currentTimeMillis() + timeoutMs;
        sock.setSoTimeout(600);
        try {
            while (System.currentTimeMillis() < deadline) {
                String s = new String(plain.toByteArray(), StandardCharsets.ISO_8859_1);
                if (asksForAuth(s)) return true;
                for (String m : markers) if (s.contains(m)) return true;
                try { pump(); } catch (java.net.SocketTimeoutException ignore) { }
            }
            return false;
        } finally {
            if (sock != null && !sock.isClosed()) sock.setSoTimeout(20000);
        }
    }

    /**
     * 泵一次数据：解析 IAC 协商并回应（DO->WONT, WILL->DONT），
     * 普通字节累积到 plain 缓冲区。
     */
    private void pump() throws IOException {
        byte[] buf = new byte[4096];
        int n = in.read(buf);          // 阻塞读，最长 soTimeout
        if (n < 0) throw new IOException("连接已关闭");
        int i = 0;
        while (i < n) {
            int b = buf[i] & 0xFF;
            if (b == IAC) {
                if (i + 1 >= n) break; // IAC 被分包，简化处理（下一包会重来，概率极低）
                int cmd = buf[i + 1] & 0xFF;
                if (cmd == DO || cmd == DONT || cmd == WILL || cmd == WONT) {
                    if (i + 2 >= n) break;
                    int opt = buf[i + 2] & 0xFF;
                    // 全部拒绝：DO/DONT -> WONT, WILL/WONT -> DONT
                    put(new byte[]{(byte) IAC, (byte) (cmd == DO || cmd == DONT ? WONT : DONT), (byte) opt});
                    i += 3;
                } else if (cmd == IAC) {
                    plain.write(IAC); i += 2;
                } else if (cmd == SB) {
                    // 跳过子选项直到 IAC SE
                    int j = i + 2;
                    while (j + 1 < n && !((buf[j] & 0xFF) == IAC && (buf[j + 1] & 0xFF) == SE)) j++;
                    i = j + 2;
                } else {
                    i += 2;
                }
            } else {
                plain.write(b); i++;
            }
        }
    }

    /** 等待明文缓冲区出现 marker（多次 pump） */
    public boolean waitFor(String marker, int timeoutMs) throws IOException {
        long deadline = System.currentTimeMillis() + timeoutMs;
        // 实时流式要求超时真正生效：把单次读压到 600ms，否则 pump 会阻塞到
        // connect() 设的 20s，deadline 形同虚设（wave 卡住时要等 20 秒才发现）。
        sock.setSoTimeout(600);
        try {
            while (System.currentTimeMillis() < deadline) {
                String s = new String(plain.toByteArray(), StandardCharsets.ISO_8859_1);
                if (s.contains(marker)) return true;
                try {
                    pump();
                } catch (java.net.SocketTimeoutException e) {
                    s = new String(plain.toByteArray(), StandardCharsets.ISO_8859_1);
                    if (s.contains(marker)) return true;
                }
            }
            return false;
        } finally {
            if (sock != null && !sock.isClosed()) sock.setSoTimeout(20000);
        }
    }

    /** 车外这么久一个字都不收，就是卡死了。断开，上层会换一条连接重来 */
    private static final int STUCK_MS = 8000;
    private void put(byte[] b) throws IOException { put(b, 0, b.length, STUCK_MS); }
    private void put(byte[] b, int off, int len, int ms) throws IOException { Guard.write(sock, out, b, off, len, ms); }

    public void sendLine(String line) throws IOException {
        put((line + "\n").getBytes(StandardCharsets.ISO_8859_1));
    }

    /** 持续读，直到明文缓冲出现匹配正则的内容（返回全部明文） */
    private String waitForRegex(String regex, int timeoutMs) throws IOException {
        java.util.regex.Pattern p = java.util.regex.Pattern.compile(regex);
        long deadline = System.currentTimeMillis() + timeoutMs;
        sock.setSoTimeout(600);
        while (System.currentTimeMillis() < deadline) {
            String s = new String(plain.toByteArray(), StandardCharsets.ISO_8859_1);
            if (p.matcher(s).find()) { sock.setSoTimeout(20000); return s; }
            try {
                pump();
            } catch (java.net.SocketTimeoutException e) {
                // 继续等
            }
        }
        sock.setSoTimeout(20000);
        return new String(plain.toByteArray(), StandardCharsets.ISO_8859_1);
    }

    /** 执行一条 shell 命令并等待其完成（靠返回的提示符判断） */
    public String exec(String cmd, int waitMs) throws IOException {
        plain.reset();
        sendLine(cmd);
        try { Thread.sleep(waitMs); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        // 尽量读干净
        long end = System.currentTimeMillis() + 800;
        while (System.currentTimeMillis() < end) {
            try { sock.setSoTimeout(200); pump(); }
            catch (java.net.SocketTimeoutException e) { break; }
        }
        sock.setSoTimeout(20000);
        return new String(plain.toByteArray(), StandardCharsets.ISO_8859_1);
    }

    // ------------------------------------------------------------------
    // 实时喊话用的底层 API
    // ------------------------------------------------------------------

    /** 开始一次精确字节数的 raw 写入：切 raw → dd bs=1 count=N of=remote */
    public void beginRaw(int exactCount, String remote) throws IOException {
        clearPlain();
        String setup = "stty raw -echo -isig -icanon -icrnl -onlcr -osflow -opost -isflow; "
                     + "dd bs=1 count=" + exactCount + " of=" + remote + " 2>/dev/null";
        sendLine(setup);
        sleep(200);
    }

    /** 向当前 dd 写原始字节（调用方负责编码；不多发任何余量） */
    public void writeRaw(byte[] data, int off, int len) throws IOException {
        put(data, off, len, STUCK_MS);
    }

    /** 等 dd 收完并恢复 tty，之后才能下普通 shell 命令 */
    public void endRaw(long settleMs) throws IOException {
        sleep(settleMs);
        clearPlain();
        sendLine("stty -icanon");
        sleep(120);
    }

    /** 上次清空以后车外回过来的全部文字 */
    private String said() { return new String(plain.toByteArray(), StandardCharsets.ISO_8859_1); }

    /** 只清空明文回显缓冲（等待唯一标记前调用） */
    public void resetInput() { plain.reset(); }

    /** 读取远端文件的 POSIX cksum，读不到返回 -1 */
    public long remoteCksum(String path) throws IOException {
        drainInput();
        sendLine("cksum " + path);
        String out = waitForRegex("(\\d{8,10})\\s+\\d{3,7}\\s+\\S+", 4000);
        return parseCksum(out);
    }

    /** 数据流结束标记：awk 见到这一整行就收尾，不需要精确字节数（与流式链路同款） */
    public static final String HEX_END = "CTEND";

    /**
     * 上游在实车上跑通的整段上传：awk 从终端按行读、边读边还原，读到整行 CTEND 就退出。
     * （更早的写法用 dd bs=1 收，每个字节读一次，3 秒的声音要传 6 秒多。）
     * 现在只在 buildBlockWrite 用不了时才用，见 way。
     */
    public static String buildUploadSetupEof(String remote, int n) {
        return "stty $CTT; awk '/^" + HEX_END + "$/{exit} {gsub(/[^0-9a-fA-F]/,\"\"); "
                + "for(i=1;i<=length($0);i+=2) printf \"%c\", strtonum(\"0x\" substr($0,i,2))}' > " + remote
                + "; stty -icanon; echo CT\"\"OK_\"\"" + n;
    }

    /** 高清（48 kHz）的播放参数：一个周期还是 48 毫秒，字节数就是 6 倍。way = 2 时不指定周期 */
    static String hdWaveArgs(int way) {
        String a = ChannelConfig.waveArgs();
        java.util.regex.Matcher m = java.util.regex.Pattern.compile(" -f (\\d+)").matcher(a);
        return m.find() ? a.substring(0, m.start()) + (way == 2 ? "" : " -f " + Integer.parseInt(m.group(1)) * 6) : a;
    }

    java.net.InetAddress localAddress() { return sock == null || !sock.isConnected() ? null : sock.getLocalAddress(); }
    java.net.InetAddress peerAddress() { return sock == null ? null : sock.getInetAddress(); }

    public static String okMark(int n) { return "CTOK_" + n; }

    // ------------------------------------------------------------------
    // 常驻连接用的短命令与按区块写入（音效 / 场景音 / 伴奏共用）
    // ------------------------------------------------------------------

    /** 按区块覆盖远端文件时的块大小：正好是 wave -f 768 的一个周期（48ms） */
    public static final int BLOCK = 768;

    /**
     * 执行一条短命令，等它真正结束后返回输出。
     * 命令里要取回的内容请自己带标记，并像 CT""PID_ 这样拆开写：
     * 连接刚登录时会回显命令行，拆开写才不会把回显当成输出。
     */
    public synchronized String run(String cmd, int timeoutMs) throws IOException {
        if (out == null) throw new IOException("连接未建立");
        int n = ++uploadSeq;
        plain.reset();
        sendLine(withMark(cmd, n));
        String mark = "CTDONE_" + n + "_";
        if (!waitFor(mark, timeoutMs)) throw new IOException("车外命令超时");
        String s = said();
        plain.reset();
        int end = s.indexOf(mark);
        return end < 0 ? s : s.substring(0, end);
    }

    /** 命令后面接上完成标记。以 & 结尾的后台命令后面不能再跟分号，否则 shell 报语法错 */
    static String withMark(String cmd, int n) {
        return cmd + (cmd.endsWith("&") ? " " : "; ") + "echo CT\"\"DONE_\"\"" + n + "\"\"_";
    }

    interface LineSink { void line(String s); }
    interface Keep { boolean on(); }

    /** 持续读一条命令的输出，一行回调一次；keep 变成 false 时返回，之后这条连接只能关掉 */
    void tail(String cmd, LineSink sink, Keep keep) throws IOException {
        if (!keep.on()) return;
        drainInput();
        sendLine(cmd);
        StringBuilder part = new StringBuilder();
        while (true) {
            if (!keep.on()) { leave(); return; }
            sock.setSoTimeout(500);
            try { pump(); }
            catch (java.net.SocketTimeoutException e) { continue; }
            part.append(new String(plain.toByteArray(), StandardCharsets.ISO_8859_1));
            plain.reset();
            for (int nl; (nl = part.indexOf("\n")) >= 0; part.delete(0, nl + 1)) {
                String one = part.substring(0, nl).trim();
                if (one.length() > 0) sink.line(one);
            }
            if (part.length() > 8192) part.setLength(0);
        }
    }

    /**
     * Ctrl+C 结束正在跑的命令，等它真的停了再走。急着断开的话它会留在车外，
     * 一直往这个终端写字，下一个登录进来的就乱了（2026-12-27 实车日志里有）。
     */
    private void leave() {
        try {
            for (int i = 0; i < 4; i++) {
                plain.reset();
                put(new byte[]{3});
                sleep(60);
                sendLine("echo CT\"\"BYE_");
                if (waitFor("CTBYE_", 700)) break;
            }
            sendLine("exit");
            sleep(60);
        } catch (IOException ignore) { }
    }

    /** 后台启动一次播放并回报进程号；文件不存在时回报 CTMISS_ */
    public static String buildLaunch(String args, String file) {
        return "if [ -s " + file + " ]; then /bin/wave " + args + " " + file
                + " > /dev/null 2>&1 & echo CT\"\"PID_\"\"$!\"\"_; else echo CT\"\"MISS_; fi";
    }

    /**
     * 同上，但前面还有一个在响（必须是同一条连接启动的，wait 才等得到）：先让它把喇叭空出来。
     * @param finish true = 等它自己放完；false = 马上结束它
     */
    static String buildLaunchAfter(int before, boolean finish, String args, String file) {
        if (before <= 0) return buildLaunch(args, file);
        return "{ " + (finish ? "" : "kill " + before + ";") + "wait " + before + ";} 2>/dev/null;f=" + file
                + ";if [ -s $f ]; then /bin/wave " + args + " $f > /dev/null 2>&1 & echo CT\"\"PID_\"\"$!\"\"_; else echo CT\"\"MISS_; fi";
    }

    /** 结束它，并等它真的退出、把喇叭空出来 */
    static String buildStop(int pid) { return "{ kill " + pid + ";wait " + pid + ";} 2>/dev/null"; }

    /** 从 buildLaunch 的输出里取进程号；没有返回 -1 */
    public static int parsePid(String s) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("CTPID_(\\d+)_").matcher(s == null ? "" : s);
        return m.find() ? Integer.parseInt(m.group(1)) : -1;
    }

    /** 只结束我们自己启动的那个播放进程（按进程号），绝不按名字清理 */
    public static String buildKill(int pid) {
        return "kill " + pid + " 2>/dev/null";
    }

    public static String buildAlive(int pid) {
        return "kill -0 " + pid + " 2>/dev/null && echo CT\"\"UP_";
    }

    /**
     * 一行命令连换行最多 255 字节：QNX 的终端默认一行只收 256，再长就被截断，
     * 上游在实车上跑通的最长命令也正好是 255。写入命令放不下，所以连上后先把
     * 固定不变的两段存成变量（各占一行），以后每次只发短的那句。
     */
    public static final int LINE_MAX = 255;
    static final String TTY_VAR = "CTT='raw -echo -isig -icanon -icrnl -onlcr -osflow -opost -isflow'";
    /**
     * 收音频的 awk。和上游那段比多三件事：
     *   · 自己报「可以发了」。这时它已经在读，发早了的数据终端存不下，会丢；
     *   · 一行里少了字，只坏这一行，后面不会整段错位变成刺耳的噪音；
     *   · 收尾核对字数，少了就回 CTLOST_，这一段重新传。
     */
    static final String AWK_VAR = "CTA='BEGIN{print g>\"/dev/stderr\"} /^" + HEX_END + "$/{exit} {gsub(/[^0-9a-f]/,\"\");"
            + "n=length($0);n-=n%4;t+=n;for(i=1;i<=n;i+=2)printf \"%c\",strtonum(\"0x\" substr($0,i,2))} "
            + "END{if(t!=c)print \"CT\" \"LOST_\">\"/dev/stderr\"}'";
    private boolean varsSet;
    /**
     * 车外认不认上面这种写法：0 还没试过，1 认，2 不认（等不到「可以发了」）。
     * 不认就换回上游在实车上跑通的整段写法。那种写法不能只改文件中间，要改的时候报 NotWritten，
     * 上层会改成一片一片播。
     */
    private static volatile int way;
    static void forgetWay() { way = 0; }

    /** 区块写入命令。seek<0 表示新建文件从头写；chars 是要收到的十六进制字数 */
    static String buildBlockWrite(String remote, int seek, int n, int chars) {
        return "stty $CTT; awk -v c=" + chars + " -v g=CT\"\"GO_\"\"" + n + "\"\"_ \"$CTA\""
                + (seek < 0 ? " > " + remote
                : " | dd of=" + remote + " bs=" + BLOCK + " seek=" + seek + " conv=notrunc 2>/dev/null || echo CT\"\"BAD_")
                + "; stty -icanon; echo CT\"\"OK_\"\"" + n + "\"\"_";
    }

    /** 命令执行了，内容却没写进去，多半是车外存储满了。重连没用，得换办法 */
    static final class NotWritten extends IOException {
        NotWritten() { super("车外存储写不进去，可能满了"); }
    }

    /**
     * 把 data 写进远端文件，从第 seek 块开始，其余区块原样保留。
     * 返回整个过程耗时（毫秒），调用方据此估算提前量。
     *
     * 出错以后看 isOpen()：还开着，说明只是路上丢了字，马上用它重传就行；
     * 关掉了，说明没等到「写完了」，那头还停在收数据的状态，只能换一条连接。
     */
    public synchronized int writeBlocks(byte[] data, String remote, int seek, int timeoutMs) throws IOException {
        if (out == null) throw new IOException("连接未建立");
        if (way == 2 && seek >= 0) throw new NotWritten();
        long t0 = System.currentTimeMillis();
        String said;
        try { said = send(data, remote, seek, timeoutMs); }
        catch (IOException e) { close(); throw e; }
        if (said.contains("CTLOST_")) {
            gapMs = Math.min(12, gapMs * 2);
            throw new IOException("传到车外的数据少了一截，放慢到每 2KB 隔 " + gapMs + "ms");
        }
        return (int) (System.currentTimeMillis() - t0);
    }

    /** 每发 2KB 歇一下，终端来不及收就会丢字。3 毫秒是上游在实车上用的，丢过字就加倍 */
    private static volatile int gapMs = 3;

    private void vars() throws IOException {
        if (varsSet) return;
        run(TTY_VAR, 3000);
        run(AWK_VAR, 3000);
        varsSet = true;
    }

    private String send(byte[] data, String remote, int seek, int timeoutMs) throws IOException {
        boolean old = way == 2;
        vars();
        int n = ++uploadSeq;
        plain.reset();
        sendLine(old ? buildUploadSetupEof(remote, n) : buildBlockWrite(remote, seek, n, data.length * 2));
        if (old) sleep(200);
        else if (waitFor("CTGO_" + n + "_", Math.min(3000, timeoutMs))) way = 1;
        else {
            /* 连接卡住了、只是报得慢，还是根本不会报？发个结束行：能收尾、却一直没报过的才是最后一种 */
            if (way == 0) {
                sendLine(HEX_END);
                if (waitFor("CTOK_" + n + "_", 1500)) way = said().contains("CTGO_" + n + "_") ? 1 : 2;
                if (way == 2) Log.w(TAG, "车外不会报「可以发了」，改用老写法");
            }
            throw new IOException("车外写入未就绪");
        }
        byte[] hex = toHex(data);
        for (int i = 0; i < hex.length; i += 2048) {
            put(hex, i, Math.min(2048, hex.length - i), Math.min(STUCK_MS, timeoutMs));
            sleep(gapMs);
        }
        byte[] pad = new byte[64];
        java.util.Arrays.fill(pad, (byte) 0x20);
        put(pad);
        put(("\n" + HEX_END + "\n").getBytes(StandardCharsets.ISO_8859_1));
        if (!waitFor(okMark(n), timeoutMs)) throw new IOException("车外写入超时");
        String said = said();
        plain.reset();
        if (said.contains("CTBAD_")) throw new NotWritten();      // 没收完的数据会被当成命令，这条连接也不能再用
        return said;
    }

    // ------------------------------------------------------------------
    // 一条命令一直开着，声音一块一块往文件里接着写（见 ExtStream 的低延迟）
    // ------------------------------------------------------------------

    /**
     * 收的那头：一块 12 行十六进制，后面跟一行「=第几块」。看到这一行就把手里的写出去，回一声 CTF_第几块_。
     * 少了字的行不要，那一块用静音补齐，后面的不会错位；没有声音的块只发「=第几块」。
     */
    static final String FLOW_VAR = "CTF='BEGIN{print g>e} /^" + HEX_END + "$/{exit} /^=/{k=substr($0,2)+0;for(;T<k*" + BLOCK + ";T++)printf \"%c\",0;"
            + "fflush();print \"CTF_\" k \"_\">e} length($0)==128{for(i=1;i<128;i+=2)printf \"%c\",strtonum(\"0x\" substr($0,i,2));T+=64}'";
    private static final java.util.regex.Pattern FLOWED = java.util.regex.Pattern.compile("CTF_(\\d+)_");
    private boolean flowSet;
    private int flowed;
    private long flowAt;

    static String buildFlow(String remote, int seek, int n) {
        return "stty $CTT; awk -v e=/dev/stderr -v g=CT\"\"GO_\"\"" + n + "\"\"_ \"$CTF\" | dd of=" + remote + " bs=" + BLOCK + " seek=" + seek
                + " conv=notrunc 2>/dev/null; stty -icanon; echo CT\"\"OK_\"\"" + n + "\"\"_";
    }

    /** 从第 seek 块起接着写，直到 {@link #flowEnd}。中间这条连接不能干别的；出了错只能关掉 */
    synchronized void flowOpen(String remote, int seek, int timeoutMs) throws IOException {
        vars();
        if (!flowSet) { run(FLOW_VAR, 3000); flowSet = true; }
        int n = ++uploadSeq;
        plain.reset();
        sendLine(buildFlow(remote, seek, n));
        if (!waitFor("CTGO_" + n + "_", timeoutMs)) throw new IOException("车外写入未就绪");
        plain.reset();
        flowed = 0;
    }

    /** 送一块。@param b 768 字节，空 = 静音 @param k 第几块，从 1 数起 */
    synchronized void flowPut(byte[] b, int k) throws IOException {
        byte[] hex = b == null ? new byte[0] : toHex(b), end = ("=" + k + "\n" + PAD).getBytes(StandardCharsets.ISO_8859_1);
        byte[] all = java.util.Arrays.copyOf(hex, hex.length + end.length);
        System.arraycopy(end, 0, all, hex.length, end.length);
        put(all, 0, all.length, 1500);
    }
    private static final String PAD = String.format("%64s\n", "");

    /** 读回执，读到 until 这一刻为止。@return 写到第几块了 */
    synchronized int flowRead(long until) throws IOException {
        for (long left; (left = until - System.currentTimeMillis()) > 0; ) {
            sock.setSoTimeout((int) Math.min(500, left));
            try { pump(); } catch (java.net.SocketTimeoutException e) { continue; }
            java.util.regex.Matcher m = FLOWED.matcher(said());
            int end = 0;
            while (m.find()) { flowed = Math.max(flowed, Integer.parseInt(m.group(1))); end = m.end(); flowAt = System.currentTimeMillis(); }
            if (end > 0) { byte[] rest = java.util.Arrays.copyOfRange(plain.toByteArray(), end, plain.size()); plain.reset(); plain.write(rest, 0, rest.length); }
        }
        return flowed;
    }

    /** 最近一次回执什么时候到的 */
    long flowAt() { return flowAt; }

    synchronized void flowEnd(int timeoutMs) throws IOException {
        put((HEX_END + "\n").getBytes(StandardCharsets.ISO_8859_1));
        if (!waitFor(okMark(uploadSeq) + "_", timeoutMs)) throw new IOException("车外写入超时");
        plain.reset();
    }

    public boolean isOpen() { return sock != null && !sock.isClosed(); }

    /** 每字节转 2 位小写 hex，每 64 字节换行（awk 按行读，避免超长行） */
    public static byte[] toHex(byte[] wav) {
        StringBuilder sb = new StringBuilder(wav.length * 2 + wav.length / 32 + 4);
        char[] digits = "0123456789abcdef".toCharArray();
        for (int i = 0; i < wav.length; i++) {
            int b = wav[i] & 0xFF;
            sb.append(digits[b >>> 4]).append(digits[b & 0x0F]);
            if ((i + 1) % 64 == 0) sb.append('\n');
        }
        if (wav.length % 64 != 0) sb.append('\n');
        return sb.toString().getBytes(StandardCharsets.ISO_8859_1);
    }

    /** 清空 socket 中积压的回显数据（避免干扰后续命令结果读取） */
    public void drainInput() throws IOException {
        sock.setSoTimeout(120);
        int rounds = 0;
        while (rounds++ < 30) {
            try { pump(); }
            catch (java.net.SocketTimeoutException e) { break; }
        }
        sock.setSoTimeout(20000);
        plain.reset();
    }

    /** POSIX cksum（与 QNX/Mac 的 cksum 一致） */
    public static long posixCksum(byte[] data) {
        long crc = 0;
        for (int i = 0; i < data.length; i++) crc = stepCksum(crc, data[i] & 0xFF);
        long len = data.length;
        while (len != 0) { crc = stepCksum(crc, (int) (len & 0xFF)); len >>>= 8; }
        return (~crc) & 0xFFFFFFFFL;
    }

    private static long stepCksum(long crc, int b) {
        crc ^= ((long) b) << 24;
        for (int i = 0; i < 8; i++) {
            crc = ((crc & 0x80000000L) != 0) ? ((crc << 1) ^ 0x04C11DB7L) & 0xFFFFFFFFL
                                             : (crc << 1) & 0xFFFFFFFFL;
        }
        return crc;
    }

    /** 解析 cksum 回显 "<checksum> <size> <path>" 中的校验和 */
    private static long parseCksum(String text) {
        java.util.regex.Matcher m = java.util.regex.Pattern
                .compile("(\\d{1,10})\\s+\\d+\\s+\\S+").matcher(text);
        long last = -1;
        while (m.find()) {
            try { last = Long.parseLong(m.group(1)); } catch (NumberFormatException e) {}
        }
        return last;
    }

    private static void sleep(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    private void clearPlain() {
        plain.reset();
        // 吞掉可能残留的输入
    }

    /** 只关不置空：别的线程可能正用着这条连接，让它收到「已关闭」的 IOException，而不是空指针崩溃 */
    public void close() {
        Socket s = sock;
        if (s != null) { OPEN.remove(s); try { s.close(); } catch (IOException e) {} }
        plain.reset();
    }
}
