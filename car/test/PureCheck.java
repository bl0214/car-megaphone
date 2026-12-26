package com.car.talk;

import java.util.*;

/**
 * 纯计算部分的检查：人声对齐、转采样、场景判断、锁车信号识别、叠歌时的人声处理、WAV 读取、发到车外的命令。
 * 用法: java -cp <classes> com.car.talk.PureCheck
 */
public class PureCheck {
    static int fails = 0;

    static void check(boolean ok, String what) {
        System.out.println((ok ? "  通过  " : "  失败  ") + what);
        if (!ok) fails++;
    }

    public static void main(String[] a) throws Exception {
        String only = a.length > 0 ? a[0] : "";
        if (only.isEmpty() || only.equals("align")) align();
        if (only.isEmpty() || only.equals("down")) down();
        if (only.isEmpty() || only.equals("scene")) scene();
        if (only.isEmpty() || only.equals("signal")) signal();
        if (only.isEmpty() || only.equals("dsp")) dsp();
        if (only.isEmpty() || only.equals("wav")) wav();
        if (only.isEmpty() || only.equals("cmd")) cmd();
        System.out.println(fails == 0 ? "全部通过" : fails + " 项失败");
        System.exit(fails == 0 ? 0 : 1);
    }

    // ---------------------------------------------------------------- 发到车外的命令

    /** 用 sh 跑一段脚本，喂给它 in，返回输出。脚本写进文件再跑：Windows 上直接当参数传，里面的双引号会丢 */
    static byte[] sh(byte[] in, String script) throws Exception {
        java.io.File f = java.io.File.createTempFile("cartalk", ".sh");
        java.nio.file.Files.write(f.toPath(), script.getBytes());
        try { return exec(in, "sh", f.getPath().replace('\\', '/')); }
        finally { f.delete(); }
    }

    static byte[] exec(byte[] in, String... c) throws Exception {
        Process p = new ProcessBuilder(c).redirectErrorStream(true).start();
        /* awk 见到结束行就退出，后面的它不要了，写不进去是正常的 */
        try { p.getOutputStream().write(in); p.getOutputStream().close(); }
        catch (java.io.IOException ignore) { }
        java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
        byte[] b = new byte[4096];
        for (int n; (n = p.getInputStream().read(b)) > 0; ) o.write(b, 0, n);
        return p.waitFor() == 0 ? o.toByteArray() : null;
    }

    static void cmd() throws Exception {
        String d = QnxClient.SHARE_DIR, big = d + "ct_ffffffff_480044.wav";
        String[] all = {
                QnxClient.withMark(QnxClient.TTY_VAR, 99999), QnxClient.withMark(QnxClient.AWK_VAR, 99999),
                QnxClient.buildBlockWrite(big, -1, 99999, 960088),
                QnxClient.buildBlockWrite(d + "ctsong_3.wav", 99999, 99999, 122880), QnxClient.buildUploadSetupEof(big, 99999),
                QnxClient.withMark(QnxClient.buildLaunch("-a0:4 -p100 -f 768 -n 12", big), 99999),
                LiveTalk.buildSetup(31049, d + "live_99.wav", 99, false), LiveTalk.buildPlayCommandBg(99)};
        int most = 0;
        boolean syntax = true;
        for (String s : all) {
            most = Math.max(most, s.length() + 1);
            syntax &= exec(s.getBytes(), "sh", "-n") != null;
        }
        check(most <= QnxClient.LINE_MAX, "发到车外的命令一行最长 " + most + " 字节，没超过终端上限 " + QnxClient.LINE_MAX);
        check(syntax, "命令语法都对");

        byte[] pcm = new byte[64 * 40];
        new Random(3).nextBytes(pcm);
        String hex = new String(QnxClient.toHex(pcm)) + "   \n" + QnxClient.HEX_END + "\n";
        String run = QnxClient.AWK_VAR + "; export LC_ALL=C; awk -v c=" + pcm.length * 2 + " -v g=GO \"$CTA\"";
        byte[] ok = sh(hex.getBytes(), run + " 2>/dev/null");
        check(Arrays.equals(ok, pcm), "音频还原后一个字节不差");
        /* 第 10 行少一个字：那一行会坏，后面必须马上对齐 */
        int at = 129 * 9 + 20;
        String cut = hex.substring(0, at) + hex.substring(at + 1);
        byte[] hurt = sh(cut.getBytes(), run + " 2>/dev/null");
        check(hurt.length == pcm.length - 2
                && Arrays.equals(Arrays.copyOf(hurt, 64 * 9), Arrays.copyOf(pcm, 64 * 9))
                && Arrays.equals(Arrays.copyOfRange(hurt, 64 * 10 - 2, hurt.length), Arrays.copyOfRange(pcm, 64 * 10, pcm.length)),
                "路上丢了一个字，只坏 4 毫秒，后面不会错位成噪音");
        String said = new String(sh(cut.getBytes(), run + " 2>&1 >/dev/null"));
        check(said.startsWith("GO") && said.contains("CTLOST_") && !new String(sh(hex.getBytes(), run + " 2>&1 >/dev/null")).contains("LOST"),
                "少了字会报出来，没少不误报");
    }

