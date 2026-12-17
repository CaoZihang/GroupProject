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
  demoBtn: $("demoBtn"),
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
  lang: $("langBtn"),
  pauseBtn: $("pauseBtn"),
};

let state = "title"; // title | net | lobby | start | play | pause | end
const mouse = { x: 0, y: 0, has: false };
const me = () => meSlime(W);

// ---------- 触屏：左摇杆 + 右下技能键 + 右上暂停 ----------
// 触屏和鼠标两套操作，按最近一次用的是哪种切换（body.touch 决定界面摆法）
let touchMode = window.matchMedia("(pointer: coarse)").matches;
const pad = { id: null, ox: 0, oy: 0, dx: 0, dy: 0 }; // dx、dy：摇杆方向，-1 ~ 1
const STICK_R = 56; // 摇杆半径（像素）
const STICK_DEAD = 0.15; // 摇杆死区：推杆量不超过它算没推
const STICK_REACH = 0.25; // 推杆时黏菌的目标点在身前这么远：足够远，速度不受"离指针越近越慢"限制，始终匀速
const NO_PTR = { x: 0, y: 0, has: false }; // 触屏时不画鼠标指针
const stickEl = $("stick"),
  stickKnob = $("stickKnob");
document.body.classList.toggle("touch", touchMode);

function setTouch(on) {
  if (touchMode === on) return;
  touchMode = on;
  document.body.classList.toggle("touch", on);
  if (!on) releaseStick();
}
function releaseStick() {
  pad.id = null;
  pad.dx = pad.dy = 0;
  stickKnob.style.transform = "";
}
/** 触点换算成游戏画面里的坐标：微信里画面转了 90°，屏幕的 x、y 要对调 */
const ptrX = (e) => (isRot() ? e.clientY : e.clientX);
const ptrY = (e) => (isRot() ? window.innerWidth - e.clientX : e.clientY);
function moveStick(e) {
  let dx = (ptrX(e) - pad.ox) / STICK_R,
    dy = (ptrY(e) - pad.oy) / STICK_R;
  const m = Math.hypot(dx, dy);
  if (m > 1) {
    dx /= m;
    dy /= m;
  }
  pad.dx = dx;
  pad.dy = dy;
  stickKnob.style.transform = `translate(${dx * STICK_R}px, ${dy * STICK_R}px)`;
}
/** 每帧：摇杆显不显示、摆在哪 */
function drawStick() {
  if (!touchMode || (state !== "play" && state !== "demo")) {
    stickEl.classList.add("hidden");
    stickEl.classList.remove("demo", "on");
    stickKnob.style.transform = "";
    if (pad.id !== null) releaseStick();
    return;
  }
  stickEl.classList.remove("hidden");
  if (state === "demo") {
    // 触屏版演示：摇杆摆在左下角，摇杆头朝脚本让黏菌去的方向推（demoTick 每帧给出方向）
    stickEl.classList.add("idle", "demo");
    stickEl.style.left = "";
    stickEl.style.top = "";
    stickEl.classList.toggle("on", Math.hypot(DEMO.padX, DEMO.padY) > 0.15);
    stickKnob.style.transform = `translate(${DEMO.padX * STICK_R}px, ${DEMO.padY * STICK_R}px)`;
    return;
  }
  stickEl.classList.remove("demo", "on");
  const active = pad.id !== null;
  stickEl.classList.toggle("idle", !active);
  if (active) {
    stickEl.style.left = pad.ox + "px";
    stickEl.style.top = pad.oy + "px";
  } else {
    stickEl.style.left = "";
    stickEl.style.top = "";
  }
}
/** 进全屏并试着锁成横屏（安卓 Chrome 有效，锁了之后手机自动旋转关着也会转过来）。
 *  iOS 和部分内置浏览器不支持，失败就算了 */
