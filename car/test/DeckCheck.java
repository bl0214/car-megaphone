package com.car.talk;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.Locale;
import java.util.Random;

/** 唱歌：升降调、消人声、歌词、点歌、拼音首字母 */
public class DeckCheck {
    static final int HZ = 44100;
    static void check(boolean ok, String what) { PureCheck.check(ok, what); }
    static double db(double v) { return 20 * Math.log10(Math.max(1e-9, v)); }

    public static void main(String[] a) throws Exception {
        shift();
        cut();
        pipe();
        ring();
        words();
        files();
        letters();
        System.out.println(PureCheck.fails == 0 ? "全部通过" : PureCheck.fails + " 项失败");
        System.exit(PureCheck.fails == 0 ? 0 : 1);
    }

    static double rms(float[] x, int c, int a, int b) { double s = 0; for (int i = a; i < b; i++) s += x[i * 2 + c] * x[i * 2 + c]; return Math.sqrt(s / Math.max(1, b - a)); }
    /** 这个频率有多强 */
    static double tone(float[] x, int c, int a, int b, double hz) {
        double re = 0, im = 0;
        for (int i = a; i < b; i++) { double w = 0.5 - 0.5 * Math.cos(2 * Math.PI * (i - a) / (b - a)); re += x[i * 2 + c] * w * Math.cos(2 * Math.PI * hz * i / HZ); im += x[i * 2 + c] * w * Math.sin(2 * Math.PI * hz * i / HZ); }
        return Math.sqrt(re * re + im * im) * 4 / (b - a);
    }
    /** 分成半秒一段来量：音高差一丁点听不出来，时间一长相位就对不上了 */
    static double tones(float[] x, int c, int a, int b, double hz) { double s = 0; int n = 0; for (int i = a; i + HZ / 2 <= b; i += HZ / 2, n++) s += tone(x, c, i, i + HZ / 2, hz); return s / n; }
    static double jump(float[] x, int a, int b) { double m = 0; for (int i = a + 1; i < b; i++) m = Math.max(m, Math.abs(x[i * 2] - x[i * 2 - 2])); return m; }

    interface Step { void go(float[] x, int n); }
    /** 一段一段送进去，把出来的接起来 */
    static float[] through(float[] x, int part, KeyShift k, NoVoice v) {
        float[] out = new float[x.length + (1 << 16)];
        int n = 0;
        for (int i = 0; i * 2 < x.length; i += part) {
            int m = Math.min(part, x.length / 2 - i);
            float[] p = Arrays.copyOfRange(x, i * 2, (i + m) * 2);
            if (k != null) k.feed(p, m); else v.feed(p, m);
            int f = k != null ? k.frames : v.frames;
            System.arraycopy(k != null ? k.out : v.out, 0, out, n * 2, f * 2);
            n += f;
        }
        if (k != null) k.flush(); else v.flush();
        int f = Math.min(k != null ? k.frames : v.frames, out.length / 2 - n);
        System.arraycopy(k != null ? k.out : v.out, 0, out, n * 2, f * 2);
        return Arrays.copyOf(out, (n + f) * 2);
    }

