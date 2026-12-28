# 开发说明

[![测试和打包](https://github.com/shimmerjordan/car-megaphone/actions/workflows/build.yml/badge.svg)](https://github.com/shimmerjordan/car-megaphone/actions/workflows/build.yml)

怎么安装、怎么用，看[首页](../README.md)。这一页写给改代码的人。

## 目录

| 目录 | 内容 |
|---|---|
| `car/` | 车机端。界面在 `assets/ui/`，和原生之间的接口都在 `TalkHost.java` 的 `/api/*` |
| `phone/` | 手机端。界面在 `assets/ui/`，和原生之间的接口在 `Host.java` |
| `shared/` | 两边共用：局域网协议 `Wire`、配对 `Pair`、在线更新 `Update`、换新版的外壳 `Shell` / `Runs` / `Again` / `Own`、运行记录 `Log`、把文件递给安装器和别的软件 `Give`、上报问题 `Tell`、背景图和视频 `Backdrop`（取景的换算在 `Fit`）、信号记忆库 `Book`、AI 助手 `Mind`（和服务说话的是 `Ai`，写给 AI 的说明书是 `Manual`） |
| `tools/` | 打包、发布、下载工具，生成字体、行车语、背景图、图标和说明里的截图；`tools/report/` 是「上报问题」的收件箱，开通和收取看[这里](report.md) |
| `docs/` | 这份说明、截图、上游原来的说明 |

## 打包和测试

Windows，在 Git Bash 里跑。先装好 JDK 17（设好 `JAVA_HOME`）、Node 20 以上、Python 3，签名密钥放 `keys/tank400-sign.jks`，密码放 `keys/password.txt`（`keys/` 不入库）。

```bash
export $(bash tools/get-tools.sh)      # 下载 Android 接口包、打包工具、和车机同版本的 Chromium 66
bash tools/build-phone.sh              # 先打手机端，它会被带进车机端里
bash tools/build-car.sh car-megaphone.apk
bash tools/test.sh                     # 全部自检，分几拨一起跑，六分钟左右
```

只想跑一样：`phone/test.sh` 后面写 `logic` 或 `ui`，`car/test.sh` 后面写 `logic`、`channel`、`ui`。车外通道的检查是按真实时间放声音的，电脑太忙会误报，所以那几份单独一拨。

界面检查前面加 `SLOW=3`，会把浏览器调慢三倍再跑。GitHub 上的机器慢，赶得不巧才会出的毛病在那边才露头，推之前这样跑一遍，自己电脑上就看得到。

推到 `main` 或提 PR 后，GitHub Actions 会做同样的事：全部自检 → 打两个包 → 装进 Android 9（车机就是 9）和 14 的模拟器，看能不能打开，再像用户那样更新：从上一个发布版更新到这一版，直接盖着装一遍，还有从这一版更新到以后的新版（用临时密钥现做的几个包，见 `tools/make-ladder.sh`）。每次的包都在 [Actions](https://github.com/shimmerjordan/car-megaphone/actions/workflows/build.yml) 里。文件名带 `-testkey` 的是临时密钥签的，和正式版不能互相覆盖。

改了界面，重拍一次说明里的截图：

```bash
node --experimental-websocket tools/make-shots.js "$CHROME"
```

自带的背景是 `tools/make-back.py` 算出来的，要改就改它里面的数，再跑一遍，别拿网上的图。

## 发布新版

推到 `main` 就行，剩下的 Actions 自己做：全部测试过了，用正式密钥签的包建 Release，已经装着的 App 下次打开就会问要不要更新。发哪个版本号由 [`tools/version.sh`](../tools/version.sh) 看着标签算：

| 推上去的 | 发成 |
|---|---|
| 换了新的版本号 | 就是它：1.9.0 |
| 版本号没换，软件有改动 | 接着上一次加一个 pre 号：1.9.0 pre1、1.9.0 pre2…… |
| 只改了说明、测试、流程 | 只测试，不发布 |

- **修修补补**：改代码，推上去，不用动版本号。想让用户看到更清楚的说明，就在 `CHANGELOG.md` 那一节里添几条，新添的会排在更新弹窗的最前面；没添的话，用提交的标题，所以标题要写给用车的人看。
- **出新版**：两个 `AndroidManifest.xml` 和 `AppVersion.java` 三处一起改，只写三个数；`CHANGELOG.md` 写一节 `## 1.10.0`。`versionCode` 按「主版本×10000 + 次版本×100 + 修订号×10」写，1.10.0 是 11000。写错了自检会拦下来。
- pre 版也是正式发布，谁都会收到更新提醒。它在标签和文件名里是第四个数，写成 `v1.9.0.1`，好比大小。
- 别去删标签重发，那样谁也收不到。发出去的有问题，改好再推一次，就是下一个 pre。
- 只想试试、先不给用户的，推到别的分支再提 PR：照样测试、打包，不发布。安装包在那次运行的页面底下，是临时密钥签的，不能覆盖正式版。

### 让 Actions 能用正式密钥

在仓库的 [Settings → Secrets and variables → Actions](https://github.com/shimmerjordan/car-megaphone/settings/secrets/actions) 里加两项：

| 名字 | 内容 | 在 PowerShell 里复制到剪贴板 |
|---|---|---|
| `SIGN_KEYSTORE_BASE64` | 密钥文件转成的文字 | `[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\keys\tank400-sign.jks")) \| Set-Clipboard` |
| `SIGN_PASSWORD` | 密钥的密码 | `(Get-Content keys\password.txt -Raw).Trim() \| Set-Clipboard` |

App 只认这把密钥签的新版。密钥要另外备份：丢了或换了，已经装着的就更新不了，只能卸载重装。拿到密钥的人能给所有用户推新版，所以别发给任何人，GitHub 账号也要开两步验证。

没加这两项时，Actions 照样测试、打包，只是用临时密钥，不发布。

## 更新是怎么换上的

普通软件不能自己装自己：安卓 9 的车机每次都要人点确认，这台车还锁着「未知来源」。所以从 1.6.0 起，新版不经过系统安装器：

1. `Update` 向 GitHub 查新版、下载，核对 SHA-256、包名、版本号，还有签名是不是同一把密钥。
2. 手上没在出声、录音、传文件时，`Again` 重启软件。
3. `Shell`（清单里的 `appComponentFactory`）在启动时问 `Runs` 该跑哪一份，直接从下载来的安装包里加载代码。
4. 界面画出来、又跑了一阵没事，才算换成功。起不来就退回前一份，并在界面上说一声。

要守住的几条：

- 用户第一次装的是哪一版，就一直是**那一版的 `Shell`、`Runs`** 在管后来的所有新版。`Runs` 写的文件和每一项的意思定了就不能改，只能加新的。
- 系统只认装着的那份清单。清单除了版本号和注释，改了任何一个字（比如加权限），用户就得走一次系统安装画面。`tools/pack.py` 会把清单算成一个编号放进包里，两边编号不一样就自动改走安装器。
- 界面、声音都要用 `Own` 从自己的包里取，别用 `getAssets()` 和 `R`，那两个还是装着的旧版里的东西。桌面上的图标也是从装着的那份里取的，换了图标，重新装过的才看得到。
- 系统按类名去找的东西（布局文件里的自定义控件、Intent 里自己的 Parcelable）也还是从旧版里找，别用。
- 界面画出来以后要调一次 `update` 的 `shown`，不然过 30 秒就会被当成坏版本退回去。
- 自己处理闪退时，要接着调原来的 `UncaughtExceptionHandler`，外壳靠它知道新版闪退了。
- 安卓 8 没有这个机制，一直走系统安装器。

## 车辆信号从哪来

坦克 400 的标准车辆属性是系统自带的样板数据：厂牌写着 `Toy Vehicle`，挡位永远是 P，电量永远是 100%。`VehicleMonitor` 认得出这种车，认出来就一项都不用。真的信号在车外系统的日志里（`slog2info`，只读），2026-12-27、28 在两台实车上看到的：

| 日志里的一行 | 意思 |
|---|---|
| `[signalAdapter]…BCM3_DoorLockSts value:1` | 车门锁，1 是锁着，3 是开着 |
| `WARNING … AntitheftSts:2` | 防盗，2 设上，0 解除。原厂的锁车音就是看它放的；车门锁每变一次，它也跟着打一行 |
| `HMI … lock cur=0,pre=1` | 仪表转述的车门锁，比上面那行早一点点，0 是锁着 |
| `[signalAdapter]…PEPS2_SysPowerMod value:2` | 电源，0 断电、2 通电 |
| `[signalAdapter]…LTurnLmpSts… value:1`、`RTurnLmpSts` | 左右转向灯，跟着灯一亮一灭。人在车外锁车、解锁，两边会一起闪，比车门锁那行早 0.1 秒，车睡着时早 2 秒；车自己落锁、开锁不闪 |
| `[signalAdapter]…DCT5_TGS_LEVER value:5` | 换挡杆：0 是 P，5 是 D，7 是 R，两台车都对过；6 当 N、8 当手动模式，是照编号推的；14、15 是断电以后信号没了，不算 |
| `[AVAS-OTHER]receive mode:2, gear:0, speed:0.000, speedValid:1…` | 挡位和车速，30 秒才来一次。挡位看上面那行，这里只用车速 |
| `HMI … doorWarn=1 seatWarn=0` | 仪表的开门、安全带警告灯 |

- `LogTail` 一直听着日志，`CarLog` 认上面这些行，`CarState` 把它和学会的信号、标准属性合成一份「车现在什么样」，`SceneLogic` 决定该响哪个场景。
- 锁车、解锁由 `LockRule` 判断，车门锁和防盗两样对得上才响。只看车门锁会认错：行车自动落锁、停车自动开锁都会变。插着充电枪时防盗也许不设，那就看两边的转向灯有没有一起闪。没响的也记一笔，写明为什么；前后还有哪些信号在动，`LockLog` 会存进黑匣子。听不到防盗的车，退回去看断没断电。
- 插没插充电枪，现在还没有现成的信号可用：两台车的日志里都没找到。`LockLog` 在通电、断电、锁变了的时候会把和充电沾边的行（`CHARGE_ASK`）存下来，拿到插着枪的日志就能补上。
- 断了电的车，换挡信号会变成别的数，学来的那条会像是挂了 D。所以断电以后冒出来的挡位一概不信（`SceneLogic.trust`）。
- 车机开机比车外系统晚二十来秒，之后每一秒都算在解锁音的迟到里。`BootReceiver` 一收到开机广播就让 `LogTail.ahead` 先登录、先听，等 `CarState` 起来再接过去；清单里的 `android:priority="999"` 让广播先轮到我们，不过系统只认装着的那份清单，走安装器重装过才生效。
- 自带的认不出或者认错了，`SignalLearn` 让人跟着语音做两遍动作，`SignalMatch` 找出两遍都对得上的那一行，`Sig` 记着它现在是什么样。判断主要看时间和数值，名字只用来加一点分，换个车型也能用。
- 十五个场景靠十二种信号，做什么动作、名字里多半有哪些字，都在 `Topic` 那张表里。加一种信号就是加一行，再在 `tools/make-phrases.py` 里写上两句提示、生成声音。界面上的说明在 `learn.js`。
- 拿不准时可以请 AI 挑：`SignalAsk` 把沾得上边的列成一张表发出去，它挑回来的再拿记录核一遍，核不上的不用。
- 锁了车屏幕就黑，所以判断的结果要能事后看：`Past` 记最近 40 次，`Trial` 试车时念出来，`BlackBox` 把那段时间的日志原样存下，跟着「导出日志」一起走。
- 新认识了一行，先加进 `CarLog`，再把原文加进 `PureCheck` 的 `log` 那组。`car/test/ext_test.sh log` 用模拟的日志工具测断线、重连、补漏。

### 信号记忆库

认准过的信号都存在 `Book` 里。车机存在自己的目录，另抄一份到存储卡的 `CarTalk/signals.json`，重装也找得回来；手机也有一份，每次连上两边合到一起，同一条以后定的为准。还没有来源的信号，记忆库里有、车上又听到了，`CarState` 就直接用上。

软件自带的写在 `car/assets/signals.json`，每次启动并进去，用户自己识别出来的不覆盖。`on`、`off` 改了的，以前标的「不对」一起作废。一条的样子：

```json
{"topic": "lock", "key": "log:avasSvr slog # [signalAdapter][#]BCM#_DoorLockSts value:#@3", "on": "1", "off": "2",
 "from": "built", "car": "noch sa8155_v35_p02", "name": "坦克 400 Hi4-T 2024", "note": "1 是锁着，实车确认过；开着时是 2 还没在实车日志里录到"}
```

| 字段 | 意思 |
|---|---|
| `topic` | 哪一种信号，`Topic` 里的编号 |
| `key` | 怎么认。`log:` 是车外日志里的一行，数字都换成 `#`，末尾 `@3` 是看里面第 4 个数（从 0 数起），`@*` 是出现这一行就算；`prop:编号:分区` 是标准车辆属性，`set:` 是系统设置，`act:` 是系统广播。`&&` 连着的要一起成立，双闪就是左右两盏灯；`\|\|` 连着的是两个动作各打一行 |
| `on`、`off` | 做完第一个、第二个动作时的读数，锁车是 `on`，解锁是 `off`。几个值用 `\|` 隔开 |
| `hold` | 一闪一闪的灯、只在发生时打一行的：隔多少毫秒没再出现，就算停了 |
| `scale` | 电量用的，读数乘以它就是百分之几 |
| `steady` | 一直在重复打印的，刚接上时读到的第一行不算刚发生 |
| `car`、`name` | 在哪种车机上确认的（`Build.MODEL`），给人看的车名 |
| `from` | `built` 是 `CarLog` 里写死了的，`seed` 别的车主认出来的，`learn` 跟着提示认出来的，`pick` 自己挑的，`ai` AI 挑的 |
| `at`、`n`、`state` | 什么时候定的，触发过几次，空的是好的、`bad` 试过不对、`gone` 删掉了（留个记号，不然合并时又会冒出来）。自带的不用写 |

给别的车型加信号，不用写代码：别人发来的日志包里有 `车机/信号记忆库.json`，把 `state` 是空的、`n` 大于 0 的那几条抄进自带的那份，`from` 改成 `seed`，写上 `name`，去掉 `at`、`n`、`state`。同款车装上新版就直接能用。

## AI 助手

- `Ai` 只用各家都有的两个接口：`GET /models` 和流式的 `POST /chat/completions`，别的参数一概不带，带了有的服务会报错。局域网里的 http 地址是自己收发的，因为清单里没开明文，开了就不能免安装更新；外网的 http 不让填。
- `Mind` 管设置和聊天，两边各一份。密钥存在不备份的目录里，界面只拿得到末尾四位，日志里没有。用户点过「送过去」，`Twin` 才把密钥带到另一头，以后这边改了、删了，那边跟着。
- 跟着问题发出去的只有 `Manual`（说明书）和 `Brief`（现在的情况，两边各写各的），发之前 `Mind.hide` 会抹掉局域网地址、邮箱、文件路径、引号里的名字和长串数字。往 `Brief` 里加东西，先想想该不该让外面的服务看到。
- AI 自己不能动手。它在回答末尾写「操作：名字 参数」，和 `mind.js` 里 `ACTS` 对得上的才变成按钮。要加一个操作，就在 `ACTS` 里加一行，再到两边 `ui.js` 的 `HELP` 里写怎么做。
- 改了界面上的名字，`Manual` 也要跟着改，`contract_test.js` 会照着它去界面里找。
- 各家的地址和先试哪个模型在 `mind.js` 的 `SITES` 里。模型名过一阵就会变，没有了会自动另挑一个，不用急着改。

## 改代码前要知道的

- 车机的 WebView 是 Chromium 66，不认 flex 的 `gap`、`clamp()`、`?.`、`??`，`contract_test.js` 会查。
- **不要连接车厂的车辆服务**（`com.gwm.android.adapter.server` 等）：实车上会触发整车保护重启。车辆状态只走标准 Car API 和只读日志。
- 同一页的几个脚本共用一个全局，动作（`Do` 里的名字）和函数重了名，后一个会悄悄顶掉前一个，`contract_test.js` 会用 `tools/dups.js` 查。
- `assets/ui/` 里的 `back.js`、`jig.js`（长按排一排）、`learn.js`、`mind.js` 两边各有一份，内容要一样；`back.js` 里的取景换算要和 `Fit.java` 一样，`contract_test.js` 拿 `car/test/fit.txt` 对两边。背景视频由原生画在网页下面，网页自己的底要透明，不然看不见。
- 车机上 `api.github.com` 连得通，`github.com` 的下载地址连不通，系统的下载管理器也不干活（上游在坦克 400 上试出来的），所以更新走接口给的附件地址、自己下载。发布里的文件名照 `Update.apk` 来，`Update.java` 按名字认；1.8.0 pre1 和更早的只认 `CarTalk-…` 这种老名字，所以 `publish.sh` 会多传一份一样的，别去掉。
- GitHub 的接口不登录时，同一个网络一小时只能问 60 次。所以只在打开软件时查一次，别改成定时查。
- 要记进日志的用 `Log`（`com.car.talk.link`），别用 `android.util.Log`，后者导不出来。不要把用户打的字、密码写进去。
- 车外喇叭长时间响可能会坏。往车外送的声音都要在 `Fuse` 里记一笔，到时候才停得下来；新加能一直响的功能，还要接上 `TooLong` 的 10 秒提醒。场景音由 `Often` 数次数，太勤的先停；车里的麦克风由 `AutoOff` 关，手机的由 `Idle` 关，手机和喇叭绕成一圈由 `Round` 认出来，认不出来的连着响半分钟也关。
- 完全退出和紧急恢复在 `Rescue` 里，自己另开线程、另开连接，不经过别处的锁：别的地方卡死了，它也得能用。车外怎么收拾在 `Sweep`，只结束放我们自己文件的 `wave`。新加放到车外的文件，名字要照 `Sweep` 认得的那几种开头。
- 车外系统是 QNX，用 telnet 登录后调 `/bin/wave` 出声。确定能响的是 8 kHz、16 位、单声道；16 kHz 会静音；48 kHz（设置里的「高清」）还没在坦克 400 上试过。
- 一次登录要 1.4～2.7 秒，所以连接是常备的。车外同时登录的数量有限（QNX 默认 8 个终端，别的软件也要用），平时占 5 个：4 个出声，1 个听日志。换日志连接的那几秒、识别和试车的时候再多一两个，用完要关干净，留在车外的 `slog2info` 会让后面的登录被拒。
- 车外喇叭安静一阵会歇着，来了声音才醒，开头将近一秒就没了（从实车现象推断的，还没量过）。所以出声前由 `Outside` 垫一段听不见的低音，长短在 `wakeMs`，`Tune` 能用车里的话筒量出来。新加会出声的地方，要走 `ExtPlayer`、`ExtStream`，别绕过去。
- 实时喊话先过 `LiveGain`：把话筒里的说话声放大到正常大小，再减掉 `EchoPath` 算出来的回音。坦克 400 的车内话筒录到的说话声只有 -33～-38 dB，按别的车定死的倍数放，会比「松手播出」小十几 dB。改了这里要跑 `car/test/pure_test.sh loop`，它模拟车外的声音又传回话筒。
- 发给车外的一行命令连换行不能超过 255 字节，超了会被终端截断。加了新命令要写进 `PureCheck` 的 `cmd` 那组。
- 音频数据要等车外回 `CTGO_` 才能发，发早了会丢。车外不会回的话 `QnxClient.way` 自动换回上游的老写法。
- 自检里的车外系统是模拟的（`car/test/fakeqnx/`），能模拟连接卡死、登录满了、存储满了、丢字、缺命令。真车上的声音效果、锁车时机、信号能不能读到，只能上车验证。
