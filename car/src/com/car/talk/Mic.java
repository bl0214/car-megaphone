package com.car.talk;

import java.io.IOException;

/** 声音从哪里来：车机自己的麦克风（{@link CarMic}），或者连着的手机（{@link PhoneMic}）。都是 16 kHz 单声道 16 位 */
interface Mic {
    int RATE = 16000;
    /** 一句说完了，后面要歇一会儿 */
    int GAP = -2;

    /** 读到多少字节；0 = 这会儿没有；GAP 见上。断了就抛异常，原因可以直接给人看 */
    int read(byte[] buf) throws IOException;

    /** 第 frame 个采样进麦克风的时刻（System.nanoTime 时基）。read = 目前总共读了多少个采样 */
    long nano(long frame, long read);

    void close();
}