function lockLandscape() {
  try {
    const root = document.documentElement;
    const rq = root.requestFullscreen || root.webkitRequestFullscreen;
    const r = rq && rq.call(root);
    const lock = () => {
      try {
        const k =
          (screen.orientation &&
            screen.orientation.lock &&
            screen.orientation.lock("landscape")) ||
          (screen.lockOrientation && screen.lockOrientation("landscape")) ||
          (screen.mozLockOrientation &&
            screen.mozLockOrientation("landscape")) ||
          (screen.msLockOrientation && screen.msLockOrientation("landscape"));
        if (k && k.catch) k.catch(() => {});
      } catch (_) {}
      setTimeout(checkRotate, 300); // 有的浏览器转屏后不触发 resize
    };
    if (r && r.then) r.then(lock).catch(() => {});
    else lock();
  } catch (_) {}
}
function goLandscape() {
  if (touchMode && !IN_WX) lockLandscape();
}

// ---------- 竖屏提示 ----------
// 有的安卓浏览器转屏后 CSS 的 (orientation: portrait) 不更新，会一直盖着提示页；所以自己量窗口的高和宽
const TOUCH_DEVICE = window.matchMedia("(pointer: coarse)").matches;
let portraitOk = false; // 玩家点了"仍然竖屏玩"
function checkRotate() {
  const tall = window.innerHeight > window.innerWidth;
  // 微信里网页不跟手机转：整个画面自己转 90°，body 的宽高对调
  const rot = isRot();
  document.body.classList.toggle("wxrot", rot);
  document.body.style.width = rot ? window.innerHeight + "px" : "";
  document.body.style.height = rot ? window.innerWidth + "px" : "";
  if (IN_WX && !tall) portraitOk = false; // 微信能跟着转了：下次再竖过来时重新提醒
  const portrait = TOUCH_DEVICE && !portraitOk && tall;
  document.body.classList.toggle("portrait", portrait);
}
window.addEventListener("resize", checkRotate);
window.addEventListener("orientationchange", checkRotate);
document.addEventListener("fullscreenchange", checkRotate);
setInterval(checkRotate, 400); // 兜底：浏览器没触发事件时也能量到
checkRotate();
$("rotateBtn").addEventListener("click", lockLandscape);
$("rotateSkip").addEventListener("click", () => {
  portraitOk = true;
  checkRotate();
});
$("rotate").addEventListener("click", () => {
  if (!isRot()) return; // 微信里画面已经转成横的了：提示页点一下就关
  portraitOk = true;
  checkRotate();
});

// ---------- 界面切换 ----------
function showOverlay(name) {
  for (const k of ["title", "net", "lobby", "start", "pause", "end"])
    el[k].classList.toggle("hidden", k !== name);
  // 语言切换只在标题页和选菌页出现
  el.lang.classList.toggle("hidden", name !== "title" && name !== "start");
}

function showHud(on) {
  for (const k of ["rank", "timer", "side", "pauseBtn"])
    el[k].classList.toggle("hidden", !on);
}

function clearConfetti() {
  conf.pieces = [];
  conf.g.clearRect(0, 0, conf.cv.width, conf.cv.height);
}

// ---------- 开局：三张菌株卡片 ----------
function buildCards() {
  el.cards.innerHTML = STRAINS.map(
    (s) => `
  <div class="card" data-key="${s.key}">
    <div class="sw" style="background: radial-gradient(circle at 35% 35%, ${s.pal.core}, ${s.pal.mid} 55%, ${s.pal.edge})"></div>
    <h2>${strainT(s).name}<small>${strainT(s).tag}</small></h2>
    <dl>
      <dt>${t("cSkill")}</dt><dd>${strainT(s).skill.name}${t("colon")}${strainT(s).skill.desc} ${t("cd", s.skill.cd)}</dd>
      <dt>${t("cPassive")}</dt><dd>${strainT(s).passive}</dd>
      <dt>${t("cPlay")}</dt><dd>${strainT(s).play}</dd>
    </dl>
  </div>`,
  ).join("");
  el.cards.querySelectorAll(".card").forEach((card) => {
    card.addEventListener("click", () => startRound(card.dataset.key));
    // 鼠标移到卡片上：轻响一下这个菌株自己的声音
    card.addEventListener("pointerenter", () =>
      sfxPick(card.dataset.key, 0.45),
    );
  });
}

