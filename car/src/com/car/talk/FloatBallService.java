package com.car.talk;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.IntentFilter;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * 悬浮球，同时是场景音的后台服务。
 *
 * 球的颜色只表达一件事：现在车外有没有声音。
 *   深色 + 白话筒：没在响
 *   橙色话筒：正在接通车外（已经在录，第一句不会丢）
 *   整个橙色：车外正在响；是音效时图标变成方块，点一下就停
 *   整个白色：在录音，不会传到车外
 * 外圈随麦克风音量变大，说话时能看到「它听到我了」。
 *
 * 按住 = 喊话（录音试听模式下是录音，松手后弹出「听一遍 / 播给车外 / 不要了」）；
 * 点一下 = 打开界面或开麦，可选；双击 = 放一个指定的音效，可选。
 */
public class FloatBallService extends Service {

    private static final String TAG = "FloatBall";
    /** 球真的在屏幕上 */
    static volatile boolean running = false;
    private static volatile FloatBallService instance;

    static final int ORANGE = 0xFFFF6A13;
    private static final int DARK = 0xFF16191D, LINE = 0xFF4A515B, WHITE = 0xFFF2F3F5, INK = 0xFF14100C;

    /** 按住多久算「按住说话」 */
    private static final long HOLD_MS = 240, DOUBLE_MS = 280;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private SharedPreferences sp;
    private WindowManager wm;
    private Orb orb;
    private WindowManager.LayoutParams lp;
    private View panel;
    /** 圆盘直径、窗口边长（外圈要留地方） */
    private int disc = 200, win = 248;

    /** 服务在不在跑（悬浮球不一定显示着） */
    static boolean alive() { return instance != null; }
    static boolean canDraw(Context c) { return Settings.canDrawOverlays(c); }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public void onCreate() {
        super.onCreate();
        instance = this;
        sp = getSharedPreferences("cartalk", MODE_PRIVATE);
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        goForeground();
        registerReceiver(wake, new IntentFilter(Intent.ACTION_SCREEN_ON));
    }

