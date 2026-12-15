"use strict";
/*
 * 贪吃黏菌 · 规则原型 · 规则
 * 一局对局的状态在 W 里。玩家和 AI 走同一套函数：aim（指针位置）、useSkill。
 */
let W = null; // 当前对局
let UID = 0; // 碎块编号

function shuffle(arr, rnd) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = arr[i];
    arr[i] = arr[j];
    arr[j] = t;
  }
  return arr;
}

function mkCrumb(x, y, size, mass, rnd) {
  const v = [];
  for (let i = 0; i < 6; i++)
    v.push([(i / 6) * TAU + (rnd() - 0.5) * 0.4, size * (0.75 + rnd() * 0.4)]);
  return {
    id: UID++,
    x,
    y,
    size,
    rot: rnd() * TAU,
    v,
    mass,
    vx: 0,
    vy: 0,
    air: 0,
  };
}

function makePile(w, x, y) {
  const crumbs = [];
  for (let k = 0; k < CFG.PILE_CRUMBS; k++) {
    const a = w.rnd() * TAU,
      d = Math.sqrt(w.rnd()) * CFG.PILE_SPREAD;
    crumbs.push(
      mkCrumb(
        x + Math.cos(a) * d,
        y + Math.sin(a) * d,
        0.015 + w.rnd() * 0.008,
        CFG.CRUMB_MASS,
        w.rnd,
      ),
    );
  }
  return { x, y, crumbs };
}

/** 单人一局：玩家在正上方，6 只沿圆周等距排开；三种菌株各 2 只（玩家选的那种 AI 只有 1 只） */
function newWorld(playerKey) {
  const slots = [{ key: playerKey, name: t("you"), human: true }];
  while (slots.length < CFG.N_SLIMES)
    slots.push({ key: null, name: null, human: false }); // 其余 5 只由 AI 补满
  return newWorldRoster(slots);
}

/**
 * 按名单开一局。slots：按出场顺序排好的槽位 [{key, name, human}]，第 0 个是本机玩家。
 * 真人可以不满 6 个；AI 槽位的 key 留空，由这里补成"每种菌株数量尽量相等"。
 * multi：有两个以上真人。联机时玩家出局后对局继续，其他人接着打。
 */
function newWorldRoster(slots) {
  const rnd = mulberry32((Date.now() ^ 0x9e3779b9) >>> 0);
  UID = 0;
  const w = {
    time: 0,
    over: false,
    reason: "",
    order: [],
    slimes: [],
    piles: [],
    crumbs: [],
    nets: [],
    fx: [],
    shake: 0,
    rnd,
    multi: slots.filter((s) => s.human).length > 1,
  };
  const names = shuffle((LANG === "en" ? AI_NAMES_EN : AI_NAMES).slice(), rnd);
  const count = {};
  for (const st of STRAINS) count[st.key] = 0;
  for (const sl of slots) if (sl.human) count[sl.key]++;
  const n = slots.length;
  const a0 = -Math.PI / 2;
  for (let i = 0; i < n; i++) {
    const sl = slots[i];
    let key = sl.key,
      name = sl.name;
    if (!sl.human) {
      key = null;
      for (const st of STRAINS)
        if (
          key === null ||
          count[st.key] < count[key] ||
          (count[st.key] === count[key] && rnd() < 0.5)
        )
          key = st.key;
      count[key]++;
      name = names.pop();
    }
    const s = makeSlime(
      i,
      key,
      !!sl.human && i === 0,
      name,
      a0 + (i / n) * TAU,
      rnd,
    );
    // 谁在操控这只：local 本机玩家，remote 联机客人，ai 电脑
    s.ctrl = sl.human ? (i === 0 ? "local" : "remote") : "ai";
    if (s.ctrl === "ai") initAI(s, rnd);
    w.slimes.push(s);
  }
  for (let k = 0; k < CFG.PILES; k++) {
    const a =
      a0 + Math.PI / CFG.PILES + (k * TAU) / CFG.PILES + (rnd() - 0.5) * 0.4;
    const d = 0.5 + (rnd() - 0.5) * 0.14;
    w.piles.push(makePile(w, Math.cos(a) * d, Math.sin(a) * d));
  }
  return w;
}

/** 一堆吃光后，在别处长出一堆：离所有黏菌和别的堆尽量远 */
function respawnPile(w) {
  let bx = 0,
    by = 0,
    bestD = -1;
  for (let t = 0; t < 24; t++) {
    const a = w.rnd() * TAU,
      d = Math.sqrt(w.rnd()) * 0.82;
    const x = Math.cos(a) * d,
      y = Math.sin(a) * d;
    let m = 1e9;
    for (const s of w.slimes)
      if (!s.dead) m = Math.min(m, Math.hypot(s.x - x, s.y - y));
    for (const p of w.piles) m = Math.min(m, Math.hypot(p.x - x, p.y - y));
    if (m > bestD) {
      bestD = m;
      bx = x;
      by = y;
    }
    if (m > CFG.PILE_MIN_GAP) break;
  }
  w.piles.push(makePile(w, bx, by));
}

