package com.car.talk;

import com.car.talk.UsbSpeaker.VoiceRoute;

/** 模拟唱到一半插拔声卡，以及伴奏和声卡热插拔回调先后到达。 */
public class UsbRouteCheck {
    private static void check(boolean ok, String what) {
        if (!ok) throw new AssertionError(what);
    }

    public static void main(String[] args) {
        int a = 10, b = 21;
        VoiceRoute road = UsbSpeaker.voiceRoute(false, false, -1, -1);
        check(road == VoiceRoute.ROAD && !road.keepUsb(a, -1), "独唱拔掉声卡后关闭 USB");
        VoiceRoute solo = UsbSpeaker.voiceRoute(false, false, -1, a);
        check(solo == VoiceRoute.USB && solo.keepUsb(a, a), "独唱插入声卡后只走 USB");
        check(!UsbSpeaker.voiceRoute(false, false, -1, b).keepUsb(a, b), "独唱换卡时丢掉旧音轨");
        VoiceRoute mix = UsbSpeaker.voiceRoute(true, false, -1, a);
        check(mix == VoiceRoute.MIX && !mix.keepUsb(a, a), "原车伴奏时插入声卡仍然跟歌走");
        check(UsbSpeaker.voiceRoute(false, true, a, a) == VoiceRoute.USB, "人声和伴奏用同一块声卡");
        check(UsbSpeaker.voiceRoute(false, true, a, -1) == VoiceRoute.WAIT, "伴奏声卡拔掉时不转到原车喇叭");
        check(UsbSpeaker.voiceRoute(false, true, a, b) == VoiceRoute.WAIT, "等伴奏换卡再送人声");
        check(UsbSpeaker.voiceRoute(false, true, -1, -1) == VoiceRoute.WAIT, "伴奏设备还没就绪");
        check(UsbSpeaker.voiceRoute(false, true, b, b) == VoiceRoute.USB, "伴奏换卡后恢复人声");
        System.out.println("USB 人声路由检查全部通过");
    }
}