    // ---------------------------------------------------------------- WAV 读取

    /** 造一个 440 Hz 的 WAV。kind: 1 整数 3 浮点 85 压缩；size: 头里写的数据长度，null = 如实写 */
    static byte[] wavFile(int kind, int rate, int ch, int bits, double sec, boolean ext, boolean junk, Integer size) {
        int n = (int) (rate * sec), bytes = bits / 8, data = n * ch * bytes, fmt = ext ? 40 : 16;
        java.nio.ByteBuffer b = java.nio.ByteBuffer.allocate(12 + 8 + fmt + (junk ? 8 + 6 : 0) + 8 + data).order(java.nio.ByteOrder.LITTLE_ENDIAN);
        b.put("RIFF".getBytes()).putInt(b.capacity() - 8).put("WAVE".getBytes());
        if (junk) b.put("LIST".getBytes()).putInt(5).put(new byte[6]);      // 奇数长度，后面补一个字节
        b.put("fmt ".getBytes()).putInt(fmt).putShort((short) (ext ? 0xFFFE : kind)).putShort((short) ch).putInt(rate)
                .putInt(rate * ch * bytes).putShort((short) (ch * bytes)).putShort((short) bits);
        if (ext) b.putShort((short) 22).putShort((short) bits).putInt(3).putShort((short) kind).put(new byte[14]);
        b.put("data".getBytes()).putInt(size == null ? data : size);
        for (int i = 0; i < n; i++) for (int c = 0; c < ch; c++) {
            double v = 0.5 * Math.sin(2 * Math.PI * 440 * i / rate);
            if (kind == 3) b.putFloat((float) v);
            else if (bits == 8) b.put((byte) (128 + Math.round(v * 127)));
            else if (bits == 16) b.putShort((short) (v * 32767));
            else if (bits == 24) { int x = (int) (v * 8388607); b.put((byte) x).put((byte) (x >> 8)).put((byte) (x >> 16)); }
            else b.putInt((int) (v * 2147483647.0));
        }
        return b.array();
    }

    static short[] readWav(byte[] w) throws Exception {
        final java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
        AudioDecoder.wav(w, new AudioDecoder.Sink() {
            @Override public boolean put(byte[] p) { o.write(p, 0, p.length); return true; }
        });
        return shorts(o.toByteArray());
    }

