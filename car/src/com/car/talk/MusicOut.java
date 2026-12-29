package com.car.talk;

import java.io.IOException;

/**
 * 把一条 MixTrack 持续送到车外。两种实现：
 *   ExtStream —— 一个播放进程从头放到尾，中间不断音；人声直接改写还没播到的部分。
 *   PieceOut  —— 一片一片接着放，老的已验证方式，前者用不了时才用（自检没过、车外放不下整段）。
 * 位置单位与 MixTrack 相同（曲子里的字节）。
 */
interface MusicOut {
    /** 连接并备好开头几秒，返回后随时可以 launch */
    void open() throws IOException;
    /** 让车外真正开始出声 */
    void launch() throws IOException;
    /** 车外此刻听到的位置；还没开始时是起点 */
    int heardByte();
    /** 现在叠声音，最早能落在哪个位置 */
    int earliestByte();
    /** 叠一段声音；返回来不及叠上的毫秒数（0 = 全部赶上） */
    int overlay(byte[] pcm, int atByte, boolean duck);
    /** 去掉还没播到的叠加声音（停掉正在歌上响的音效） */
    void clearOverlay();
    /** 车外音乐音量，1~2 秒内生效 */
    void setGain(double gain);
    /** 曲子从这里起换了新的（换调、换伴奏），后面的重新送 */
    void redo(int atByte);
    /** 车外还在放吗。会真的去问一次，隔几秒问一次就够 */
    boolean checkAlive();
    void stop();
}