    static void shift() {
        System.out.println("--- 升降调");
        int sec = 6;
        float[] x = new float[sec * HZ * 2];
        for (int i = 0; i < sec * HZ; i++) {
            double t = i / (double) HZ;
            x[i * 2] = (float) (0.3 * Math.sin(2 * Math.PI * 440 * t) + 0.1 * Math.sin(2 * Math.PI * 1320 * t));
            x[i * 2 + 1] = (float) (0.2 * Math.sin(2 * Math.PI * 440 * t));
        }
        for (int half : new int[]{1, 3, 6, -1, -4, -6}) {
            KeyShift k = new KeyShift(HZ);
            k.key(half);
            k.reset();
            float[] y = through(x, 1024, k, null);
            double to = 440 * Math.pow(2, half / 12.0), at = tones(y, 0, HZ, 5 * HZ, to), was = tones(y, 0, HZ, 5 * HZ, 440), r = tones(y, 1, HZ, 5 * HZ, to);
            check(Math.abs(db(at / 0.3)) < 1.5 && was < at * 0.03 && Math.abs(db(r / 0.2)) < 1.5 && jump(y, HZ, 5 * HZ) < 0.07 && Math.abs(y.length / 2 - sec * HZ) < HZ / 5,
                    String.format(Locale.US, "%+d：440 变成 %.0f 赫兹，响度差 %.1f dB，原来的音剩 %.0f dB，长度差 %d 毫秒", half, to, db(at / 0.3), db(was / 0.3), (y.length / 2 - sec * HZ) * 1000 / HZ));
        }
        KeyShift k = new KeyShift(HZ);
        float[] same = through(x, 777, k, null);
        boolean eq = true;
        for (int i = 0; i < x.length - 20; i++) eq &= same[i] == x[i];
        check(eq, "不升不降，出来的一模一样");
        /* 位置对不对得上：每半秒一下短响，升降以后还在原来的时间 */
        float[] tick = new float[8 * HZ * 2];
        for (int b = 1; b < 16; b++) for (int i = 0; i < HZ / 50; i++) tick[(b * HZ / 2 + i) * 2] = tick[(b * HZ / 2 + i) * 2 + 1] = (float) (0.6 * Math.sin(2 * Math.PI * 900 * i / HZ) * Math.exp(-i / 200.0));
        for (int half : new int[]{4, -5}) {
            KeyShift s = new KeyShift(HZ);
            s.key(half);
            s.reset();
            float[] y = through(tick, 1000, s, null);
            double worst = 0;
            for (int b = 1; b < 15; b++) {
                int c = b * HZ / 2, top = c;
                for (int i = c - HZ / 10; i < c + HZ / 10; i++) if (Math.abs(y[i * 2]) > Math.abs(y[top * 2])) top = i;
                worst = Math.max(worst, Math.abs(top - c) * 1000.0 / HZ);
            }
            check(worst < 25, String.format(Locale.US, "%+d：时间没乱，最多差 %.0f 毫秒", half, worst));
        }
        /* 放着的时候改 */
        KeyShift s = new KeyShift(HZ);
        int[] keys = {0, 2, -3, 6, 0, -6, 0};
        float[] all = new float[x.length + HZ * 2];
        int n = 0, i = 0;
        for (int m = 0; m < keys.length; m++) {
            s.key(keys[m]);
            for (int e = Math.min(sec * HZ, (m + 1) * sec * HZ / keys.length); i < e; i += 512) {
                int c = Math.min(512, sec * HZ - i);
                s.feed(Arrays.copyOfRange(x, i * 2, (i + c) * 2), c);
                System.arraycopy(s.out, 0, all, n * 2, s.frames * 2);
                n += s.frames;
            }
        }
        check(jump(all, 0, n) < 0.09 && Math.abs(n - sec * HZ) < HZ / 5, String.format(Locale.US, "放着的时候改来改去，没有「啪」声：最大跳变 %.3f", jump(all, 0, n)));
        long t0 = System.nanoTime();
        k = new KeyShift(HZ);
        k.key(5);
        through(x, 1024, k, null);
        System.out.printf(Locale.US, "    （6 秒的歌算了 %.0f 毫秒）%n", (System.nanoTime() - t0) / 1e6);
    }

