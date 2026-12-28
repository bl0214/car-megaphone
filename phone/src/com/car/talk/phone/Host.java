package com.car.talk.phone;

import android.content.SharedPreferences;
import android.content.Context;
import android.content.res.Configuration;
import android.os.SystemClock;
import android.webkit.JavascriptInterface;

import com.car.talk.link.Again;
import com.car.talk.link.AppVersion;
import com.car.talk.link.Log;
import com.car.talk.link.Own;
import com.car.talk.link.Tell;
import com.car.talk.link.Update;
import com.car.talk.link.Wire;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 界面（assets/ui/ui.js）能调的东西。
 *   car/…  原样转给车机，和车机自己的界面用同一套接口（只开放一部分，见车机端 PhoneLink）
 *   me/…   手机自己的
 * 立刻有结果的直接返回，慢的先返回 {sync:false}，好了再回调 __res。
 */
final class Host {
    private final MainActivity ui;
    private final Hub hub;
    private final SharedPreferences sp;
    private final ExecutorService pool = Executors.newCachedThreadPool();

    Host(MainActivity a) {
        ui = a;
        hub = Hub.get(a);
        sp = a.getSharedPreferences("phone", Context.MODE_PRIVATE);
    }

    /** 定时来拉的不记，别的都记一笔，排查时好对时间 */
    private static final List<String> POLL = Arrays.asList("me/state", "me/bar", "me/buzz", "me/ls", "me/bg", "car/state", "car/setup", "car/scene", "car/music", "car/say", "car/takes", "car/bg"),
            /* 打的字、密钥在里面，只记是哪一种操作；光是来看看的不记 */
            SHY = Arrays.asList("me/tts", "me/mind", "car/book", "me/logs");

    @JavascriptInterface public String call(String s) {
        try {
            JSONObject r = new JSONObject(s);
            final int id = r.optInt("id");
            final String path = r.optString("path");
            JSONObject b0 = r.optJSONObject("body");
            final JSONObject b = b0 == null ? new JSONObject() : b0;
            String op = b.optString("op"), more = " " + (SHY.contains(path) ? op : b);
            if (!POLL.contains(path) && !op.equals("shown") && !(op.length() == 0 && path.matches("me/mind|car/book"))) {
                Log.i("点了", path + (more.length() > 400 ? more.substring(0, 400) + "…" : more));
                if (!path.equals("me/up")) hub.acted = SystemClock.elapsedRealtime();
            }
            if (path.startsWith("car/")) {
                hub.link.call(path.substring(4), b, new CarLink.Reply() { @Override public void on(JSONObject d) { back(id, d); } });
                return "{\"sync\":false}";
            }
            JSONObject d = quick(path, b);
            if (d != null) return new JSONObject().put("sync", true).put("data", d).toString();
            pool.execute(new Runnable() { @Override public void run() {
                JSONObject x;
                try { x = slow(path, b); }
                catch (IOException e) { x = CarLink.err(e.getMessage()); }
                catch (Exception e) { x = CarLink.err("没做成：" + e); }
                back(id, x);
            } });
            return "{\"sync\":false}";
        } catch (JSONException e) { return "{\"sync\":true,\"data\":{\"ok\":false}}"; }
    }

    /** 「音波序号|新的高度|状态」，每帧来取 */
    @JavascriptInterface public String live(int from) { return Meter.since(from) + "|" + hub.talker.bits(); }

    private void back(int id, JSONObject d) { ui.js("__res(" + id + "," + (d == null ? CarLink.err("车机没有回应") : d) + ")"); }

    private static JSONObject ok() throws JSONException { return new JSONObject().put("ok", true); }
    private static JSONObject done(String why) throws JSONException { return why == null ? ok() : CarLink.err(why); }

