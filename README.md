# 车外喊话 CarTalk

给坦克 400 Hi4-T（2023～2025 款）用的车外喊话软件，两个安装包：

- **车机端**：按住说话，声音从车外喇叭出去；还有行车语、音效、放歌唱歌、悬浮球，锁车、解锁、倒车时车外响，没系安全带、电量低时车里提醒。
- **手机端**：手机连上车机的热点（或同一个 Wi-Fi）就是车外喊话的话筒。可以按住说，也可以一直开着、开口就播；还能放声音、互传文件、改车机上的设置。

[![测试和打包](https://github.com/shimmerjordan/car-megaphone/actions/workflows/build.yml/badge.svg)](https://github.com/shimmerjordan/car-megaphone/actions/workflows/build.yml) [下载最新版](https://github.com/shimmerjordan/car-megaphone/releases/latest) · [更新记录](CHANGELOG.md)

> 只在自己的车上研究用。行车时先顾好安全，喊话别扰民。

## 安装

1. 在 [Releases](https://github.com/shimmerjordan/car-megaphone/releases/latest) 下载：`CarTalk-car-*.apk` 装到车机，`CarTalk-phone-*.apk` 装到手机。手机也可以扫车机「设置 → 手机」里的码直接装。
2. 手机连车机的热点，打开手机端，它会自己找到车机；第一次要在车机屏幕上点「允许」。

[Actions](https://github.com/shimmerjordan/car-megaphone/actions/workflows/build.yml) 里也有每次提交打的包。文件名带 `-testkey` 的是临时密钥签的，和正式版不能互相覆盖。

## 更新

从 1.5.0 起，两个 App 都会自己查 GitHub Releases（打开时查，半天最多一次），有新版会标出来，点了才下载、安装。

- 车机：「设置 → 通用」最上面的「检查更新」。车机不让装未知来源的，可以把安装包存到车机的 Download，再用沙发管家之类的装。
- 手机：「设置 → 软件更新」。车机连不上 GitHub 时，在这里替车机下好，再传过去。

装之前会核对 SHA-256、包名，还有签名是不是同一把密钥。

## 出了问题：导出日志

- 手机：「设置 → 导出日志」，车机和手机的运行记录打成一个 zip，可以存下来或直接发给别人。没连着车机也能导，只是没有车机那部分。
- 车机：「设置 → 车外喇叭 → 诊断」里的「发到手机」，手机要连着。

日志里有机型、设备名称、局域网地址、设置、点过什么、传过的文件名，还有和车外喇叭通信的经过。不记你打的字、录音、配对钥匙和密码。

## 目录

| 目录 | 内容 |
|---|---|
| `car/` | 车机端。界面在 `assets/ui/`，和原生之间的接口都在 `TalkHost.java` 的 `/api/*` |
| `phone/` | 手机端。界面在 `assets/ui/`，和原生之间的接口在 `Host.java` |
| `shared/` | 两边共用：局域网协议 `Wire`、配对 `Pair`、在线更新 `Update`、运行记录 `Log`、把文件递给安装器和别的软件 `Give` |
| `tools/` | 打包、发布、下载工具、生成字体和行车语 |
| `docs/` | 上游原来的说明 |

## 打包和测试

Windows，在 Git Bash 里跑。先装好 JDK 17（设好 `JAVA_HOME`）、Node 20 以上、Python 3，签名密钥放 `keys/tank400-sign.jks`，密码放 `keys/password.txt`（`keys/` 不入库）。

```bash
export $(bash tools/get-tools.sh)      # 下载 Android 接口包、打包工具、和车机同版本的 Chromium 66
bash tools/build-phone.sh              # 先打手机端，它会被带进车机端里
bash tools/build-car.sh CarTalk.apk
bash phone/test.sh                     # 手机端自检
bash car/test.sh                       # 车机端自检，要几分钟；可以只跑 logic、channel、ui 其中一样
```

推到 `main` 或提 PR 后，GitHub Actions 会做同样的事：全部自检 → 打两个包 → 装进 Android 9 和 14 的模拟器，看能不能打开。

### 让 Actions 用正式密钥签名

在仓库的 Settings → Secrets and variables → Actions 里加两项：

- `SIGN_KEYSTORE_BASE64`：`base64 -w0 keys/tank400-sign.jks` 的输出
- `SIGN_PASSWORD`：密钥的密码

不加也能打包，只是每次用一把临时密钥。发布不靠这个，见下面。

### 发布新版

1. 改版本号：两个 `AndroidManifest.xml`（`versionCode` = 主版本×10000 + 次版本×100 + 修订号）和 `AppVersion.java`；在 `CHANGELOG.md` 写一节，它会原样显示在 App 里。
2. 推到 `main`，等 Actions 全绿。
3. 在有签名密钥的电脑上跑：

```bash
export $(bash tools/get-tools.sh jar28 jar34 bt)
bash tools/release.sh
```

它在本机签名，把两个安装包推到临时分支 `release/v<版本>`；GitHub 上的 [发布](.github/workflows/release.yml) 流程核对签名、版本和自检结果，都对才建 Release，然后删掉临时分支。密钥不离开这台电脑。

签名密钥要备份好：换了密钥，已经装着的就更新不了，只能卸载重装。

## 改代码前要知道的

- 车机的 WebView 是 Chromium 66，不认 flex 的 `gap`、`clamp()`、`?.`、`??`，`contract_test.js` 会查。
- **不要连接车厂的车辆服务**（`com.gwm.android.adapter.server` 等）：实车上会触发整车保护重启。车辆状态只走标准 Car API 和只读日志。
- 安全带（`SEAT_BELT_BUCKLED`）在标准 Android 9 上只给系统软件读，电量（`EV_BATTERY_LEVEL`）要用户允许。坦克 400 上能不能读到还没验证，所以安全带有「识别信号」和「头一回挂挡提醒一次」两条退路。
- 车机上 `api.github.com` 连得通，`github.com` 的下载地址连不通，系统的下载管理器也不干活（上游在坦克 400 上试出来的），所以更新走接口给的附件地址、自己下载。发布里的文件名别改，`Update.java` 按名字认。
- 要记进日志的用 `Log`（`com.car.talk.link`），别用 `android.util.Log`，后者导不出来。不要把用户打的字、密码写进去。
- 车外系统是 QNX，用 telnet 登录后调 `/bin/wave` 出声。确定能响的是 8 kHz、16 位、单声道；16 kHz 会静音；48 kHz（设置里的「高清」）还没在坦克 400 上试过。
- 一次登录要 1.4～2.7 秒，所以连接是常备的。车外同时登录的数量有限（QNX 默认 8 个终端，别的软件也要用），平时占 4 个，认了锁车信号再加一个。
- 发给车外的一行命令连换行不能超过 255 字节，超了会被终端截断。加了新命令要写进 `PureCheck` 的 `cmd` 那组。
- 音频数据要等车外回 `CTGO_` 才能发，发早了会丢。车外不会回的话 `QnxClient.way` 自动换回上游的老写法。
- 自检里的车外系统是模拟的（`car/test/fakeqnx/`），能模拟连接卡死、登录满了、存储满了、丢字、缺命令。真车上的声音效果、锁车时机、信号能不能读到，只能上车验证。

## 致谢

- [car-outward-speaker](https://github.com/yonah0704/car-outward-speaker)（MIT）：本项目从它的 v1.2.24 改来；车机上怎么在线更新也是照它在实车上试出来的做的。
- 车外喊话 Pro 2.30.7：功能上参考了它，代码和素材都没有用。
- 字体：[思源黑体](https://github.com/notofonts/noto-cjk)、[Barlow Condensed](https://github.com/google/fonts)（SIL OFL 1.1）。
- 行车语用 [Kokoro-82M-v1.1-zh](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh)（Apache 2.0）合成。

本项目同样用 [MIT](LICENSE) 许可证。
