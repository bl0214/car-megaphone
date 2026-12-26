package com.car.talk;

import android.content.Context;
import android.content.pm.PackageManager;

/**
 * ICCOA Carlink：原车长按语音键默认由它接走，可能和长按喊话一起出来。
 * 普通应用没有权限停用它，这里只看它开着没有，要停用由用户到系统的应用信息页里点。
 */
final class Iccoa {
    static final String PKG = "com.beantechs.linkfusion";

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
