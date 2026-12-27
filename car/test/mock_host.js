/*
 * 假的原生接口，让页面能在电脑浏览器里跑：preview_server.js 会把它插到 ui.js 前面。
 * 返回的字段和 TalkHost.java 一致，由 contract_test.js 核对。
 */
(function () {
  var now = Date.now, t0 = now(), q = new URLSearchParams(location.search);
  function envelope(n, seed) {
    var a = [];
    for (var i = 0; i < n; i++) a.push(Math.round(Math.abs(Math.sin(i * 0.21 + seed) * Math.sin(i * 0.053 + seed * 2)) * 92 + 4));
    return a;
  }
  var names = ['叮咚礼貌提醒', '三声轻提示', '倒车警示音', '礼让行人弦音', '双音气喇叭', '车队集合哨', '谢谢礼让', '前车请起步', '露营开饭啦', '孩子录的'];
  /* 编号 v 开头的是说话声，放在「行车语 → 我的」里 */
  var sounds = names.map(function (n, i) { var v = i > 7; return {id: (v ? 'v' : 's') + i, name: n, voice: v, dur: 900 + i * 730, wave: envelope(64, i + 1)}; });
  var SAY = window.__SAY || [];
  var d = {
    talk: {on: false, kind: '', src: '', started: false, at: 0}, mode: 'send', quick: 'say:thanks,say:sorry,say:after_you,say:excuse,say:beam,say:light,say:move,say:reverse',
    phone: {on: true, peer: '', open: false, ask: null, list: [{id: 'p1', name: '小米 14'}]},
    rec: {state: 'idle', at: 0, dur: 0, take: 0, error: '', preview: 0, outline: []},
    fx: 0, now: null, cabin: '', vol: {talk: 8, sfx: 7}, notice: {seq: 0, text: '', warn: false}, sandbox: false, link: 'ok', theme: q.get('theme') || 'dark',
    music: {track: null, playing: false, at: 0, pos: 0, level: 6, align: 0, scanning: false},
    set: {ball: true, ball_sz: 'm', ball_tap: 'open', ball_dbl: '', ball_form: 'one', ball_op: 10, ball_pic: '', loud: 2, hd: 0, say_who: 'f', ext_play: false, autostart: true, nr: false, vb: false, vrkey: true, music_on: false},
    up: {on: false, keep: false}, store: q.get('store') !== '0', seq: 0, wave: []
  };
  var songs = [['晴朗的一天', '山野乐队', 243000, 'U 盘'], ['公路向西', '沿途', 218000, 'U 盘'], ['篝火旁边', '老友记', 256000, '手机传来'], ['落日飞车去看海', '海岸线', 231000, '手机传来'], ['十二月', '', 198000, '车机本地'],
    ['露营节拍', '', 176000, '自带'], ['慢歌和弦', '', 176000, '自带']].map(function (x, i) { return {id: 'm' + i, title: x[0], artist: x[1], dur: x[2], from: x[3]}; });
  var KEYS = [['lock', '锁车', '锁车时响一次', true, 'chime:b18.pcm', '蜡笔小新·车门锁了', null, 'guess', '读不到车门锁，暂时按“停车断电后中控熄屏”判断'],
    ['unlock', '解锁', '解锁时响一次', true, 'default', '默认提示音', null, 'guess', '读不到车门锁，暂时按“停车断电后中控熄屏”判断'],
    ['reverse', '倒车', '挂进 R 挡就响，退出立刻停', true, 'default', '默认提示音', true, 'ok', '能读到挡位，现在是 P 挡'],
    ['belt', '安全带', '挂上 D 或 R 挡，主驾还没系安全带时响', true, 'default', '默认提示音', false, 'guess', '读不到安全带，先改成每次开车头一回挂挡时提醒一次'],
    ['low', '低电量', '电量掉到下面这个数时响，一趟只响一次', true, 'default', '默认提示音', null, 'ask', '车机还没允许读电量'],
    ['drive', '起步', '从 P 挡挂到 D 挡时响一次', false, 'default', '默认提示音', null, 'ok', '能读到挡位，现在是 P 挡'],
    ['park', '停车', '挂回 P 挡时响一次', false, 'default', '默认提示音', null, 'ok', '能读到挡位，现在是 P 挡'],
    ['left', '左转', '打左转灯时响', false, 'say:left', '左转', false, 'ok', '能读到转向灯'],
    ['right', '右转', '打右转灯时响', false, 'say:right', '右转', false, 'ok', '能读到转向灯'],
    ['start', '上电', '车辆通电时响一次', false, 'default', '默认提示音', null, 'ok', '能读到电源状态'],
    ['off', '熄火', '车辆断电时响一次', false, 'default', '默认提示音', null, 'ok', '能读到电源状态'],
    ['hazard', '双闪', '打开双闪时响', false, 'default', '默认提示音', true, 'ok', '能读到双闪'],
    ['door', '开门', '打开车门时响一次', false, 'say:step', '下车当心', null, 'ok', '能读到车门']];
  var scene = {level: 7, last_key: 'lock', last_note: '响过了', last_at: now() - 42 * 60000, learned: {lock: false, belt: false},
    learn: {state: 'idle', topic: 'lock', ms: 0, count: 0, file: '', items: []},
    list: KEYS.map(function (k) { return {key: k[0], name: k[1], when: k[2], on: k[3], sound: k[4], sound_name: k[5], loop: k[6], sig: k[7], sig_text: k[8],
      out: k[0] === 'belt' || k[0] === 'low' ? false : null, at: k[0] === 'low' ? 20 : null}; })};
  /*
   * 软件更新，规矩和 Update.java 一样：查一次就发现新版，两秒下完，闲下来就换上。
   * 地址里 ?new=1 一打开就有新版要问；?new=fell 换过、没起来；?sys=1 得走系统安装器；?net=0 上不了网
   */
  var NOTES = '- 打开软件时会告诉你有新版，点一下就更新\n- 更新不用再走安装画面\n- 新版起不来会自己退回来\n- 不想要的版本可以忽略', up = {now: '1.6.0', ver: '', notes: '', at: now() - 5 * 3600000, state: '', why: '', size: 0, done: 0, ask: false, skip: false, fell: false, sys: false};
  function found() { Object.assign(up, {ver: '1.7.0', notes: NOTES, size: 7987654, at: now()}); }
  if (q.get('new')) setTimeout(function () { found(); up[q.get('new') === 'fell' ? 'fell' : 'ask'] = true; window.refresh(); }, 400);
  /* 手上没事了就换：真的会重新打开，这里只是换个版本号 */
  function swap() {
    if (up.state !== 'swap') return;
    if (hearing() || d.now || d.music.playing) return setTimeout(swap, 300);
    d.swapped = true;
    Object.assign(up, {now: up.ver, ver: '', state: '', ask: false});
    window.refresh();
  }
  var chimes = ['完成锁车音', '呱', '狗叫', '哈啰单车锁车', '倒车请注意', '智能语音电动车', '小飞棍来喽', '我要验牌', '你干嘛', '曼波', '雷军 Are-U-OK', '风驰天下大运摩托', '长城炮', '友商是xx', '支付宝到账500万', '斗地主赢了', '反转进行曲', 'GTA', '蜡笔小新·车门锁了']
    .map(function (n, i) { return {name: n, file: 'b' + ('0' + (i || 19)).slice(-2) + '.pcm', dur: 2.1, truncated: false}; });

  function hearing() { return d.talk.on || d.rec.state === 'rec'; }
  setInterval(function () {
    if (!hearing()) return;
    /* 说话的样子：一个字一个高峰，句子之间有停顿 */
    var t = d.seq / 50, on = Math.sin(t * 0.9) > -0.55 ? 1 : 0.07;
    d.wave.push(Math.round(Math.max(3, Math.min(100, on * (28 + 58 * Math.pow(Math.abs(Math.sin(t * 9.3 + Math.sin(t * 2.1))), 1.6) + Math.random() * 14)))));
    if (d.wave.length > 512) d.wave.shift();
    d.seq++;
  }, 20);

  function say(text, warn) { d.notice = {seq: d.notice.seq + 1, text: text, warn: !!warn}; }
  /* 放歌和唱歌默认关着 */
  var OFF = {ok: false, error: '放歌和唱歌关着，要用先到车机的「设置 → 车外喇叭」里打开'};
  function sound(kind, id, label, dur, loop) {
    var j = {kind: kind, id: id, label: label, dur: dur, loop: !!loop, at: now() + 350, round: 1};
    d.now = j;
    setTimeout(function () { if (d.now === j && !loop) d.now = null; }, dur + 450);
  }
  function find(ref) {
    var i = ref.indexOf(':'), id = ref.slice(i + 1), from = ref.slice(0, i);
    if (from === 'say') { var p = SAY.filter(function (x) { return x.id === id; })[0]; return p && {name: p.name, text: p.text, dur: 2200}; }
    var s = sounds.concat(chimes.map(function (c) { return {id: c.file, name: c.name, dur: c.dur * 1000}; })).filter(function (x) { return x.id === id; })[0];
    return s && {name: s.name, text: s.voice ? '我的' : '音效', dur: s.dur};
  }
  function pos() { var m = d.music; return m.playing ? m.pos + now() - m.at : m.pos; }
  function state() {
    var t = d.talk, r = d.rec, j = d.now;
    return {ok: true, talk: {on: t.on, kind: t.kind, src: t.src, started: t.on && now() - t.at > 900, deferred: t.on && !!t.deferred, ms: t.on ? now() - t.at : 0},
      shout_mode: d.mode, fx: d.fx,
      rec: {state: r.state, ms: r.state === 'rec' ? now() - r.at : 0, max: 60000, dur: r.dur, take: r.take, error: r.error, preview: !!r.preview, preview_ms: r.preview ? now() - r.preview : 0, outline: r.outline},
      now: j && {kind: j.kind, id: j.id, label: j.label, sounding: now() > j.at, loop: j.loop, round: j.round, dur: j.dur, ms: Math.max(0, now() - j.at), outline: j.kind === 'take' ? envelope(120, 3) : undefined},
      cabin: d.cabin, inside: d.inside || '', news: up.skip || up.fell ? '' : up.ver, ask: up.ask, song: d.music.playing, music: d.set.music_on, vol: d.vol, sounds: sounds, notice: d.notice, mic: q.get('mic') !== '0', store: d.store, sandbox: d.sandbox, link: d.link, theme: d.theme,
      quick: d.quick.split(',').filter(find).map(function (r) { var x = find(r); return {ref: r, name: x.name, text: x.text}; }),
      phone: {on: d.phone.on, peer: d.phone.peer, open: d.phone.open, ask: d.phone.ask},
      dark: d.theme !== 'light'};
  }
  var api = {
    state: state,
    'talk/start': function (b) {
      if (d.now) d.now = null;
      if (!d.talk.on || d.talk.src === 'phone') d.talk = {on: true, src: 'page', at: now(), deferred: d.mode !== 'live' && !b.sing};
      d.talk.kind = b.sing ? 'sing' : b.latch ? 'latch' : 'hold';
    },
    'talk/stop': function (b) {
      var t = d.talk;
      if (t.on && t.deferred && !b.drop) sound('take', 'take', '你说的话', now() - t.at);
      t.on = false;
    },
    shout_mode: function (b) { d.mode = b.mode; d.talk.on = false; },
    fx: function (b) { d.fx = b.mode; },
    'rec/start': function () { d.rec = {state: 'rec', at: now(), dur: 0, take: d.rec.take, error: '', preview: 0, outline: []}; },
    'rec/stop': function () {
      var r = d.rec;
      r.dur = now() - r.at;
      if (r.dur < 400) { r.state = 'idle'; r.error = '太短了，按住多说一会儿'; } else { r.state = 'ready'; r.take++; r.outline = envelope(120, 3); }
      return state();
    },
    'rec/discard': function () { d.rec.state = 'idle'; d.rec.preview = 0; },
    'rec/preview': function () { var r = d.rec; r.preview = r.preview ? 0 : now(); if (r.preview) setTimeout(function () { r.preview = 0; }, r.dur); },
    'rec/send': function () { sound('take', 'take', '你说的话', d.rec.dur); },
    'rec/save': function () { sounds.push({id: 'v' + sounds.length, name: '录音 2', voice: true, dur: d.rec.dur, wave: envelope(64, 5)}); return {name: '录音 2'}; },
    say: function () { return {list: SAY, who: d.set.say_who}; },
    play: function (b) { var s = find(b.ref); sound('clip', b.ref, s.name, s.dur, b.loop); },
    stop: function (b) { d.now = null; if (b.sound) return; d.talk.on = false; d.music.pos = pos(); d.music.playing = false; },
    volume: function (b) { Object.assign(d.vol, b); },
    listen: function (b) { d.cabin = d.cabin === b.ref ? '' : b.ref; setTimeout(function () { d.cabin = ''; }, 1500); },
    'sound/delete': function (b) { sounds = sounds.filter(function (x) { return x.id !== b.id; }); },
    'sound/rename': function (b) { sounds.forEach(function (x) { if (x.id === b.id) x.name = b.name; }); },
    'sound/builtins': function () { return {added: 0}; },
    tts: function (b) { if (b.act === 'play') sound('clip', 'tts', b.text, 2400); return {name: b.text}; },
    phone: function (b) {
      var p = d.phone;
      if (b.op === 'allow') { p.peer = p.ask.name; p.list.push({id: 'p' + (p.list.length + 1), name: p.ask.name}); }
      if (b.op === 'allow' || b.op === 'deny') p.ask = null;
      if (b.op === 'kick') p.peer = '';
      if (b.op === 'forget') p.list = p.list.filter(function (x) { return x.id !== b.id; });
    },
    diag: function () { return {text: '车外喊话 1.6.0\n车机 Android 9，2880×1080\n车外系统 193.18.1.200:23 已接通\nQNX qnx 7.0.0 aarch64le', file: '/sdcard/CarTalk/诊断_1226_211500.txt'}; },
    reset: function () { d.set.loud = 2; }, ball_pic: function (b) { d.set.ball_pic = b.path ? '../b.png' : ''; },
    hd: function (b) { if (b.set) d.set.hd = b.way; else sound('clip', 'hd' + b.way, b.way ? '高清音质' : '普通音质', 2600); },
    files: function (b) { if (b.pic) return {pics: [{path: '/sdcard/Download/猫.jpg', name: '猫.jpg', dir: 'Download'}]}; return {usb: [{path: '/storage/U/鸣笛.mp3', name: '鸣笛.mp3', dir: 'U', size: 88213}], local: [{path: '/sdcard/Download/欢迎光临.wav', name: '欢迎光临.wav', dir: 'Download', size: 312044}]}; },
    'import': function (b) { return {name: b.path.split('/').pop()}; },
    upload: function (b) { d.up.on = b.on !== false; if ('keep' in b) d.up.keep = b.keep; return {on: d.up.on, url: 'http://192.168.43.1:8088', qr: QR, keep: d.up.keep, got: 0, last: ''}; },
    music: function (b) {
      var m = d.music, r = {play: {track: m.track, playing: m.playing, loading: false, pos: pos(), dur: m.track ? m.track.dur : 0, error: '', out: m.playing ? 'on' : 'off', out_error: '', lag: m.playing ? 2400 : 0, level: m.level, align: m.align, aligned: true, scanning: m.scanning}, scanned: true};
      if (b.list !== false) r.list = songs;
      return r;
    },
    'music/scan': function () { if (!d.set.music_on) return OFF; d.music.scanning = true; setTimeout(function () { d.music.scanning = false; }, 1500); },
    'music/play': function (b) { if (!d.set.music_on) return OFF; d.music.track = songs.filter(function (x) { return x.id === b.id; })[0]; d.music.pos = 0; d.music.at = now(); d.music.playing = true; },
    'music/toggle': function () { if (!d.set.music_on) return OFF; var m = d.music; m.pos = pos(); m.at = now(); m.track = m.track || songs[0]; m.playing = !m.playing; },
    'music/step': function (b) { var i = songs.indexOf(d.music.track); api['music/play']({id: songs[(i + b.d + songs.length) % songs.length].id}); },
    'music/seek': function (b) { d.music.pos = b.ms; d.music.at = now(); },
    'music/level': function (b) { d.music.level = b.v; },
    'music/align': function (b) { d.music.align = b.ms; },
    scene: function () { return {scene: scene, chimes: chimes}; },
    'scene/set': function (b) {
      if ('level' in b) scene.level = b.level;
      scene.list.forEach(function (x) {
        if (x.key !== b.key) return;
        if ('on' in b) x.on = b.on;
        if ('loop' in b) x.loop = b.loop;
        if ('out' in b) x.out = b.out;
        if ('at' in b) x.at = b.at;
        if ('sound' in b) { x.sound = b.sound; x.sound_name = b.sound === 'default' ? '默认提示音' : find(b.sound).name; }
      });
      return api.scene();
    },
    'scene/test': function (b) {
      var x = scene.list.filter(function (s) { return s.key === b.key; })[0];
      if (x.out !== false) return sound('scene', b.key, x.name, 2000);
      d.inside = x.name;
      setTimeout(function () { d.inside = ''; }, 2000);
    },
    update: function (b) {
      var off = q.get('net') === '0';
      if (b.op === 'check') { up.state = 'check'; setTimeout(function () { up.state = off ? 'bad' : ''; up.why = off ? '连不上 GitHub，换个网络再试' : ''; if (!off) found(); }, 700); }
      if (b.op === 'go') { up.state = 'get'; up.ask = up.fell = false; up.done = 0; up.t = setInterval(function () { up.done = Math.min(up.size, up.done + up.size / 20); if (up.done < up.size) return; clearInterval(up.t); up.sys = !!q.get('sys'); up.state = up.sys ? 'ready' : 'swap'; setTimeout(swap, 900); }, 100); }
      if (b.op === 'cancel') { clearInterval(up.t); up.state = ''; }
      if (b.op === 'later') { up.ask = false; d.later = (d.later || 0) + 1; }
      if (b.op === 'skip') { up.ask = false; up.skip = true; }
      if (b.op === 'now') { api.stop({}); d.rec.state = 'idle'; swap(); }
      if (b.op === 'shown') d.shown = true;
      if (b.op === 'install') d.installed = true;
      if (b.op === 'keep') return {file: '/storage/emulated/0/Download/车外喊话_CarTalk-car-1.7.0.apk'};
      return {up: up};
    },
    logs: function () { d.logs = (d.logs || 0) + 1; },
    'scene/learn': function (b) {
      var L = scene.learn;
      if (b.op === 'start') { L.state = 'run'; L.topic = b.topic; L.at = now(); L.count = 14; }
      else if (b.op === 'finish') { L.state = 'done'; L.file = '/sdcard/CarTalk/signal_log_1226_181500.txt'; L.items = [{label: '车辆信号 21400a1b:0', detail: '锁车时变成 1，11 秒后解锁时变成 0'}, {label: '中控屏亮灭', detail: '锁车时变成 off，9 秒后解锁时变成 on'}]; }
      else { L.state = 'idle'; if (b.op === 'use') scene.learned[L.topic] = true; if (b.op === 'clear') scene.learned[b.topic] = false; }
      L.ms = L.state === 'run' ? now() - L.at : 0;
      return api.scene();
    },
    settings: function (b) {
      if (b.music_on && !b.sure) return {ok: false, error: '放歌和唱歌可能损坏车外喇叭，要先确认一次才能打开'};
      if (b.music_on === false) { d.music.pos = pos(); d.music.playing = false; }
      delete b.sure;
      Object.keys(b).forEach(function (k) { if (k === 'theme') d.theme = b.theme; else if (k === 'mode') d.sandbox = b.mode === 'sandbox'; else if (k === 'quick') d.quick = b.quick; else if (k === 'phone') d.phone.on = b.phone; else d.set[k] = b[k]; });
    },
    setup: function () {
      var s = d.set;
      return {version: up.now, up: up, ball: {on: s.ball, showing: true, allowed: q.get('ball') !== '0', size: s.ball_sz, tap: s.ball_tap, dbl: s.ball_dbl, dbl_name: s.ball_dbl ? find(s.ball_dbl).name : '', form: s.ball_form, op: s.ball_op, pic: s.ball_pic},
        loud: s.loud, hd: {way: s.hd, can: true}, ext_play: s.ext_play, phone: {on: d.phone.on, peer: d.phone.peer, open: d.phone.open, list: d.phone.list}, autostart: s.autostart, nr: s.nr, vb: s.vb,
        vrkey: s.vrkey, vrkey_link: 'direct', iccoa: true,
        channel: {host: '193.18.1.200', port: 23, user: 'root', has_pass: false, device: '0:4', hw_vol: 100, frag: 768, share_dir: '/usr/nfs_share/common/', car: '坦克 400', wave_args: '', hint: '', is_default: true},
        upload: api.upload({on: d.up.on}), car: {gear: 'P', kmh: 0}};
    },
    permission: function () { d.store = true; scene.list.forEach(function (x) { if (x.sig === 'ask') { x.sig = 'ok'; x.sig_text = '能读到电量，现在 63%'; } }); }, 'overlay/grant': function () { }, 'iccoa/open': function () { },
    'channel/probe': function () { return {results: [{host: '193.18.1.200', port: 23, state: 'root', hint: ''}]}; },
    'channel/set': function () { }, 'channel/reset': function () { },
    'channel/test': function () { sound('clip', 'test', '测试音', 1500); }, 'factory/restore': function () { }
  };
  var SLOW = ['rec/stop', 'sound/builtins', 'tts', 'files', 'import', 'channel/probe', 'diag'], QR = '';
  window.__mock = {d: d, api: api, scene: scene, say: say, qr: function (s) { QR = s; }};
  window.CarTalkHost = {
    call: function (s) {
      var r = JSON.parse(s), f = api[r.path.replace('/api/', '')];
      if (!f) throw new Error('没有这个接口 ' + r.path);
      var out = Object.assign({ok: true}, f(r.body) || {});
      if (SLOW.indexOf(r.path.replace('/api/', '')) < 0) return JSON.stringify({sync: true, data: out});
      setTimeout(function () { window.__carTalkResolve(r.id, JSON.stringify(out)); }, 200);
      return JSON.stringify({sync: false, id: r.id});
    },
    live: function (since) {
      var from = Math.max(Math.max(0, d.seq - 200), Math.min(d.seq, since)), j = d.now;
      var bits = (d.talk.on ? 1 : 0) | (d.talk.on && now() - d.talk.at > 900 ? 2 : 0) | {idle: 0, rec: 1, ready: 2}[d.rec.state] << 2
        | (j ? now() > j.at ? 32 : 16 : 0) | (d.music.playing ? 64 : 0) | (d.cabin ? 128 : 0) | (d.rec.preview ? 256 : 0) | (d.inside ? 512 : 0);
      return d.seq + '|' + d.wave.slice(d.wave.length - (d.seq - from)).join(',') + '|' + bits + '.' + (j ? j.at : 0) + '.' + d.notice.seq;
    }
  };
})();
