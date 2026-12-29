package com.car.talk;

import java.util.Locale;
import java.util.regex.Pattern;

/**
 * 认哪些声音文件，看后缀名。车机的解码器各家不一样（WMA、APE 有的能放有的不能），
 * 所以这里只管「可以试」，解不开时再说清楚是哪种格式。手机端 ui.js、网页 upload.html 用的是同一份，自检会比。
 */
final class Formats {
    private Formats() { }

    /** 只有声音的 */
    static final String AUDIO = "mp3|m4a|aac|wav|flac|ogg|opus|wma|ape|amr|aiff|aif|aifc|caf|au|snd|m4r|m4b|oga|mka|mp2|3ga|awb|mid|midi";
    /** 有画面的。当音效用时只取里面的声音，当歌放时画面在大屏上看 */
    static final String VIDEO = "mp4|m4v|mov|3gp|mkv|webm|ts|m2ts|mts|mpg|mpeg|vob|avi|flv|wmv";
    /** 音乐软件加过密的，只有它自己能放 */
    static final String LOCKED = "ncm|kgma?|kgg|vpr|kwm|qmc\\w*|mflac\\w*|mgg\\w*|bkc\\w*|tkm|tm[0236]|x[23]?m";

    private static final Pattern SONG = suffix(AUDIO + "|mp4|3gp"), SOUND = suffix(AUDIO), ANY = suffix(AUDIO + "|" + VIDEO), FILM = suffix(VIDEO), LOCK = suffix(LOCKED), USUAL = suffix("mp3|m4a|aac|wav|flac|ogg|opus|amr|mp4|3gp");
    private static Pattern suffix(String of) { return Pattern.compile("(?i)(.+)\\.(?:" + of + ")"); }

    /** 挑音效时列出来的 */
    static boolean song(String name) { return SONG.matcher(name).matches(); }
    /** 能当歌放的，带画面的也算 */
    static boolean tune(String name) { return ANY.matcher(name).matches(); }
    static boolean film(String name) { return FILM.matcher(name).matches(); }

    private static final Pattern RECORDER = Pattern.compile("(?i).*/(dcim|dvr|cardv|camera|normal|event|emr|sos|parking|park|record(ing|er|s)?|carcam|行车记录仪?)/.*"),
            STAMP = Pattern.compile("(?i)([a-z]{1,5}[_-]?)?[\\d _.-]{6,}[a-z]{0,2}");
    /** 行车记录仪、相机录的，名字只有日期和编号，不是歌 */
    static boolean dashcam(String path) {
        String n = path.substring(path.lastIndexOf('/') + 1);
        return film(n) && (RECORDER.matcher(path).matches() || STAMP.matcher(bare(n)).matches());
    }
    /** 一首歌的画面最长 15 分钟，再长的多半是电影、演唱会。不知道多长的看大小 */
    static boolean movie(String path, int ms, long size) { return film(path) && (ms > 900000 || ms == 0 && size > 600L << 20); }

    /** 用户自己挑来的，加密的不用试了。@return 原因，不是加密的就是空 */
    static String locked(String name) { return LOCK.matcher(name).matches() ? "这是加密的歌曲，只能在原来的音乐软件里播放。请换成 MP3、M4A 等格式" : ""; }
    /** 当歌存的只收认得的。@return 不收的原因，收就是空 */
    static String no(String name) {
        String why = locked(name);
        return why.length() > 0 || ANY.matcher(name).matches() ? why : "不支持" + kind(name) + "，请用 MP3、M4A、WAV、FLAC 等";
    }

    /** 试过了，打不开：常见的格式多半是文件坏了，别的是车机没有这种解码器 */
    static String bad(String name) { return USUAL.matcher(name).matches() ? "文件打不开，可能不是音频或不完整" : "车机解不开" + kind(name) + "，请转成 " + (film(name) ? "MP4" : "MP3"); }

    /** 打开了，但找不到能解的声音。只有声音的文件不会真没有声音，是车机不认里面的编码，M4A 里常见的是苹果无损 */
    static String mute(String name) {
        return !SOUND.matcher(name).matches() ? "文件里没有声音" : name.matches("(?i).*\\.m4[abr]") ? "车机解不开这个 M4A，可能是苹果无损格式，请转成 MP3" : "车机解不开" + kind(name) + "，请转成 MP3";
    }

    private static String kind(String name) {
        int dot = name == null ? -1 : name.lastIndexOf('.');
        String e = dot < 0 ? "" : name.substring(dot + 1);
        return e.matches("\\w{1,6}") && !e.equals("tmp") ? " " + e.toUpperCase(Locale.US) + " 格式" : "这种格式";
    }

    /** 去掉后缀的名字 */
    static String bare(String name) {
        java.util.regex.Matcher m = ANY.matcher(name);
        return m.matches() ? m.group(1) : name;
    }
}
