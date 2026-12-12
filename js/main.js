"use strict";
/*
 * 贪吃黏菌 · 规则原型 · 入口：标题、选菌株、输入、界面、主循环
 * 直接双击 index.html 就能玩，不需要服务器。联机部分在 net.js。
 */
const $ = (id) => document.getElementById(id);
const el = {
  rank: $("rank"),
  rankRows: $("rankRows"),
  timer: $("timer"),
  side: $("side"),
  strainName: $("strainName"),
  strainTag: $("strainTag"),
  skillBtn: $("skillBtn"),
  skillSec: $("skillSec"),
  skillIco: $("skillIco"),
  skillName: $("skillName"),
  skillDesc: $("skillDesc"),
  passive: $("passive"),
  title: $("title"),
  beginBtn: $("beginBtn"),
  netBtn: $("netBtn"),
  titleMsg: $("titleMsg"),
  net: $("net"),
  lobby: $("lobby"),
  start: $("start"),
  startSub: $("startSub"),
  cards: $("cards"),
  pause: $("pause"),
  end: $("end"),
  endTitle: $("endTitle"),
  endSub: $("endSub"),
  endTable: $("endTable"),
  again: $("again"),
  mute: $("muteBtn"),
};

let state = "title"; // title | net | lobby | start | play | pause | end
const mouse = { x: 0, y: 0, has: false };
const me = () => meSlime(W);

// ---------- 界面切换 ----------
function showOverlay(name) {
  for (const k of ["title", "net", "lobby", "start", "pause", "end"])
    el[k].classList.toggle("hidden", k !== name);
}

function showHud(on) {
  for (const k of ["rank", "timer", "side"])
    el[k].classList.toggle("hidden", !on);
}

function clearConfetti() {
  conf.pieces = [];
  conf.g.clearRect(0, 0, conf.cv.width, conf.cv.height);
}

// ---------- 开局：三张菌株卡片 ----------
el.cards.innerHTML = STRAINS.map(
  (s) => `
  <div class="card" data-key="${s.key}">
    <div class="sw" style="background: radial-gradient(circle at 35% 35%, ${s.pal.core}, ${s.pal.mid} 55%, ${s.pal.edge})"></div>
    <h2>${s.name}<small>${s.tag}</small></h2>
    <dl>
      <dt>主动</dt><dd>${s.skill.name}：${s.skill.desc}（冷却 ${s.skill.cd} 秒）</dd>
      <dt>被动</dt><dd>${s.passive}</dd>
      <dt>打法</dt><dd>${s.play}</dd>
    </dl>
  </div>`,
).join("");
el.cards.querySelectorAll(".card").forEach((card) => {
  card.addEventListener("click", () => startRound(card.dataset.key));
  // 鼠标移到卡片上：轻响一下这个菌株自己的声音
  card.addEventListener("pointerenter", () => sfxPick(card.dataset.key, 0.45));
});

/** 标题界面的"开始游戏"：浏览器规定要有这一次点击或按键才允许出声 */
function beginGame() {
  sfxInit();
  bgmStart();
  NET.joinRoom = null;
  state = "start";
  el.startSub.textContent = "选一种菌株开始（点击卡片）";
  showOverlay("start");
  canvas.focus();
}
el.beginBtn.addEventListener("click", beginGame);

/** 选好菌株：单人直接开局；带着房间码进来的转去加入联机房间 */
function startRound(key) {
  sfxInit(); // 点击或按键后才能出声
  sfxPick(key, 1);
  if (NET.joinRoom) {
    netJoin(NET.joinRoom, key);
    return;
  }
  W = newWorld(key);
  sfx("start", null, 0.22);
  bgmStart();
  enterPlay();
}

/** 进入对局界面（单人和联机共用） */
function enterPlay() {
  state = "play";
  lastTick = 0;
  cooling = false;
  showOverlay(null);
  showHud(true);
  const s = me().strain;
  el.strainName.textContent = s.name;
  el.strainTag.textContent = s.tag;
  el.skillIco.textContent = s.icon;
  el.skillName.textContent = s.skill.name;
  el.skillDesc.textContent = s.skill.desc;
  el.passive.textContent = "被动：" + s.passive;
  hudAt = 0;
  canvas.focus();
}

/** 单人：回选菌株界面 */
function toStart() {
  W = newWorld("physarum"); // 背景里放一局不动的当摆设
  state = "start";
  showHud(false);
  showOverlay("start");
  clearConfetti();
  if (SFX.ctx) bgmStart(); // 打完一局回来：声音已经解锁，选菌界面直接放音乐
  canvas.focus(); // 让键盘事件落到页面上（嵌在别的页面里时尤其需要）
}

/** 回标题界面（联机入口的返回、联机中断都到这里） */
function toTitle() {
  if (typeof NET !== "undefined" && NET.mode !== "solo") netCleanup();
  W = newWorld("physarum");
  state = "title";
  showHud(false);
  showOverlay("title");
  clearConfetti();
  canvas.focus();
}

