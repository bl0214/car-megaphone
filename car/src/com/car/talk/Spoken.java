package com.car.talk;

import java.io.ByteArrayOutputStream;

/**
 * 边说边播时，把说的话一句句分出来，好留进最近说过的 10 句（{@link Takes}）。
 * 按住说的，松手才算一句；一直开着的，停下来两秒算一句说完。没人说话的不留。
 */
final class Spoken {
    interface Ear { void one(byte[] raw16k); }

    /** 一句最长留这么多毫秒，再长的只留前面 */
    static final int MOST_MS = 60000;
    private static final int BYTES_MS = Mic.RATE * 2 / 1000, STILL = 2000 * BYTES_MS, HALF = 480 * BYTES_MS, MOST = MOST_MS * BYTES_MS;

    private final Ear ear;
    private ByteArrayOutputStream said = new ByteArrayOutputStream();
    /** 开口前的半秒：一句话的头可能在里面 */
    private byte[] before = new byte[0];
    private int still;

    Spoken(Ear ear) { this.ear = ear; }

    /** @param whole 按住说的：中间停顿也算同一句 */
    void feed(byte[] pcm, boolean spoke, boolean whole) {
        if (!spoke && said.size() == 0) {
            int keep = pcm.length >= HALF ? 0 : Math.min(before.length, HALF - pcm.length);
            byte[] b = java.util.Arrays.copyOfRange(before, before.length - keep, before.length + pcm.length);
            System.arraycopy(pcm, 0, b, keep, pcm.length);
            before = b;
            return;
        }
        if (said.size() == 0) said.write(before, 0, before.length);
        if (said.size() < MOST) said.write(pcm, 0, pcm.length);
        still = spoke ? 0 : still + pcm.length;
        if (!whole && still >= STILL) cut();
    }

    /** 这一句到此为止 */
    void cut() {
        byte[] b = said.toByteArray();
        said = new ByteArrayOutputStream();
        before = new byte[0];
        still = 0;
        if (b.length > 0) ear.one(b);
    }
}