/** 选菌页底部那句话：带着房间码进来的提示先选菌株再加入 */
function refreshStartSub() {
  el.startSub.textContent = NET.joinRoom
    ? t("joinPick", NET.joinRoom)
    : t("pickStrain");
}

/** 切换语言后（i18n.js 调用）：重画菌株卡片和动态文字 */
function onLangChange() {
  buildCards();
  refreshStartSub();
  if (state === "title" || state === "start") {
    W = newWorld("physarum"); // 背景里那局摆设也换成新语言的名字
    el.titleMsg.textContent = "";
  }
}

/** 标题界面的"开始游戏"：浏览器规定要有这一次点击或按键才允许出声 */
function beginGame() {
  sfxInit();
  bgmStart();
  goLandscape();
  NET.joinRoom = null;
  state = "start";
  refreshStartSub();
  showOverlay("start");
  canvas.focus();
}
el.beginBtn.addEventListener("click", beginGame);

/** 标题界面的"玩法演示"：看一遍自动演示（用默认菌株），看完或跳过回标题界面 */
function startDemo() {
  sfxInit();
  goLandscape();
  demoStart("physarum");
}
el.demoBtn.addEventListener("click", startDemo);

/** 选好菌株：单人直接开局；带着房间码进来的转去加入联机房间 */
function startRound(key) {
  sfxInit(); // 点击或按键后才能出声
  sfxPick(key, 1);
  if (NET.joinRoom) {
    netJoin(NET.joinRoom, key);
    return;
  }
  startSolo(key);
}

/** 单人正式开局 */
function startSolo(key) {
  W = newWorld(key);
  sfx("start", null, 0.22);
  bgmStart();
  enterPlay();
}

/** 右侧面板：当前菌株的名字、技能和被动 */
function fillSide() {
  const s = strainT(me().strain);
  el.strainName.textContent = s.name;
  el.strainTag.textContent = s.tag;
  el.skillIco.textContent = me().strain.icon;
  el.skillName.textContent = s.skill.name;
  el.skillDesc.textContent = s.skill.desc;
  el.passive.textContent = t("passivePrefix") + s.passive;
}

