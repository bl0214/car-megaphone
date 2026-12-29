package com.car.talk;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.os.Binder;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Parcel;
import android.os.RemoteException;
import android.os.SystemClock;

import com.car.talk.link.Log;

/**
 * 方向盘语音键「吞键 + 起喊 + 松手收尾」—— Binder 直连版（2026-12-24 实车定稿）。
 *
 * 车厂 com.gwm.app.systemservices 的 HardKeyService 是 exported=true 且无
 * android:permission，第三方 App 可直接 bind。从 GwmSystemServices.vdex 的
 * IHardKeyService$Stub.onTransact packed-switch 精确解出事务码：
 *
 *   1 = a(String pkg, int[] keyCodes, IHardKeyListener)   registerDefaultKeyListener
 *   6 = c(String pkg, ISceneKeyListener)                  registerSceneKeyListener
 *
 * 两条通道并行派发，实测（2026-12-24）：
 *   · code=1 的 IHardKeyListener.b(HardKeyEvent) 返回值「是否吞键」真实生效：
 *     返回 true 可挡住 ICCOA Carlink 唤起，也挡住 vr://long_press 广播；
 *     返回 false 放行，原车短按语音助手照常工作。
 *   · code=6 的 ISceneKeyListener 返回 1 不吞键，但能稳定收到每个事件（含
 *     按下 action=0 / 长按重复 action=2 / 长按松开 action=3）。
 *
 * HardKeyEvent 字段（Parcel，104B / 124B）：
 *   [flag=1, action, keyCode, sub=0, repeat]
 *   action: 0=按下 1=短按抬起 2=长按重复(每~80ms，约 500ms 后开始) 3=长按松开
 *   keyCode: 1005=语音键
 *
 * 策略（不依赖停用 Carlink、不依赖 ADB）：
 *   · code=6 收到 action=0（按下）→ 重新注册一次 code=1，夺回 default listener
 *     （原车语音助手在短按后会注册自己的 code=1 抢占，后注册覆盖先注册）。
 *   · code=1 收到 action=0/1 → 返回 false 放行，短按语音助手不受影响。
 *   · code=1 首次收到 action=2（长按成立）→ 起喊并返回 true 吞键。
 *   · code=1 收到 action=3 → 收尾并返回 true 吞键；code=6 的 action=3 也调
 *     同一幂等收尾，确保即使 code=1 被抢占也不会卡住。
 *   · 开关（vrkey_talk）关闭时只注册 code=6 且不吞键，完全不干预原车。
 *
 * 什么时候接：软件一启动就接（early）。等按下了才接的话，那一下已经给了 Carlink，它会弹出来，
 * 我们这边也只听到后半截。
 *
 * 线程：bindService/注册必须在主线程；事件回调在 binder 线程池，起喊/收尾
 * 转主线程执行。代次号 gen 防多次 start/stop 累积连接，旧连接回调按 gen 丢弃。
 * Binder 不可用时回退 VrKeyUpMonitor（老车机兼容）。它会在车机上弹授权框，所以只在
 * 真按下去、刚打开开关时才退过去；平时服务断了，系统会自己重连，重连就重新注册。
 */
public final class HardKeyBinderMonitor {
    private static final String TAG = "HardKeyBinder";
    private static final String PKG = "com.gwm.app.systemservices";
    private static final String SERVICE = "com.gwm.app.hardkey.server.HardKeyService";
    private static final String DESCRIPTOR = "com.gwm.app.hardkey.IHardKeyService";
    private static final String DEFAULT_DESCRIPTOR = "com.gwm.app.hardkey.IHardKeyListener";
    private static final int REG_CODE_DEFAULT = 1;
    private static final int REG_CODE_SCENE = 6;
    /** 语音键的编号，照车型配置 */
    private static volatile int vrKey = 1005;
    private static final int READY_TIMEOUT_MS = 1500;
    /** 车机开机这么久以内先不接，等系统自己的都起来。这期间真按下去了照样接 */
    private static final int BOOT_MS = 60000;

