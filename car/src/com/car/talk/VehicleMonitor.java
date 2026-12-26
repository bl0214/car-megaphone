package com.car.talk;

import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.ServiceConnection;
import android.os.Binder;
import android.os.IBinder;
import android.os.IInterface;
import android.os.Parcel;
import android.os.PowerManager;
import android.util.Log;

import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 坦克 400 / GWM 车控状态只读监视器（基于 2026-12-24 实车验证的 ICarProperty 直连路线扩展）。
 *
 * 安全原则：
 *  1. 绝不连接 com.gwm.android.adapter.server，也绝不调用 ServiceManager("gwm_adapter_vehicle")
 *     （2026-12-05 实测非白名单包名订阅 adapter 会触发系统看门狗重启）。
 *  2. 仅通过已实车验证安全的 `Intent("android.car.ICar").setPackage("com.android.car")`
 *     获取 `ICarProperty` 官方代理，只读查询标准 VHAL 属性（车速、档位、中控锁、车门、转向灯、
 *     双闪、充电枪连接、点火电源档）并结合系统熄屏/亮屏广播感知休眠锁车与唤醒迎宾。
 *  3. 全部反射 + 全部异常静默降级：即使某个属性无权限或不存在，也不影响其余信号与喊话主链路。
 */
public final class VehicleMonitor {
    private static final String TAG = "VehicleMonitor";
    private static final String ICar_DESCRIPTOR = "android.car.ICar";
    private static final String LISTENER_DESCRIPTOR = "android.car.hardware.property.ICarPropertyEventListener";

    // 标准 Android Automotive VehiclePropertyIds
    public static final int PROP_SPEED = 0x11600207;         // PERF_VEHICLE_SPEED (float m/s)
    public static final int PROP_GEAR = 0x11400401;          // CURRENT_GEAR (int bitmask: 4=P, 2=R, 1=N, 8=D)
    public static final int PROP_GEAR_SEL = 0x11400400;      // GEAR_SELECTION
    public static final int PROP_IGNITION = 0x11400409;      // IGNITION_STATE (4=ON, <=2=OFF/LOCK)
    public static final int PROP_TURN = 0x11400408;          // TURN_SIGNAL_STATE (0=NONE, 1=RIGHT, 2=LEFT)
    public static final int PROP_HAZARD = 0x11400E03;        // HAZARD_LIGHTS_STATE (0=OFF 1=ON)
    public static final int PROP_HAZARD_SW = 0x11400E13;     // HAZARD_LIGHTS_SWITCH
    public static final int PROP_CHARGE_CONN = 0x1120030B;   // EV_CHARGE_PORT_CONNECTED (bool)
    public static final int PROP_DOOR_LOCK = 0x16200B02;     // DOOR_LOCK (zoned bool: true=locked)
    public static final int PROP_DOOR_POS = 0x16400B00;      // DOOR_POS (zoned int: >0=open)
    public static final int PROP_DOOR_MOVE = 0x16400B01;     // DOOR_MOVE

    private static final int[] DEFAULT_DOOR_AREAS = {0x1, 0x4, 0x10, 0x40, 0x20000000, 0};

    public interface SignalListener {
        void onVehicleSignalUpdated();
        void onScreenInteractiveChanged(boolean interactive);
    }

    /** 静态缓存：任何线程可读，无需持锁 */
    private static volatile float speedMps = -1f;
    private static volatile int gear = -1;
    private static volatile int ignition = -1;
    /** null = 该车型 VHAL 未开放此属性；Boolean = 实时中控锁状态（true=已上锁, false=已解锁） */
    private static volatile Boolean doorLocked = null;
    private static volatile Boolean doorOpen = null;
    private static volatile int turnState = -1; // -1=未知, 0=关, 1=右转, 2=左转
    private static volatile boolean hazardOn = false;
    private static volatile Boolean chargeConnected = null;
    private static volatile boolean screenInteractive = true;
    private static volatile long lastEventMs = 0L;
    private static volatile boolean bound = false;
    private static volatile int discoveredCount = 0;
    private static volatile SignalListener signalListener = null;
    private static volatile boolean fastPollRequested = false;

    private static volatile VehicleMonitor sharedInstance;

    private final Context ctx;
    private Object propIface;
    private Object listenerProxy;
    private IBinder carBinder;
    private ServiceConnection conn;
    private BroadcastReceiver screenReceiver;
    private PowerManager.WakeLock shortWakeLock;
    private boolean started;
    private Thread pollThread;
    private volatile boolean polling = true;
    private final Map<Integer, int[]> propAreas = new HashMap<Integer, int[]>();