    /** 一首不会重复的歌，左右不一样 */
    static float[] tune(int n) {
        float[] x = new float[n * 2];
        Random r = new Random(9);
        double a = 0, b = 0, f = 300, g = 420;
        for (int i = 0; i < n; i++) {
            if (i % 9000 == 0) { f = 200 + r.nextInt(500); g = 300 + r.nextInt(700); }
            a += 2 * Math.PI * f / HZ;
            b += 2 * Math.PI * g / HZ;
            x[i * 2] = (float) (0.3 * Math.sin(a) + 0.1 * Math.sin(3 * b) + 0.02 * r.nextGaussian());
            x[i * 2 + 1] = (float) (0.3 * Math.sin(a) + 0.2 * Math.sin(b));
        }
        return x;
    }
    /** 从第 want 帧起放，一直放到完。@return 出来的，第一帧就是第 want 帧 */
    static float[] play(float[] x, int want, int mode, int half) {
        int n = x.length / 2, in = Math.max(0, want - SongPipe.EARLY), at = 0;
        float[] all = new float[x.length + (1 << 16)];
        SongPipe p = new SongPipe(HZ);
        p.tone(mode, half);
        p.start(in, want);
        long next = want;
        for (int i = in; i <= n; i += 1152) {
            int c = Math.min(1152, n - i);
            if (i < n) p.feed(Arrays.copyOfRange(x, i * 2, (i + c) * 2), c);
            if (p.frames > 0) { if (p.first != next) return null; next += p.frames; }
            System.arraycopy(p.out, 0, all, at * 2, p.frames * 2);
            at += p.frames;
            if (i + c >= n) break;
        }
        p.flush();
        if (p.frames > 0 && p.first != next) return null;
        System.arraycopy(p.out, 0, all, at * 2, Math.min(p.frames, all.length / 2 - at) * 2);
        return Arrays.copyOf(all, (at + p.frames) * 2);
    }

    static void pipe() {
        System.out.println("--- 去原唱、升降调接在一起");
        int n = 6 * HZ;
        float[] x = tune(n), y = play(x, 0, NoVoice.ALL, 0);
        boolean eq = y != null && y.length >= x.length;
        for (int i = 0; eq && i < x.length; i++) eq = y[i] == x[i];
        check(eq, "什么都不动：第几帧进来，还是第几帧出去，一个采样不差");
        for (int want : new int[]{1, 5000, 100001}) {
            y = play(x, want, NoVoice.ALL, 0);
            eq = y != null && y.length >= x.length - want * 2;
            for (int i = 0; eq && i < x.length - want * 2; i++) eq = y[i] == x[i + want * 2];
            check(eq, "从第 " + want + " 帧接着放，位置正好");
        }
        /* 换了位置再开始，和从头一直放到这里的，听着是同一首 */
        for (int[] c : new int[][]{{NoVoice.CUT, 0}, {NoVoice.LEFT, 0}, {NoVoice.CUT, 3}}) {
            int want = 3 * HZ + 77;
            float[] whole = play(x, 0, c[0], c[1]);
            y = play(x, want, c[0], c[1]);
            double d = 0, e = 0;
            for (int i = 0; i < HZ * 4; i++) { double v = y[i] - whole[i + want * 2]; d += v * v; e += y[i] * y[i]; }
            double far = db(Math.sqrt(d / e));
            check(c[1] != 0 ? e > 1 : far < (c[0] == NoVoice.CUT ? -35 : -60), c[1] != 0 ? "消人声加升调，换了位置照样有声音" : (c[0] == NoVoice.CUT ? "消人声" : "只听左边") + "：中途开始和从头放的一样（差 " + Math.round(Math.max(-200, far)) + " dB）");
        }
    }

    static byte[] steps(int from, int n) {
        byte[] b = new byte[n * 2];
        for (int i = 0; i < n; i++) { int v = (from + i) * 7 % 20000; b[i * 2] = (byte) v; b[i * 2 + 1] = (byte) (v >> 8); }
        return b;
    }
    static int at(byte[] b, int i) { return (short) (b[i * 2] & 255 | b[i * 2 + 1] << 8); }