    /** 车机睡过一觉，和车外的连接多半断了：一亮屏就重新接好 */
    private final BroadcastReceiver wake = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { TalkHost.get(c).standby(); }
    };

    /** @param intent boot = 开机拉起的：没开「开机显示悬浮球」就只跑场景音 */
    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        goForeground();
        boolean boot = intent != null && intent.getBooleanExtra("boot", false);
        boolean ball = sp.getBoolean("ball", true) && (!boot || sp.getBoolean("autostart", false));
        boolean scenes = Scenes.get(this).anyOn();
        if (scenes) Scenes.get(this).start();
        if (ball && orb == null && canDraw(this)) addBall();
        if (!sp.getBoolean("ball", true)) removeBall();
        if (!ball && !scenes) { stopForeground(true); stopSelf(); }
        else TalkHost.get(this).standby();
        return START_STICKY;
    }

    @Override public void onDestroy() {
        if (instance == this) instance = null;
        unregisterReceiver(wake);
        ui.removeCallbacksAndMessages(null);
        removeBall();
        super.onDestroy();
    }

    /** 不登记前台服务的话，界面关掉几分钟后系统会把它停掉，锁车就不响了 */
    private void goForeground() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        NotificationChannel ch = new NotificationChannel("cartalk_ball", "悬浮球和场景音", NotificationManager.IMPORTANCE_MIN);
        ch.setShowBadge(false);
        nm.createNotificationChannel(ch);
        startForeground(20261129, new Notification.Builder(this, "cartalk_ball")
                .setSmallIcon(R.drawable.ic_mic)
                .setContentTitle("车外喊话正在待命")
                .setContentText("悬浮球和场景音需要它一直在后台")
                .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, BoardActivity.class), 0))
                .setOngoing(true).build());
    }

    // ---------------------------------------------------------------- 球

    /** 大小按屏幕短边算：1080 高的车机上是 160 / 200 / 250 像素，约 21 / 27 / 33 毫米 */
    private void measure() {
        DisplayMetrics m = new DisplayMetrics();
        wm.getDefaultDisplay().getRealMetrics(m);
        String t = sp.getString("ball_sz", "m");
        disc = Math.round(Math.min(m.widthPixels, m.heightPixels) * ("s".equals(t) ? 0.148f : "l".equals(t) ? 0.231f : 0.185f));
        win = Math.round(disc * 1.24f);
    }

    private int screenW() { return getResources().getDisplayMetrics().widthPixels; }
    private int screenH() { return getResources().getDisplayMetrics().heightPixels; }

    private static WindowManager.LayoutParams overlay(int w, int h) {
        WindowManager.LayoutParams p = new WindowManager.LayoutParams(w, h,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT);
        p.gravity = Gravity.TOP | Gravity.LEFT;
        return p;
    }

    private void addBall() {
        measure();
        Orb o = new Orb(this);
        o.setOnTouchListener(new Touch());
        lp = overlay(win, win);
        SharedPreferences pos = getSharedPreferences("cartalk_ball_pos", MODE_PRIVATE);
        boolean known = pos.getInt("screen_w", 0) == screenW() && pos.getInt("screen_h", 0) == screenH();
        lp.x = known ? pos.getInt("x", 0) : screenW();
        lp.y = known ? pos.getInt("y", 0) : (screenH() - win) / 2;
        clampToEdge();
        try {
            wm.addView(o, lp);
        } catch (Exception e) {
            Log.w(TAG, "悬浮球加不上: " + e);
            return;
        }
        orb = o;
        running = true;
        o.setVisibility(BoardActivity.isForeground() ? View.GONE : View.VISIBLE);
        redraw();
        Log.w(TAG, "悬浮球已显示，直径 " + disc + "px");
    }

    private void removeBall() {
        running = false;
        ui.removeCallbacks(tick);
        closePanel();
        if (orb != null) try { wm.removeView(orb); } catch (Exception ignore) { }
        orb = null;
    }

    private void clampToEdge() {
        int gap = 12 - (win - disc) / 2;         // 圆盘离屏幕边 12px，外圈可以伸出去
        lp.x = lp.x + win / 2 > screenW() / 2 ? screenW() - win - gap : gap;
        lp.y = Math.max(gap, Math.min(lp.y, screenH() - win - gap));
    }

    private void place() {
        try { wm.updateViewLayout(orb, lp); } catch (Exception ignore) { }
    }

    /** 大小改了就地换，圆心不动 */
    static void restyle() {
        final FloatBallService s = instance;
        if (s != null) s.ui.post(new Runnable() {
            @Override public void run() {
                if (s.orb == null) return;
                int cx = s.lp.x + s.win / 2, cy = s.lp.y + s.win / 2;
                s.measure();
                s.lp.width = s.lp.height = s.win;
                s.lp.x = cx - s.win / 2;
                s.lp.y = cy - s.win / 2;
                s.clampToEdge();
                s.place();
            }
        });
    }

    /** 界面开着时球收起来，退到后台再出现 */
    static void setBallVisible(final boolean show) {
        final FloatBallService s = instance;
        if (s != null) s.ui.post(new Runnable() {
            @Override public void run() {
                if (s.orb == null) return;
                s.orb.setVisibility(show ? View.VISIBLE : View.GONE);
                if (show) s.redraw(); else s.closePanel();
            }
        });
    }

    // ---------------------------------------------------------------- 状态与绘制

    private static final int IDLE = 0, WAIT = 1, TALK = 2, SOUND = 3, REC = 4;

    private int state() {
        if (RecShout.get(this).state() == RecShout.RECORDING) return REC;
        BallTalk t = BallTalk.CURRENT;
        if (BallTalk.isLive() && t != null) return t.isStarted() ? TALK : WAIT;
        return ExtPlayer.get().busy() ? SOUND : IDLE;
    }

    private final Runnable tick = new Runnable() {
        private String shown = "";
        @Override public void run() {
            if (orb == null || orb.getVisibility() != View.VISIBLE) return;
            int s = state();
            MusicEngine m = MusicEngine.peek();
            String now = s + "|" + (m != null && m.claims());
            boolean moving = s != IDLE;
            if (moving || !now.equals(shown)) orb.invalidate();
            shown = now;
            ui.postDelayed(this, moving ? 33 : 250);
        }
    };

    /** 马上重画一次，不等下一次轮询 */
    private void redraw() {
        ui.removeCallbacks(tick);
        ui.post(tick);
    }

    private final class Orb extends View {
        private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG), line = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF r = new RectF();
        private float level;

        Orb(Context c) {
            super(c);
            line.setStyle(Paint.Style.STROKE);
            line.setStrokeCap(Paint.Cap.ROUND);
            setContentDescription("车外喊话悬浮球");
        }

        @Override protected void onDraw(Canvas c) {
            float cx = getWidth() / 2f, R = disc / 2f, room = getWidth() / 2f - R;
            int s = state();
            /* 上得快下得慢，外圈才不会一闪一闪 */
            float lv = s == IDLE || s == SOUND ? 0 : LiveMeter.level();
            level = lv > level ? lv : level * 0.8f;
            if (level > 0.03f) {
                fill.setColor(s == REC ? 0x80FFFFFF : 0x80FF6A13);
                c.drawCircle(cx, cx, R + room * level, fill);
            }
            fill.setColor(s == TALK || s == SOUND ? ORANGE : s == REC ? WHITE : DARK);
            c.drawCircle(cx, cx, R, fill);
            if (s == IDLE || s == WAIT) {
                MusicEngine m = MusicEngine.peek();
                boolean song = m != null && m.claims();
                float w = s == WAIT || song ? R * 0.07f : 3;
                line.setColor(s == WAIT || song ? ORANGE : LINE);
                line.setStrokeWidth(w);
                c.drawCircle(cx, cx, R - w / 2, line);
            }
            int ink = s == TALK || s == SOUND || s == REC ? INK : s == WAIT ? ORANGE : WHITE;
            if (s == SOUND) {
                fill.setColor(ink);
                r.set(cx - R * 0.3f, cx - R * 0.3f, cx + R * 0.3f, cx + R * 0.3f);
                c.drawRoundRect(r, R * 0.07f, R * 0.07f, fill);
            } else {
                mic(c, cx, cx, R * 1.02f, ink);
            }
        }

        private void mic(Canvas c, float cx, float cy, float u, int color) {
            fill.setColor(color);
            line.setColor(color);
            line.setStrokeWidth(u * 0.09f);
            r.set(cx - u * 0.17f, cy - u * 0.52f, cx + u * 0.17f, cy + u * 0.1f);
            c.drawRoundRect(r, u * 0.17f, u * 0.17f, fill);
            r.set(cx - u * 0.32f, cy - u * 0.38f, cx + u * 0.32f, cy + u * 0.26f);
            c.drawArc(r, 8, 164, false, line);
            c.drawLine(cx, cy + u * 0.26f, cx, cy + u * 0.46f, line);
            c.drawLine(cx - u * 0.17f, cy + u * 0.48f, cx + u * 0.17f, cy + u * 0.48f, line);
        }
    }

    // ---------------------------------------------------------------- 手势

    private final class Touch implements View.OnTouchListener {
        private float downX, downY;
        private int startX, startY;
        private boolean moved, held;
        private long lastTap;

        private final Runnable hold = new Runnable() {
            @Override public void run() {
                held = true;
                beginHold();
                redraw();
            }
        };
        private final Runnable tap = new Runnable() { @Override public void run() { onTap(); redraw(); } };

        @Override public boolean onTouch(View v, MotionEvent e) {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    downX = e.getRawX();
                    downY = e.getRawY();
                    startX = lp.x;
                    startY = lp.y;
                    moved = held = false;
                    v.setScaleX(0.94f);
                    v.setScaleY(0.94f);
                    /* 车外正在响时按住没有意义，松手就停 */
                    if (state() == IDLE) ui.postDelayed(hold, HOLD_MS);
                    return true;

                case MotionEvent.ACTION_MOVE: {
                    if (held) return true;
                    float dx = e.getRawX() - downX, dy = e.getRawY() - downY;
                    if (!moved && Math.max(Math.abs(dx), Math.abs(dy)) > disc / 9f) {
                        moved = true;
                        ui.removeCallbacks(hold);
                    }
                    if (moved) {
                        lp.x = startX + (int) dx;
                        lp.y = startY + (int) dy;
                        place();
                    }
                    return true;
                }

                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    ui.removeCallbacks(hold);
                    v.setScaleX(1f);
                    v.setScaleY(1f);
                    if (held) endHold();
                    else if (moved) dropped();
                    else if (e.getActionMasked() == MotionEvent.ACTION_UP) tapped();
                    return true;

                default:
                    return false;
            }
        }

        private void tapped() {
            boolean twice = sp.getString("ball_dbl", "").length() > 0 && state() == IDLE;
            if (!twice) { tap.run(); return; }
            long now = System.currentTimeMillis();
            ui.removeCallbacks(tap);
            if (now - lastTap < DOUBLE_MS) {
                lastTap = 0;
                TalkHost.get(FloatBallService.this).playQuick();
            } else {
                lastTap = now;
                ui.postDelayed(tap, DOUBLE_MS);
            }
        }

        private void dropped() {
            clampToEdge();
            place();
            getSharedPreferences("cartalk_ball_pos", MODE_PRIVATE).edit().putInt("x", lp.x).putInt("y", lp.y)
                    .putInt("screen_w", screenW()).putInt("screen_h", screenH()).apply();
        }
    }

    private void onTap() {
        int s = state();
        if (s == TALK || s == WAIT) { BallTalk.endCurrent(); return; }
        if (s == SOUND) { TalkHost.get(this).stopSound(); return; }
        if (s == REC) { endHold(); return; }
        TalkHost h = TalkHost.get(this);
        if ("talk".equals(sp.getString("ball_tap", "open"))) {
            if (h.recMode()) beginHold(); else h.talk(BallTalk.LATCH, "ball");
        } else {
            startActivity(new Intent(this, BoardActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT));
        }
    }

    private void beginHold() {
        closePanel();
        TalkHost h = TalkHost.get(this);
        if (!h.recMode()) { h.talk(BallTalk.HOLD, "ball"); return; }
        try { RecShout.get(this).start(); }
        catch (Exception e) { h.notice(e.getMessage()); }
    }

    private void endHold() {
        BallTalk.endCurrent();
        final RecShout r = RecShout.get(this);
        if (r.state() != RecShout.RECORDING) return;
        new Thread(new Runnable() {
            @Override public void run() {
                r.stop();                 // 等降噪处理完
                ui.post(new Runnable() {
                    @Override public void run() {
                        if (r.state() == RecShout.READY) openPanel();
                        else TalkHost.get(FloatBallService.this).notice(r.error());
                    }
                });
            }
        }, "ball-rec-stop").start();
    }

    // ---------------------------------------------------------------- 录好以后

    private final Runnable hidePanel = new Runnable() {
        @Override public void run() {
            if (RecShout.get(FloatBallService.this).previewing()) ui.postDelayed(this, 5000); else closePanel();
        }
    };
    /** 听的时候「听一遍」变成「停」 */
    private final Runnable paintPanel = new Runnable() {
        @Override public void run() {
            if (panel == null) return;
            hear.setText(RecShout.get(FloatBallService.this).previewing() ? "停" : "听一遍");
            ui.postDelayed(this, 200);
        }
    };
    private TextView hear;

    private void openPanel() {
        closePanel();
        if (orb == null || orb.getVisibility() != View.VISIBLE) return;
        final RecShout rec = RecShout.get(this);
        final int bw = Math.round(disc * 1.05f), bh = Math.round(disc * 0.68f), pad = Math.round(disc * 0.12f);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(pad, pad, pad, pad);
        box.setBackground(round(0xFF1B1E22, disc * 0.16f));
        TextView t = label(String.format(java.util.Locale.US, "录好了，%.1f 秒", rec.durMs() / 1000f), 0xFFB4BAC2, disc * 0.15f);
        t.setPadding(pad / 2, 0, 0, pad);
        t.setGravity(Gravity.LEFT);
        box.addView(t);
        LinearLayout row = new LinearLayout(this);
        String[] names = {"听一遍", "播给车外", "不要了"};
        for (int i = 0; i < 3; i++) {
            final int which = i;
            TextView b = label(names[i], i == 1 ? INK : WHITE, disc * 0.18f);
            b.setBackground(round(i == 1 ? ORANGE : 0xFF2B3036, disc * 0.1f));
            if (i == 0) hear = b;
            b.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    ui.removeCallbacks(hidePanel);
                    if (which == 0) { rec.togglePreview(); ui.postDelayed(hidePanel, 30000); return; }
                    closePanel();
                    if (which == 1) TalkHost.get(FloatBallService.this).sendTake();
                    else rec.discard();
                }
            });
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(bw, bh);
            if (i > 0) p.leftMargin = pad / 2;
            row.addView(b, p);
        }
        box.addView(row);
        box.measure(View.MeasureSpec.UNSPECIFIED, View.MeasureSpec.UNSPECIFIED);
        WindowManager.LayoutParams p = overlay(box.getMeasuredWidth(), box.getMeasuredHeight());
        boolean right = lp.x + win / 2 > screenW() / 2;
        p.x = right ? lp.x - p.width - pad / 2 : lp.x + win + pad / 2;
        p.y = Math.max(12, Math.min(lp.y + (win - p.height) / 2, screenH() - p.height - 12));
        try { wm.addView(box, p); } catch (Exception e) { Log.w(TAG, "面板加不上: " + e); return; }
        panel = box;
        ui.post(paintPanel);
        ui.postDelayed(hidePanel, 30000);        // 不理它就收起来，录音留着，打开界面还能用
    }

    private void closePanel() {
        ui.removeCallbacks(hidePanel);
        ui.removeCallbacks(paintPanel);
        if (panel == null) return;
        try { wm.removeView(panel); } catch (Exception ignore) { }
        panel = null;
        RecShout.get(this).stopPreview();
    }

    private TextView label(String text, int color, float px) {
        TextView t = new TextView(this);
        t.setText(text);
        t.setTextColor(color);
        t.setTextSize(android.util.TypedValue.COMPLEX_UNIT_PX, px);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setGravity(Gravity.CENTER);
        return t;
    }

    private static GradientDrawable round(int color, float radius) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(radius);
        return g;
    }
}