    private JSONObject quick(String path, JSONObject b) throws JSONException {
        switch (path) {
            case "me/state": return state();
            case "me/find": hub.link.again(); return ok();
            case "me/join": {
                String host = b.optString("host").trim();
                int port = b.optInt("port", Wire.TCP), i = host.indexOf(':');
                if (i > 0) { try { port = Integer.parseInt(host.substring(i + 1)); } catch (NumberFormatException e) { return CarLink.err("端口不对"); } host = host.substring(0, i); }
                if (!host.matches("\\d{1,3}(\\.\\d{1,3}){3}")) return CarLink.err("地址要像 192.168.43.1 这样");
                Finder.Car c = new Finder.Car();
                c.host = host;
                c.port = port;
                for (Finder.Car x : hub.link.found) if (x.host.equals(host) && x.port == port) c = x;
                hub.link.join(c);
                return ok();
            }
            case "me/cancel": hub.link.cancelPair(); return ok();
            case "me/leave": hub.talker.always(false); hub.link.close(); return ok();
            case "me/forget": hub.link.forget(b.optString("id")); return ok();
            case "me/hold": return done(hub.talker.hold(b.optBoolean("on"), b.optBoolean("drop")));
            case "me/always": {
                if (b.optBoolean("on")) ui.askNotice();
                return done(hub.talker.always(b.optBoolean("on")));
            }
            case "me/set": {
                SharedPreferences.Editor e = sp.edit();
                for (String k : new String[]{"defer", "nr", "awake", "opened"}) if (b.has(k)) e.putBoolean(k, b.optBoolean(k));
                if (b.has("sense")) e.putInt("sense", Math.max(0, Math.min(2, b.optInt("sense"))));
                if (b.has("mode")) e.putString("mode", "open".equals(b.optString("mode")) ? "open" : "hold");
                e.apply();
                hub.changed();
                return ok();
            }
            case "me/mic": ui.askMic(); return ok();
            case "me/wifi": return done(ui.view(new android.content.Intent(android.provider.Settings.ACTION_WIFI_SETTINGS)));
            case "me/pick": ui.pick(b.optString("type", "*/*")); return ok();
            case "me/send": hub.files.send(b.optString("kind")); return ok();
            case "me/get": {
                if (!ui.canSave()) return CarLink.err("先允许存储权限，再点一次");
                hub.files.get(b.optString("kind"), b.optString("name"), b.optString("id"), b.optLong("size"));
                return ok();
            }
            case "me/drop": hub.files.cancel(b.optInt("id")); return ok();
            case "me/open": return done(ui.view(hub.files.view(b.optInt("id"))));
            case "me/rec": {
                String op = b.optString("op");
                if ("start".equals(op)) return done(hub.talker.phraseStart());
                if ("stop".equals(op)) {
                    hub.voice.keep(hub.talker.phraseStop());
                    JSONArray o = new JSONArray();
                    if (hub.voice.ms() > 300) for (int v : hub.voice.outline()) o.put(v);
                    return hub.voice.ms() > 300 ? ok().put("ms", hub.voice.ms()).put("wave", o) : CarLink.err("没录到声音，靠近一点再说一遍");
                }
                if ("play".equals(op)) { hub.voice.listen(); return ok(); }
                if ("drop".equals(op)) { hub.talker.phraseStop(); hub.voice.hush(); return ok(); }
                return null;
            }
            case "me/up": return up(b.optString("op"), "car".equals(b.optString("who")) ? hub.cars : hub.mine);
            case "me/logs": {
                ui.canSave();                // 老手机要问一次。不允许也照样导，只是存不进「下载」
                if (b.optBoolean("again")) hub.files.again(); else hub.files.logs(b.optJSONObject("say"));
                return ok();
            }
            case "me/share": return done(ui.view(hub.files.share()));
            case "me/quit": hub.leave(); return ok();
            case "me/issues": return done(ui.view(new android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse("https://github.com/shimmerjordan/car-megaphone/issues"))));
            case "me/bg": return ok().put("bg", hub.back.json());
            /* AI 助手，op 见 Mind.handle；look 看看会发什么、give 也给车机用，要等一会儿 */
            case "me/mind": return b.optString("op").matches("look|give") ? null : hub.mind.handle(b).put("car", hub.twin.json());
            /* 到哪里申请密钥 */
            case "me/key": {
                String url = b.optString("url");
                return url.startsWith("https://") ? done(ui.view(new android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url)))) : CarLink.err("打不开这个地址");
            }
            case "me/buzz": ui.buzz(); return ok();
            case "me/bar": ui.bar(b.optString("top"), b.optString("bottom"), b.optBoolean("dark")); return ok();
            default: return null;
        }
    }

    private JSONObject slow(String path, JSONObject b) throws IOException, JSONException {
        switch (path) {
            case "me/rec": return hub.files.blob("save".equals(b.optString("op")) ? "voice" : "play", name(b, "手机录音"), hub.voice.wav(), true);
            case "me/tts": {
                String t = b.optString("text").trim();
                if (t.length() == 0) return CarLink.err("先打几个字");
                byte[] wav = hub.voice.speak(t);
                return hub.files.blob("save".equals(b.optString("op")) ? "voice" : "play", t.length() > 24 ? t.substring(0, 24) : t, wav, false);
            }
            case "me/mind": {
                if (b.optString("op").equals("look")) return ok().put("text", hub.mind.look(b.optString("acts")));
                String why = hub.twin.give();
                return why.length() > 0 ? CarLink.err(why) : hub.mind.json().put("car", hub.twin.json());
            }
            /* 背景：take 收拾刚挑的那个，等着取景 / set 用上、调位置 / clear 不用了（own 换回自带的） / send 传给车机 */
            case "me/bg/take": {
                Files.Job j = hub.files.first();
                if (j == null) return CarLink.err("重新选一次");
                return ok().put("bg", ("car".equals(b.optString("to")) ? hub.carBack : hub.back).take(j.uri, j.name));
            }
            case "me/bg/set": hub.back.set(b); return ok().put("bg", hub.back.json());
            case "me/bg/clear": hub.back.clear(b.optBoolean("own")); return ok().put("bg", hub.back.json());
            case "me/bg/send": {
                File f = hub.carBack.ready();
                if (f == null) return CarLink.err("重新选一次");
                if (!hub.link.on()) return CarLink.err("先连上车机，再传");
                hub.files.back(f, b.optString("name"), b);
                return ok();
            }
            case "me/thanks": {
                if (!ui.canSave()) return CarLink.err("先允许存储权限，再点一次");
                try (java.io.InputStream in = Own.open("ui/thanks.png")) { hub.files.album(in, "车外喊话赞赏码.png"); }
                return ok();
            }
            case "me/ls": return hub.files.ask(new JSONObject().put("op", "list").put("kind", b.optString("kind")));
            case "me/rm": return hub.files.ask(new JSONObject().put("op", "del").put("kind", b.optString("kind")).put("name", b.optString("name")));
            default: return CarLink.err("没有这个功能");
        }
    }

    /**
     * 软件更新：check 查一次 / go 更新，车机的下好就传过去 / cancel 不下了 / later 忽略 / skip 忽略此版本 /
     * now 不等了，马上换 / install 走系统安装器 / push 再传一次给车机 / shown 界面画出来了
     */
    private JSONObject up(String op, Update u) throws JSONException {
        switch (op) {
            case "check": hub.mine.check(); break;
            case "go": u.go(); break;
            case "cancel": u.cancel(); break;
            case "later": u.later(); break;
            case "skip": u.skip(); break;
            case "now":
                hub.talker.always(false);
                hub.talker.hold(false, true);
                Again.now(hub.swap);
                break;
            case "install": ui.install(false); break;
            case "push": {
                File f = hub.cars.ready();
                if (f == null) return CarLink.err("安装包不在了，重新下载一次");
                if (!hub.link.on()) return CarLink.err("先连上车机，再传");
                hub.files.push(f);
                break;
            }
            case "shown": {
                String s = hub.mine.shown();
                if (s.length() > 0) hub.toast(s);
            }
        }
        return ok();
    }

    private static String name(JSONObject b, String def) {
        String n = b.optString("name").trim();
        return n.length() == 0 ? def : n;
    }

    private JSONObject state() throws JSONException {
        CarLink l = hub.link;
        JSONArray found = new JSONArray(), cars = new JSONArray();
        for (Finder.Car c : l.found) found.put(new JSONObject().put("name", c.name).put("host", c.host).put("port", c.port).put("known", c.known));
        for (Finder.Car c : l.cars()) cars.put(new JSONObject().put("id", c.id).put("name", c.name).put("host", c.host));
        Finder.Car c = l.car;
        return ok().put("phase", l.phase).put("why", l.why).put("code", l.code).put("car", l.carName).put("host", c == null ? "" : c.host).put("version", AppVersion.show(l.version))
                .put("found", found).put("cars", cars).put("lan", CarLink.ON.equals(l.phase) || Finder.anyLan(ui))
                .put("busy", l.busy).put("own", l.own).put("air", l.air).put("song", l.song)
                .put("mode", sp.getString("mode", "hold")).put("opened", sp.getBoolean("opened", false)).put("always", hub.talker.always()).put("ms", hub.talker.on() || hub.talker.recording() ? System.currentTimeMillis() - hub.talker.since() : 0)
                .put("defer", sp.getBoolean("defer", false)).put("sense", sp.getInt("sense", 1)).put("nr", sp.getBoolean("nr", true)).put("awake", sp.getBoolean("awake", true))
                .put("bg", hub.back.brief()).put("mic", hub.talker.allowed()).put("jobs", hub.files.json()).put("app", AppVersion.TEXT).put("ai", hub.mind.on()).put("tell", Tell.on())
                .put("up", new JSONObject().put("phone", hub.mine.json(AppVersion.NAME)).put("car", hub.cars.json(l.version)))
                .put("dark", (ui.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES);
    }
}
