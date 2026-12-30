# 音色包和声音包

行车语可以换不同的音色，也可以放自己录的声音。两种都是 zip 文件，车机和手机都认。格式见下面，读取代码在 [`shared/src/com/car/talk/link/Pack.java`](../shared/src/com/car/talk/link/Pack.java)。

文件可能是别人做的，所以名字、个数、大小都先核对；解开时只按编号取，包里写的路径一概不用。苹果电脑压出来的 `__MACOSX`、`.` 开头的文件都当没有。

## 音色包

一个音色一个 zip。里面：

- `voice.json`：这个音色的信息和每句的文字。
- 每句一个声音文件，文件名是那一句的编号（[`car/assets/say/index.json`](../car/assets/say/index.json) 里的 `id`，共 56 句），扩展名不限。

`voice.json` 的字段：

| 字段 | 说明 |
|---|---|
| `id` | 音色编号。小写字母、数字、`-`，2 到 32 位。网上发布和安装包里都按它命名 |
| `name` | 显示名，最多 16 字 |
| `place` | 哪里的话，最多 10 字 |
| `who` | 女声、男声这类，最多 6 字 |
| `sex` | `f` 或 `m`。没有这个音色的某句时，用普通话同性别的兜底 |
| `rev` | 第几版，数字。改过内容就加一，App 据此提示更新 |
| `say` | `{句编号: 文字}`，每句实际念的话，最多 60 字。没写的句子不列 |

声音文件：单声道，24 kHz Ogg Vorbis。也认 `ogg oga opus mp3 m4a aac wav flac amr`。一个音色不超过 40 MB，单句不超过 40 MB。

## 一整套

几个音色包原样装进一个 zip（里面本来就是 zip，不再压缩），用来一次导入多个。最多 200 个。在「音色」里导出全部音色时，就是这样打一个包。

## 声音包

自己录的行车语和音效，一个 zip。里面：

- `sounds.json`：`{"list": [{"file": 文件名, "name": 显示名, "voice": 是不是说话声}]}`。
- 每段一个声音文件。

没有 `sounds.json`、只有声音文件时，文件名当显示名，全部按音效处理。最多 1000 段。

## 音色从哪来

- **普通话女声、男声**：在安装包里，代码写死，删不掉。
- **方言、其他音色**：也都在安装包的 `assets/voices/` 里，一个音色一个 `<编号>.zip`。装上后第一次打开自动取出放到 `files/voices/`（见 [`car/src/com/car/talk/Voices.java`](../car/src/com/car/talk/Voices.java) 的 `unpack`），用不上可以删；自己删掉的，同一版里不再放回来。
- **自己导入**：车机从 U 盘或 Download 选文件，手机从文件里选或在别的软件里分享过来。手机导入的会同步到车机。

## 清单

安装包里的 [`car/assets/voices.json`](../car/assets/voices.json)（手机端同一份）：

- `list`：`[{id, name, place, who, sex, size, rev}]`，普通话的不在里面。「音色」页按它列出有哪些、各多大。

做音色包：`python tools/voices.py <src.json>`，源音频和文字的清单格式见脚本开头。输出到 `car/assets/voices/<编号>.zip`（打包时进安装包），并把真实大小写回上面两份 `voices.json`。
