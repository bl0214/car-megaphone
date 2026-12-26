package com.car.talk;

import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.AudioTimestamp;
import android.media.MediaRecorder;

import java.io.IOException;

/** 车机自己的麦克风 */
final class CarMic implements Mic {
    private final AudioRecord rec;
    private final AudioTimestamp ts = new AudioTimestamp();

    CarMic() throws IOException {
        int min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        rec = new AudioRecord(MediaRecorder.AudioSource.MIC, RATE, AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT, Math.max(1280, min) * 4);
        if (rec.getState() != AudioRecord.STATE_INITIALIZED) {
            rec.release();
            throw new IOException("麦克风正被别的软件占用");
        }
        rec.startRecording();
    }

    @Override public int read(byte[] buf) throws IOException {
        int n = rec.read(buf, 0, buf.length);
        if (n < 0) throw new IOException("麦克风中断了");
        return n;
    }

    @Override public long nano(long frame, long read) {
        if (rec.getTimestamp(ts, AudioTimestamp.TIMEBASE_MONOTONIC) == AudioRecord.SUCCESS && ts.nanoTime > 0) {
            return ts.nanoTime + (frame - ts.framePosition) * 1000000000L / RATE;
        }
        return System.nanoTime() - (read - frame) * 1000000000L / RATE;
    }

    @Override public void close() {
        try { rec.stop(); } catch (Exception ignore) { }
        rec.release();
    }
}
