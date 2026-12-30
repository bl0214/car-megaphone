package com.car.talk;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.AudioTrack;

import com.car.talk.link.Log;

import java.util.HashSet;

/** 车内提示音、演练和声浪共用一次临时媒体焦点。歌曲和唱歌有各自的播放控制。 */
final class CabinAudio {
    private static AudioManager manager;
    private static volatile boolean compatible;
    private static final HashSet<AudioTrack> tracks = new HashSet<AudioTrack>();
    private static AudioFocusRequest focus;
    private static AudioManager.OnAudioFocusChangeListener active;
    private static String reason = "还没试过";
    private static int state;

    static synchronized void init(Context c, boolean on) {
        manager = (AudioManager) c.getApplicationContext().getSystemService(Context.AUDIO_SERVICE);
        compatible = on;
    }

    static boolean compatible() { return compatible; }

    /** 已有音乐时沿用混播，避免有的车机停掉原来的歌。兼容模式由车主明确开启。 */
    static boolean need(boolean compat, boolean music, int mode) {
        return mode == AudioManager.MODE_NORMAL && (compat || !music);
    }

    static synchronized void attach(AudioTrack t) {
        if (manager == null) return;
        if (tracks.isEmpty()) {
            state = AudioManager.AUDIOFOCUS_GAIN;
            try {
                boolean music = manager.isMusicActive();
                int mode = manager.getMode();
                if (!need(compatible, music, mode)) reason = mode == AudioManager.MODE_NORMAL ? "与音乐混播" : "通话中，不申请";
                else {
                    final int kind = compatible ? AudioManager.AUDIOFOCUS_GAIN_TRANSIENT : AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK;
                    AudioManager.OnAudioFocusChangeListener listener = new AudioManager.OnAudioFocusChangeListener() {
                        @Override public void onAudioFocusChange(int change) {
                            synchronized (CabinAudio.class) {
                                if (focus == null || active != this) return;
                                state = change;
                                for (AudioTrack a : tracks) adjust(a);
                                Log.w("CabinAudio", "焦点变化 " + change);
                            }
                        }
                    };
                    AudioFocusRequest request = new AudioFocusRequest.Builder(kind)
                            .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                            .setOnAudioFocusChangeListener(listener).build();
                    if (manager.requestAudioFocus(request) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
                        active = listener;
                        focus = request;
                        reason = compatible ? "兼容，已获得" : "自动，已获得";
                    } else reason = "未获得，沿用媒体混播";
                }
            } catch (RuntimeException e) { reason = "焦点不可用 " + e.getClass().getSimpleName(); }
            Log.w("CabinAudio", status());
        }
        tracks.add(t);
        adjust(t);
    }

    private static void adjust(AudioTrack a) {
        try { a.setVolume(state > 0 ? 1f : state == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK ? .2f : 0f); }
        catch (RuntimeException ignore) { }
    }

    static synchronized boolean lost() { return focus != null && state == AudioManager.AUDIOFOCUS_LOSS; }

    static synchronized void detach(AudioTrack t) {
        if (!tracks.remove(t) || !tracks.isEmpty() || focus == null) return;
        AudioFocusRequest old = focus;
        focus = null;
        active = null;
        try { manager.abandonAudioFocusRequest(old); } catch (RuntimeException ignore) { }
    }

    static synchronized String status() {
        String s = "车内音效" + (compatible ? "兼容" : "自动") + "，焦点 " + reason + " (" + state + ")";
        if (manager == null) return s;
        try {
            int m = AudioManager.STREAM_MUSIC;
            return s + "，媒体 " + manager.getStreamVolume(m) + "/" + manager.getStreamMaxVolume(m)
                    + "，静音 " + manager.isStreamMute(m) + "，模式 " + manager.getMode() + "，正在播放 " + manager.isMusicActive();
        } catch (RuntimeException e) { return s + "，系统音量不可读"; }
    }
}