// ---------- 结算 ----------
function endRound() {
  state = "end";
  if (NET.mode === "host") sendAll(netSnap()); // 把最终排名带给客人
  const p = me(),
    place = W.order.indexOf(p) + 1;
  const out = p.dead,
    podium = !out && place <= 3; // 玩家进了前三名
  el.endTitle.textContent = out
    ? "你出局了"
    : ["冠军！", "亚军！", "季军！"][place - 1] || `第 ${place} 名`;
  el.endTitle.className = podium ? "top" + place : "";
  bgmStop();
  // 前三名各有一段结算音：冠军最热闹，亚军、季军依次简短
  sfx(out ? "lose" : ["win", "second", "third"][place - 1] || "end");
  el.endSub.textContent =
    (W.reason === "time"
      ? "时间到，按质量排名"
      : W.reason === "last"
        ? "场上只剩一只"
        : `第 ${Math.ceil(p.deadAt)} 秒出局`) +
    (out ? "" : ` · 第 ${place} 名`);
  const medal = ["🥇", "🥈", "🥉"],
    placeName = ["冠军", "亚军", "季军"];
  el.endTable.innerHTML = W.order
    .map(
      (s, i) => `
    <tr class="${s.isPlayer ? "me" : ""} ${s.dead ? "dead" : ""} ${i < 3 ? "top r" + (i + 1) : ""}">
      <td>${i < 3 ? medal[i] : i + 1}</td><td>${s.isPlayer ? "你" : s.name}${i < 3 ? `<span class="place">${placeName[i]}</span>` : ""}</td><td>${s.strain.name}</td>
      <td>${s.dead ? "出局" : Math.round(s.mass)}</td>
    </tr>`,
    )
    .join("");
  setTimeout(() => {
    if (state !== "end") return;
    showOverlay("end");
    if (podium) confetti(place); // 玩家进了前三：撒彩带，名次越靠前越多
  }, 900);
}

/** 结算界面的"再来一局"：单人回选菌，联机回房间（客人是向房主申请） */
function again() {
  if (NET.mode === "solo") toStart();
  else netAgain();
}

// ---------- 结算彩带 ----------
const conf = { cv: $("confetti"), g: null, pieces: [] };
conf.g = conf.cv.getContext("2d");
const CONF_COLORS = [
  ["#f5b301", "#ffd84a", "#ff8a3c", "#fff3b0"], // 金
  ["#aab4c3", "#d5dbe5", "#8d99ab", "#f2f4f8"], // 银
  ["#c98a4b", "#e0a96d", "#a8692f", "#f0c9a0"], // 铜
];
function sizeConfetti() {
  conf.cv.width = window.innerWidth;
  conf.cv.height = window.innerHeight;
}
sizeConfetti();
window.addEventListener("resize", sizeConfetti);

/** 玩家第 place 名：撒彩带，从屏幕上方落下 */
function confetti(place) {
  const n = [180, 70, 40][place - 1],
    cols = CONF_COLORS[place - 1];
  for (let i = 0; i < n; i++) {
    conf.pieces.push({
      x: Math.random() * conf.cv.width,
      y: -20 - Math.random() * conf.cv.height * 0.5,
      vx: (Math.random() - 0.5) * 120,
      vy: 120 + Math.random() * 200,
      w: 7 + Math.random() * 7,
      h: 4 + Math.random() * 5,
      rot: Math.random() * TAU,
      vr: (Math.random() - 0.5) * 9,
      color: cols[Math.floor(Math.random() * cols.length)],
      life: 5 + Math.random() * 2,
      t: 0,
    });
  }
}

function drawConfetti(dt) {
  const g = conf.g;
  g.clearRect(0, 0, conf.cv.width, conf.cv.height);
  if (!conf.pieces.length) return;
  for (const p of conf.pieces) {
    p.t += dt;
    p.vy += 60 * dt; // 轻微重力
    p.vx *= 1 - 0.6 * dt; // 空气阻力
    p.x += (p.vx + Math.sin(p.t * 3 + p.rot) * 20) * dt; // 左右飘
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
    g.save();
    g.translate(p.x, p.y);
    g.rotate(p.rot);
    g.globalAlpha = clamp(p.life - p.t, 0, 1);
    g.fillStyle = p.color;
    g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    g.restore();
  }
  conf.pieces = conf.pieces.filter(
    (p) => p.t < p.life && p.y < conf.cv.height + 30,
  );
}