/**
 * 把一份质量散成碎块，谁都能吃。
 * 碎块落在离 (x, y) 距离 dMin 到 dMax 之间，再向外滑出一小段；air 秒内不能吃。
 */
function scatter(w, x, y, mass, n, dMin, dMax, air) {
  for (let k = 0; k < n; k++) {
    const a = w.rnd() * TAU,
      d = lerp(dMin, dMax, w.rnd()),
      sp = 0.25 + 0.3 * w.rnd();
    const c = mkCrumb(
      x + Math.cos(a) * d,
      y + Math.sin(a) * d,
      0.013 + w.rnd() * 0.007,
      mass / n,
      w.rnd,
    );
    c.vx = Math.cos(a) * sp;
    c.vy = Math.sin(a) * sp;
    c.air = air || 0;
    w.crumbs.push(c);
  }
}

function eat(w, s) {
  const mul = s.strain.foodMul || 1; // 被动：吃通常的食物多长（只对燕麦碎堆生效）
  const take = (c, gain) => {
    if ((c.x - s.x) ** 2 + (c.y - s.y) ** 2 < (s.r + c.size * 0.5) ** 2) {
      s.mass += gain;
      s.pulse = Math.max(s.pulse, 0.3);
      sfx("eat", s);
      return true;
    }
    return false;
  };
  for (const p of w.piles)
    p.crumbs = p.crumbs.filter((c) => !take(c, c.mass * mul));
  w.crumbs = w.crumbs.filter((c) => c.air > 0 || !take(c, c.mass)); // 还在空中的碎块吃不到
  for (let i = w.piles.length - 1; i >= 0; i--) {
    if (w.piles[i].crumbs.length === 0) {
      w.piles.splice(i, 1);
      respawnPile(w);
    }
  }
}

/** 最近的燕麦碎：朝它伸伪足 */
function nearestFood(w, s) {
  let best = 1e9,
    bd = null;
  const scan = (c) => {
    const d2 = (c.x - s.x) ** 2 + (c.y - s.y) ** 2;
    if (d2 < best) {
      best = d2;
      bd = Math.atan2(c.y - s.y, c.x - s.x);
    }
  };
  for (const p of w.piles) for (const c of p.crumbs) scan(c);
  for (const c of w.crumbs) scan(c);
  s.foodDir = bd;
  s.foodPull =
    bd === null ? 0 : clamp(1 - (Math.sqrt(best) - s.r) / (1.6 * s.r), 0, 1);
}

function stick(s, t) {
  s.stuckT = t;
  s.stuckMax = t;
  s.windup = 0;
  s.dashT = 0;
  sfx("stuck", s);
}

/** 主动技能：有前摇，冷却中、被粘住时不能放 */
function useSkill(w, s) {
  if (!w || w.over || s.dead || s.cd > 0 || s.windup > 0 || s.stuckT > 0) {
    if (w && !w.over && s.isPlayer) sfx("deny", s);
    return false;
  }
  s.windup = CFG.WINDUP;
  return true;
}

function fireSkill(w, s) {
  s.cd = s.strain.skill.cd;
  sfx(s.key, s);
  if (s.key === "physarum") {
    s.dashT = CFG.DASH_TIME;
    w.fx.push({
      type: "ring",
      x: s.x,
      y: s.y,
      r0: s.r,
      r1: s.r * 2.2,
      color: "rgba(255,212,38,0.9)",
      lw: 0.01,
      life: 0.35,
      t: 0,
    });
  } else if (s.key === "coal") {
    let hit = 0;
    for (const o of w.slimes) {
      if (o === s || o.dead) continue;
      const dx = o.x - s.x,
        dy = o.y - s.y,
        d = Math.hypot(dx, dy) || 1;
      // 范围从身体边缘算：自己越大，震得越宽
      if (d > s.r + CFG.SHAKE_RANGE + o.r) continue;
      // 目标越大震得越多，但单次最多震落自身质量的一半
      let drop = Math.min(o.mass * CFG.SHAKE_TAKE, s.mass * CFG.SHAKE_MAX_DROP);
      if (CFG.SKILL_NO_KILL)
        drop = Math.min(drop, Math.max(0, o.mass - CFG.DEATH_MASS));
      if (drop <= 0) continue;
      o.mass -= drop;
      scatter(
        w,
        o.x,
        o.y,
        drop,
        clamp(Math.round(drop / CFG.DEATH_CRUMB_MASS), 2, 8),
        o.r,
        o.r + 0.04,
        CFG.CRUMB_AIR,
      );
      o.vx += (dx / d) * CFG.KNOCK * 0.8;
      o.vy += (dy / d) * CFG.KNOCK * 0.8;
      hit++;
    }
    w.fx.push({
      type: "ring",
      x: s.x,
      y: s.y,
      r0: s.r,
      r1: s.r + CFG.SHAKE_RANGE,
      color: "rgba(255,138,60,0.9)",
      lw: 0.014,
      life: 0.4,
      t: 0,
    });
    if (hit) {
      w.shake = Math.max(w.shake, s.isPlayer ? 0.8 : 0.3);
      sfx("shakeHit", s);
    } else if (s.ctrl !== "ai") {
      s.cd = 0; // 玩家空放不进冷却，可以马上再试（AI 不享受这个待遇）
    }
  } else {
    // 黏网：留在身后
    w.nets.push({
      x: s.x - Math.cos(s.heading) * s.r * 0.8,
      y: s.y - Math.sin(s.heading) * s.r * 0.8,
      r: CFG.NET_RADIUS,
      life: CFG.NET_LIFE,
      t: 0,
      owner: s.id,
      caught: [],
    });
  }
}