    private static final Object LOCK = new Object();
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static int gen;
    private static volatile boolean ready;
    private static volatile boolean swallowReady;
    private static volatile boolean binding;
    /** 叫系统去接了，不一定接上；这一次接不上，要不要退到 USB 调试 */
    private static boolean bound, adb;
    /** 最近一次什么时候开始接的，还没到的是打算什么时候接 */
    private static volatile long askedAt = -10000;
    private static Context app;
    private static IBinder svc;
    private static Runnable fallback;
    /** 事件在好几条线程里来，看不到对方刚写的就会开两次，第二次等于「再按一次结束」 */
    private static volatile boolean longPressStarted;
    /** 键现在怎样：0 不知道 / 1 按着 / 2 松开了；上一次松开是什么时候 */
    private static volatile int key;
    private static volatile long upAt = -10000, downAt = -10000;

    private HardKeyBinderMonitor() { }

    /** 确实知道键已经松开了 */
    static boolean released() { return ready && key == 2; }

    /**
     * 两条通道各在各的线程里报，会有先后颠倒：松开已经到了，前面的「还按着」才来。
     * 拿它来开麦，就再也等不到松开了。@return 这一下「还按着」算不算数
     */
    private static boolean held() {
        if (key == 2 && Fuse.now() - upAt < 400) return false;
        key = 1;
        BallTalk.beat();
        return true;
    }
    private static void up() { key = 2; upAt = Fuse.now(); }

    private static void down() { longPressStarted = false; key = 1; downAt = Fuse.now(); }
    /** 最近一次看到键按下去是什么时候 */
    static long downAt() { return downAt; }

    /** Binder 通道是否已注册成功 */
    static boolean isReady() { return ready; }
    /** 页面状态显示用：direct 接上了，wait 正在接，其余见 VrKeyUpMonitor */
    static String status() { return ready ? "direct" : Fuse.now() - askedAt < READY_TIMEOUT_MS ? "wait" : VrKeyUpMonitor.status(); }

    /** code=1 吞键通道是否已就绪 */
    static boolean isSwallowReady() { return swallowReady; }

    /** 软件启动时先接上，第一次长按就归我们。接不上就等按下时再说 */
    static void early(Context ctx) {
        if (!VrKeyReceiver.isEnabled(ctx) || Rescue.away(ctx)) return;
        final Context c = ctx.getApplicationContext();
        long wait = Math.max(0, BOOT_MS - SystemClock.elapsedRealtime());
        askedAt = Fuse.now() + wait;
        MAIN.postDelayed(new Runnable() {
            @Override public void run() { if (VrKeyReceiver.isEnabled(c) && !Rescue.away(c)) doStart(c, false); }
        }, wait);
    }

    /** 按下了，或者刚打开开关 */
    static void start(Context ctx) {
        final Context c = ctx.getApplicationContext();
        if (!ready) askedAt = Fuse.now();
        MAIN.post(new Runnable() {
            @Override public void run() { doStart(c, true); }
        });
    }

    private static void doStart(Context c, boolean adbToo) {
        synchronized (LOCK) {
            if (ready) return;
            adb = adbToo || binding && adb;
            if (binding) return;
            app = c;
            vrKey = Cars.now(c).wheel;
            final int myGen = ++gen;
            binding = true;
            ready = false;
            swallowReady = false;
            Intent i = new Intent();
            i.setComponent(new ComponentName(PKG, SERVICE));
            boolean ok;
            try {
                ok = c.bindService(i, conn, Context.BIND_AUTO_CREATE);
            } catch (Throwable t) {
                Log.w(TAG, "bindService 异常: " + t);
                ok = false;
            }
            Log.w(TAG, "bindService → " + ok + " gen=" + myGen);
            bound |= ok;
            if (!ok) {
                binding = false;
                fallbackToAdb(myGen);
                return;
            }
            fallback = new Runnable() {
                @Override public void run() {
                    synchronized (LOCK) {
                        if (myGen != gen || ready) return;
                        binding = false;
                        Log.w(TAG, READY_TIMEOUT_MS + "ms 未就绪");
                        fallbackToAdb(myGen);
                    }
                }
            };
            MAIN.postDelayed(fallback, READY_TIMEOUT_MS);
        }
    }

