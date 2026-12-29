"""合成行车语：男声女声各一套，存成 car/assets/say/{f,m}/<编号>.ogg 和 index.json。
识别信号、试车时的提示音只有女声一套，存成 car/assets/say/cue/<编号>.ogg。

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
    ("off", "带好手机", "下车请带好手机，关好车窗。", "上下车"),
    ("a_door", "", "车门没关好。", ""), ("a_doorfl", "", "主驾车门没关好。", ""), ("a_doorfr", "", "副驾车门没关好。", ""),
    ("a_doorrl", "", "左后车门没关好。", ""), ("a_doorrr", "", "右后车门没关好。", ""), ("a_trunk", "", "后备箱没关好。", ""), ("a_hood", "", "引擎盖没关好。", ""),
    ("a_win", "", "车窗没关好。", ""), ("a_winfl", "", "主驾车窗没关好。", ""), ("a_winfr", "", "副驾车窗没关好。", ""),
    ("a_winrl", "", "左后车窗没关好。", ""), ("a_winrr", "", "右后车窗没关好。", ""), ("a_roof", "", "天窗没关好。", ""),
    ("h_am1", "", "早上好，路上注意安全。", ""), ("h_am2", "", "早上好，记得吃早饭。", ""), ("h_noon", "", "中午好，开车别犯困。", ""),
    ("h_pm1", "", "下午好，路上注意安全。", ""), ("h_pm2", "", "下午好，累了就停车歇一会儿。", ""),
    ("h_eve1", "", "晚上好，路上慢一点。", ""), ("h_eve2", "", "晚上好，今天辛苦了。", ""), ("h_night", "", "夜深了，开慢一点，早点休息。", ""),
    ("h_go", "", "系好安全带，我们出发吧。", ""), ("h_easy", "", "慢慢开，不着急。", ""), ("h_day", "", "新的一天，一路平安。", ""),
    ("demo", "", "这是车外喇叭的声音，您听得清楚吗？", ""),
]
# 提示音：编号, 说的话。识别信号时屏幕会黑、会被倒车影像盖住，只能靠听
CUE = [
    ("lock", "请锁车。"), ("unlock", "请解锁。"), ("lock2", "请再锁一次。"), ("unlock2", "请再解锁。"),
    ("reverse", "请踩住刹车，挂倒车挡。"), ("park", "请挂回停车挡。"), ("reverse2", "请再挂一次倒车挡。"), ("park2", "请再挂回停车挡。"),
    ("belt", "请系上安全带。"), ("unbelt", "请解开安全带。"), ("belt2", "请再系上安全带。"), ("unbelt2", "请再解开安全带。"),
    ("drive", "请踩住刹车，挂前进挡。"), ("drive2", "请再挂一次前进挡。"), ("neutral", "请踩住刹车，换到空挡。"), ("neutral2", "请再挂一次空挡。"),
    ("left", "请打开左转灯。"), ("left2", "请再打开左转灯。"), ("right", "请打开右转灯。"), ("right2", "请再打开右转灯。"), ("unturn", "请把转向灯关掉。"), ("unturn2", "请再关掉转向灯。"),
    ("hazard", "请打开双闪灯。"), ("hazard2", "请再打开双闪灯。"), ("unhazard", "请关掉双闪灯。"), ("unhazard2", "请再关掉双闪灯。"),
    ("door", "请打开主驾车门。"), ("door2", "请再打开主驾车门。"), ("undoor", "请关上车门。"), ("undoor2", "请再关上车门。"),
    ("poweroff", "请熄火，断开电源。"), ("poweroff2", "请再熄火一次。"), ("poweron", "请踩住刹车，启动车辆。"), ("poweron2", "请再启动一次。"),
    ("charge", "请插上充电枪。"), ("charge2", "请再插上充电枪。"), ("uncharge", "请拔下充电枪。"), ("uncharge2", "请再拔下充电枪。"),
    ("open", "请打开。"), ("open2", "请再打开。"), ("shut", "请关上。"), ("shut2", "请再关上。"),
    ("done", "好了，可以看结果了。"),
    ("trial", "试车开始。"), ("over", "试车结束。"),
    ("t_lock", "听到，锁车。"), ("t_unlock", "听到，解锁。"), ("t_reverse", "听到，倒车挡。"), ("t_drive", "听到，前进挡。"), ("t_park", "听到，停车挡。"),
    ("t_neutral", "听到，空挡。"), ("t_start", "听到，车通电。"), ("t_off", "听到，车断电。"), ("t_left", "听到，左转灯。"), ("t_right", "听到，右转灯。"),
    ("t_hazard", "听到，双闪灯。"), ("t_door", "听到，车门打开。"), ("t_belt", "听到，没系安全带。"), ("t_charge", "听到，插上充电枪。"), ("t_low", "听到，电量低。"), ("t_ajar", "听到，有地方没关好。"),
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


def make(who, i, text, sid):
    a = tts.generate(text, sid=sid, speed=SPEED)
    x, r = np.array(a.samples, dtype=np.float32), a.sample_rate
    loud = np.nonzero(np.abs(x) > 0.012)[0]
    x = x[max(0, loud[0] - r // 20):loud[-1] + r // 8]
    n = r // 200
    x[:n] *= np.linspace(0, 1, n); x[-n:] *= np.linspace(1, 0, n)
    os.makedirs(os.path.join(root, who), exist_ok=True)
    sf.write(os.path.join(root, who, i + ".ogg"), x * (0.9 / np.abs(x).max()), r, format="OGG", subtype="VORBIS")
    print(who, i, "%.2f 秒" % (len(x) / r), flush=True)


only = sys.argv[sys.argv.index("--only") + 1] if "--only" in sys.argv else ""
for who, sid in WHO.items():
    for i, name, text, group in SAY:
        if only in ("", who) and not (old.get(i) == text and os.path.exists(os.path.join(root, who, i + ".ogg"))):
            make(who, i, text, sid)
for i, text in CUE:             # 改了提示音的字，先把旧的 .ogg 删掉
    if only in ("", "cue") and not os.path.exists(os.path.join(root, "cue", i + ".ogg")):
        make("cue", i, text, WHO["f"])

with open(index, "w", encoding="utf-8", newline="\n") as f:
    f.write("[\n" + ",\n".join("  " + json.dumps(dict(id=i, name=n, text=t, group=g), ensure_ascii=False) for i, n, t, g in SAY) + "\n]\n")