/** 进入对局界面（单人和联机共用） */
function enterPlay() {
  state = "play";
  lastTick = 0;
  cooling = false;
  showOverlay(null);
  showHud(true);
  fillSide();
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
    ? t("youOut")
    : [t("place1"), t("place2"), t("place3")][place - 1] || t("placeN", place);
  el.endTitle.className = podium ? "top" + place : "";
  bgmStop();
  // 前三名各有一段结算音：冠军最热闹，亚军、季军依次简短
  sfx(out ? "lose" : ["win", "second", "third"][place - 1] || "end");
  el.endSub.textContent =
    (W.reason === "time"
      ? t("reasonTime")
      : W.reason === "last"
        ? t("reasonLast")
        : t("reasonOut", Math.ceil(p.deadAt))) +
    (out ? "" : t("placeSuffix", place));
  const medal = ["🥇", "🥈", "🥉"],
    placeName = [t("m1"), t("m2"), t("m3")];
  el.endTable.innerHTML = W.order
    .map(
      (s, i) => `
    <tr class="${s.isPlayer ? "me" : ""} ${s.dead ? "dead" : ""} ${i < 3 ? "top r" + (i + 1) : ""}">
      <td>${i < 3 ? medal[i] : i + 1}</td><td>${s.isPlayer ? t("you") : s.name}${i < 3 ? `<span class="place">${placeName[i]}</span>` : ""}</td><td>${strainT(s.strain).name}</td>
      <td>${s.dead ? t("out") : Math.round(s.mass)}</td>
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
  conf.cv.width = VW;
  conf.cv.height = VH;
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
      <span class="nm">${s.isPlayer ? t("you") : s.name}</span><span class="ms">${s.dead ? t("out") : Math.round(s.mass)}</span>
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
  if (e.pointerId === pad.id) return moveStick(e);
  if (e.pointerType !== "mouse") return;
  setTouch(false);
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  mouse.has = true;
});
canvas.addEventListener("pointerdown", (e) => {
  canvas.focus();
  if (e.pointerType !== "mouse") {
    // 触屏：左半屏按住拖动就是摇杆；技能用右下角的技能键
    setTouch(true);
    if (state === "play" && pad.id === null && ptrX(e) < VW / 2) {
      pad.id = e.pointerId;
      pad.ox = clamp(ptrX(e), STICK_R + 10, VW / 2);
      pad.oy = clamp(ptrY(e), STICK_R + 10, VH - STICK_R - 10);
      moveStick(e);
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
    }
    return;
  }
  setTouch(false);
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  mouse.has = true;
  if (e.button === 0) skill();
});
function stickEnd(e) {
  if (e.pointerId === pad.id) releaseStick();
}
window.addEventListener("pointerup", stickEnd);
window.addEventListener("pointercancel", stickEnd);
canvas.addEventListener("lostpointercapture", stickEnd);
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
// 触屏没有 Esc：右上角的暂停键负责暂停，暂停后点一下屏幕继续
$("pauseBtn").addEventListener("click", () => setPause(true));
$("pause").addEventListener("click", () => {
  if (touchMode) setPause(false);
});
el.lang.addEventListener("click", () => {
  LANG = LANG === "en" ? "zh" : "en";
  applyLang();
  canvas.focus();
});

/** 暂停：单人和房主有效；客人由房主的暂停消息带动（net.js） */
function setPause(on) {
  if (on && state === "play") {
    state = "pause";
    $id("pauseHint").textContent =
      NET.mode === "client"
        ? t("hostPaused")
        : touchMode
          ? t("pauseHintTouch")
          : t("pauseHint");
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
  if (state === "demo") {
    // 演示中：只有"跳过"按钮和 Esc 能打断
    if (e.code === "Escape") demoSkip();
    else if (e.code === "KeyM") toggleMute();
    return;
  }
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
  let inDemo = state === "demo";
  if (state === "play") {
    const p = me();
    if (!p.dead) {
      if (pad.id !== null) {
        // 摇杆：往哪推就往哪走，匀速；推杆量在死区里算没推
        const m = Math.hypot(pad.dx, pad.dy);
        if (m > STICK_DEAD) {
          p.aimX = p.x + (pad.dx / m) * STICK_REACH;
          p.aimY = p.y + (pad.dy / m) * STICK_REACH;
        } else {
          p.aimX = p.x;
          p.aimY = p.y;
        }
      } else if (touchMode) {
        p.aimX = p.x; // 松手：停下
        p.aimY = p.y;
      } else if (mouse.has) {
        p.aimX = (mouse.x - CX) / RP;
        p.aimY = (mouse.y - CY) / RP;
      }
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
  } else if (inDemo) {
    demoTick(dt); // 玩法演示
    inDemo = state === "demo"; // 演示可能在这一帧里结束了
    setTouch(DEMO.touch); // 用触屏看的演示：按触屏的界面摆（摇杆、技能键）
  } else if (state === "end") {
    stepFx(W, dt);
    drawConfetti(dt);
  } else if (state !== "pause" && W) {
    // 标题、联机入口、房间、选菌：背景里的黏菌只动外形
    for (const s of W.slimes) updateBody(s, dt);
  }
  render(
    inDemo && !DEMO.touch ? DEMO.mouse : touchMode ? NO_PTR : mouse,
    inDemo || state === "play" || state === "pause",
  );
  if (inDemo) demoDraw();
  drawStick();
  bgmTick();
  updateHud(now);
  requestAnimationFrame(frame);
}

toTitle();
requestAnimationFrame(frame);