    static void ring() throws Exception {
        System.out.println("--- 车外那一份");
        SongRing r = new SongRing(60000, 0);
        boolean ok = r.bytes() == 60000 * 16 && r.ready() == 0;
        int wrote = 0;
        for (int i = 0; i < 200; i++) { int n = 700 + i * 13; r.put(steps(wrote, n), 0); wrote += n; }
        byte[] b = new byte[3200];
        r.read((wrote - 1600) * 2, b, 0, 3200);
        for (int i = 0; i < 1600; i++) ok &= at(b, i) == (wrote - 1600 + i) * 7 % 20000;
        check(ok && r.ready() == wrote * 2, "转着圈写，读出来还是对的");
        Arrays.fill(b, (byte) 0);
        r.read(0, b, 0, 3200);
        for (byte v : b) ok &= v == 0;
        check(ok, "早就过去的，不会读到别的地方去");
        /* 从还没播到的地方重来：新的没到之前先用旧的；接上去的地方慢慢换过去 */
        int from = wrote - 40000;
        r.redo(from * 2);
        ok = r.ready() == from * 2;
        r.read(from * 2, b, 0, 3200);
        for (int i = 0; i < 1600; i++) ok &= at(b, i) == (from + i) * 7 % 20000;
        check(ok, "从中间重来，新的没到之前还是旧的");
        byte[] fresh = new byte[4000];
        for (int i = 0; i < 2000; i++) { fresh[i * 2] = (byte) -5000; fresh[i * 2 + 1] = (byte) (-5000 >> 8); }
        r.put(fresh, 0);
        r.read(from * 2, b, 0, 3200);
        int most = 0, lap = 240;
        for (int i = 0; i < lap; i++) { int old = (from + i) * 7 % 20000, want = old + (-5000 - old) * i / lap; most = Math.max(most, Math.abs(at(b, i) - want)); }
        for (int i = lap; i < 1600; i++) ok &= at(b, i) == -5000;
        check(ok && most < 60 && r.ready() == from * 2 + 4000, "新的一到，30 毫秒里换过去，没有响声");
        r.end();
        check(r.bytes() == r.ready() && r.bytes() == from * 2 + 4000, "放完了就到这里为止");
    }

    static void letters() {
        System.out.println("--- 拼音首字母");
        String bad = "";
        for (String s : "青花瓷 QHC,晴天 QT,一路向北 YLXB,安静 AJ,民族风 MZF,我和我的祖国 WHWDZG,Beyond 海阔天空 BEYONDHKTK,七里香（Live） QLXLIVE,2002年的第一场雪 2002NDDYCX,… ".split(",")) {
            int i = s.lastIndexOf(' ');
            if (!Initials.of(s.substring(0, i)).equals(s.substring(i + 1))) bad += s + "=" + Initials.of(s.substring(0, i)) + " ";
        }
        check(bad.isEmpty(), "中文取首字母，英文和数字照写，标点不算 " + bad);
    }

    static void files() {
        System.out.println("--- 哪些算歌");
        String bad = "";
        for (String s : "晴天.mp3 晴天.MP4 a.mkv b.avi c.ts d.mpg e.vob f.WMV g.flac".split(" ")) if (!Formats.tune(s)) bad += s + " ";
        for (String s : "a.txt b.lrc c.ncm d.jpg e.rmvb f.dat".split(" ")) if (Formats.tune(s)) bad += s + " ";
        check(bad.isEmpty() && Formats.film("a.MKV") && !Formats.film("a.mp3"), "MV 也列出来，别的文件不列 " + bad);
        for (String s : ("/storage/A1/DCIM/Camera/VID_20260501_120000.mp4 /storage/A1/Normal/20260501120000_001.ts /storage/A1/CARDV/Movie/a.mov /storage/A1/2026_0501_120000_F.MP4 /storage/A1/NO20260501-120000-000123F.mp4 "
                + "/storage/A1/行车记录/前.mp4 /storage/A1/Event/x.avi").split(" ")) if (!Formats.dashcam(s)) bad += s + " ";
        for (String s : ("/storage/A1/MV/周杰伦-晴天.mp4 /storage/A1/10年.mp4 /storage/A1/99.mp4 /storage/A1/1874.mkv /storage/A1/song/A-Lin 有一种悲伤.mpg /storage/A1/K歌/2002年的第一场雪.mp4 /storage/A1/Normal/歌.mp3 /storage/A1/911119.mp3").split(" /")) if (Formats.dashcam(s)) bad += s + " ";
        check(bad.isEmpty(), "行车记录仪、相机录的不算歌，歌名是数字的不误伤 " + bad);
        check(Formats.movie("a.mkv", 5400000, 1) && !Formats.movie("a.mkv", 300000, 900L << 20) && Formats.movie("a.mkv", 0, 900L << 20) && !Formats.movie("a.mp3", 5400000, 1), "太长的视频是电影，不算歌");
        check(Formats.bad("a.avi").equals("车机解不开 AVI 格式，请转成 MP4") && Formats.bad("a.ape").equals("车机解不开 APE 格式，请转成 MP3"), "放不了的，说清楚转成什么");
    }