    static void stop() {
        MAIN.post(new Runnable() {
            @Override public void run() {
                synchronized (LOCK) {
                    gen++;
                    ready = false;
                    swallowReady = false;
                    longPressStarted = false;
                    key = 0;
                    binding = false;
                    askedAt = -10000;
                    if (fallback != null) { MAIN.removeCallbacks(fallback); fallback = null; }
                    if (bound && app != null) {
                        try { app.unbindService(conn); } catch (Throwable ignore) { }
                    }
                    bound = false;
                    svc = null;
                    VrKeyUpMonitor.stop();
                }
            }
        });
    }

    /** 回退到旧 ADB 监视（老车机 / Binder 不可用时） */
    private static void fallbackToAdb(int myGen) {
        if (myGen != gen) return;
        ready = false;
        swallowReady = false;
        if (!adb) { Log.w(TAG, "先不接，按下时再试"); return; }
        Log.w(TAG, "回退 ADB 松手监视");
        if (app != null) VrKeyUpMonitor.start(app);
    }

    private static final ServiceConnection conn = new ServiceConnection() {
        @Override public void onServiceConnected(ComponentName n, IBinder b) {
            synchronized (LOCK) {
                if (fallback != null) { MAIN.removeCallbacks(fallback); fallback = null; }
                svc = b;
                int myGen = gen;
                boolean okScene = registerScene(b, new SceneListener(myGen));
                boolean okDefault = VrKeyReceiver.isEnabled(app)
                        && registerDefault(b, new DefaultListener(myGen));
                binding = false;
                ready = okScene || okDefault;
                swallowReady = okDefault;
                if (ready) {
                    /* Binder 就绪：关掉可能已启的 ADB 流，避免本 ROM 每次新连接弹授权框 */
                    VrKeyUpMonitor.stop();
                    Log.w(TAG, "注册成功 → scene=" + okScene + " default(吞键)=" + okDefault
                            + "，无需 ADB");
                } else {
                    Log.w(TAG, "注册失败");
                    fallbackToAdb(gen);
                }
            }
        }

        @Override public void onServiceDisconnected(ComponentName n) {
            synchronized (LOCK) {
                ready = false;
                swallowReady = false;
                key = 0;
                svc = null;
                Log.w(TAG, "服务断开，等系统重连");
            }
        }
    };

    private static boolean registerScene(IBinder svc, SceneListener l) {
        Parcel d = Parcel.obtain();
        Parcel r = Parcel.obtain();
        try {
            d.writeInterfaceToken(DESCRIPTOR);
            d.writeString(l.tag());
            d.writeStrongBinder(l);
            svc.transact(REG_CODE_SCENE, d, r, 0);
            r.readException();
            Log.w(TAG, "transact code=" + REG_CODE_SCENE + " → ok(" + r.dataSize() + "B)");
            return true;
        } catch (Throwable t) {
            Log.w(TAG, "transact code=" + REG_CODE_SCENE + " 异常: " + t);
            return false;
        } finally {
            d.recycle();
            r.recycle();
        }
    }

    private static boolean registerDefault(IBinder svc, DefaultListener l) {
        Parcel d = Parcel.obtain();
        Parcel r = Parcel.obtain();
        try {
            d.writeInterfaceToken(DESCRIPTOR);
            d.writeString(l.tag());
            d.writeIntArray(new int[]{vrKey});   // 只接管语音键
            d.writeStrongBinder(l);
            svc.transact(REG_CODE_DEFAULT, d, r, 0);
            r.readException();
            Log.w(TAG, "transact code=" + REG_CODE_DEFAULT + " → ok(" + r.dataSize() + "B)");
            return true;
        } catch (Throwable t) {
            Log.w(TAG, "transact code=" + REG_CODE_DEFAULT + " 异常: " + t);
            return false;
        } finally {
            d.recycle();
            r.recycle();
        }
    }

    /** 每次按下语音键时重新注册 code=1，抢回被原车语音助手覆盖的 default listener */
    private static void reclaimDefault(int myGen) {
        synchronized (LOCK) {
            if (myGen != gen || svc == null || app == null) return;
            if (!VrKeyReceiver.isEnabled(app)) return;
            try {
                boolean ok = registerDefault(svc, new DefaultListener(myGen));
                swallowReady = ok;
            } catch (Throwable t) {
                Log.w(TAG, "reclaimDefault 异常: " + t);
            }
        }
    }

