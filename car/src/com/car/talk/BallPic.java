package com.car.talk;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Shader;
import android.util.Base64;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;

/** 悬浮球上用户自己的图片：裁成圆形存一份 */
final class BallPic {
    private static final int SIZE = 320;
    private static Bitmap shown;
    private static String page;

    private BallPic() { }

    private static File file(Context c) { return new File(c.getFilesDir(), "ball.png"); }

    static synchronized boolean on(Context c) { return file(c).isFile(); }

    static synchronized void clear(Context c) {
        file(c).delete();
        shown = null;
        page = null;
        FloatBallService.restyle();
    }

    static synchronized void set(Context c, byte[] raw) throws IOException {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(raw, 0, raw.length, o);
        int side = Math.min(o.outWidth, o.outHeight);
        if (side < 32) throw new IOException("图片打不开，请换一张 JPG 或 PNG");
        o.inJustDecodeBounds = false;
        o.inSampleSize = Math.max(1, side / SIZE);
        Bitmap b = BitmapFactory.decodeByteArray(raw, 0, raw.length, o);
        if (b == null) throw new IOException("图片打不开，请换一张 JPG 或 PNG");
        Bitmap r = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888);
        float k = SIZE / (float) Math.min(b.getWidth(), b.getHeight());
        Matrix m = new Matrix();
        m.setScale(k, k);
        m.postTranslate((SIZE - b.getWidth() * k) / 2, (SIZE - b.getHeight() * k) / 2);
        BitmapShader s = new BitmapShader(b, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        s.setLocalMatrix(m);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        p.setShader(s);
        new Canvas(r).drawCircle(SIZE / 2f, SIZE / 2f, SIZE / 2f, p);
        FileOutputStream f = new FileOutputStream(file(c));
        try { r.compress(Bitmap.CompressFormat.PNG, 100, f); } finally { f.close(); }
        shown = r;
        page = null;
        FloatBallService.restyle();
    }

    /** 没设过返回 null */
    static synchronized Bitmap get(Context c) {
        if (shown == null && on(c)) shown = BitmapFactory.decodeFile(file(c).getPath());
        return shown;
    }

    /** 给设置页预览用 */
    static synchronized String dataUrl(Context c) {
        if (!on(c)) return "";
        if (page == null) {
            try {
                ByteArrayOutputStream o = new ByteArrayOutputStream();
                FileInputStream in = new FileInputStream(file(c));
                try {
                    byte[] b = new byte[16384];
                    for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
                } finally { in.close(); }
                page = "data:image/png;base64," + Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP);
            } catch (IOException e) { return ""; }
        }
        return page;
    }
}
