package com.car.talk;

import android.content.Context;
import android.content.pm.PackageManager;

/**
 * ICCOA Carlink：原车长按语音键默认由它接走。它是系统自带的，停用不了，不用停用：
 * HardKeyBinderMonitor 接上以后长按到不了它那里。没接上时它会和喊话一起弹出来，这里看它在不在，好提醒用户。
 */
final class Iccoa {
    private static final String PKG = "com.beantechs.linkfusion";

    private Iccoa() { }

    static boolean isEnabled(Context ctx) {
        try {
            int s = ctx.getPackageManager().getApplicationEnabledSetting(PKG);
            return s == PackageManager.COMPONENT_ENABLED_STATE_ENABLED || s == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT;
        } catch (RuntimeException notInstalled) {
            return false;
        }
    }
}