// ---------- 界面刷新 ----------
let hudAt = 0;
function updateHud(now) {
  if (state !== "play" && state !== "pause") return;
  const p = me();
  el.skillBtn.style.setProperty("--p", (p.cd / p.strain.skill.cd).toFixed(3));
  el.skillSec.textContent = p.cd > 0 ? Math.ceil(p.cd) : "";
  if (now - hudAt < 150) return;
  hudAt = now;
  el.timer.textContent = Math.ceil(CFG.ROUND_TIME - W.time);
  const order = rankOf(W);
  const top = Math.max(
    CFG.START_MASS,
    ...W.slimes.map((s) => (s.dead ? 0 : s.mass)),
  );
  el.rankRows.innerHTML = order
    .map((s, i) => {
      const pct = s.dead ? 0 : Math.round((s.mass / top) * 100);
      return `<div class="row${s.isPlayer ? " me" : ""}${s.dead ? " dead" : ""}">
      <span class="no">${i + 1}</span><span class="dot" style="background:${s.strain.pal.mid}"></span>
      <span class="nm">${s.isPlayer ? "你" : s.name}</span><span class="ms">${s.dead ? "出局" : Math.round(s.mass)}</span>
      <div class="bar"><i style="width:${pct}%;background:${s.strain.pal.mid}"></i></div>
    </div>`;
    })
    .join("");
}

/** 对局中的周期性提示音：最后 10 秒滴答、技能冷却完成 */
function roundTick() {
  const left = Math.ceil(CFG.ROUND_TIME - W.time);
  if (left <= 10 && left !== lastTick) {
    lastTick = left;
    sfx("tick");
  }
  if (cooling && me().cd <= 0) sfx("ready");
  cooling = me().cd > 0;
}

// ---------- 输入 ----------
/** 放技能：客人和房主走不同路径 */
function skill() {
  if (state !== "play") return;
  if (NET.mode === "client") netPressSkill();
  else useSkill(W, me());
}

window.addEventListener("pointermove", (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  mouse.has = true;
});
canvas.addEventListener("pointerdown", (e) => {
  canvas.focus();
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  mouse.has = true;
  if (e.button === 0) skill();
});
el.skillBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  skill();
});
el.again.addEventListener("click", again);
function toggleMute() {
  sfxInit();
  sfxMute(!SFX.muted);
  el.mute.textContent = SFX.muted ? "🔇" : "🔊";
  canvas.focus();
}
el.mute.addEventListener("click", toggleMute);

/** 暂停：单人和房主有效；客人由房主的暂停消息带动（net.js） */
function setPause(on) {
  if (on && state === "play") {
    state = "pause";
    $id("pauseHint").textContent =
      NET.mode === "client" ? "房主已暂停" : "按 Esc 继续";
    showOverlay("pause");
    bgmDuck(true);
    if (NET.mode === "host") sendAll({ t: "pause", on: true });
  } else if (!on && state === "pause") {
    state = "play";
    showOverlay(null);
    bgmDuck(false);
    if (NET.mode === "host") sendAll({ t: "pause", on: false });
  }
}

window.addEventListener("keydown", (e) => {
  if (state === "title" && (e.code === "Enter" || e.code === "Space")) {
    e.preventDefault();
    beginGame();
    return;
  }
  if (e.code === "KeyM") toggleMute();
  else if (e.code === "Space") {
    e.preventDefault();
    skill();
  } else if (state === "start" && NET.mode === "solo") {
    // 按物理键位判断：不受输入法、数字小键盘锁定状态影响
    const m =
      /^(?:Digit|Numpad)([1-3])$/.exec(e.code) || /^([1-3])$/.exec(e.key);
    if (m) startRound(STRAINS[Number(m[1]) - 1].key);
  } else if (e.code === "Escape") {
    if (NET.mode !== "client") {
      if (state === "play") setPause(true);
      else if (state === "pause") setPause(false);
    }
  } else if (state === "end" && e.code === "Enter") {
    again();
  }
});

// ---------- 主循环 ----------
let last = performance.now();
let lastTick = 0; // 上一声滴答对应的剩余秒数
let cooling = false; // 上一帧技能是否在冷却
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (state === "play") {
    const p = me();
    if (mouse.has && !p.dead) {
      p.aimX = (mouse.x - CX) / RP;
      p.aimY = (mouse.y - CY) / RP;
    }
    if (NET.mode === "client") {
      netClientFrame(dt, now); // 插值 + 上报指针
      if (W.over) endRound();
      else roundTick();
    } else {
      stepWorld(W, dt);
      if (NET.mode === "host") netHostFrame(now);
      if (W.over) endRound();
      else roundTick();
    }
  } else if (state === "end") {
    stepFx(W, dt);
    drawConfetti(dt);
  } else if (state !== "pause" && W) {
    // 标题、联机入口、房间、选菌：背景里的黏菌只动外形
    for (const s of W.slimes) updateBody(s, dt);
  }
  render(mouse, state === "play" || state === "pause");
  bgmTick();
  updateHud(now);
  requestAnimationFrame(frame);
}

toTitle();
requestAnimationFrame(frame);
