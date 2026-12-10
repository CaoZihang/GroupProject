"use strict";
/*
 * 贪吃黏菌 · 规则原型 · AI
 * AI 就是一只虚拟指针：每隔一段反应时间想一次，往 aimX / aimY 写一个目标点，
 * 需要时调 useSkill。移动、技能、冷却都和玩家走同一套规则。
 */
function initAI(s, rnd) {
  s.ai = {
    think: rnd() * 0.3,
    react: lerp(DIFF.REACT[0], DIFF.REACT[1], rnd()),
    greed: rnd(), // 贪食：越高越看重食物
    aggro: rnd(), // 好斗：越高越爱追比自己小的
    timid: rnd(), // 胆小：越高逃得越早
    mode: "idle",
  };
}

function thinkAI(s, w, dt) {
  const ai = s.ai;
  ai.think -= dt;
  if (ai.think > 0) return;
  ai.think = ai.react * (0.7 + 0.6 * w.rnd());

  const mx = s.x,
    my = s.y;
  const ready = s.cd <= 0 && s.windup <= 0 && s.stuckT <= 0;

  // 煤绒菌：范围内有比自己大、不超过 1.5 倍的，就震
  if (s.key === "coal" && ready) {
    for (const o of w.slimes) {
      if (o === s || o.dead) continue;
      if (
        o.mass > s.mass &&
        o.mass <= s.mass * CFG.SHAKE_MAX_RATIO &&
        Math.hypot(o.x - mx, o.y - my) < CFG.SHAKE_RANGE + o.r - 0.02
      ) {
        useSkill(w, s);
        break;
      }
    }
  }

  // 1) 有没有比自己大的在危险距离内：有就逃
  let threat = null,
    td = 1e9;
  const danger = DIFF.FLEE_DIST * (0.7 + 0.8 * ai.timid);
  for (const o of w.slimes) {
    if (o === s || o.dead || o.mass <= s.mass * CFG.BITE_RATIO) continue;
    const d = Math.hypot(o.x - mx, o.y - my) - o.r - s.r;
    if (d < danger && d < td) {
      td = d;
      threat = o;
    }
  }
  if (threat) {
    // 背离威胁；靠近皿壁时往里拐，并沿皿壁往远离威胁的一侧滑
    let ax = mx - threat.x,
      ay = my - threat.y;
    const l = Math.hypot(ax, ay) || 1;
    ax /= l;
    ay /= l;
    const m = Math.hypot(mx, my) || 1,
      wallK = clamp((m - 0.45) / 0.4, 0, 1);
    const tx = -my / m,
      ty = mx / m,
      side = tx * ax + ty * ay >= 0 ? 1 : -1;
    ax += (-mx / m) * wallK * 1.3 + tx * side * wallK;
    ay += (-my / m) * wallK * 1.3 + ty * side * wallK;
    const l2 = Math.hypot(ax, ay) || 1;
    s.aimX = mx + (ax / l2) * 0.4;
    s.aimY = my + (ay / l2) * 0.4;
    ai.mode = "flee";
    if (td < 0.16 && ready && (s.key === "physarum" || s.key === "net"))
      useSkill(w, s);
    return;
  }

  // 2) 否则在燕麦碎、碎块、更小的黏菌里挑收益最高的去追
  let best = null,
    bs = 0;
  const consider = (x, y, value, lead, ref) => {
    const d = Math.hypot(x - mx, y - my);
    let sc = value / (d + 0.08);
    if (ref && ref.isPlayer) sc *= DIFF.PLAYER_BIAS;
    if (sc > bs) {
      bs = sc;
      best = { x, y, lead, ref };
    }
  };
  const foodK = 0.7 + 0.6 * ai.greed;
  for (const p of w.piles)
    for (const c of p.crumbs) consider(c.x, c.y, c.mass * foodK, 0, null);
  for (const c of w.crumbs) consider(c.x, c.y, c.mass * 1.2 * foodK, 0, null);
  const hunt = 0.25 + 1.3 * ai.aggro;
  for (const o of w.slimes) {
    if (o === s || o.dead) continue;
    const d = Math.hypot(o.x - mx, o.y - my);
    if (s.mass > o.mass * CFG.BITE_RATIO) {
      if (o.shieldT <= 0 && o.stuckT <= 0)
        consider(o.x, o.y, o.mass * CFG.BITE_TAKE * hunt, 0.3, o);
    } else if (
      s.key === "coal" &&
      s.cd < 1 &&
      o.mass <= s.mass * CFG.SHAKE_MAX_RATIO
    ) {
      // 煤绒菌靠近比自己大的，等冷却好了震它
      consider(o.x, o.y, o.mass * CFG.SHAKE_TAKE * 0.8, 0, o);
    }
    if (
      s.key === "physarum" &&
      ready &&
      s.mass > o.mass * CFG.BITE_RATIO &&
      d < 0.3 &&
      d > 0.1
    )
      useSkill(w, s);
  }

  if (best) {
    const d = Math.hypot(best.x - mx, best.y - my);
    const err = DIFF.AIM_ERR * (0.4 + d) * (w.rnd() - 0.5) * 2;
    s.aimX = best.x + (best.ref ? best.ref.vx * best.lead : 0) + err;
    s.aimY =
      best.y +
      (best.ref ? best.ref.vy * best.lead : 0) +
      (w.rnd() - 0.5) * 2 * DIFF.AIM_ERR * (0.4 + d);
    ai.mode = "seek";
  } else {
    // 场上什么都没有：往中间逛
    s.aimX = mx * 0.3 + (w.rnd() - 0.5) * 0.5;
    s.aimY = my * 0.3 + (w.rnd() - 0.5) * 0.5;
    ai.mode = "idle";
  }
}