    static void wav() throws Exception {
        System.out.println("== wav");
        Object[][] all = {
                {"44.1k 立体声 16 位", 1, 44100, 2, 16, false, false, null}, {"48k 单声道 24 位", 1, 48000, 1, 24, false, true, null},
                {"96k 立体声 32 位浮点", 3, 96000, 2, 32, true, false, null}, {"16k 32 位整数", 1, 16000, 1, 32, false, false, null},
                {"11.025k 8 位", 1, 11025, 1, 8, false, true, null}, {"8k 16 位（原样）", 1, 8000, 1, 16, false, false, null},
                {"长度没填（0）", 1, 44100, 1, 16, false, false, 0}, {"长度没填（-1）", 1, 44100, 1, 16, false, false, -1}};
        for (Object[] t : all) {
            short[] s = readWav(wavFile((Integer) t[1], (Integer) t[2], (Integer) t[3], (Integer) t[4], 2.0, (Boolean) t[5], (Boolean) t[6], (Integer) t[7]));
            double re = 0, im = 0, sum = 0;
            for (int i = 2000; i < 14000; i++) {
                double p = 2 * Math.PI * 440 * i / 8000;
                re += s[i] * Math.cos(p); im += s[i] * Math.sin(p); sum += (double) s[i] * s[i];
            }
            double amp = 2 * Math.hypot(re, im) / 12000 / 32767, pure = 12000 * Math.pow(amp * 32767, 2) / 2 / sum;
            check(Math.abs(s.length - 16000) < 40 && Math.abs(amp - 0.5) < 0.02 && pure > 0.999, t[0] + String.format("：%d 个采样，音量 %.3f，纯度 %.4f", s.length, amp, pure));
        }
        for (Object[] t : new Object[][]{{"压缩过的 WAV", wavFile(85, 44100, 1, 16, 1, false, false, null)}, {"只有文件头", "RIFFxxxxWAVE".getBytes()},
                {"头里的长度是乱的", java.util.Arrays.copyOf("RIFFxxxxWAVEfmt \177\177\177\177".getBytes("ISO-8859-1"), 60)}}) {
            String why = null;
            try { readWav((byte[]) t[1]); } catch (java.io.IOException e) { why = e.getMessage(); }
            check(why != null, t[0] + " → " + why);
        }
        byte[] half = wavFile(1, 44100, 2, 16, 2, false, false, null);
        check(readWav(java.util.Arrays.copyOf(half, half.length / 2)).length > 7800, "没下载完整的文件，能读到的部分照样能用");
    }

    static short clip(double v) { return (short) Math.max(-32768, Math.min(32767, Math.round(v))); }

    static byte[] bytes(short[] s) {
        byte[] b = new byte[s.length * 2];
        for (int i = 0; i < s.length; i++) { b[i * 2] = (byte) s[i]; b[i * 2 + 1] = (byte) (s[i] >> 8); }
        return b;
    }

    static short[] shorts(byte[] b) {
        short[] s = new short[b.length / 2];
        for (int i = 0; i < s.length; i++) s[i] = (short) ((b[i * 2] & 0xFF) | (b[i * 2 + 1] << 8));
        return s;
    }

    /** 像真歌一样有鼓点、和弦、旋律：节拍重复，最容易让对齐认错 */
    static short[] song(int n, long seed) {
        Random r = new Random(seed);
        double[] x = new double[n];
        double beat = 60.0 / 118 * 8000;
        for (int b = 0; b * beat < n; b++) {
            int at = (int) (b * beat);
            for (int i = 0; i < 1600 && at + i < n; i++) x[at + i] += 9000 * Math.exp(-i / 260.0) * Math.sin(2 * Math.PI * (120 * Math.exp(-i / 500.0) + 50) * i / 8000);
            if (b % 2 == 1) for (int i = 0; i < 1100 && at + i < n; i++) x[at + i] += 5200 * Math.exp(-i / 200.0) * r.nextGaussian() * 0.5;
            for (int h = 0; h < 2; h++) {
                int t = at + (int) (h * beat / 2);
                for (int i = 0; i < 300 && t + i < n; i++) x[t + i] += 1500 * Math.exp(-i / 60.0) * r.nextGaussian();
            }
        }
        int[] scale = {0, 2, 4, 7, 9, 12, 14, 16};
        for (int k = 0; k * beat / 2 < n; k++) {
            int at = (int) (k * beat / 2);
            double f = 330 * Math.pow(2, scale[r.nextInt(8)] / 12.0);
            for (int i = 0; i < beat / 2 && at + i < n; i++) {
                double e = Math.min(1, i / 80.0) * Math.exp(-i / 2500.0);
                x[at + i] += 2600 * e * (Math.sin(2 * Math.PI * f * i / 8000) + 0.5 * Math.sin(4 * Math.PI * f * i / 8000));
            }
        }
        short[] s = new short[n];
        for (int i = 0; i < n; i++) s[i] = clip(x[i]);
        return s;
    }

