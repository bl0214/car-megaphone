package com.car.talk.link;

/**
 * 背景图放在画面的哪里。和界面里 back.js 的 Fit 是同一套算法：取景框里看到的，就是铺上去的样子。
 */
public final class Fit {
    private Fit() { }

    /**
     * @param w  图的大小
     * @param W  画面的大小
     * @param cx 图上哪一点放在画面正中间，0~1。图比画面小、贴着边放时会超出这个范围
     * @param z  放大倍数。1 = 刚好铺满，再小就露出边
     * @return 左、上、宽、高
     */
    public static float[] place(float w, float h, float W, float H, float cx, float cy, float z) {
        float k = Math.max(W / w, H / h) * z, sw = w * k, sh = h * k;
        return new float[]{at(sw, W, cx), at(sh, H, cy), sw, sh};
    }

    /** 比画面大的不许拉出边来，比画面小的不许跑出去 */
    private static float at(float size, float room, float c) {
        float p = room / 2 - c * size;
        return size >= room ? Math.min(0, Math.max(room - size, p)) : Math.max(0, Math.min(room - size, p));
    }

    /** 四边有没有露出来 */
    public static boolean gap(float[] p, float W, float H) { return p[2] < W - 0.5f || p[3] < H - 0.5f; }
}
