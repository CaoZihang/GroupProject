"use strict";
/*
 * 贪吃黏菌 · 规则原型 · 画面（培养皿、燕麦碎、黏菌本体、黏液痕迹）
 * 全部是程序绘制，没有图片素材。坐标单位：培养皿半径 = 1。
 */
function tracePath(c, pts) {
  const n = pts.length;
  c.beginPath();
  c.moveTo((pts[n - 1].x + pts[0].x) / 2, (pts[n - 1].y + pts[0].y) / 2);
  for (let i = 0; i < n; i++) {
    const p = pts[i],
      q = pts[(i + 1) % n];
    c.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
  }
  c.closePath();
}

function drawTrail(c, s) {
  const tr = s.trail,
    n = tr.length;
  if (n < 3) return;
  const pal = s.strain.pal;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.strokeStyle = pal.trail;
  if (s.key === "net") {
    // 发网菌：几股细丝，粘在琼脂上
    const CH = 5;
    c.lineWidth = s.r * 0.035;
    for (let i = 1; i < n; i += CH) {
      const j = Math.min(n - 1, i + CH);
      const age = (s.time - tr[i].t) / s.strain.trailLife,
        al = Math.max(0, 1 - age);
      c.globalAlpha = pal.trailA * al * al;
      for (const off of [-0.3, 0, 0.3]) {
        c.beginPath();
        for (let k = i; k <= j; k++) {
          const p = tr[k],
            o = tr[Math.max(0, k - 1)],
            q = tr[Math.min(n - 1, k + 1)];
          const dx = q.x - o.x,
            dy = q.y - o.y,
            l = Math.hypot(dx, dy) || 1;
          const w = (off + 0.07 * Math.sin(p.q * 0.5 + off * 9)) * s.r;
          const x = p.x - (dy / l) * w,
            y = p.y + (dx / l) * w;
          if (k === i) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
        c.stroke();
      }
    }
    c.globalAlpha = 1;
    return;
  }
  // 其余：一条由宽变窄的黏液带，分段填色
  const L = [],
    Rr = [];
  for (let k = 0; k < n; k++) {
    const p = tr[k],
      o = tr[Math.max(0, k - 1)],
      q = tr[Math.min(n - 1, k + 1)];
    let dx = q.x - o.x,
      dy = q.y - o.y;
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
    const age = (s.time - p.t) / s.strain.trailLife;
    const w = s.r * 0.5 * Math.pow(Math.max(0, 1 - age), 0.7);
    L.push([p.x - dy * w, p.y + dx * w]);
    Rr.push([p.x + dy * w, p.y - dx * w]);
  }
  c.fillStyle = pal.trail;
  const SEC = 6;
  const edge = (P, a, b, rev) => {
    const at = (k) => P[rev ? b - (k - a) : k];
    c.lineTo(at(a)[0], at(a)[1]);
    for (let k = a + 1; k < b; k++) {
      const p = at(k),
        q = at(k + 1);
      c.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    }
    const e = at(b);
    c.lineTo(e[0], e[1]);
  };
  for (let i = 0; i < SEC; i++) {
    const a = Math.floor((i / SEC) * (n - 1)),
      b = Math.floor(((i + 1) / SEC) * (n - 1));
    if (b - a < 2) continue;
    const al = Math.max(0, 1 - (s.time - tr[a].t) / s.strain.trailLife);
    c.globalAlpha = pal.trailA * (0.35 + 0.65 * al);
    c.beginPath();
    c.moveTo(L[a][0], L[a][1]);
    edge(L, a, b, false);
    edge(Rr, a, b, true);
    c.closePath();
    c.fill();
  }
  c.globalAlpha = 1;
}

function drawVeins(c, s, pal) {
  c.save();
  c.translate(s.x, s.y);
  c.rotate(s.heading);
  c.scale(s.r, s.r);
  c.lineCap = "round";
  c.strokeStyle = "rgba(255,255,225,0.32)";
  c.lineWidth = 0.16;
  c.beginPath();
  c.arc(0, 0, 0.86, -1.2, 1.2);
  c.stroke();
  c.strokeStyle = pal.vein;
  c.fillStyle = pal.vein;
  for (const v of s.veins) {
    c.lineWidth =
      0.075 * v.w * (0.8 + 0.35 * Math.sin(s.time * 3.2 - v.d * 5 + v.ph));
    c.beginPath();
    c.moveTo(v.x1, v.y1);
    c.lineTo(v.x2, v.y2);
    c.stroke();
  }
  c.beginPath();
  c.ellipse(-0.5, 0, 0.07, 0.09, 0, 0, TAU);
  c.fill();
  c.restore();
}

function drawCoals(c, s, U) {
  c.save();
  c.translate(s.x, s.y);
  c.rotate(s.heading);
  c.scale(s.r, s.r);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 0.6);
  g.addColorStop(0, "rgba(255,150,60,0.55)");
  g.addColorStop(1, "rgba(255,120,40,0)");
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, 0.6, 0, TAU);
  c.fill();
  c.lineCap = "round";
  c.lineJoin = "round";
  c.shadowColor = "rgba(255,120,40,0.9)";
  c.shadowBlur = 0.06 * U;
  for (const k of s.cracks) {
    const a = 0.5 + 0.4 * Math.sin(s.time * 1.4 + k.ph);
    c.strokeStyle = `rgba(255,170,90,${a})`;
    c.lineWidth = 0.03;
    c.beginPath();
    k.pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.stroke();
  }
  c.restore();
}