    static byte[] join(Object... all) throws Exception {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        for (Object x : all) o.write(x instanceof byte[] ? (byte[]) x : x instanceof Integer ? new byte[]{(byte) ((Integer) x >> 24), (byte) ((Integer) x >> 16), (byte) ((Integer) x >> 8), (byte) (int) (Integer) x} : ((String) x).getBytes(StandardCharsets.ISO_8859_1));
        return o.toByteArray();
    }
    static byte[] box(String name, byte[] in) throws Exception { return join(8 + in.length, name, in); }
    static byte[] small(int n) { return new byte[]{(byte) n, (byte) (n >> 8), (byte) (n >> 16), (byte) (n >> 24)}; }
    static byte[] seven(int n) { return new byte[]{(byte) (n >> 21 & 127), (byte) (n >> 14 & 127), (byte) (n >> 7 & 127), (byte) (n & 127)}; }

    static void words() throws Exception {
        System.out.println("--- 歌词");
        Lyrics l = Lyrics.parse("[ti:试一试]\n[ar:某人]\n[offset:+200]\n[00:12.50]第一行\n[00:20.5][01:02:300]重复的一行\n[00:15.00]<00:15.00>逐<00:15.40>字\n[00:12.50]first line\n[00:30]\n");
        check(l != null && l.timed && l.at.toString().equals("[12300, 14800, 20300, 29800, 62100]") && l.text.get(0).equals("第一行\nfirst line") && l.text.get(1).equals("逐字") && l.text.get(3).length() == 0, "带时间的：排好先后，提前量算上，翻译跟原文放一起：" + (l == null ? null : l.at));
        l = Lyrics.parse("\n第一行\n\n第二行");
        check(l != null && !l.timed && l.text.size() == 3 && l.at.get(0) == -1, "没有时间的，整篇给人看");
        check(Lyrics.parse("") == null && Lyrics.parse(null) == null && Lyrics.parse("[ti:只有名字]\n[00:01.00]\n[00:02.00]\n") == null, "空的、只有名字的，当没有");
        String s = "[00:01.00]你好，世界\n[00:02.00]再见";
        boolean ok = true;
        for (byte[] b : new byte[][]{s.getBytes("UTF-8"), s.getBytes("GB18030"), join(new byte[]{(byte) 0xEF, (byte) 0xBB, (byte) 0xBF}, s.getBytes("UTF-8")), join(new byte[]{(byte) 0xFF, (byte) 0xFE}, s.getBytes("UTF-16LE")), s.getBytes("UTF-16")}) ok &= Lyrics.decode(b).equals(s);
        check(ok, "UTF-8、国标、UTF-16 都认得");
        File dir = Files.createTempDirectory("lrc").toFile(), song = new File(dir, "某人 - 歌.mp3");
        byte[] lang = "XXXchi".getBytes("ISO-8859-1");
        for (int ver = 3; ver <= 4; ver++) {
            byte[] body = join(new byte[]{1}, Arrays.copyOf(lang, 3), new byte[]{(byte) 0xFF, (byte) 0xFE, 0, 0, (byte) 0xFF, (byte) 0xFE}, s.getBytes("UTF-16LE")), pic = new byte[300];
            byte[] f = join("TIT2", ver == 4 ? seven(5) : join(5), new byte[]{0, 0, 3}, "abcd", "APIC", ver == 4 ? seven(300) : join(300), new byte[2], pic, "USLT", ver == 4 ? seven(body.length) : join(body.length), new byte[2], body, new byte[64]);
            Files.write(song.toPath(), join("ID3", new byte[]{(byte) ver, 0, 0}, seven(f.length), f, new byte[500]));
            l = Lyrics.of(song);
            check(l != null && l.timed && l.text.get(0).equals("你好，世界"), "MP3 里带的（ID3 2." + ver + "）");
        }
        byte[] tag = ("LYRICS=" + s).getBytes("UTF-8"), other = "TITLE=x".getBytes("UTF-8"), vc = join(small(3), "abc", small(2), small(other.length), other, small(tag.length), tag);
        Files.write(song.toPath(), join("fLaC", new byte[]{0, 0, 0, 34}, new byte[34], new byte[]{(byte) 0x84, 0, (byte) (vc.length >> 8), (byte) vc.length}, vc, new byte[100]));
        l = Lyrics.of(song);
        check(l != null && l.timed && l.text.size() == 2, "FLAC 里带的");
        byte[] ilst = box("ilst", join(box("\u00a9nam", box("data", join(1, 0, "x"))), box("\u00a9lyr", box("data", join(1, 0, s.getBytes("UTF-8"))))));
        Files.write(song.toPath(), join(box("ftyp", join("M4A ", 0)), box("mdat", new byte[1000]), box("moov", join(box("mvhd", new byte[100]), box("udta", box("meta", join(0, box("hdlr", new byte[25]), ilst)))))));
        l = Lyrics.of(song);
        check(l != null && l.timed && l.text.get(1).equals("再见"), "M4A、MP4 里带的");
        Files.write(new File(dir, "某人 - 歌.LRC").toPath(), "[00:01]旁边的\n[00:03]文件".getBytes(Charset.forName("GB18030")));
        l = Lyrics.of(song);
        check(l != null && l.text.get(0).equals("旁边的"), "旁边有同名的 .lrc，先用它");
        new File(dir, "某人 - 歌.LRC").delete();
        /* 坏文件：每个地方截断、改一个字节，都不能卡住或者崩掉 */
        byte[] good = Files.readAllBytes(song.toPath());
        Random r = new Random(4);
        long t0 = System.nanoTime();
        for (int i = 0; i < 400; i++) {
            byte[] bad = i < 200 ? Arrays.copyOf(good, r.nextInt(good.length)) : good.clone();
            if (i >= 200) for (int k = 0; k < 3; k++) bad[r.nextInt(bad.length)] = (byte) r.nextInt();
            Files.write(song.toPath(), bad);
            Lyrics.of(song);
        }
        check(System.nanoTime() - t0 < 20e9, "截断的、改坏的文件，不卡也不崩");
        song.delete();
        dir.delete();
    }

