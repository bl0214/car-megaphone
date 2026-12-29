package com.car.talk;

/**
 * 歌从解码出来到放出去的这一段：去原唱 → 升降调。左右声道交错，一帧 = 左右各一个。
 * 进来第几帧，出去还是第几帧，所以画面、歌词、进度都不用跟着调。
 */
final class SongPipe {
    /** 换了位置以后，提前这么多帧开始喂，算法才热得起来，接上去听不出 */
    static final int EARLY = 8192;

    final NoVoice cut;
    final KeyShift key;
    private long next, from;

    /** 出来的声音；第一帧是第 first 帧 */
    float[] out = new float[0];
    int frames;
    long first;

    SongPipe(int hz) { cut = new NoVoice(hz); key = new KeyShift(hz); }

    void tone(int mode, int half) { cut.mode(mode); key.key(half); }

    /** 从头来。@param in 接下来喂的是第几帧 @param want 从第几帧开始要，前面的不要 */
    void start(long in, long want) {
        cut.reset();
        key.reset();
        next = in - NoVoice.LATE;
        from = want;
    }

    /** 接下来出去的是第几帧 */
    long due() { return Math.max(next, from); }

    void feed(float[] x, int n) {
        cut.feed(x, n);
        key.feed(cut.out, cut.frames);
        give();
    }

    /** 歌放完了，把里面剩下的都拿出来 */
    void flush() {
        cut.flush();
        key.feed(cut.out, cut.frames);
        give();
        float[] a = java.util.Arrays.copyOf(out, frames * 2);
        long f = first;
        key.flush();
        give();
        out = java.util.Arrays.copyOf(a, a.length + frames * 2);
        System.arraycopy(key.out, (key.frames - frames) * 2, out, a.length, frames * 2);
        frames += a.length / 2;
        if (a.length > 0) first = f;
    }

    private void give() {
        int skip = (int) Math.max(0, Math.min(key.frames, from - next));
        frames = key.frames - skip;
        first = next + skip;
        next += key.frames;
        if (out.length < frames * 2) out = new float[frames * 3];
        System.arraycopy(key.out, skip * 2, out, 0, frames * 2);
    }
}
