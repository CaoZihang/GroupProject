"use strict";
/*
 * 贪吃黏菌 · 规则原型 · 特效、识别标记、整帧渲染
 * 识别：玩家脚下蓝色光环（最上层）、上方蓝色"你"和三角、AI 灰色名字、蓝色指针、淡蓝虚线；
 *       比玩家大的黏菌外圈带淡红色光晕。
 */
const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d");
let VW = 0,
  VH = 0,
  DPR = 1,
  CX = 0,
  CY = 0,
  RP = 1; // RP：培养皿半径（像素）

// 微信安卓：网页不跟手机转（要玩家去微信设置里开"横屏模式"），JS 也转不了；
// 所以整个画面自己转 90°（index.html 的 body.wxrot），这时画面的宽高是反的
const IN_WX =
  /MicroMessenger/i.test(navigator.userAgent) &&
  /Android/i.test(navigator.userAgent);
function isRot() {
  return IN_WX && window.innerHeight > window.innerWidth;
}

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  const rot = isRot();
  VW = rot ? window.innerHeight : window.innerWidth;
  VH = rot ? window.innerWidth : window.innerHeight;
  canvas.width = Math.round(VW * DPR);
  canvas.height = Math.round(VH * DPR);
  const side = VW > 1000 ? 440 : 0; // 两侧留给界面
  RP = Math.max(60, Math.min(VW - side, VH - 20) / 2);
  CX = VW / 2;
  CY = VH / 2;
  // 菜单布局用的三个类，按"游戏画面"的宽高算
  const b = document.body.classList;
  b.toggle("narrow", VW <= 768);
  b.toggle("low", VH <= 500);
  b.toggle("tall", VH > VW);
}
window.addEventListener("resize", resize);
resize();

/** 留在琼脂上的黏网 */
function drawWeb(c, n) {
  const a = Math.min(1, n.life / 1.2) * (0.55 + 0.45 * Math.min(1, n.t / 0.3));
  c.save();
  c.translate(n.x, n.y);
  c.scale(n.r, n.r);
  c.globalAlpha = a;
  c.lineCap = "round";
  c.strokeStyle = "rgba(47,154,120,0.95)";
  c.lineWidth = 0.05;
  for (const rr of [0.36, 0.68, 1]) {
    c.beginPath();
    for (let i = 0; i <= 20; i++) {
      const an = (i / 20) * TAU,
        w = rr * (1 + 0.07 * Math.sin(3 * an + n.t * 1.5));
      if (i) c.lineTo(Math.cos(an) * w, Math.sin(an) * w);
      else c.moveTo(Math.cos(an) * w, Math.sin(an) * w);
    }
    c.stroke();
  }
  for (let i = 0; i < 9; i++) {
    const an = (i / 9) * TAU + 0.2;
    c.beginPath();
    c.moveTo(Math.cos(an) * 0.08, Math.sin(an) * 0.08);
    c.lineTo(Math.cos(an), Math.sin(an));
    c.stroke();
  }
  c.fillStyle = "#ffffff";
  for (let i = 0; i < 9; i++) {
    const an = (i / 9) * TAU + 0.2;
    for (const rr of [0.36, 0.68, 1]) {
      c.beginPath();
      c.arc(Math.cos(an) * rr, Math.sin(an) * rr, 0.06, 0, TAU);
      c.fill();
    }
  }
  c.restore();
}

/** 技能前摇：一圈向内收的白环 */
function drawWindup(c, s) {
  const k = s.windup / CFG.WINDUP;
  c.save();
  c.globalAlpha = 0.75 - 0.45 * k;
  c.lineWidth = 0.006;
  c.strokeStyle = "rgba(255,255,255,0.95)";
  c.beginPath();
  c.arc(s.x, s.y, s.r * (1.1 + 0.9 * k), 0, TAU);
  c.stroke();
  c.restore();
}

/** 被粘住：身上盖一层网，外圈是剩余时间 */
function drawStuck(c, s) {
  c.save();
  tracePath(c, s.pts);
  c.clip();
  c.strokeStyle = "rgba(255,255,255,0.9)";
  c.lineWidth = s.r * 0.035;
  for (let i = -3; i <= 3; i++) {
    const o = i * s.r * 0.36;
    c.beginPath();
    c.moveTo(s.x + o - s.r * 1.3, s.y - s.r * 1.3);
    c.lineTo(s.x + o + s.r * 1.3, s.y + s.r * 1.3);
    c.stroke();
    c.beginPath();
    c.moveTo(s.x + o + s.r * 1.3, s.y - s.r * 1.3);
    c.lineTo(s.x + o - s.r * 1.3, s.y + s.r * 1.3);
    c.stroke();
  }
  c.restore();
  c.beginPath();
  c.arc(
    s.x,
    s.y,
    s.r * 1.22,
    -Math.PI / 2,
    -Math.PI / 2 + TAU * clamp(s.stuckT / s.stuckMax, 0, 1),
  );
  c.strokeStyle = "rgba(47,154,120,0.95)";
  c.lineWidth = 0.009;
  c.stroke();
}

/** 威胁提示：比玩家大的黏菌外圈带淡红色光晕 */
function drawThreat(c, s, U) {
  c.save();
  c.shadowColor = "rgba(255,60,40,0.9)";
  c.shadowBlur = 0.05 * U;
  c.strokeStyle = "rgba(255,80,60,0.42)";
  c.lineWidth = 0.012;
  c.beginPath();
  c.arc(s.x, s.y, s.r * 1.14, 0, TAU);
  c.stroke();
  c.restore();
}