    /** 车里的样子：歌晚 lag 个采样，经过小喇叭和车厢混响，再加上人唱歌和路噪 */
    static short[] cabin(short[] song, int from, int lag, int n, double songGain, double voiceGain, long seed) {
        Random r = new Random(seed);
        int[] tap = {0, 23, 41, 77, 130, 211, 340};
        double[] g = {1, -0.5, 0.42, 0.33, -0.25, 0.2, 0.13};
        short[] out = new short[n];
        double lp = 0, ph = 0, f = 220, noise = 0;
        for (int i = 0; i < n; i++) {
            double v = 0;
            for (int t = 0; t < tap.length; t++) {
                int p = from + i - lag - tap[t];
                if (p >= 0 && p < song.length) v += g[t] * song[p];
            }
            lp += (v - lp) * 0.7;
            if (i % 2400 == 0) f = 180 + r.nextInt(260);
            ph += 2 * Math.PI * f * (1 + 0.01 * Math.sin(i / 230.0)) / 8000;
            double voice = 0;
            for (int h = 1; h <= 9; h++) voice += Math.sin(ph * h) / h;
            voice *= (i / 3000) % 4 == 3 ? 0 : 1;
            noise += (r.nextGaussian() - noise) * 0.2;
            out[i] = clip(lp * songGain + voice * 5000 * voiceGain + noise * 900);
        }
        return out;
    }

    static void align() {
        System.out.println("== 人声对齐");
        double[][] mixes = {{0.35, 0.6}, {0.2, 1.4}, {0.08, 2.0}};
        String[] names = {"歌声和人声差不多", "人声是歌的 5 倍", "人声是歌的 17 倍"};
        int seg = AlignFinder.WIN + AlignFinder.MAX_LAG - AlignFinder.MIN_LAG, wrong = 0;
        for (int m = 0; m < mixes.length; m++) {
            int ok = 0, n = 0, most = 0;
            double sec = 0;
            for (int seed = 0; seed < 8; seed++) {
                short[] s = song(8000 * 100, seed);
                for (int lagMs : new int[]{35, 180, 420}) {
                    AlignFinder f = new AlignFinder();
                    n++;
                    for (int k = 0; k < 28; k++) {
                        int from = 8000 * 4 + k * AlignFinder.WIN + seed * 555;
                        short[] mic = cabin(s, from, lagMs * 8, AlignFinder.WIN, mixes[m][0], mixes[m][1], seed * 31 + lagMs + k * 7);
                        AlignFinder.Hit h = f.add(mic, Arrays.copyOfRange(s, from - AlignFinder.MAX_LAG, from - AlignFinder.MAX_LAG + seg));
                        if (!f.trusted(h)) continue;
                        if (Math.abs(h.ms() - lagMs) > 6) wrong++;
                        else { ok++; sec += (k + 1) * 3; most = Math.max(most, (k + 1) * 3); }
                        break;
                    }
                }
            }
            check(ok == n, names[m] + "：" + ok + "/" + n + " 量准，平均唱 " + Math.round(sec / Math.max(1, ok)) + " 秒就对上，最慢 " + most + " 秒");
        }
        check(wrong == 0, "没有一次把错的延迟当真");
        /* 麦克风里根本没有这首歌（戴耳机、关了车内声音）时不能瞎猜 */
        int guess = 0;
        double top = 0;
        for (int seed = 0; seed < 10; seed++) {
            short[] s = song(8000 * 100, seed), other = song(8000 * 100, seed + 100);
            AlignFinder f = new AlignFinder();
            for (int k = 0; k < 28; k++) {
                int from = 8000 * 4 + k * AlignFinder.WIN;
                AlignFinder.Hit h = f.add(cabin(other, from, 400, AlignFinder.WIN, seed % 2 == 0 ? 0.3 : 0, 1.0, seed + k * 7),
                        Arrays.copyOfRange(s, from - AlignFinder.MAX_LAG, from - AlignFinder.MAX_LAG + seg));
                top = Math.max(top, h.score);
                if (f.trusted(h)) { guess++; break; }
            }
        }
        check(guess == 0, String.format("麦克风里没有这首歌时不瞎猜（最高 %.1f，门槛 %.0f）", top, AlignFinder.TRUST));
        /* 只有纯音和弦加整齐鼓点的歌最容易凑出假峰；车里没外放，麦克风只有底噪或人声 */
        int[][] chord = {{220, 277, 330}, {196, 247, 294}, {175, 220, 262}, {196, 247, 330}};
        short[] pure = new short[8000 * 100];
        for (int i = 0; i < pure.length; i++) {
            double t = i / 8000.0, b = t % 0.5, v = 9000 * Math.sin(2 * Math.PI * 90 * b) * Math.exp(-b * 14);
            for (int f : chord[(int) (t / 2) % 4]) v += 2600 * Math.sin(2 * Math.PI * f * t);
            pure[i] = clip(v);
        }
        guess = 0;
        top = 0;
        for (int seed = 0; seed < 12; seed++) {
            AlignFinder f = new AlignFinder();
            Random r = new Random(seed);
            double noise = new double[]{4, 40, 400, 3000}[seed % 4];
            for (int k = 0; k < 28; k++) {
                int from = 8000 * 4 + k * AlignFinder.WIN;
                short[] mic = seed % 3 == 2 ? cabin(song(8000 * 100, seed + 50), from, 0, AlignFinder.WIN, 0, 1.0, seed + k) : new short[AlignFinder.WIN];
                for (int i = 0; i < mic.length; i++) mic[i] = clip(mic[i] + noise * r.nextGaussian());
                AlignFinder.Hit h = f.add(mic, Arrays.copyOfRange(pure, from - AlignFinder.MAX_LAG, from - AlignFinder.MAX_LAG + seg));
                top = Math.max(top, h.score);
                if (f.trusted(h)) { guess++; break; }
            }
        }
        check(guess == 0, String.format("纯音和弦的歌、车里没外放，也不瞎猜（最高 %.1f）", top));
    }

