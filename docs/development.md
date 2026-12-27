# 开发说明

[![测试和打包](https://github.com/shimmerjordan/car-megaphone/actions/workflows/build.yml/badge.svg)](https://github.com/shimmerjordan/car-megaphone/actions/workflows/build.yml)

怎么安装、怎么用，看[首页](../README.md)。这一页写给改代码的人。

## 目录

| 目录 | 内容 |
|---|---|
| `car/` | 车机端。界面在 `assets/ui/`，和原生之间的接口都在 `TalkHost.java` 的 `/api/*` |
| `phone/` | 手机端。界面在 `assets/ui/`，和原生之间的接口在 `Host.java` |
| `shared/` | 两边共用：局域网协议 `Wire`、配对 `Pair`、在线更新 `Update`、换新版的外壳 `Shell` / `Runs` / `Again` / `Own`、运行记录 `Log`、把文件递给安装器和别的软件 `Give`、背景图和视频 `Backdrop`（取景的换算在 `Fit`） |
| `tools/` | 打包、发布、下载工具，生成字体、行车语和说明里的截图 |
| `docs/` | 这份说明、截图、上游原来的说明 |

## 打包和测试

Windows，在 Git Bash 里跑。先装好 JDK 17（设好 `JAVA_HOME`）、Node 20 以上、Python 3，签名密钥放 `keys/tank400-sign.jks`，密码放 `keys/password.txt`（`keys/` 不入库）。

```bash
export $(bash tools/get-tools.sh)      # 下载 Android 接口包、打包工具、和车机同版本的 Chromium 66
bash tools/build-phone.sh              # 先打手机端，它会被带进车机端里
bash tools/build-car.sh CarTalk.apk
bash phone/test.sh                     # 手机端自检
bash car/test.sh                       # 车机端自检，要几分钟；可以只跑 logic、channel、ui 其中一样
```

推到 `main` 或提 PR 后，GitHub Actions 会做同样的事：全部自检 → 打两个包 → 装进 Android 9 和 14 的模拟器，看能不能打开，再从上一个发布版更新到这一版。每次的包都在 [Actions](https://github.com/shimmerjordan/car-megaphone/actions/workflows/build.yml) 里。文件名带 `-testkey` 的是临时密钥签的，和正式版不能互相覆盖。

改了界面，重拍一次说明里的截图：

```bash
node --experimental-websocket tools/make-shots.js "$CHROME"
```

## 发布新版

1. 改版本号，三处要一样：两个 `AndroidManifest.xml`（`versionCode` = 主版本×10000 + 次版本×100 + 修订号）和 `shared/src/com/car/talk/link/AppVersion.java`。
2. 在 `CHANGELOG.md` 写一节。它会原样显示在 App 的更新弹窗里，写给用车的人看。
3. 推到 `main`。

剩下的 Actions 自己做：全部测试过了，就用正式密钥签的包建 Release。已经装着的 App 下次打开就会问要不要更新。版本号已经发布过的，只测试，不发布。

### 让 Actions 能用正式密钥

在仓库的 [Settings → Secrets and variables → Actions](https://github.com/shimmerjordan/car-megaphone/settings/secrets/actions) 里加两项：

| 名字 | 内容 | 在 PowerShell 里复制到剪贴板 |
|---|---|---|
| `SIGN_KEYSTORE_BASE64` | 密钥文件转成的文字 | `[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\keys\tank400-sign.jks")) \| Set-Clipboard` |
| `SIGN_PASSWORD` | 密钥的密码 | `(Get-Content keys\password.txt -Raw).Trim() \| Set-Clipboard` |

App 只认这把密钥签的新版。密钥要另外备份：丢了或换了，已经装着的就更新不了，只能卸载重装。拿到密钥的人能给所有用户推新版，所以别发给任何人，GitHub 账号也要开两步验证。

没加这两项时，Actions 照样测试、打包，只是用临时密钥，不发布。这时在有密钥的电脑上发：

```bash
export $(bash tools/get-tools.sh jar28 jar34 bt)
bash tools/release.sh
```

它在本机签名，把两个安装包推到临时分支 `release/v<版本>`；GitHub 上的[发布](../.github/workflows/release.yml)流程核对签名、版本和自检结果，都对才建 Release，然后删掉临时分支。

## 更新是怎么换上的

普通软件不能自己装自己：安卓 9 的车机每次都要人点确认，这台车还锁着「未知来源」。所以从 1.6.0 起，新版不经过系统安装器：

1. `Update` 向 GitHub 查新版、下载，核对 SHA-256、包名、版本号，还有签名是不是同一把密钥。
2. 手上没在出声、录音、传文件时，`Again` 重启软件。
3. `Shell`（清单里的 `appComponentFactory`）在启动时问 `Runs` 该跑哪一份，直接从下载来的安装包里加载代码。
4. 界面画出来、又跑了一阵没事，才算换成功。起不来就退回前一份，并在界面上说一声。

要守住的几条：

- 用户第一次装的是哪一版，就一直是**那一版的 `Shell`、`Runs`** 在管后来的所有新版。`Runs` 写的文件和每一项的意思定了就不能改，只能加新的。
- 系统只认装着的那份清单。清单除了版本号和注释，改了任何一个字（比如加权限），用户就得走一次系统安装画面。`tools/pack.py` 会把清单算成一个编号放进包里，两边编号不一样就自动改走安装器。
- 界面、声音都要用 `Own` 从自己的包里取，别用 `getAssets()` 和 `R`，那两个还是装着的旧版里的东西。
- 系统按类名去找的东西（布局文件里的自定义控件、Intent 里自己的 Parcelable）也还是从旧版里找，别用。
- 界面画出来以后要调一次 `update` 的 `shown`，不然过 30 秒就会被当成坏版本退回去。
- 自己处理闪退时，要接着调原来的 `UncaughtExceptionHandler`，外壳靠它知道新版闪退了。
- 安卓 8 没有这个机制，一直走系统安装器。

## 车辆信号从哪来

坦克 400 的标准车辆属性是系统自带的样板数据：厂牌写着 `Toy Vehicle`，挡位永远是 P，电量永远是 100%。`VehicleMonitor` 认得出这种车，认出来就一项都不用。真的信号在车外系统的日志里（`slog2info`，只读），2026-12-27 实车看到的：

| 日志里的一行 | 意思 |
|---|---|
| `[signalAdapter]…BCM3_DoorLockSts value:1` | 车门锁，1 是开着，2 以上当成锁着 |
| `[signalAdapter]…PEPS2_SysPowerMod value:2` | 电源，0 断电、2 通电 |
| `[signalAdapter]…LTurnLmpSts… value:1`、`RTurnLmpSts` | 左右转向灯，跟着灯一亮一灭 |
| `[AVAS-OTHER]receive mode:2, gear:0, speed:0.000, speedValid:1…` | 挡位和车速。挡位的数字各是什么还没录到，所以倒挡要识别一次 |
| `HMI … doorWarn=1 seatWarn=0` | 仪表的开门、安全带警告灯 |

- `LogTail` 一直听着日志，`CarLog` 认上面这些行，`CarState` 把它和学会的信号、标准属性合成一份「车现在什么样」，`SceneLogic` 决定该响哪个场景。
- 自带的认不出或者认错了，`SignalLearn` 让人跟着语音做两遍动作，`SignalMatch` 找出两遍都对得上的那一行。判断主要看时间和数值，名字只用来加一点分，换个车型也能用。
- 锁了车屏幕就黑，所以判断的结果要能事后看：`Past` 记最近 40 次，`Trial` 试车时念出来，`BlackBox` 把那段时间的日志原样存下，跟着「导出日志」一起走。
- 新认识了一行，先加进 `CarLog`，再把原文加进 `PureCheck` 的 `log` 那组。`car/test/ext_test.sh log` 用模拟的日志工具测断线、重连、补漏。

## 改代码前要知道的

- 车机的 WebView 是 Chromium 66，不认 flex 的 `gap`、`clamp()`、`?.`、`??`，`contract_test.js` 会查。
- **不要连接车厂的车辆服务**（`com.gwm.android.adapter.server` 等）：实车上会触发整车保护重启。车辆状态只走标准 Car API 和只读日志。
- `assets/ui/back.js` 两边各有一份，内容要一样；里面的取景换算要和 `Fit.java` 一样，`contract_test.js` 拿 `car/test/fit.txt` 对两边。背景视频由原生画在网页下面，网页自己的底要透明，不然看不见。
- 车机上 `api.github.com` 连得通，`github.com` 的下载地址连不通，系统的下载管理器也不干活（上游在坦克 400 上试出来的），所以更新走接口给的附件地址、自己下载。发布里的文件名别改，`Update.java` 按名字认。
- GitHub 的接口不登录时，同一个网络一小时只能问 60 次。所以只在打开软件时查一次，别改成定时查。
- 要记进日志的用 `Log`（`com.car.talk.link`），别用 `android.util.Log`，后者导不出来。不要把用户打的字、密码写进去。
- 车外喇叭长时间响可能会坏。新加能一直响的功能，要接上 `TooLong` 的 10 秒提醒。
- 车外系统是 QNX，用 telnet 登录后调 `/bin/wave` 出声。确定能响的是 8 kHz、16 位、单声道；16 kHz 会静音；48 kHz（设置里的「高清」）还没在坦克 400 上试过。
- 一次登录要 1.4～2.7 秒，所以连接是常备的。车外同时登录的数量有限（QNX 默认 8 个终端，别的软件也要用），平时占 5 个：4 个出声，1 个听日志。换日志连接的那几秒、识别和试车的时候再多一两个，用完要关干净，留在车外的 `slog2info` 会让后面的登录被拒。
- 车外喇叭安静一阵会歇着，来了声音才醒，开头将近一秒就没了（从实车现象推断的，还没量过）。所以出声前由 `Outside` 垫一段听不见的低音，长短在 `wakeMs`，`Tune` 能用车里的话筒量出来。新加会出声的地方，要走 `ExtPlayer`、`ExtStream`，别绕过去。
- 实时喊话先过 `LiveGain`：把话筒里的说话声放大到正常大小，再减掉 `EchoPath` 算出来的回音。坦克 400 的车内话筒录到的说话声只有 -33～-38 dB，按别的车定死的倍数放，会比「松手播出」小十几 dB。改了这里要跑 `car/test/pure_test.sh loop`，它模拟车外的声音又传回话筒。
- 发给车外的一行命令连换行不能超过 255 字节，超了会被终端截断。加了新命令要写进 `PureCheck` 的 `cmd` 那组。
- 音频数据要等车外回 `CTGO_` 才能发，发早了会丢。车外不会回的话 `QnxClient.way` 自动换回上游的老写法。
- 自检里的车外系统是模拟的（`car/test/fakeqnx/`），能模拟连接卡死、登录满了、存储满了、丢字、缺命令。真车上的声音效果、锁车时机、信号能不能读到，只能上车验证。
