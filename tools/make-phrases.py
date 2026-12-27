"""合成行车语：男声女声各一套，存成 car/assets/say/{f,m}/<编号>.ogg 和 index.json。

用法: python tools/make-phrases.py <kokoro-multi-lang-v1_1 目录>
语音模型是 Kokoro-82M-v1.1-zh（Apache 2.0），用 sherpa-onnx 跑；装依赖: pip install sherpa-onnx soundfile numpy
改了句子重新跑一遍就行，没改的不会重做；--all 全部重做，--only f 只做一套（两套可以同时跑）。
"""
import json, os, sys
import numpy as np, sherpa_onnx, soundfile as sf

# 编号, 按钮上的字, 说的话, 分组
SAY = [
    ("thanks", "谢谢", "谢谢您。", "礼让"),
    ("sorry", "不好意思", "不好意思，给您添麻烦了。", "礼让"),
    ("after_you", "您先过", "您先过，不着急。", "礼让"),
    ("excuse", "请让一下", "您好，麻烦让一下，谢谢。", "礼让"),
    ("bye", "再见", "再见，一路平安。", "礼让"),
    ("reverse", "倒车", "倒车了，请注意安全。", "我要"),
    ("left", "左转", "左转弯，请注意。", "我要"),
    ("right", "右转", "右转弯，请注意。", "我要"),
    ("pull_over", "靠边停车", "我要靠边停车，请注意。", "我要"),
    ("go", "起步", "车要开了，请注意安全。", "我要"),
    ("beam", "关远光灯", "您好，麻烦关掉远光灯，谢谢。", "提醒"),
    ("light", "车灯没开", "您好，您的车灯没有打开。", "提醒"),
    ("door", "车门没关好", "您好，您的车门没有关好。", "提醒"),
    ("trunk", "后备箱没关", "您好，您的后备箱没有关好。", "提醒"),
    ("tire", "轮胎没气了", "您好，您的轮胎好像没气了。", "提醒"),
    ("fuel_cap", "油箱盖没盖", "您好，您的油箱盖没有盖好。", "提醒"),
    ("green", "绿灯亮了", "绿灯亮了，可以走了。", "提醒"),
    ("distance", "保持车距", "请保持车距，谢谢。", "提醒"),
    ("move", "麻烦挪车", "您好，麻烦把车挪一下，谢谢。", "提醒"),
    ("child", "当心小孩", "前面有小孩，请慢一点。", "提醒"),
    ("crash", "前方事故", "前方有事故，请减速慢行。", "车队"),
    ("follow", "跟紧", "大家跟紧，别掉队。", "车队"),
    ("rest", "停车休息", "前面停车，休息一下。", "车队"),
    ("rough", "路不好走", "前面的路不好走，慢一点。", "车队"),
    ("get_in", "请上车", "您好，请上车。", "上下车"),
    ("belt", "系安全带", "请系好安全带。", "上下车"),
    ("step", "下车当心", "下车请注意后面的车。", "上下车"),
    ("locked", "车已锁好", "车已经锁好了。", "上下车"),
    ("welcome", "欢迎上车", "欢迎上车。", "上下车"),
    ("low", "", "电量不多了，请记得充电。", ""),
    ("demo", "", "这是车外喇叭的声音，您听得清楚吗？", ""),
]
WHO = {"f": 3, "m": 59}         # 模型里的 zf_001、zm_010
SPEED = 1.0                     # 再慢一点，「谢谢」的发音会糊

d = sys.argv[1]
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "car", "assets", "say")
os.makedirs(root, exist_ok=True)
index = os.path.join(root, "index.json")
old = {} if "--all" in sys.argv or not os.path.exists(index) else {o["id"]: o["text"] for o in json.load(open(index, encoding="utf-8"))}

tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
    kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(
        model=os.path.join(d, "model.onnx"), voices=os.path.join(d, "voices.bin"), tokens=os.path.join(d, "tokens.txt"),
        data_dir=os.path.join(d, "espeak-ng-data"), dict_dir=os.path.join(d, "dict"),
        lexicon=os.path.join(d, "lexicon-us-en.txt") + "," + os.path.join(d, "lexicon-zh.txt")),
    num_threads=4), max_num_sentences=1))

for who, sid in WHO.items():
    if "--only" in sys.argv and who != sys.argv[sys.argv.index("--only") + 1]:
        continue
    os.makedirs(os.path.join(root, who), exist_ok=True)
    for i, name, text, group in SAY:
        out = os.path.join(root, who, i + ".ogg")
        if old.get(i) == text and os.path.exists(out):
            continue
        a = tts.generate(text, sid=sid, speed=SPEED)
        x, r = np.array(a.samples, dtype=np.float32), a.sample_rate
        loud = np.nonzero(np.abs(x) > 0.012)[0]
        x = x[max(0, loud[0] - r // 20):loud[-1] + r // 8]
        n = r // 200
        x[:n] *= np.linspace(0, 1, n); x[-n:] *= np.linspace(1, 0, n)
        sf.write(out, x * (0.9 / np.abs(x).max()), r, format="OGG", subtype="VORBIS")
        print(who, i, "%.2f 秒" % (len(x) / r), flush=True)

with open(index, "w", encoding="utf-8", newline="\n") as f:
    f.write("[\n" + ",\n".join("  " + json.dumps(dict(id=i, name=n, text=t, group=g), ensure_ascii=False) for i, n, t, g in SAY) + "\n]\n")