    static void down() {
        System.out.println("== 转采样");
        for (int[] c : new int[][]{{44100, 2}, {48000, 2}, {16000, 1}, {22050, 1}}) {
            int rate = c[0], ch = c[1], n = rate * 3;
            short[] in = new short[n * ch];
            for (int i = 0; i < n; i++) for (int k = 0; k < ch; k++) in[i * ch + k] = clip(9000 * Math.sin(2 * Math.PI * 1000 * i / rate) + (rate > 16000 ? 6000 * Math.sin(2 * Math.PI * 6500.0 * i / rate) : 0));
            byte[] all = bytes(in);
            Down8k whole = new Down8k(rate, ch, false), parts = new Down8k(rate, ch, false);
            byte[] a = whole.feed(all, all.length);
            java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
            Random r = new Random(3);
            for (int off = 0; off < all.length; ) {
                int len = Math.min(all.length - off, (1 + r.nextInt(3000)) * 2 * ch);
                byte[] p = parts.feed(Arrays.copyOfRange(all, off, off + len), len);
                o.write(p, 0, p.length);
                off += len;
            }
            byte[] b = o.toByteArray();
            short[] s = shorts(a);
            double err = 0;
            for (int i = 400; i < s.length - 400; i++) err = Math.max(err, Math.abs(s[i] - 9000 * Math.sin(2 * Math.PI * 1000 * i / 8000.0)));
            check(Arrays.equals(a, b), rate + "Hz " + ch + " 声道：一段段送和一次送完，结果一模一样");
            check(err < 160 && Math.abs(s.length - 24000) < 60, String.format("  1kHz 原样保留、位置不偏，6.5kHz 不混进来（最大误差 %.0f）", err));
        }
        /* 响度：前半很轻、后半很响，转完应该差不多 */
        short[] in = new short[44100 * 40 * 2];
        for (int i = 0; i < in.length / 2; i++) {
            double g = i < in.length / 4 ? 1200 : 16000;
            in[i * 2] = in[i * 2 + 1] = clip(g * Math.sin(2 * Math.PI * 440 * i / 44100.0));
        }
        Down8k d = new Down8k(44100, 2, true);
        short[] s = shorts(d.feed(bytes(in), in.length * 2));
        double q = rms(s, 8000 * 15, 8000 * 19), l = rms(s, 8000 * 35, 8000 * 39);
        check(l / q < 1.8, String.format("一首歌里轻的和响的拉近（原来差 13 倍，现在 %.1f 倍）", l / q));
    }

    static double rms(short[] s, int a, int b) {
        double e = 0;
        for (int i = a; i < b; i++) e += (double) s[i] * s[i];
        return Math.sqrt(e / (b - a));
    }

    // ---------------------------------------------------------------- 场景

    static SceneLogic.Snap snap(long t, String gear, double kmh, int ign, boolean screen) {
        SceneLogic.Snap s = new SceneLogic.Snap();
        s.now = t * 1000; s.gear = gear; s.kmh = (float) kmh; s.ignition = ign; s.screen = screen;
        return s;
    }

    static String play(SceneLogic l, SceneLogic.Snap... all) {
        StringBuilder b = new StringBuilder();
        for (SceneLogic.Snap s : all) { String k = l.step(s); if (k != null) b.append(b.length() > 0 ? " " : "").append(k).append('@').append(s.now / 1000); }
        return b.toString();
    }

