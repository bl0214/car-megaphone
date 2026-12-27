package com.car.talk;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 把一段声音变成「可以直接送去播」的样子：响度、音量、采样率一次做完。
 * 实时喊话不走这里（要一片一片来，见 BallTalk、LiveLoud）。
 */
final class Render {
    private static final int KEEP = 6 << 20;
    /** 场景音每 45 秒核对一次、倒车音一遍遍重复，不用每次都重算 */
    private static final Map<String, byte[]> cache = new LinkedHashMap<String, byte[]>(16, 0.75f, true);
    private static int held = 0;

    private Render() { }

    /** 音量档位 0~10 → 倍数。按耳朵的感觉分档：10 档是最大，7 档只小 1.5 dB，1 档小 12 dB */
    static double gain(int level) {
        double[] db = {-99, -12, -9.5, -7.5, -5.5, -4, -2.7, -1.5, -0.9, -0.4, 0};
        return level <= 0 ? 0 : Math.pow(10, db[Math.min(10, level)] / 20);
    }

    /**
     * @param vol  0~1
     * @param push 音效再往限幅器里推多少倍；说话声按 Loud.strength 处理，不看这个
     * @param rate 要送去的采样率
     */
    static byte[] out(Clip c, double vol, double push, int rate) {
        String key = c.no + "/" + vol + "/" + (c.voice ? Loud.strength : push) + "/" + rate;
        synchronized (cache) {
            byte[] p = cache.get(key);
            if (p != null) return p;
        }
        double[] x = Rates.doubles(c.pcm);
        if (c.voice) x = Loud.whole(x, c.rate);
        else scale(x, full(x) * push);          // 不分频段压，音色不变
        x = Loud.Limiter.run(Rates.convert(x, c.rate, rate), rate);
        scale(x, Math.min(1.6, full(x)) * vol); // 压完还没到顶的，补到顶
        byte[] p = Rates.bytes(x);
        if (p.length < KEEP / 3) synchronized (cache) {
            if (cache.put(key, p) == null) held += p.length;
            for (java.util.Iterator<byte[]> it = cache.values().iterator(); held > KEEP; it.remove()) held -= it.next().length;
        }
        return p;
    }

    /** 车里试听：不压响度，只归一 */
    static byte[] cabin(Clip c) { return cabin(c, 0.8); }

    /** @param vol 0~1，车里的提醒按场景音量走 */
    static byte[] cabin(Clip c, double vol) {
        double[] x = Rates.doubles(c.pcm);
        scale(x, full(x) * vol);
        return Rates.bytes(x);
    }

    /** 拉到满幅要乘多少；几乎没有声音的不拉 */
    private static double full(double[] x) {
        double p = 0;
        for (double v : x) p = Math.max(p, Math.abs(v));
        return p < 0.002 ? 1 : Loud.Limiter.CEIL / p;
    }

    private static void scale(double[] x, double k) { for (int i = 0; i < x.length; i++) x[i] *= k; }
}
