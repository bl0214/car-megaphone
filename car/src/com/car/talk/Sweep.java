package com.car.talk;

import com.car.talk.link.Log;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 软件要走了，把留在车外的东西收走（见 Rescue）。只认自己的：
 * 命令行里写着我们文件名的播放进程、我们那几个来源的听日志进程、我们放进共用目录的文件。车上别的一样不碰。
 */
final class Sweep {
    private static final String TAG = "Sweep";
    /** 我们放进车外共用目录的文件 */
    private static final String FILES = "ct_* ctsong_*.wav live_*.wav live.hex ctselftest ctsilent.wav ctflow.wav";

    private static final String NAMES = "ct_|ctsong_|live_|ctselftest|ctsilent|ctflow";

    private Sweep() { }

    /** 我们的播放进程全结束掉，车外马上安静。@return 结束了几个 */
    static int quiet(QnxClient q) throws IOException {
        int n = 0;
        for (int i = 0; i < 4; i++) {
            List<Integer> l = ours(q.run("pidin -p wave arg 2>/dev/null | grep -E '/(" + NAMES + ")'", 3000));
            if (l.isEmpty()) break;
            StringBuilder b = new StringBuilder(i < 2 ? "kill" : "kill -9");
            for (int p : l.subList(0, Math.min(l.size(), 20))) b.append(' ').append(p);
            q.run(b + " 2>/dev/null", 2000);
            n += l.size();
            try { Thread.sleep(150); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        }
        return n;
    }

    /** 车外只留下原来就有的东西。@param from 我们听日志时先写的那几个程序，见 {@link CarState#hears} */
    static void all(QnxClient q, String from) throws IOException {
        int n = quiet(q);
        List<Integer> l = readers(from.length() == 0 ? "" : q.run("pidin -p slog2info arg 2>/dev/null | grep ' -W'", 3000), from);
        for (int p : l) q.run(QnxClient.buildKill(p), 2000);
        q.run("cd " + ChannelConfig.shareDir() + " && rm -f " + FILES + "; cd /", 6000);
        Log.i(TAG, "车外收拾好了" + (n > 0 ? "，停掉了 " + n + " 个正在放的" : "") + (l.isEmpty() ? "" : "，停掉了 " + l.size() + " 个听日志的"));
    }

    /** 命令行里放的是我们自己文件的那几个。别的 wave 可能是原厂在放提示音 */
    static List<Integer> ours(String out) {
        return pids("(?m)^\\s*(\\d+)\\s+\\S*wave\\s.*" + Pattern.quote(ChannelConfig.shareDir()) + "(" + NAMES + ")", out);
    }

    /** 没来得及好好断开，留在车外听日志的 */
    static List<Integer> readers(String out, String from) {
        return pids("(?m)^\\s*(\\d+)\\s+\\S*slog2info\\s+-b\\s+" + Pattern.quote(from) + "\\S*\\s+-W", out);
    }

    private static List<Integer> pids(String re, String out) {
        List<Integer> l = new ArrayList<Integer>();
        for (Matcher m = Pattern.compile(re).matcher(out); m.find(); ) l.add(Integer.parseInt(m.group(1)));
        return l;
    }
}