function drawNetBody(c, s) {
  c.save();
  c.translate(s.x, s.y);
  c.scale(s.r, s.r);
  c.strokeStyle = "rgba(255,255,255,0.7)";
  c.lineWidth = 0.022;
  for (const rr of [0.28, 0.52, 0.76]) {
    c.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * TAU,
        w = rr * (1 + 0.06 * Math.sin(3 * a + s.time * 1.2));
      const x = Math.cos(a) * w,
        y = Math.sin(a) * w;
      if (i) c.lineTo(x, y);
      else c.moveTo(x, y);
    }
    c.stroke();
  }
  const rot = 0.15 * Math.sin(s.time * 0.7);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU + rot;
    c.beginPath();
    c.moveTo(Math.cos(a) * 0.1, Math.sin(a) * 0.1);
    c.lineTo(Math.cos(a) * 0.95, Math.sin(a) * 0.95);
    c.stroke();
  }
  c.fillStyle = "rgba(255,255,255,0.9)";
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU + rot;
    for (const rr of [0.28, 0.52, 0.76]) {
      c.beginPath();
      c.arc(Math.cos(a) * rr, Math.sin(a) * rr, 0.03, 0, TAU);
      c.fill();
    }
  }
  c.restore();
}

function drawSlime(c, s, U) {
  const pal = s.strain.pal;
  // 投影
  c.save();
  c.shadowColor = THEME.shadow;
  c.shadowBlur = THEME.shadowBlur * U;
  c.shadowOffsetY = THEME.shadowOff * U;
  tracePath(c, s.pts);
  c.fillStyle = pal.mid;
  c.fill();
  c.restore();
  // 胶质渐变
  const g = c.createRadialGradient(
    s.x - s.r * 0.32,
    s.y - s.r * 0.36,
    s.r * 0.08,
    s.x,
    s.y,
    s.r * 1.3,
  );
  g.addColorStop(0, pal.core);
  g.addColorStop(0.5, pal.mid);
  g.addColorStop(1, pal.edge);
  tracePath(c, s.pts);
  c.fillStyle = g;
  c.globalAlpha = s.key === "net" ? 0.82 : 0.95;
  c.fill();
  c.globalAlpha = 1;
  // 内部纹理
  c.save();
  tracePath(c, s.pts);
  c.clip();
  if (s.key === "physarum") drawVeins(c, s, pal);
  else if (s.key === "coal") drawCoals(c, s, U);
  else drawNetBody(c, s);
  c.restore();
  if (s.key === "net") {
    // 体外细丝
    c.strokeStyle = "rgba(255,255,255,0.4)";
    c.lineWidth = s.r * 0.02;
    c.lineCap = "round";
    for (let i = 0; i < s.pts.length; i += 4) {
      const p = s.pts[i],
        dx = p.x - s.x,
        dy = p.y - s.y,
        l = Math.hypot(dx, dy) || 1;
      const len = (0.12 + 0.08 * Math.sin(s.time * 1.3 + i)) * s.r;
      c.beginPath();
      c.moveTo(p.x, p.y);
      c.lineTo(p.x + (dx / l) * len, p.y + (dy / l) * len);
      c.stroke();
    }
  }
  // 膜
  tracePath(c, s.pts);
  c.strokeStyle = pal.membrane;
  c.lineWidth = s.r * 0.065;
  c.stroke();
  c.save();
  c.globalAlpha = 0.25;
  c.strokeStyle = "#ffffff";
  c.lineWidth = s.r * 0.03;
  c.translate(s.x, s.y);
  c.scale(0.86, 0.86);
  c.translate(-s.x, -s.y);
  tracePath(c, s.pts);
  c.stroke();
  c.restore();
  // 高光
  c.save();
  c.translate(s.x - s.r * 0.33, s.y - s.r * 0.38);
  c.rotate(-0.6);
  c.fillStyle = `rgba(255,255,255,${pal.spec})`;
  c.beginPath();
  c.ellipse(0, 0, s.r * 0.26, s.r * 0.12, 0, 0, TAU);
  c.fill();
  c.restore();
}