    static void scene() {
        System.out.println("== 场景判断");
        String r = play(new SceneLogic(), snap(0, "P", 0, 4, true), snap(20, "R", 0, 4, true), snap(21, "R", 3, 4, true),
                snap(30, "D", 0, 4, true), snap(60, "D", 40, 4, true), snap(100, "P", 0, 4, true),
                snap(130, "P", 0, 1, true), snap(140, "P", 0, 1, false), snap(141, "P", 0, 1, false), snap(700, "P", 0, 1, true), snap(705, "P", 0, 4, true), snap(712, "D", 0, 4, true));
        check(r.equals("reverse@20 park@100 lock@140 unlock@700 drive@712"), "一趟完整的行程：" + r);

        r = play(new SceneLogic(), snap(0, "P", 0, 4, true), snap(10, "P", 0, 4, false), snap(40, "P", 0, 4, true));
        check(r.isEmpty(), "车没熄火时手动关屏，不当成锁车" + r);
        r = play(new SceneLogic(), snap(0, "D", 60, 4, true), snap(10, "D", 60, 4, false), snap(40, "D", 60, 4, true));
        check(r.isEmpty(), "行驶中关屏，不当成锁车" + r);
        r = play(new SceneLogic(), snap(0, "P", 0, 4, true), snap(10, "P", 0, 4, false), snap(14, "P", 0, 1, false));
        check(r.equals("lock@14"), "先熄屏、几秒后才断电也认：" + r);
        r = play(new SceneLogic(), snap(0, "P", 0, -1, true), snap(10, "P", 0, -1, false), snap(12, "P", 0, -1, true));
        check(r.equals("lock@10"), "读不到电源状态时按熄屏算，两秒内又亮不报解锁：" + r);

        SceneLogic.Snap a = snap(0, "P", 0, 4, true), b = snap(10, "P", 0, 1, true), c = snap(12, "P", 0, 1, false), d = snap(60, "P", 0, 1, true);
        a.locked = false; b.locked = true; c.locked = true; d.locked = false;
        r = play(new SceneLogic(), a, b, c, d);
        check(r.equals("lock@10 unlock@60"), "读得到车门锁时只看车门锁：" + r);

        SceneLogic l = new SceneLogic();
        l.explicitLock = true;
        r = play(l, snap(0, "P", 0, 1, true), snap(10, "P", 0, 1, false), snap(60, "P", 0, 1, true));
        check(r.isEmpty() && "lock".equals(l.lock(true, 70000)) && l.lock(true, 71000) == null && "unlock".equals(l.lock(false, 80000)),
                "有专门的锁车信号后，屏幕亮灭不再起作用；短时间内重复的不响两次");

        l = new SceneLogic();
        play(l, snap(0, "D", 0, 4, true), snap(5, "R", 0, 4, true));
        boolean in = l.holds("reverse");
        l.step(snap(9, "", 0, 4, true));
        boolean still = l.holds("reverse");
        l.step(snap(12, "D", 0, 4, true));
        check(in && still && !l.holds("reverse"), "倒车音在 R 挡期间一直有效，偶尔读空不断，退出就停");

        a = snap(0, "P", 0, 4, true); b = snap(5, "P", 0, 4, true); c = snap(8, "D", 50, 4, true); d = snap(9, "D", 50, 4, true);
        a.door = false; b.door = true; c.door = false; d.door = true;
        r = play(new SceneLogic(), a, b, c, d);
        check(r.startsWith("door@5") && !r.contains("door@9"), "停着开门才提醒：" + r);
    }

    // ---------------------------------------------------------------- 锁车信号