/** 移动：朝指针走。玩家和 AI 都走这里 */
function moveSlime(w, s, dt) {
  if (s.cd > 0) s.cd = Math.max(0, s.cd - dt);
  if (s.shieldT > 0) s.shieldT -= dt;
  if (s.windup > 0) {
    s.windup -= dt;
    if (s.windup <= 0) {
      s.windup = 0;
      fireSkill(w, s);
    }
  }
  if (s.dashT > 0) s.dashT -= dt;
  if (s.stuckT > 0) s.stuckT -= dt;
  if (s.pulse > 0) s.pulse = Math.max(0, s.pulse - dt * 3);
  s.r = radiusOf(s.mass);

  const dx = s.aimX - s.x,
    dy = s.aimY - s.y,
    dist = Math.hypot(dx, dy);
  let vmax =
    CFG.BASE_SPEED * s.strain.speedMul * (s.dashT > 0 ? CFG.DASH_MUL : 1);
  if (s.stuckT > 0) vmax = 0;
  const sp = Math.min(vmax, dist * CFG.ARRIVE);
  const dvx = dist > 1e-4 ? (dx / dist) * sp : 0,
    dvy = dist > 1e-4 ? (dy / dist) * sp : 0;
  const k = 1 - Math.exp(-dt * CFG.ACCEL);
  s.vx += (dvx - s.vx) * k;
  s.vy += (dvy - s.vy) * k;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  const m = Math.hypot(s.x, s.y),
    lim = CFG.WALL - s.r;
  if (m > lim) {
    s.x *= lim / m;
    s.y *= lim / m;
  } // 软墙
  s.speed = Math.hypot(s.vx, s.vy);
  if (s.speed > 0.02)
    s.heading +=
      angd(Math.atan2(s.vy, s.vx), s.heading) * (1 - Math.exp(-dt * 10));
}

/** 咬：b 失去四成质量，直接加给 a。nx, ny 是从 a 指向 b 的方向 */
function bite(w, a, b, nx, ny) {
  const take = b.mass * CFG.BITE_TAKE;
  b.mass -= take;
  a.mass += take;
  b.shieldT = CFG.BITE_SHIELD;
  b.lastBiter = a.id;
  b.vx += nx * CFG.KNOCK;
  b.vy += ny * CFG.KNOCK;
  a.pulse = 1;
  sfx("biteHit", a);
  sfx("biteHurt", b);
  const cx = b.x - nx * b.r,
    cy = b.y - ny * b.r;
  for (let k = 0; k < 8; k++) {
    const an = Math.atan2(ny, nx) + (w.rnd() - 0.5) * 2.2,
      sp = 0.2 + 0.4 * w.rnd();
    w.fx.push({
      type: "dot",
      x: cx,
      y: cy,
      vx: Math.cos(an) * sp,
      vy: Math.sin(an) * sp,
      size: 0.006 + 0.006 * w.rnd(),
      color: b.strain.pal.mid,
      life: 0.45 + 0.25 * w.rnd(),
      t: 0,
    });
  }
  w.shake = Math.max(w.shake, a.isPlayer || b.isPlayer ? 1 : 0.35);
  if (b.mass < CFG.DEATH_MASS) kill(w, b);
}

