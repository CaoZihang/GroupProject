"use strict";
/*
 * 贪吃黏菌 · 规则原型 · 黏菌的身体
 * 软体轮廓：28 个控制点用弹簧连向"理想形状"，所以质量突变、加速、被弹开时会有回弹。
 * 这里只有外形，不含规则。
 */
const N_PTS = 28;
const radiusOf = (m) => CFG.RADIUS_K * Math.sqrt(m);

function makeSlime(id, strainKey, isPlayer, name, ang, rnd) {
  const def = STRAINS.find((s) => s.key === strainKey);
  const s = {
    id,
    name,
    isPlayer,
    strain: def,
    key: def.key,
    x: Math.cos(ang) * CFG.SPAWN_R,
    y: Math.sin(ang) * CFG.SPAWN_R,
    vx: 0,
    vy: 0,
    aimX: 0,
    aimY: 0,
    heading: ang + Math.PI,
    speed: 0,
    time: rnd() * 10,
    mass: CFG.START_MASS,
    r: radiusOf(CFG.START_MASS),
    dead: false,
    deadAt: -1,
    // 技能与状态计时
    cd: 0,
    windup: 0,
    dashT: 0,
    stuckT: 0,
    stuckMax: 1,
    shieldT: 0,
    lastBiter: -1,
    pulse: 0,
    // 外形
    ph: [rnd() * TAU, rnd() * TAU, rnd() * TAU, rnd() * TAU],
    trail: [],
    trailAcc: 0,
    trailSeq: 0,
    foodDir: null,
    foodPull: 0,
    ai: null,
  };
  s.aimX = s.x;
  s.aimY = s.y;
  s.pts = [];
  for (let k = 0; k < N_PTS; k++) {
    const a = (k / N_PTS) * TAU;
    s.pts.push({
      a,
      x: s.x + Math.cos(a) * s.r,
      y: s.y + Math.sin(a) * s.r,
      vx: 0,
      vy: 0,
      st: 0.85 + rnd() * 0.3,
    });
  }
  if (s.key === "physarum") {
    // 脉网：从后方一个枢纽长出的主脉，逐级分叉，越往前越细，像叶脉
    s.veins = [];
    const hub = [-0.5, 0];
    const seg = (x1, y1, x2, y2, w, ph) =>
      s.veins.push({
        x1,
        y1,
        x2,
        y2,
        w,
        ph,
        d: Math.hypot((x1 + x2) / 2 - hub[0], (y1 + y2) / 2 - hub[1]),
      });
    const grow = (x, y, ang, len, w, depth, ph) => {
      let a = ang;
      const curve = (rnd() - 0.5) * 0.5,
        STEPS = 3;
      for (let i = 0; i < STEPS; i++) {
        a += curve / STEPS + (rnd() - 0.5) * 0.2;
        const nx = x + (Math.cos(a) * len) / STEPS,
          ny = y + (Math.sin(a) * len) / STEPS;
        seg(x, y, nx, ny, w * (1 - 0.22 * i), ph);
        x = nx;
        y = ny;
      }
      if (depth < 2) {
        const kids = depth === 0 ? 3 : 2 + (rnd() < 0.4 ? 1 : 0);
        for (let k = 0; k < kids; k++) {
          const spread = depth === 0 ? 0.8 : 0.45;
          const off = ((k / (kids - 1)) * 2 - 1) * spread;
          grow(
            x,
            y,
            a + off + (rnd() - 0.5) * 0.2,
            len * (depth === 0 ? 1.2 : 0.9),
            w * 0.62,
            depth + 1,
            ph,
          );
        }
      }
    };
    grow(hub[0], hub[1], 0, 0.45, 1, 0, rnd() * TAU);
  }
  if (s.key === "coal") {
    s.cracks = [];
    for (let k = 0; k < 7; k++) {
      let a = rnd() * TAU,
        rad = 0.1 + rnd() * 0.12;
      const pts = [[Math.cos(a) * rad, Math.sin(a) * rad]];
      const n = 4 + Math.floor(rnd() * 3);
      for (let j = 0; j < n; j++) {
        a += (rnd() - 0.5) * 0.7;
        rad += (0.7 / n) * (0.7 + rnd() * 0.6);
        pts.push([Math.cos(a) * rad, Math.sin(a) * rad]);
      }
      s.cracks.push({ pts, ph: rnd() * TAU });
    }
  }
  return s;
}

/** 理想外形：a 是相对世界坐标的角度，返回半径系数 */
function shape(s, a, t) {
  const d = angd(a, s.heading);
  const cd = Math.cos(d);
  let k;
  if (s.key === "physarum") {
    const front = Math.max(0, cd);
    k =
      1 +
      0.05 * Math.sin(3 * a + 1.6 * t + s.ph[0]) +
      0.03 * Math.sin(5 * a - 1.1 * t + s.ph[1]);
    k += 0.04 * front * front * front;
    k +=
      0.06 * front * Math.sin(9 * a + 2.2 * t + s.ph[2]) +
      0.03 * front * Math.sin(15 * a - 3.1 * t + s.ph[3]);
  } else if (s.key === "coal") {
    k =
      1 +
      0.022 * Math.sin(2 * a + 0.9 * t + s.ph[0]) +
      0.016 * Math.sin(4 * a - 0.7 * t + s.ph[1]);
  } else {
    k =
      1 +
      0.06 * Math.sin(3 * a + 1.3 * t + s.ph[0]) +
      0.035 * Math.sin(6 * a - 0.9 * t + s.ph[1]) +
      0.02 * Math.sin(9 * a + 2.2 * t + s.ph[3]);
    const p1 = s.ph[2] + 0.4 * t,
      p2 = s.ph[2] + Math.PI * 0.9 - 0.3 * t;
    k += 0.22 * lobe(a, p1, 0.2) + 0.18 * lobe(a, p2, 0.17);
  }
  // 移动时沿前进方向拉长
  const vmax = CFG.BASE_SPEED * s.strain.speedMul;
  const e = (s.key === "coal" ? 0.06 : 0.12) * Math.min(1.6, s.speed / vmax);
  k *= 1 + e * Math.cos(2 * d);
  // 吃到东西时鼓一下
  k *= 1 + 0.12 * s.pulse;
  // 朝最近的食物伸伪足
  if (s.foodDir !== null) k += 0.1 * lobe(a, s.foodDir, 0.3) * s.foodPull;
  return k;
}

/** 推进软体轮廓和黏液痕迹 */
function updateBody(s, dt) {
  s.time += dt;
  const om = s.strain.omega,
    ze = s.strain.zeta;
  for (const p of s.pts) {
    const R = s.r * shape(s, p.a, s.time);
    const gx = s.x + Math.cos(p.a) * R,
      gy = s.y + Math.sin(p.a) * R;
    const w = om * p.st;
    p.vx += (w * w * (gx - p.x) - 2 * ze * w * p.vx) * dt;
    p.vy += (w * w * (gy - p.y) - 2 * ze * w * p.vy) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  s.trailAcc += dt;
  if (s.trailAcc > 0.04) {
    s.trailAcc = 0;
    s.trail.push({ x: s.x, y: s.y, t: s.time, q: s.trailSeq++ });
  }
  while (s.trail.length && s.time - s.trail[0].t > s.strain.trailLife)
    s.trail.shift();
}