    static void signal() {
        System.out.println("== 锁车信号识别");
        List<SignalMatch.Ev> e = new ArrayList<>();
        Random r = new Random(5);
        e.add(new SignalMatch.Ev(0, "prop:11400409:0", "4"));
        e.add(new SignalMatch.Ev(0, "prop:21400abc:0", "0"));
        e.add(new SignalMatch.Ev(0, "screen", "1"));
        for (int i = 1; i < 60; i++) e.add(new SignalMatch.Ev(i * 700, "prop:11600207:0", String.valueOf(r.nextInt(9))));
        e.add(new SignalMatch.Ev(9000, "prop:21400abc:0", "1"));      // 真正的锁车
        e.add(new SignalMatch.Ev(12000, "prop:11400409:0", "1"));     // 熄火，之后没变回来
        e.add(new SignalMatch.Ev(13500, "screen", "0"));
        e.add(new SignalMatch.Ev(19400, "prop:21400abc:0", "0"));     // 解锁
        e.add(new SignalMatch.Ev(20100, "screen", "1"));
        List<SignalMatch.Hit> h = SignalMatch.rank(e);
        check(!h.isEmpty() && h.get(0).key.equals("prop:21400abc:0") && h.get(0).lock.equals("1") && h.get(0).unlock.equals("0"),
                "从一堆读数里认出锁车信号，锁 = " + (h.isEmpty() ? "?" : h.get(0).lock));
        boolean speed = false;
        for (SignalMatch.Hit x : h) speed |= x.key.contains("11600207");
        check(!speed, "一直在变的车速不会被当成锁车信号");
        e.clear();
        /* 格式照 QNX 文档：时间 来源.进程号 缓冲区（最旧的一条带星号） 编号 内容 */
        String[] lines = {"Jan 01 00:00:01.100 vhal_srv2.4104 events* 0 BCM door lock status 1 seq 17", "Jan 01 00:00:11.600     vhal_srv2.9200    events   0   BCM door lock status 0 seq 18"};
        String[] a = SignalMatch.splitLog(lines[0]), b = SignalMatch.splitLog(lines[1]);
        check(a[0].equals(b[0]) && !a[1].equals(b[1]), "日志行：样子相同、数字不同能分开，进程号和星号不算（" + a[0] + " → " + a[1] + "）");
        check("vhal_srv2".equals(SignalMatch.logSource("log:" + a[0] + "@1")), "能只听这一个来源的日志：" + SignalMatch.logSource("log:" + a[0] + "@1"));
        check("a1,b.2".equals(SignalMatch.logSource("log:a1 x locked||b.2 y unlocked")) && "bcm".equals(SignalMatch.logSource("log:bcm x locked||bcm y unlocked")), "一对日志来自两个程序时两个都听");
        check("".equals(SignalMatch.logSource("log:$(reboot) x lock@0")) && "".equals(SignalMatch.logSource("log:a;b x lock@0")) && "".equals(SignalMatch.logSource("log:- x lock@0")), "来源名不规矩就不拼进命令");
        String[] odd = SignalMatch.splitLog("2026-12-26 10:11:12.345 door lock 1");
        check("- door lock #".equals(odd[0]) && "1".equals(odd[1]), "不认识的日志格式也能拆：" + odd[0] + " → " + odd[1]);
        check(SignalMatch.about(lines[0]) && SignalMatch.about("x PEPS_UNLOCK") && SignalMatch.about("RKE cmd") && !SignalMatch.about("io-blk block 3 clock 5") && !SignalMatch.about("worker 3 ready"), "只留和车门、锁车有关的日志");
        System.out.println("     显示成：" + SignalMatch.logText("log:" + a[0] + "@1") + " | " + SignalMatch.logText("log:central x # all doors locked||central x # doors unlocked by remote"));
        check(SignalMatch.rank(new ArrayList<SignalMatch.Ev>()).isEmpty(), "什么都没录到时不硬凑答案");

        /* 日志里带流水号：每行都不一样，要认出其中 0/1 的那个数，而不是流水号 */
        String[] log = {"3000|BCM heartbeat door ok seq 4", "8000|BCM door lock status 1 seq 17", "13000|BCM heartbeat door ok seq 5", "18600|BCM door lock status 0 seq 18", "23000|BCM heartbeat door ok seq 6"};
        for (String l : log) {
            String[] kv = SignalMatch.splitLog("Jan 01 00:00:01.100 bcm.4104 slog 0 " + l.substring(l.indexOf('|') + 1));
            e.add(new SignalMatch.Ev(Long.parseLong(l.substring(0, l.indexOf('|'))), "log:" + kv[0], kv[1]));
        }
        h = SignalMatch.rank(e);
        String next = h.isEmpty() ? "" : SignalMatch.logValue(h.get(0).key, SignalMatch.splitLog("Jan 02 09:10:01.250 bcm.7 slog* 0 BCM door lock status 1 seq 9031"));
        check(!h.isEmpty() && h.get(0).lock.equals(next), "日志带流水号也能认，第二天再锁车还对得上（" + (h.isEmpty() ? "没认出" : h.get(0).key + " = " + h.get(0).lock) + "）");
        check(SignalMatch.logValue(h.get(0).key, SignalMatch.splitLog("Jan 02 09:10:01.250 bcm.7 slog* 0 BCM heartbeat door ok seq 7")) == null, "别的日志行不会误触发");
        e.clear();
        String[] two = {"2500|avas: idle", "7000|central locking: all doors locked", "7100|chime: play shut", "16500|central locking: doors unlocked by remote"};
        for (String l : two) {
            String[] kv = SignalMatch.splitLog("Jan 01 00:00:01.100 bcm.4104 slog 0 " + l.substring(l.indexOf('|') + 1));
            e.add(new SignalMatch.Ev(Long.parseLong(l.substring(0, l.indexOf('|'))), "log:" + kv[0], kv[1]));
        }
        h = SignalMatch.rank(e);
        String x = h.isEmpty() ? "" : SignalMatch.logValue(h.get(0).key, SignalMatch.splitLog("Jan 05 10:00:00.000 bcm.88 slog 0 central locking: all doors locked"));
        String y = h.isEmpty() ? "" : SignalMatch.logValue(h.get(0).key, SignalMatch.splitLog("Jan 05 10:00:09.000 bcm.88 slog 0 central locking: doors unlocked by remote"));
        check(!h.isEmpty() && h.get(0).lock.equals(x) && h.get(0).unlock.equals(y), "锁车、解锁各打一句不同的日志时，能配成一对");
        /* 每秒重复打印的状态：只在锁车、解锁时变 */
        e.clear();
        for (int i = 1; i < 30; i++) {
            String[] kv = SignalMatch.splitLog("Jan 01 00:00:01.100 bcm.4104 slog 0 door state lock=" + (i >= 8 && i < 19 ? 1 : 0) + " cnt=" + (100 + i));
            e.add(new SignalMatch.Ev(i * 1000, "log:" + kv[0], kv[1]));
        }
        h = SignalMatch.rank(e);
        check(!h.isEmpty() && h.get(0).lock.equals("1") && h.get(0).seen == 29, "每秒重复的状态日志也能认，并且知道它是重复打印的（" + (h.isEmpty() ? 0 : h.get(0).seen) + " 次）");
    }