    static void cut() {
        System.out.println("--- 消人声");
        int sec = 8, n = sec * HZ;
        Random r = new Random(5);
        /* 人声在正中间，带泛音；伴奏在两边，左右不一样；低音在正中间 */
        float[] voice = new float[n], x = new float[n * 2], only = new float[n * 2];
        double p = 0;
        for (int i = 0; i < n; i++) {
            double t = i / (double) HZ, v = 0;
            p += 2 * Math.PI * 330 * (1 + 0.01 * Math.sin(2 * Math.PI * 5 * t)) / HZ;
            for (int h = 1; h <= 10; h++) v += Math.sin(p * h) / h;
            voice[i] = (float) (v * 0.15);
            double bass = 0.15 * Math.sin(2 * Math.PI * 80 * t);
            only[i * 2] = (float) (0.12 * Math.sin(2 * Math.PI * 523 * t) + bass);
            only[i * 2 + 1] = (float) (0.12 * Math.sin(2 * Math.PI * 784 * t) + bass);
            x[i * 2] = only[i * 2] + voice[i];
            x[i * 2 + 1] = only[i * 2 + 1] + voice[i];
        }
        NoVoice v = new NoVoice(HZ);
        float[] same = through(x, 1000, null, v);
        boolean eq = true;
        for (int i = 0; i < n * 2; i++) eq &= same[i + NoVoice.LATE * 2] == x[i];
        check(eq && !v.mono(), "原唱：一模一样，只晚一点点");
        v = new NoVoice(HZ);
        v.mode(NoVoice.CUT);
        v.reset();
        float[] y = through(x, 1000, null, v);
        int a = 2 * HZ, b = 6 * HZ;
        double was = tone(x, 0, a, b, 660), sum = 0, before = 0;
        /* 跟「只有伴奏」比，剩下的就是没消干净的 */
        for (int i = a; i < b; i++) { double d = y[(i + NoVoice.LATE) * 2] / 1.25 - only[i * 2]; sum += d * d; before += voice[i] * voice[i]; }
        double left = db(Math.sqrt(sum / before)), g = db(tone(y, 0, a, b, 523) / 1.25 / 0.12), c = db(tone(y, 1, a, b, 784) / 1.25 / 0.12), low = db(tone(y, 0, a, b, 80) / 1.25 / 0.15);
        check(left < -9 && g > -3 && c > -3 && Math.abs(low) < 1, String.format(Locale.US, "消人声：人声小了 %.0f dB，左边的乐器 %.1f dB，右边的 %.1f dB，低音 %.1f dB", -left, g, c, low));
        for (int m = NoVoice.LEFT; m <= NoVoice.RIGHT; m++) {
            v = new NoVoice(HZ);
            v.mode(m);
            v.reset();
            y = through(x, 1000, null, v);
            eq = true;
            for (int i = 0; i < n; i++) for (int k = 0; k < 2; k++) eq &= y[(i + NoVoice.LATE) * 2 + k] == x[i * 2 + m - 1];
            check(eq, m == NoVoice.LEFT ? "只听左声道：两个喇叭都放左边的" : "只听右声道：两个喇叭都放右边的");
        }
        float[] mono = new float[n * 2];
        for (int i = 0; i < n; i++) mono[i * 2] = mono[i * 2 + 1] = voice[i] + (float) (r.nextGaussian() * 0.01);
        v = new NoVoice(HZ);
        v.mode(NoVoice.CUT);
        v.reset();
        through(mono, 1000, null, v);
        check(v.mono(), "单声道的歌认得出来，好告诉人消不了");
        /* 放着的时候换来换去 */
        v = new NoVoice(HZ);
        v.reset();
        float[] all = new float[x.length + 65536];
        int k = 0;
        for (int i = 0; i < n; i += 1024) {
            v.mode(new int[]{0, 3, 0, 1, 2, 3, 1, 0}[i / HZ]);
            int m = Math.min(1024, n - i);
            v.feed(Arrays.copyOfRange(x, i * 2, (i + m) * 2), m);
            System.arraycopy(v.out, 0, all, k * 2, v.frames * 2);
            k += v.frames;
        }
        check(jump(all, 0, k) < jump(x, 0, n) * 1.6, String.format(Locale.US, "放着的时候换来换去，没有「啪」声：最大跳变 %.3f，原来就有 %.3f", jump(all, 0, k), jump(x, 0, n)));
        long t0 = System.nanoTime();
        v = new NoVoice(HZ);
        v.mode(NoVoice.CUT);
        v.reset();
        through(x, 1024, null, v);
        System.out.printf(Locale.US, "    （8 秒的歌算了 %.0f 毫秒）%n", (System.nanoTime() - t0) / 1e6);
    }
}