/** 出局：剩余质量散成碎块。发网菌的被动在这里生效 */
function kill(w, s) {
  s.dead = true;
  s.deadAt = w.time;
  sfx("die", s);
  s.windup = 0;
  s.dashT = 0;
  scatter(
    w,
    s.x,
    s.y,
    s.mass,
    clamp(Math.round(s.mass / CFG.DEATH_CRUMB_MASS), 3, 10),
    s.r * 0.2,
    s.r * 0.5,
    0,
  );
  if (s.key === "net" && s.lastBiter >= 0) {
    const k = w.slimes[s.lastBiter];
    if (!k.dead) stick(k, CFG.NET_DEATH_STUCK);
  }
  w.fx.push({
    type: "puddle",
    x: s.x,
    y: s.y,
    r: s.r,
    color: s.strain.pal.mid,
    life: 1.6,
    t: 0,
  });
  if (s.isPlayer && !w.multi) finish(w, "out"); // 联机时出局只是观战，对局继续
}

/** 两两接触：大 10% 以上就咬；否则只是互相挤开 */
function contacts(w) {
  const L = w.slimes;
  for (let i = 0; i < L.length; i++) {
    const a = L[i];
    if (a.dead) continue;
    for (let j = i + 1; j < L.length; j++) {
      const b = L[j];
      if (b.dead) continue;
      let dx = b.x - a.x,
        dy = b.y - a.y,
        d = Math.hypot(dx, dy);
      const touch = a.r + b.r;
      if (d >= touch * 0.95) continue;
      if (d < 1e-6) {
        dx = 1;
        dy = 0;
        d = 1;
      }
      const nx = dx / d,
        ny = dy / d;
      if (a.mass > b.mass * CFG.BITE_RATIO && a.stuckT <= 0 && b.shieldT <= 0)
        bite(w, a, b, nx, ny);
      else if (
        b.mass > a.mass * CFG.BITE_RATIO &&
        b.stuckT <= 0 &&
        a.shieldT <= 0
      )
        bite(w, b, a, -nx, -ny);
      const over = touch - d,
        ta = b.mass / (a.mass + b.mass);
      a.x -= nx * over * ta;
      a.y -= ny * over * ta;
      b.x += nx * over * (1 - ta);
      b.y += ny * over * (1 - ta);
    }
  }
}

/** 本机玩家操控的那只（联机客人各自的"我"不一样） */
function meSlime(w) {
  return w.slimes.find((s) => s.isPlayer) || w.slimes[0];
}

function rankOf(w) {
  const alive = w.slimes.filter((s) => !s.dead).sort((a, b) => b.mass - a.mass);
  const dead = w.slimes
    .filter((s) => s.dead)
    .sort((a, b) => b.deadAt - a.deadAt);
  return alive.concat(dead);
}

function finish(w, reason) {
  if (w.over) return;
  w.over = true;
  w.reason = reason;
  w.order = rankOf(w);
}

function stepFx(w, dt) {
  for (const f of w.fx) {
    f.t += dt;
    if (f.type === "dot") {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      const k = Math.exp(-dt * 4);
      f.vx *= k;
      f.vy *= k;
    }
  }
  w.fx = w.fx.filter((f) => f.t < f.life);
  for (const c of w.crumbs) {
    if (c.air > 0) c.air -= dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    const k = Math.exp(-dt * 5);
    c.vx *= k;
    c.vy *= k;
    const m = Math.hypot(c.x, c.y);
    if (m > 0.93) {
      c.x *= 0.93 / m;
      c.y *= 0.93 / m;
    }
  }
  if (w.shake > 0) w.shake = Math.max(0, w.shake - dt * 4);
}

/** 推进一帧 */
function stepWorld(w, dt) {
  if (w.over) {
    stepFx(w, dt);
    return;
  }
  w.time += dt;
  if (w.time >= CFG.ROUND_TIME) {
    w.time = CFG.ROUND_TIME;
    finish(w, "time");
    return;
  }

  for (const s of w.slimes) {
    if (s.dead) continue;
    if (s.ctrl === "ai") thinkAI(s, w, dt);
    moveSlime(w, s, dt);
  }
  for (const s of w.slimes)
    if (!s.dead) {
      eat(w, s);
      nearestFood(w, s);
    }
  contacts(w);
  if (w.over) return;

  for (const n of w.nets) {
    n.t += dt;
    n.life -= dt;
    for (const s of w.slimes) {
      if (s.dead || s.id === n.owner || s.stuckT > 0 || n.caught.includes(s.id))
        continue;
      if (Math.hypot(s.x - n.x, s.y - n.y) < n.r + s.r * 0.6) {
        n.caught.push(s.id);
        stick(s, CFG.NET_STUCK);
      }
    }
  }
  w.nets = w.nets.filter((n) => n.life > 0);

  for (const s of w.slimes) if (!s.dead) updateBody(s, dt);
  if (w.slimes.filter((s) => !s.dead).length <= 1) finish(w, "last");
  stepFx(w, dt);
}