    // ---------------------------------------------------------------- 叠歌时的人声

    static void dsp() {
        System.out.println("== 叠到歌上的人声");
        int n = 8000 * 6, piece = 3840;
        double[] quiet = new double[2], edge = new double[2];
        for (int mode = 0; mode < 2; mode++) {
            StreamDsp d = new StreamDsp(8000);
            d.setContinuous(mode == 1);
            short[] in = new short[n];
            Random r = new Random(2);
            for (int i = 0; i < n; i++) in[i] = clip((i % 16000 < 11000 ? 6000 : 500) * Math.sin(2 * Math.PI * 300 * i / 8000.0) + r.nextGaussian() * 40);
            byte[] raw = bytes(in);
            short[] out = new short[n];
            for (int off = 0; off + piece * 2 <= raw.length; off += piece * 2) {
                short[] o = shorts(d.process(Arrays.copyOfRange(raw, off, off + piece * 2)));
                System.arraycopy(o, 0, out, off / 2, o.length);
            }
            /* 接缝处的响度比片中间低多少：分片播放要渐隐防爆音，连着播就不能有 */
            double seam = 0, mid = 0;
            for (int k = 2; k * piece + 200 < n; k++) {
                if (k * piece % 16000 > 9000 || k * piece % 16000 < 1000) continue;
                seam += rms(out, k * piece - 12, k * piece + 12);
                mid += rms(out, k * piece + 400, k * piece + 1000);
            }
            edge[mode] = seam / mid;
            quiet[mode] = rms(out, 8000 * 2 - 2400, 8000 * 2 - 400) / rms(out, 8000, 8000 + 4000);
        }
        check(edge[1] > 0.85, String.format("片与片之间没有凹下去（接缝响度是中间的 %.0f%%，分片方式是 %.0f%%）", edge[1] * 100, edge[0] * 100));
        check(quiet[1] > 0.012, String.format("轻声的尾音不会被整个切掉（留下 %.1f%%）", quiet[1] * 100));
    }
}
