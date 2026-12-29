package com.car.talk;

import java.io.UnsupportedEncodingException;
import java.text.Collator;
import java.util.Locale;

/** 拼音首字母，点歌时找歌用：青花瓷 → QHC。多音字只认最常用的那个音 */
final class Initials {
    private static final String ABC = "ABCDEFGHJKLMNOPQRSTWXYZ";
    /** 国标一级汉字按拼音排，每个字母从哪个编码开始；最后一个是到哪里为止 */
    private static final int[] AT = {45217, 45253, 45761, 46318, 46826, 47010, 47297, 47614, 48119, 49062, 49324, 49896, 50371, 50614, 50622, 50906, 51387, 51446, 52218, 52698, 52980, 53689, 54481, 55290};
    /** 别的汉字按系统的拼音排序看落在哪两个字之间：每个字母最靠前的那个字 */
    private static final String FIRST = "阿八嚓哒妸发旮哈讥咔垃痳拏噢妑七呥扨它穵夕丫帀";
    private static Collator order;

    static synchronized String of(String s) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c < 128) { if (Character.isLetterOrDigit(c)) b.append(Character.toUpperCase(c)); }
            else if (c >= 0x4E00 && c <= 0x9FFF) b.append(one(c));
        }
        return b.toString();
    }

    private static char one(char c) {
        String s = String.valueOf(c);
        try {
            byte[] g = s.getBytes("GBK");
            int v = g.length == 2 ? (g[0] & 255) << 8 | g[1] & 255 : 0;
            if (v >= AT[0] && v < AT[AT.length - 1] && (v & 255) > 160) for (int i = ABC.length() - 1; ; i--) if (v >= AT[i]) return ABC.charAt(i);
        } catch (UnsupportedEncodingException ignore) { }
        if (order == null) order = Collator.getInstance(Locale.CHINA);
        for (int i = ABC.length() - 1; i > 0; i--) if (order.compare(FIRST.substring(i, i + 1), s) <= 0) return ABC.charAt(i);
        return 'A';
    }
}