function drawFx(c, w) {
  for (const f of w.fx) {
    const k = f.t / f.life;
    if (f.type === "dot") {
      c.globalAlpha = 1 - k;
      c.fillStyle = f.color;
      c.strokeStyle = "rgba(60,50,20,0.45)";
      c.lineWidth = 0.002;
      c.beginPath();
      c.arc(f.x, f.y, f.size * (1 - 0.5 * k), 0, TAU);
      c.fill();
      c.stroke();
    } else if (f.type === "ring") {
      c.globalAlpha = (1 - k) * 0.85;
      c.strokeStyle = f.color;
      c.lineWidth = f.lw * (1 - 0.5 * k);
      c.beginPath();
      c.arc(f.x, f.y, lerp(f.r0, f.r1, 1 - (1 - k) * (1 - k)), 0, TAU);
      c.stroke();
    } else if (f.type === "puddle") {
      c.globalAlpha = 0.55 * (1 - k);
      c.fillStyle = f.color;
      c.beginPath();
      c.ellipse(
        f.x,
        f.y,
        f.r * (1 + 0.5 * k),
        f.r * (0.62 + 0.2 * k),
        0,
        0,
        TAU,
      );
      c.fill();
    }
  }
  c.globalAlpha = 1;
}

/** 玩家脚下的蓝色光环，画在最上层 */
function drawHalo(c, s) {
  c.save();
  c.beginPath();
  c.arc(s.x, s.y, s.r * 1.32, 0, TAU);
  c.fillStyle = "rgba(47,123,255,0.10)";
  c.fill();
  c.lineWidth = 0.009;
  c.strokeStyle = "rgba(47,123,255,0.95)";
  c.setLineDash([0.05, 0.03]);
  c.lineDashOffset = -s.time * 0.06;
  c.stroke();
  c.restore();
}

/** 名字：玩家是蓝色"你"加三角，AI 是灰色小名字 */
function drawLabels(c, alive) {
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  for (const s of alive) {
    const x = CX + s.x * RP,
      y = CY + s.y * RP - s.r * RP * 1.25 - 8;
    if (s.isPlayer) {
      c.fillStyle = BLUE;
      c.font = `700 15px ${FONT}`;
      c.fillText(t("you"), x, y - 9);
      c.beginPath();
      c.moveTo(x - 6, y - 5);
      c.lineTo(x + 6, y - 5);
      c.lineTo(x, y + 3);
      c.closePath();
      c.fill();
    } else {
      c.fillStyle = "rgba(60,52,30,0.62)";
      c.font = `12px ${FONT}`;
      c.fillText(s.name, x, y);
    }
  }
}

/** 指针：蓝色小圆点，和黏菌之间连一条淡蓝虚线 */
function drawPointer(c, s, mouse) {
  if (!mouse.has) return;
  let px = mouse.x - CX,
    py = mouse.y - CY;
  const m = Math.hypot(px, py),
    lim = RP * 0.97;
  if (m > lim) {
    px *= lim / m;
    py *= lim / m;
  }
  px += CX;
  py += CY;
  c.save();
  c.strokeStyle = "rgba(47,123,255,0.38)";
  c.lineWidth = 1.5;
  c.setLineDash([5, 6]);
  c.beginPath();
  c.moveTo(CX + s.x * RP, CY + s.y * RP);
  c.lineTo(px, py);
  c.stroke();
  c.setLineDash([]);
  c.beginPath();
  c.arc(px, py, 5, 0, TAU);
  c.fillStyle = BLUE;
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = "rgba(255,255,255,0.9)";
  c.stroke();
  c.restore();
}

/** 画一帧。playing 为假时不画指针 */
function render(mouse, playing) {
  const c = ctx;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  const bg = c.createRadialGradient(
    CX - RP * 0.3,
    CY - RP * 0.35,
    RP * 0.1,
    CX,
    CY,
    Math.max(VW, VH) * 0.75,
  );
  bg.addColorStop(0, THEME.bench[0]);
  bg.addColorStop(1, THEME.bench[1]);
  c.fillStyle = bg;
  c.fillRect(0, 0, VW, VH);

  const w = W;
  const U = RP * DPR;
  const sh = w ? w.shake : 0; // 屏幕轻震
  const ox = sh ? (Math.random() - 0.5) * 0.03 * sh : 0,
    oy = sh ? (Math.random() - 0.5) * 0.03 * sh : 0;
  c.setTransform(
    DPR * RP,
    0,
    0,
    DPR * RP,
    DPR * (CX + ox * RP),
    DPR * (CY + oy * RP),
  );
  drawDish(c, U);
  if (!w) return;

  for (const n of w.nets) drawWeb(c, n);
  for (const p of w.piles) for (const f of p.crumbs) drawFood(c, f, U);
  for (const f of w.crumbs) drawFood(c, f, U);

  const alive = w.slimes.filter((s) => !s.dead).sort((a, b) => a.mass - b.mass); // 大的画在上面
  const me = meSlime(w);
  for (const s of alive) {
    drawTrail(c, s);
    if (playing && !s.isPlayer && me.mass * CFG.BITE_RATIO < s.mass)
      drawThreat(c, s, U);
  }
  for (const s of alive) drawSlime(c, s, U);
  for (const s of alive) {
    if (s.windup > 0) drawWindup(c, s);
    if (s.stuckT > 0) drawStuck(c, s);
  }
  drawFx(c, w);
  if (!me.dead) drawHalo(c, me);

  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawLabels(c, alive);
  if (playing && !me.dead) drawPointer(c, me, mouse);
}
