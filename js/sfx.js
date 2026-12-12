"use strict";
/*
 * 贪吃黏菌 · 规则原型 · 音效
 * 所有声音都用 Web Audio 现场合成（振荡器 + 噪声），不需要任何音频文件。
 * 浏览器要求先有一次点击或按键才能出声，所以在开局时调用 sfxInit()。
 */
const SFX = {
  VOL: 0.5, // 总音量
  ctx: null,
  master: null,
  muted: false,
  noise: null, // 一秒白噪声，所有噪声音效共用
};

/** 第一次点击或按键时调用：创建或唤醒音频 */
function sfxInit() {
  if (!SFX.ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return; // 浏览器不支持：静音运行
    SFX.ctx = new AC();
    SFX.master = SFX.ctx.createGain();
    SFX.master.gain.value = SFX.muted ? 0 : SFX.VOL;
    SFX.master.connect(SFX.ctx.destination);
  }
  if (SFX.ctx.state === "suspended") SFX.ctx.resume();
}

function sfxMute(on) {
  SFX.muted = on;
  if (SFX.master) SFX.master.gain.value = on ? 0 : SFX.VOL;
}

/** 一个音：波形 type，频率从 f0 滑到 f1，dur 秒内衰减完 */
function sfxTone(type, f0, f1, dur, vol, delay) {
  const c = SFX.ctx,
    t = c.currentTime + (delay || 0);
  const o = c.createOscillator(),
    g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0)
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(SFX.master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** 一段噪声：带通滤波，中心频率从 freq 滑到 f1（不给就固定） */
function sfxNoise(dur, vol, freq, q, delay, f1) {
  const c = SFX.ctx,
    t = c.currentTime + (delay || 0);
  if (!SFX.noise) {
    SFX.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = SFX.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource(),
    f = c.createBiquadFilter(),
    g = c.createGain();
  src.buffer = SFX.noise;
  src.loop = true;
  f.type = "bandpass";
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(SFX.master);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

/**
 * 播放一个音效。s 是引发它的黏菌：玩家自己的正常响，别的按距离压低。
 * 名字见下面 switch：eat biteHit biteHurt physarum coal shakeHit net stuck die
 * deny ready tick start win second third end lose
 */
function sfx(name, s, delay) {
  if (typeof netTapSfx === "function") netTapSfx(name, s); // 联机：房主把这条声音带给客人
  const c = SFX.ctx;
  if (!c || SFX.muted) return;
  let v = 1;
  if (s && W && s !== meSlime(W)) {
    const p = meSlime(W);
    v = clamp(0.35 - Math.hypot(s.x - p.x, s.y - p.y) * 0.7, 0, 0.35);
    if (v < 0.03) return;
  }
  switch (name) {
    case "eat": {
      // 连着吃时音高逐级升高
      const now = c.currentTime;
      s.eatStep = now - s.eatAt < 0.45 ? Math.min(s.eatStep + 1, 7) : 0;
      s.eatAt = now;
      const f = 520 * Math.pow(2, s.eatStep / 6);
      sfxTone("sine", f, f * 1.45, 0.08, 0.2 * v);
      break;
    }
    case "biteHit": // 咬到别人：脆的一下
      sfxNoise(0.11, 0.4 * v, 1500, 1.2, 0, 500);
      sfxTone("sine", 320, 150, 0.13, 0.3 * v);
      break;
    case "biteHurt": // 被咬：闷的一下
      sfxNoise(0.2, 0.45 * v, 420, 0.8);
      sfxTone("sawtooth", 220, 70, 0.24, 0.25 * v);
      break;
    case "physarum": // 冲刺：上扬的呼啸
      sfxNoise(0.32, 0.3 * v, 500, 1.5, 0, 3200);
      sfxTone("triangle", 280, 880, 0.26, 0.2 * v);
      break;
    case "coal": // 震落：低频轰。往下扫的音从高处起，笔记本喇叭才放得出
      sfxTone("triangle", 392, 98, 0.45, 0.36 * v);
      sfxTone("square", 196, 65, 0.3, 0.08 * v);
      sfxTone("sine", 95, 38, 0.5, 0.45 * v); // 耳机上才听得到的超低频
      sfxNoise(0.4, 0.35 * v, 500, 0.7, 0, 200);
      break;
    case "shakeHit": // 震落打中
      sfxNoise(0.22, 0.9 * v, 800, 1, 0.04, 300);
      sfxTone("triangle", 440, 220, 0.12, 0.18 * v, 0.04);
      break;
    case "net": // 黏网：黏腻的一下
      sfxTone("triangle", 520, 170, 0.22, 0.25 * v);
      sfxNoise(0.25, 0.2 * v, 1300, 4);
      break;
    case "stuck": // 被粘住
      sfxTone("square", 170, 90, 0.26, 0.14 * v);
      sfxNoise(0.22, 0.25 * v, 300, 2);
      break;
    case "die": // 出局
      sfxTone("triangle", 420, 55, 0.65, 0.35 * v);
      sfxNoise(0.5, 0.25 * v, 240, 0.8);
      break;
    case "deny": // 冷却中按技能
      sfxTone("triangle", 150, 110, 0.08, 0.2);
      break;
    case "ready": // 技能冷却好了
      sfxTone("sine", 880, 1320, 0.09, 0.12);
      break;
    case "tick": // 最后 10 秒
      sfxTone("square", 880, 880, 0.05, 0.16);
      break;
    case "start":
      [392, 523, 659].forEach((f, i) =>
        sfxTone("triangle", f, f, 0.14, 0.22, (delay || 0) + i * 0.09),
      );
      break;
    case "win": // 冠军：四声上行，落在明亮的和弦上
      [523, 659, 784, 1047].forEach((f, i) =>
        sfxTone("triangle", f, f, 0.2, 0.24, i * 0.12),
      );
      [523, 659, 784, 1047].forEach((f) =>
        sfxTone("triangle", f, f, 0.7, 0.14, 0.5),
      );
      sfxNoise(0.5, 0.12, 6000, 0.8, 0.5); // 一点亮闪闪的沙沙声
      break;
    case "second": // 亚军：三声上行，尾音拖长，再叠一个高八度
      [392, 523, 659].forEach((f, i) =>
        sfxTone("triangle", f, f, i === 2 ? 0.45 : 0.18, 0.24, i * 0.13),
      );
      sfxTone("sine", 784, 784, 0.4, 0.1, 0.26);
      break;
    case "third": // 季军：两声上行，尾音拖长
      sfxTone("triangle", 392, 392, 0.16, 0.24);
      sfxTone("triangle", 523, 523, 0.4, 0.24, 0.13);
      break;
    case "end":
      [523, 392].forEach((f, i) =>
        sfxTone("triangle", f, f, 0.22, 0.22, i * 0.14),
      );
      break;
    case "lose":
      [392, 330, 262].forEach((f, i) =>
        sfxTone("triangle", f, f, 0.3, 0.24, i * 0.18),
      );
      break;
  }
}

/** 选菌株时的声音：每种菌株一个自己的音。k 是音量倍数 */
function sfxPick(key, k) {
  if (!SFX.ctx || SFX.muted) return;
  if (key === "physarum") {
    // 快：两个上行的短音
    sfxTone("triangle", 587, 587, 0.09, 0.2 * k);
    sfxTone("triangle", 880, 880, 0.13, 0.2 * k, 0.07);
  } else if (key === "coal") {
    // 壮：低而沉，一个八度往下滑。基音不能太低，否则笔记本喇叭放不出来
    sfxTone("triangle", 392, 196, 0.3, 0.34 * k);
    sfxTone("square", 196, 98, 0.18, 0.07 * k);
    sfxNoise(0.08, 0.3 * k, 700, 1); // 开头敲一下
  } else {
    // 黏：拨一下
    sfxTone("triangle", 660, 330, 0.16, 0.22 * k);
    sfxTone("sine", 990, 990, 0.1, 0.08 * k, 0.03);
  }
}

/* ---------- 背景音乐 ----------
 * 四个和弦循环（C Am F G），每个和弦两小节：铺底长音 + 低音 + 拨奏分解和弦。
 * 八小节换一次拨奏型，高八度，十六小节一个完整循环。
 */
const BGM = {
  VOL: 0.5, // 音乐比音效低一档
  bpm: 96,
  gain: null, // 音乐自己的音量，挂在总音量下面
  on: false,
  step: 0, // 下一个八分音符的序号
  next: 0, // 它的时刻
};
const BGM_CHORDS = [
  [261.63, 329.63, 392.0, 493.88], // Cmaj7
  [220.0, 261.63, 329.63, 392.0], // Am7
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [196.0, 246.94, 293.66, 329.63], // G6
];
const BGM_BASS = [130.81, 110.0, 87.31, 98.0];
const BGM_PATTERN = [
  [0, 2, 1, 3, 2, 1, 3, 2],
  [0, 1, 2, 3, 2, 3, 1, 2],
];

function bgmInit() {
  if (BGM.gain || !SFX.ctx) return;
  BGM.gain = SFX.ctx.createGain();
  BGM.gain.gain.value = 0;
  BGM.gain.connect(SFX.master);
}

/** 开始放音乐：已经在放就接着放，不从头来 */
function bgmStart() {
  if (!SFX.ctx) return;
  bgmInit();
  if (BGM.on) return;
  BGM.on = true;
  BGM.step = 0;
  BGM.next = SFX.ctx.currentTime + 0.1;
  BGM.gain.gain.setTargetAtTime(BGM.VOL, SFX.ctx.currentTime, 0.05);
}

/** 结束：淡出 */
function bgmStop() {
  BGM.on = false;
  if (BGM.gain) BGM.gain.gain.setTargetAtTime(0, SFX.ctx.currentTime, 0.15);
}

/** 暂停时压低，回来时恢复 */
function bgmDuck(on) {
  if (BGM.gain && BGM.on)
    BGM.gain.gain.setTargetAtTime(
      on ? BGM.VOL * 0.4 : BGM.VOL,
      SFX.ctx.currentTime,
      0.1,
    );
}

/** 排第 step 个八分音符（从 0 起）的声音，t 是它该响的时刻 */
function bgmStep(step, t) {
  const c = SFX.ctx;
  const bar = Math.floor(step / 8), // 第几小节
    ci = Math.floor(bar / 2) % 4, // 第几个和弦
    chord = BGM_CHORDS[ci],
    i = step % 8,
    spb = 60 / BGM.bpm / 2;
  const voice = (type, f, dur, vol, attack) => {
    const o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(BGM.gain);
    o.start(t);
    o.stop(t + dur + 0.05);
  };
  if (i === 0 && bar % 2 === 0) {
    // 和弦开头：铺底长音，持续两小节
    for (const f of chord) {
      const o = c.createOscillator(),
        g = c.createGain(),
        dur = spb * 16;
      o.type = "sine";
      o.frequency.value = f / 2;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.05, t + 0.9);
      g.gain.setValueAtTime(0.05, t + dur - 0.9);
      g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.3);
      o.connect(g).connect(BGM.gain);
      o.start(t);
      o.stop(t + dur + 0.35);
    }
  }
  if (i % 4 === 0) voice("sine", BGM_BASS[ci], 0.9, 0.22, 0.02); // 低音
  // 拨奏：前八小节原位，后八小节高八度
  const pat = BGM_PATTERN[Math.floor(bar / 8) % 2],
    f = chord[pat[i]] * (Math.floor(bar / 8) % 2 ? 2 : 1);
  voice("triangle", f, 0.42, i % 4 === 0 ? 0.16 : 0.11, 0.006);
  voice("sine", f * 2, 0.12, 0.04, 0.004);
}

/** 每帧调用：把接下来 0.25 秒内的音符排进时间线 */
function bgmTick() {
  if (!BGM.on) return;
  const c = SFX.ctx,
    spb = 60 / BGM.bpm / 2;
  if (BGM.next < c.currentTime) BGM.next = c.currentTime + 0.05; // 卡顿后不补播
  while (BGM.next < c.currentTime + 0.25) {
    bgmStep(BGM.step, BGM.next);
    BGM.step++;
    BGM.next += spb;
  }
}