function drawFood(c, f, U) {
  c.save();
  c.translate(f.x, f.y);
  c.rotate(f.rot);
  c.beginPath();
  f.v.forEach(([a, r], i) => {
    const x = Math.cos(a) * r,
      y = Math.sin(a) * r * 0.8;
    if (i) c.lineTo(x, y);
    else c.moveTo(x, y);
  });
  c.closePath();
  c.shadowColor = THEME.food.glow;
  c.shadowBlur = f.size * THEME.food.glowK * U;
  c.fillStyle = THEME.food.fill;
  c.fill();
  c.shadowBlur = 0;
  c.strokeStyle = THEME.food.edge;
  c.lineWidth = f.size * 0.16;
  c.stroke();
  c.fillStyle = "rgba(255,255,255,0.35)";
  c.beginPath();
  c.arc(-f.size * 0.25, -f.size * 0.25, f.size * 0.22, 0, TAU);
  c.fill();
  c.restore();
}

function drawDish(c, U) {
  c.save();
  c.shadowColor = THEME.dishShadow;
  c.shadowBlur = 0.08 * U;
  c.shadowOffsetY = 0.02 * U;
  c.fillStyle = THEME.agar[1];
  c.beginPath();
  c.arc(0, 0, 1, 0, TAU);
  c.fill();
  c.restore();

  const g = c.createRadialGradient(-0.2, -0.25, 0.05, 0, 0, 1);
  g.addColorStop(0, THEME.agar[0]);
  g.addColorStop(1, THEME.agar[1]);
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, 0.975, 0, TAU);
  c.fill();

  // 计数板网格
  c.save();
  c.beginPath();
  c.arc(0, 0, 0.975, 0, TAU);
  c.clip();
  c.strokeStyle = THEME.grid;
  c.lineWidth = 0.0025;
  for (let i = -9; i <= 9; i++) {
    const v = i * 0.1;
    c.beginPath();
    c.moveTo(v, -1);
    c.lineTo(v, 1);
    c.stroke();
    c.beginPath();
    c.moveTo(-1, v);
    c.lineTo(1, v);
    c.stroke();
  }
  const g2 = c.createRadialGradient(0, 0, 0.82, 0, 0, 0.98);
  g2.addColorStop(0, "rgba(0,0,0,0)");
  g2.addColorStop(1, "rgba(0,0,0,0.22)");
  c.fillStyle = g2;
  c.fillRect(-1, -1, 2, 2);
  c.restore();

  // 玻璃皿壁
  const lg = c.createLinearGradient(-1, -1, 1, 1);
  lg.addColorStop(0, THEME.glassHi);
  lg.addColorStop(0.5, THEME.glass);
  lg.addColorStop(1, THEME.glass);
  c.strokeStyle = lg;
  c.lineWidth = 0.03;
  c.beginPath();
  c.arc(0, 0, 0.99, 0, TAU);
  c.stroke();
  c.strokeStyle = THEME.glassHi;
  c.globalAlpha = 0.5;
  c.lineWidth = 0.008;
  c.lineCap = "round";
  c.beginPath();
  c.arc(0, 0, 0.955, Math.PI * 1.08, Math.PI * 1.36);
  c.stroke();
  c.globalAlpha = 1;
}