    private VehicleMonitor(Context ctx) {
        this.ctx = ctx.getApplicationContext();
    }

    public static synchronized VehicleMonitor getShared(Context ctx) {
        if (sharedInstance == null) {
            sharedInstance = new VehicleMonitor(ctx.getApplicationContext());
        }
        return sharedInstance;
    }

    public static void setSignalListener(SignalListener l) { signalListener = l; }
    public static void setFastPollRequested(boolean fast) { fastPollRequested = fast; }

    public static float speedMps() { return speedMps; }
    public static float speedKmh() { return speedMps < 0 ? -1f : speedMps * 3.6f; }
    public static int gear() { return gear; }
    public static String gearCanonical() {
        int g = gear;
        if (g == 4) return "P";
        if (g == 2) return "R";
        if (g == 1) return "N";
        if (g == 3 || g == 8 || g >= 16) return "D";
        return "";
    }
    public static int ignition() { return ignition; }
    public static Boolean doorLocked() { return doorLocked; }
    public static Boolean doorOpen() { return doorOpen; }
    public static int turnState() { return turnState; }
    public static boolean hazardOn() { return hazardOn; }
    /** 左/右转向激活且非双闪时返回 true；明确关闭返回 false；未知或双闪返回 null */
    public static Boolean turnActiveNoHazard() {
        if (hazardOn) return Boolean.FALSE;
        if (turnState < 0) return null;
        return (turnState == 1 || turnState == 2) ? Boolean.TRUE : Boolean.FALSE;
    }
    public static Boolean chargeConnected() { return chargeConnected; }
    public static boolean isScreenInteractive() { return screenInteractive; }
    public static boolean isAvailable() { return bound && (speedMps >= 0 || gear >= 0); }
    /** 车机 GWM 档位：4=P（实车静止读数），2=R，1=N，8/3=D；仅 4 认作驻车 */
    public static boolean isParked() { return gear == 4; }
    public static long lastEventMs() { return lastEventMs; }
    public static int discoveredCount() { return discoveredCount; }

