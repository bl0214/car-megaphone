package com.car.talk.link;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * 把自己目录里的一个文件递给别的软件：安装包给系统安装器，日志包给微信这类分享对象。
 * 对方读不了软件自己的目录，所以要有它。只给 files/give/ 这一层，只能读，
 * 而且只有我们点名允许的那个软件、那一个文件才打得开（清单里 exported=false）。
 */
public final class Give extends ContentProvider {
    public static File dir(Context c) {
        File d = new File(c.getFilesDir(), "give");
        d.mkdirs();
        return d;
    }

    public static Uri uri(Context c, File f) {
        return new Uri.Builder().scheme("content").authority(c.getPackageName() + ".give").appendPath(f.getName()).build();
    }

    private File find(Uri u) {
        String n = u.getPathSegments().size() == 1 ? u.getLastPathSegment() : null;
        if (n == null || n.startsWith(".") || n.indexOf('/') >= 0 || n.indexOf('\\') >= 0) return null;
        File f = new File(dir(getContext()), n);
        return f.isFile() ? f : null;
    }

    @Override public boolean onCreate() { return true; }

    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        File f = find(u);
        if (f == null || !"r".equals(mode)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public String getType(Uri u) {
        String n = String.valueOf(u.getLastPathSegment());
        return n.endsWith(".apk") ? "application/vnd.android.package-archive" : n.endsWith(".zip") ? "application/zip" : "application/octet-stream";
    }

    /** 对方要问文件叫什么、有多大 */
    @Override public Cursor query(Uri u, String[] want, String sel, String[] args, String order) {
        File f = find(u);
        String[] cols = want == null ? new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE} : want;
        MatrixCursor c = new MatrixCursor(cols, 1);
        if (f == null) return c;
        Object[] row = new Object[cols.length];
        for (int i = 0; i < cols.length; i++) row[i] = OpenableColumns.DISPLAY_NAME.equals(cols[i]) ? f.getName() : OpenableColumns.SIZE.equals(cols[i]) ? (Object) f.length() : null;
        c.addRow(row);
        return c;
    }

    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