    /** 从 Parcel 解出 [action, keyCode, repeat]；失败返回 null
     *  code=1 包：interfaceToken + [1, action, keyCode, sub, repeat]（104B）
     *  code=6 包：interfaceToken + "default" + [1, action, keyCode, sub, repeat]（124B） */
    private static int[] parseEvent(Parcel data, boolean scene) {
        try {
            data.setDataPosition(0);
            data.enforceInterface(scene
                    ? "com.gwm.app.hardkey.ISceneKeyListener" : DEFAULT_DESCRIPTOR);
            if (scene) data.readString();     // "default" 场景名，仅 code=6 有
            data.readInt();                   // 固定 1
            int action = data.readInt();
            int keyCode = data.readInt();
            data.readInt();                   // sub
            int repeat = data.readInt();
            return new int[]{action, keyCode, repeat};
        } catch (Throwable t) {
            return null;
        }
    }

    /** code=6：ISceneKeyListener，不吞键，负责松手收尾 + 按下时夺回 code=1 */
    private static final class SceneListener extends Binder {
        private final int myGen;
        SceneListener(int g) { myGen = g; }
        String tag() { return "cartalk.scene." + myGen; }

        @Override protected boolean onTransact(int code, Parcel data, Parcel reply, int flags)
                throws RemoteException {
            int[] ev = parseEvent(data, true);
            if (ev != null) {
                if (ev[0] != 2 || ev[2] < 3) Log.w(TAG, "scene action=" + ev[0] + " keyCode=" + ev[1] + " repeat=" + ev[2]);       // 按着的时候一秒报十几次，记个开头就行
                if (ev[1] == vrKey && myGen == gen) {
                    if (ev[0] == 0) {
                        down();
                        reclaimDefault(myGen);
                    } else if (ev[0] == 1) {
                        up();
                    } else if (ev[0] == 2) {
                        held();
                    } else if (ev[0] == 3) {
                        up();
                        Log.w(TAG, "Binder 收到语音键松开 → 结束喊话");
                        MAIN.post(new Runnable() {
                            @Override public void run() { VrKeyReceiver.onKeyUp(); }
                        });
                    }
                }
            }
            if (reply != null) {
                reply.writeNoException();
                reply.writeInt(0);           // false 放行，ISceneKeyListener 不吞键
            }
            return true;
        }
    }

    /** code=1：IHardKeyListener，返回值决定是否吞键；长按起喊 + 吞长按 */
    private static final class DefaultListener extends Binder {
        private final int myGen;
        DefaultListener(int g) { myGen = g; }
        String tag() { return "cartalk.default." + myGen; }

        @Override public String getInterfaceDescriptor() {
            return DEFAULT_DESCRIPTOR;
        }

        @Override protected boolean onTransact(int code, Parcel data, Parcel reply, int flags)
                throws RemoteException {
            int[] ev = parseEvent(data, false);
            boolean eat = false;
            if (ev != null && ev[1] == vrKey && myGen == gen
                    && VrKeyReceiver.isEnabled(app)) {
                int action = ev[0];
                if (action == 0 || action == 1) {
                    if (action == 0) down(); else { longPressStarted = false; up(); }
                    /* 短按放行，原车语音助手照常工作 */
                } else if (action == 2) {
                    eat = true;              // 长按重复：吞掉，挡住 Carlink / 原车 VR
                    if (held() && !longPressStarted) {
                        longPressStarted = true;
                        Log.w(TAG, "Binder 长按成立 → 起喊并吞键 repeat=" + ev[2]);
                        MAIN.post(new Runnable() {
                            @Override public void run() { VrKeyReceiver.startFromBinder(app); }
                        });
                    }
                } else if (action == 3) {
                    longPressStarted = false;
                    up();
                    eat = true;              // 长按松开：吞掉并完成收尾
                    MAIN.post(new Runnable() {
                        @Override public void run() { VrKeyReceiver.onKeyUp(); }
                    });
                }
            }
            if (reply != null) {
                reply.writeNoException();
                reply.writeInt(eat ? 1 : 0);
            }
            return true;
        }
    }
}