    /** 短时间不让车机睡过去：锁车熄屏的那几秒要把声音放完，识别信号时要一直记录。到时自动放开 */
    public void acquireShortWakeLock(long timeoutMs) {
        try {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (pm == null) return;
            synchronized (this) {
                if (shortWakeLock == null) {
                    shortWakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "cartalk:scene");
                    shortWakeLock.setReferenceCounted(false);
                }
                shortWakeLock.acquire(Math.max(500L, timeoutMs));
            }
        } catch (Throwable ignore) { }
    }

    /** 任意线程可调用，bindService 自动切主线程 */
    public void start() {
        if (started) return;
        started = true;
        try {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (pm != null) screenInteractive = pm.isInteractive();
        } catch (Throwable ignore) { }
        new android.os.Handler(android.os.Looper.getMainLooper()).post(new Runnable() {
            @Override public void run() {
                registerScreenReceiver();
                doBind();
            }
        });
    }

    private void registerScreenReceiver() {
        if (screenReceiver != null) return;
        try {
            IntentFilter f = new IntentFilter();
            f.addAction(Intent.ACTION_SCREEN_OFF);
            f.addAction(Intent.ACTION_SCREEN_ON);
            f.addAction(Intent.ACTION_USER_PRESENT);
            screenReceiver = new BroadcastReceiver() {
                @Override public void onReceive(Context context, Intent intent) {
                    String act = intent == null ? "" : intent.getAction();
                    if (Intent.ACTION_SCREEN_OFF.equals(act)) {
                        screenInteractive = false;
                        acquireShortWakeLock(4500L);
                        pollOnceAsync();
                        SignalListener l = signalListener;
                        if (l != null) l.onScreenInteractiveChanged(false);
                    } else if (Intent.ACTION_SCREEN_ON.equals(act) || Intent.ACTION_USER_PRESENT.equals(act)) {
                        boolean changed = !screenInteractive;
                        screenInteractive = true;
                        pollOnceAsync();
                        if (changed) {
                            SignalListener l = signalListener;
                            if (l != null) l.onScreenInteractiveChanged(true);
                        }
                    }
                }
            };
            ctx.registerReceiver(screenReceiver, f);
        } catch (Throwable t) {
            Log.w(TAG, "注册屏幕状态广播失败: " + t);
        }
    }

    private void doBind() {
        try {
            Intent i = new Intent(ICar_DESCRIPTOR).setPackage("com.android.car");
            conn = new ServiceConnection() {
                @Override public void onServiceConnected(ComponentName name, IBinder service) {
                    carBinder = service;
                    onCarConnected(service);
                }
                @Override public void onServiceDisconnected(ComponentName name) {
                    bound = false;
                    Log.w(TAG, "CarService 断开");
                }
            };
            bound = ctx.bindService(i, conn, Context.BIND_AUTO_CREATE);
            Log.w(TAG, "bindService 返回 " + bound);
        } catch (Throwable t) {
            Log.w(TAG, "start 异常 " + t);
        }
    }

    private void onCarConnected(IBinder car) {
        try {
            // ICar code=2 = getCarService(String) → ICarProperty
            Parcel d = Parcel.obtain(), r = Parcel.obtain();
            IBinder prop;
            try {
                d.writeInterfaceToken(ICar_DESCRIPTOR);
                d.writeString("property");
                car.transact(2, d, r, 0);
                r.readException();
                prop = r.readStrongBinder();
            } finally { d.recycle(); r.recycle(); }
            if (prop == null) { Log.w(TAG, "getCarService(property)=null"); return; }

            Class<?> stub = Class.forName("android.car.hardware.property.ICarProperty$Stub");
            propIface = stub.getMethod("asInterface", IBinder.class).invoke(null, prop);
            if (propIface == null) return;
            Log.w(TAG, "ICarProperty 已连接 " + propIface.getClass().getSimpleName());

            discoverAvailableProperties();
            installListener();
            pollOnce();
            polling = true;
            pollThread = new Thread(new Runnable() {
                @Override public void run() {
                    while (polling) {
                        long waitMs = fastPollRequested ? 250L : 2000L;
                        try { Thread.sleep(waitMs); } catch (InterruptedException e) { break; }
                        pollOnce();
                    }
                }
            }, "vehicle-poll");
            pollThread.setDaemon(true);
            pollThread.start();
        } catch (Throwable t) {
            Log.w(TAG, "onCarConnected 异常 " + t);
        }
    }

    /** 只读枚举当前 UID 可见的 CarPropertyConfig 列表，记下分区属性（车门/门锁）的真实 areaId */
    private void discoverAvailableProperties() {
        Object p = propIface;
        if (p == null) return;
        try {
            Method getList = p.getClass().getMethod("getPropertyList");
            Object listObj = getList.invoke(p);
            if (!(listObj instanceof List)) return;
            List<?> list = (List<?>) listObj;
            synchronized (propAreas) {
                propAreas.clear();
                for (Object cfg : list) {
                    if (cfg == null) continue;
                    try {
                        int pid = ((Number) cfg.getClass().getMethod("getPropertyId").invoke(cfg)).intValue();
                        int[] areas = null;
                        try {
                            Object ao = cfg.getClass().getMethod("getAreaIds").invoke(cfg);
                            if (ao instanceof int[]) areas = (int[]) ao;
                        } catch (Throwable ignore) { }
                        if (areas == null || areas.length == 0) areas = new int[]{0};
                        propAreas.put(pid, areas);
                    } catch (Throwable ignore) { }
                }
                discoveredCount = propAreas.size();
            }
            Log.w(TAG, "ICarProperty 可见属性数=" + discoveredCount);
        } catch (Throwable t) {
            Log.w(TAG, "getPropertyList 不可用（按标准属性直接读取）: " + t);
        }
    }

    /** 动态代理 ICarPropertyEventListener + 原生 Binder 接收 onEvent(List) */
    private void installListener() {
        try {
            final Class<?> lcls = Class.forName(LISTENER_DESCRIPTOR);
            final Binder lb = new Binder() {
                @Override protected boolean onTransact(int code, Parcel data, Parcel reply, int flags)
                        throws android.os.RemoteException {
                    if (code == 1) {
                        /* 本车 HAL 的 ON_CHANGE 包里 CarPropertyValue 的 className 为空，
                           官方 CREATOR 会 Class.forName("") 抛 NPE。事件本身只当「数据变了」
                           的信号，异步回读已验证可用的 getProperty，既实时又零解析风险。 */
                        pollOnceAsync();
                        if (reply != null) reply.writeNoException();
                        return true;
                    }
                    return super.onTransact(code, data, reply, flags);
                }
            };
            InvocationHandler h = new InvocationHandler() {
                @Override public Object invoke(Object proxy, Method m, Object[] args) {
                    String n = m.getName();
                    if ("asBinder".equals(n)) return lb;
                    if ("toString".equals(n)) return "VehicleMonitorListener";
                    if ("hashCode".equals(n)) return System.identityHashCode(proxy);
                    if ("equals".equals(n)) return proxy == args[0];
                    return null;
                }
            };
            listenerProxy = Proxy.newProxyInstance(lcls.getClassLoader(),
                    new Class<?>[]{lcls, IInterface.class}, h);
            Method reg = propIface.getClass().getMethod("registerListener",
                    int.class, float.class, lcls, boolean.class);
            int[] watchProps = {
                PROP_SPEED, PROP_GEAR, PROP_GEAR_SEL, PROP_IGNITION,
                PROP_TURN, PROP_HAZARD, PROP_CHARGE_CONN, PROP_DOOR_LOCK, PROP_DOOR_POS
            };
            for (int pid : watchProps) {
                try { reg.invoke(propIface, pid, 0f, listenerProxy, true); }
                catch (Throwable ignore) { }
            }
            Log.w(TAG, "ON_CHANGE 监听已注册 SPEED/GEAR 及车身状态属性");
        } catch (Throwable t) {
            Log.w(TAG, "registerListener 失败（退回定时轮询） " + t);
        }
    }

    private void pollOnceAsync() {
        new Thread(new Runnable() {
            @Override public void run() { pollOnce(); }
        }, "vehicle-event").start();
    }

    /** 读不到的属性记下来，一分钟内不再问，免得每秒几十次无效调用刷满车机日志 */
    private static final Map<Long, Long> SKIP = new java.util.concurrent.ConcurrentHashMap<Long, Long>();

    /**
     * 当前能读到的全部车辆属性，「prop:编号:分区」→ 值。识别锁车信号时用来找变化。
     * 只读；读不到的跳过。
     */
    static Map<String, String> readAll() {
        Map<String, String> out = new HashMap<String, String>();
        VehicleMonitor m = sharedInstance;
        if (m == null || m.propIface == null) return out;
        Map<Integer, int[]> list;
        synchronized (m.propAreas) { list = new HashMap<Integer, int[]>(m.propAreas); }
        for (Map.Entry<Integer, int[]> e : list.entrySet()) {
            for (int area : e.getValue()) {
                String v = m.readText(e.getKey(), area);
                if (v != null) out.put("prop:" + Integer.toHexString(e.getKey()) + ":" + Integer.toHexString(area), v);
            }
        }
        return out;
    }

    /** 读一个「prop:编号:分区」；读不到返回 null */
    static String read(String key) {
        VehicleMonitor m = sharedInstance;
        String[] p = key.split(":");
        if (m == null || p.length != 3) return null;
        return m.readText((int) Long.parseLong(p[1], 16), (int) Long.parseLong(p[2], 16));
    }

    private String readText(int prop, int area) {
        Object p = propIface;
        if (p == null) return null;
        try {
            Object v = safeGetVal(p.getClass().getMethod("getProperty", int.class, int.class), p, prop, area);
            if (v == null || v.getClass().isArray()) return null;
            String s = String.valueOf(v);
            return s.length() > 40 ? null : s;
        } catch (Throwable t) {
            return null;
        }
    }

    private synchronized void pollOnce() {
        Object p = propIface;
        if (p == null) return;
        try {
            Method get = p.getClass().getMethod("getProperty", int.class, int.class);
            // 1. 车速与档位（实车核心链路）
            Object sv = safeGetVal(get, p, PROP_SPEED, 0);
            if (sv instanceof Number) apply(PROP_SPEED, ((Number) sv).doubleValue());

            Object gv = safeGetVal(get, p, PROP_GEAR, 0);
            if (!(gv instanceof Number)) gv = safeGetVal(get, p, PROP_GEAR_SEL, 0);
            if (gv instanceof Number) apply(PROP_GEAR, ((Number) gv).doubleValue());

            // 2. 点火电源档
            Object ig = safeGetVal(get, p, PROP_IGNITION, 0);
            if (ig instanceof Number) ignition = ((Number) ig).intValue();

            // 3. 转向灯与双闪
            Object hz = safeGetVal(get, p, PROP_HAZARD, 0);
            if (hz == null) hz = safeGetVal(get, p, PROP_HAZARD_SW, 0);
            if (hz instanceof Boolean) hazardOn = ((Boolean) hz).booleanValue();
            else if (hz instanceof Number) hazardOn = ((Number) hz).intValue() != 0;

            Object tr = safeGetVal(get, p, PROP_TURN, 0);
            if (tr instanceof Number) turnState = ((Number) tr).intValue();

            // 4. 充电枪连接状态
            Object cg = safeGetVal(get, p, PROP_CHARGE_CONN, 0);
            if (cg instanceof Boolean) chargeConnected = (Boolean) cg;
            else if (cg instanceof Number) chargeConnected = Boolean.valueOf(((Number) cg).intValue() != 0);

            // 5. 分区属性：中控门锁 & 车门开合
            readDoorLockState(get, p);
            readDoorOpenState(get, p);

            SignalListener l = signalListener;
            if (l != null) l.onVehicleSignalUpdated();
        } catch (Throwable t) {
            Log.w(TAG, "pollOnce 异常 " + t);
        }
    }

    private void readDoorLockState(Method get, Object p) {
        int[] areas = areasFor(PROP_DOOR_LOCK);
        boolean sawAny = false;
        boolean allLocked = true;
        for (int area : areas) {
            Object v = safeGetVal(get, p, PROP_DOOR_LOCK, area);
            if (v instanceof Boolean) {
                sawAny = true;
                if (!((Boolean) v).booleanValue()) allLocked = false;
            } else if (v instanceof Number) {
                sawAny = true;
                if (((Number) v).intValue() == 0) allLocked = false;
            }
        }
        if (sawAny) doorLocked = Boolean.valueOf(allLocked);
    }

    private void readDoorOpenState(Method get, Object p) {
        int[] areas = areasFor(PROP_DOOR_POS);
        boolean sawAny = false;
        boolean anyOpen = false;
        for (int area : areas) {
            Object v = safeGetVal(get, p, PROP_DOOR_POS, area);
            if (v == null) v = safeGetVal(get, p, PROP_DOOR_MOVE, area);
            if (v instanceof Number) {
                sawAny = true;
                if (((Number) v).floatValue() > 0.01f) anyOpen = true;
            } else if (v instanceof Boolean) {
                sawAny = true;
                if (((Boolean) v).booleanValue()) anyOpen = true;
            }
        }
        if (sawAny) doorOpen = Boolean.valueOf(anyOpen);
    }

    private int[] areasFor(int propId) {
        synchronized (propAreas) {
            int[] a = propAreas.get(propId);
            if (a != null && a.length > 0) return a;
        }
        return DEFAULT_DOOR_AREAS;
    }

    private static Object safeGetVal(Method get, Object propIface, int propId, int areaId) {
        Long id = ((long) propId << 32) | (areaId & 0xFFFFFFFFL);
        Long until = SKIP.get(id);
        if (until != null && System.currentTimeMillis() < until) return null;
        Object v = getVal(get, propIface, propId, areaId);
        if (v == null) SKIP.put(id, System.currentTimeMillis() + 60000);
        else if (until != null) SKIP.remove(id);
        return v;
    }

    private static Object getVal(Method get, Object propIface, int propId, int areaId) {
        try {
            Object pv = get.invoke(propIface, propId, areaId);
            if (pv == null) return null;
            try {
                Object st = pv.getClass().getMethod("getStatus").invoke(pv);
                // CarPropertyValue.STATUS_UNAVAILABLE == 1 or 2 varies across Android 9 GWM;
                // Tank 400 returns status=1 or 0 with non-null value when valid.
                if (st instanceof Number && ((Number) st).intValue() >= 2) return null;
            } catch (Throwable ignore) { }
            return pv.getClass().getMethod("getValue").invoke(pv);
        } catch (Throwable ignore) {
            return null;
        }
    }

    private static void apply(int prop, double v) {
        if (prop == PROP_SPEED) speedMps = (float) v;
        else if (prop == PROP_GEAR) gear = (int) Math.round(v);
        else return;
        lastEventMs = System.currentTimeMillis();
    }

    public void stop() {
        polling = false;
        if (screenReceiver != null) {
            try { ctx.unregisterReceiver(screenReceiver); } catch (Throwable ignored) {}
            screenReceiver = null;
        }
        if (propIface != null && listenerProxy != null) {
            try {
                Class<?> lcls = Class.forName(LISTENER_DESCRIPTOR);
                Method unreg = propIface.getClass().getMethod("unregisterListener",
                        int.class, lcls);
                unreg.invoke(propIface, PROP_SPEED, listenerProxy);
                unreg.invoke(propIface, PROP_GEAR, listenerProxy);
            } catch (Throwable ignored) {}
        }
        if (conn != null) {
            try { ctx.unbindService(conn); } catch (Throwable ignored) {}
            conn = null;
        }
        started = false;
        bound = false;
    }
}
