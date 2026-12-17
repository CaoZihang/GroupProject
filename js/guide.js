"use strict";
/*
 * 贪吃黏菌 · 玩法演示
 * 标题界面的"玩法演示"按钮：用同一套规则和画面自动演一遍：移动 → 吃 → 技能 → 咬 → 躲。
 * 玩家不用操作，看完（或点"跳过"、按 Esc）回标题界面。
 * 演示里玩家的黏菌由脚本代替鼠标，其他黏菌按剧本走（ctrl = "demo"，不走 AI）。
 */
const DEMO = {
  key: "physarum", // 演示用的菌株
  i: 0, // 现在是第几步
  t: 0, // 这一步已经过了多久
  mouse: { x: 0, y: 0, has: true }, // 假指针：画面用它画蓝色指针和虚线
  prey: null, // "咬"的那只：比玩家小
  threat: null, // "躲"的那只：比玩家大
  food: null, // "吃"的那步指着的那粒燕麦碎
  pile: null, // "吃"的那步吃的那一堆
  x0: 0,
  y0: 0,
  x1: 0,
  y1: 0, // "移动"那步指针从哪滑到哪
  m0: 0, // 这一步开始时玩家的质量
  bitten: false, // 玩家已经咬到过
  pressed: false, // 技能已经按下
  pressAt: 0, // 什么时候按下的
  done: false, // 这一步的示范动作已经做完
  hold: 0, // 做完后还剩多久换下一步
  touch: window.matchMedia("(pointer: coarse)").matches, // 用手还是用鼠标
  padX: 0,
  padY: 0, // 触屏版演示：摇杆往哪边推、推多远（-1 ~ 1）
};
/*
 * 每一步分三段：
 *   pre  画面定格，字幕先出来（让玩家先看清"要做什么、怎么做"）
 *   min~max  示范动作：至少演 min 秒，到 max 秒还没做完也往下走（不会卡住）
 *   hold 做完后再停一下，再换下一步
 */
const DEMO_STEPS = [
  {
    id: "move",
    key: "dMove",
    how: "dMoveHow",
    pre: 2.0,
    min: 1.6,
    max: 2.4,
    hold: 1.0,
  },
  {
    id: "eat",
    key: "dEat",
    how: "dEatHow",
    pre: 1.8,
    min: 1.5,
    max: 3.2,
    hold: 1.0,
  },
  {
    id: "skill",
    key: "dSkill",
    how: "dSkillHow",
    pre: 2.4,
    min: 1.3,
    max: 2.4,
    hold: 1.2,
  },
  {
    id: "bite",
    key: "dBite",
    how: "dBiteHow",
    pre: 2.0,
    min: 1.3,
    max: 3.4,
    hold: 1.2,
  },
  {
    id: "flee",
    key: "dFlee",
    how: "dFleeHow",
    pre: 2.0,
    min: 2.2,
    max: 2.2,
    hold: 0.8,
  },
];
const DEMO_PREY_MASS = 80; // 演示里被咬的那只
const DEMO_THREAT_MASS = 240; // 演示里要躲的那只
const DEMO_KEEP = 0.46; // 大的那只跟到离玩家这么远就停
const DEMO_BESIDE = 0.2; // 放技能时停在目标旁边这么远

/** 把一只黏菌挪到 (x, y)：身体跟着走，不留痕迹 */
function demoPlace(s, x, y) {
  const dx = x - s.x,
    dy = y - s.y;
  s.x = s.aimX = x;
  s.y = s.aimY = y;
  s.vx = s.vy = 0;
  s.heading = Math.atan2(-y, -x); // 头朝圆心
  s.trail = [];
  for (const p of s.pts) {
    p.x += dx;
    p.y += dy;
    p.vx = p.vy = 0;
  }
}

/** pile 这堆里离 s 最近的一粒燕麦碎；吃光了就返回 null */
function demoNearestCrumb(pile, s) {
  let best = null,
    bd = 1e9;
  for (const c of pile.crumbs) {
    const d = (c.x - s.x) ** 2 + (c.y - s.y) ** 2;
    if (d < bd) {
      bd = d;
      best = c;
    }
  }
  return best;
}

/** 触屏版演示：摇杆往黏菌要去的方向推（和游戏里一样：推到头匀速走，不走就松手） */
function demoPad(p, moving) {
  const dx = p.aimX - p.x,
    dy = p.aimY - p.y,
    d = Math.hypot(dx, dy);
  if (!moving || d < 0.02) {
    DEMO.padX = DEMO.padY = 0;
    return;
  }
  DEMO.padX = dx / d;
  DEMO.padY = dy / d;
}

/** 开一局专门用来演示的世界 */
function demoStart(key) {
  DEMO.key = key;
  const w = (W = newWorld(key));
  const p = me();
  // 左上方那堆燕麦碎：演示从它开始（上方两堆里靠左的那堆）
  let pile = null;
  for (const q of w.piles) if (q.y < -0.2 && (!pile || q.x < pile.x)) pile = q;
  DEMO.pile = pile;
  // 摆位：玩家在这堆的右上方，被咬的在右下方，要躲的在左边，其余三只在底部不动
  demoPlace(p, pile.x + 0.42, pile.y - 0.2);
  const others = w.slimes.filter((s) => s !== p);
  const prey = (DEMO.prey = others[0]);
  const threat = (DEMO.threat = others[1]);
  demoPlace(prey, pile.x + 0.55, pile.y + 0.48);
  const tx = pile.x - 0.5,
    ty = pile.y - 0.05,
    tl = Math.hypot(tx, ty),
    tk = tl > 0.8 ? 0.8 / tl : 1; // 别摆到皿壁外
  demoPlace(threat, tx * tk, ty * tk);
  others.slice(2).forEach((s, k) => {
    const a = Math.PI / 2 + (k - 1) * 0.35;
    demoPlace(s, Math.cos(a) * 0.8, Math.sin(a) * 0.8);
  });
  for (const s of others) {
    s.ctrl = "demo"; // 不走 AI，按下面的剧本走
    s.ai = null;
  }
  prey.mass = DEMO_PREY_MASS;
  threat.mass = DEMO_THREAT_MASS;
  // "移动"：指针从玩家身上滑到那堆燕麦碎跟前
  DEMO.x0 = p.x;
  DEMO.y0 = p.y;
  const dx = p.x - pile.x,
    dy = p.y - pile.y,
    d = Math.hypot(dx, dy) || 1;
  DEMO.x1 = pile.x + (dx / d) * 0.2;
  DEMO.y1 = pile.y + (dy / d) * 0.2;
  DEMO.bitten = false;
  DEMO.i = -1;
  state = "demo";
  showOverlay(null);
  showHud(false);
  fillSide(); // 技能那一步要把技能键摆出来给玩家看
  demoNext();
  document.getElementById("demoBar").classList.remove("hidden");
}

function demoNext() {
  DEMO.i++;
  DEMO.t = 0;
  DEMO.pressed = false;
  DEMO.done = false;
  if (DEMO.i >= DEMO_STEPS.length) return demoEnd();
  document.getElementById("skillBtn").classList.remove("demoTap");
  const st = DEMO_STEPS[DEMO.i];
  DEMO.hold = st.hold;
  DEMO.m0 = me().mass;
  // 底部字幕：这一步怎么做（触屏放技能的说法不一样）
  document.getElementById("demoCap").textContent = t(
    st.id === "skill" && DEMO.touch
      ? "dSkillHowTouch"
      : st.id === "move" && DEMO.touch
        ? "dMoveHowTouch"
        : st.how,
  );
  // 技能那一步：把技能键亮出来，一闪一闪地提示"按这里"
  document.getElementById("side").classList.toggle("hidden", st.id !== "skill");
  document
    .getElementById("skillBtn")
    .classList.toggle("demoHot", st.id === "skill");
}

/** 演示结束（或被跳过）：回标题界面 */
function demoEnd() {
  document.getElementById("demoBar").classList.add("hidden");
  document.getElementById("side").classList.add("hidden");
  document.getElementById("skillBtn").classList.remove("demoHot", "demoTap");
  toTitle();
}

function demoSkip() {
  if (state === "demo") demoEnd();
}
document.getElementById("demoSkip").addEventListener("click", demoSkip);

/** 演示中每帧调用：按剧本摆好指针和那两只黏菌，再照常推进世界 */
function demoTick(dt) {
  const w = W,
    p = me(),
    prey = DEMO.prey,
    threat = DEMO.threat;
  const st = DEMO_STEPS[DEMO.i];
  DEMO.t += dt;
  const at = DEMO.t - st.pre; // 示范动作已经演了多久

  // 先定格：字幕先出来，黏菌原地不动，只抖抖外形
  if (at < 0) {
    for (const s of w.slimes) updateBody(s, dt);
    DEMO.mouse.x = CX + p.aimX * RP;
    DEMO.mouse.y = CY + p.aimY * RP;
    demoPad(p, false);
    return;
  }

  // 玩家的黏菌：脚本代替鼠标
  if (st.id === "move") {
    const k = clamp(at / 1.1, 0, 1),
      e = k * k * (3 - 2 * k);
    p.aimX = lerp(DEMO.x0, DEMO.x1, e);
    p.aimY = lerp(DEMO.y0, DEMO.y1, e);
  } else if (st.id === "eat") {
    // 只吃这一堆，吃光了就停在原地（不去找别的堆，免得撞上大的那只）
    const c = demoNearestCrumb(DEMO.pile, p);
    if (c) {
      DEMO.food = c;
      p.aimX = c.x;
      p.aimY = c.y;
    }
  } else if (st.id === "skill") {
    if (!DEMO.pressed) {
      // 斜着冲到它旁边：离得够近（震落够得着），又不会先咬上（咬留到下一步）
      const dx = prey.x - p.x,
        dy = prey.y - p.y,
        d = Math.hypot(dx, dy) || 1,
        ox = (-dy / d) * DEMO_BESIDE,
        oy = (dx / d) * DEMO_BESIDE;
      const side =
        Math.hypot(prey.x + ox, prey.y + oy) <
        Math.hypot(prey.x - ox, prey.y - oy)
          ? 1
          : -1;
      p.aimX = prey.x + ox * side;
      p.aimY = prey.y + oy * side;
      // 走到够得着的地方再按（太远放空没效果）；走不到就按时间兜底
      if (at > 0.45 && (d < 0.36 || at > 1.6)) {
        useSkill(w, p);
        DEMO.pressed = true;
        DEMO.pressAt = DEMO.t;
        // 触屏：技能键上点一下（按键一缩、手指一闪），不再闪"按这里"
        const b = document.getElementById("skillBtn");
        b.classList.remove("demoHot");
        b.classList.add("demoTap");
      }
    } else if (DEMO.t - DEMO.pressAt > 0.7) {
      document.getElementById("skillBtn").classList.remove("demoTap");
    }
  } else if (st.id === "bite") {
    // 咬到一口就停，不追着咬（咬死就没得演示了）
    if (DEMO.bitten) {
      p.aimX = p.x;
      p.aimY = p.y;
    } else {
      p.aimX = prey.x + prey.vx * 0.2;
      p.aimY = prey.y + prey.vy * 0.2;
    }
  } else {
    // 背离大的那只；靠近皿壁时往里拐，并沿皿壁滑开（和 AI 逃跑同一套算法）
    let ax = p.x - threat.x,
      ay = p.y - threat.y;
    const l = Math.hypot(ax, ay) || 1;
    ax /= l;
    ay /= l;
    const m = Math.hypot(p.x, p.y) || 1,
      wallK = clamp((m - 0.45) / 0.4, 0, 1);
    const tx = -p.y / m,
      ty = p.x / m,
      side = tx * ax + ty * ay >= 0 ? 1 : -1;
    ax += (-p.x / m) * wallK * 1.3 + tx * side * wallK;
    ay += (-p.y / m) * wallK * 1.3 + ty * side * wallK;
    // 路上别撞上旁边那只小的（撞上就咬了，这一步只演"躲"）
    const qx = p.x - prey.x,
      qy = p.y - prey.y,
      ql = Math.hypot(qx, qy) || 1;
    if (!prey.dead && ql < 0.5) {
      const k = ((0.5 - ql) / 0.5) * 2;
      ax += (qx / ql) * k;
      ay += (qy / ql) * k;
    }
    const l2 = Math.hypot(ax, ay) || 1;
    p.aimX = p.x + (ax / l2) * 0.5;
    p.aimY = p.y + (ay / l2) * 0.5;
  }
  demoPad(p, true);

  // 小的那只：玩家靠近了才慢慢躲（指针离得近，所以走得慢）
  const dp = Math.hypot(prey.x - p.x, prey.y - p.y) || 1;
  if (!prey.dead && dp < 0.5) {
    prey.aimX = prey.x + ((prey.x - p.x) / dp) * 0.033;
    prey.aimY = prey.y + ((prey.y - p.y) / dp) * 0.033;
  }
  // 大的那只：前两步在原地不动；从放技能起远远跟着，停在够不着的地方
  const dq = Math.hypot(p.x - threat.x, p.y - threat.y) || 1;
  const reach = DEMO.i >= 2 ? clamp(dq - DEMO_KEEP, 0, 0.1) : 0;
  threat.aimX = threat.x + ((p.x - threat.x) / dq) * reach;
  threat.aimY = threat.y + ((p.y - threat.y) / dq) * reach;

  const m0 = p.mass;
  stepWorld(w, dt);
  if (p.pulse > 0.8 && p.mass > m0 + 8) DEMO.bitten = true; // 咬到一口：猛地一鼓，质量增加

  DEMO.mouse.x = CX + p.aimX * RP;
  DEMO.mouse.y = CY + p.aimY * RP;

  if (w.over || p.dead) return demoEnd();
  // 示范动作做完没有（做不到就到点算做完）
  if (!DEMO.done) {
    DEMO.done =
      st.id === "move"
        ? at >= st.max ||
          (at >= st.min && Math.hypot(p.x - DEMO.x0, p.y - DEMO.y0) > 0.12)
        : st.id === "eat"
          ? at >= st.max || (at >= st.min && p.mass - DEMO.m0 >= 12)
          : st.id === "skill"
            ? at >= st.max || (at >= st.min && DEMO.pressed && p.windup <= 0)
            : st.id === "bite"
              ? at >= st.max || (at >= st.min && DEMO.bitten)
              : at >= st.max;
  }
  // 做完后停一下再换下一步
  if (DEMO.done && (DEMO.hold -= dt) <= 0) demoNext();
}

/** 圆角小标签 */
function demoPill(c, text, x, y, size, bg, fg, border) {
  c.font = `700 ${size}px ${FONT}`;
  const w = c.measureText(text).width + size * 1.3,
    h = size * 1.75,
    r = h / 2;
  c.beginPath();
  c.moveTo(x - w / 2 + r, y - r);
  c.arcTo(x + w / 2, y - r, x + w / 2, y + r, r);
  c.arcTo(x + w / 2, y + r, x - w / 2, y + r, r);
  c.arcTo(x - w / 2, y + r, x - w / 2, y - r, r);
  c.arcTo(x - w / 2, y - r, x + w / 2, y - r, r);
  c.closePath();
  c.fillStyle = bg;
  c.fill();
  if (border) {
    c.strokeStyle = border;
    c.lineWidth = 2;
    c.stroke();
  }
  c.fillStyle = fg;
  c.fillText(text, x, y + size * 0.05);
}

/** 演示的标注：每一步一个词贴在玩家黏菌上方，再在目标上画一个提示 */
function demoDraw() {
  const c = ctx,
    p = me(),
    st = DEMO_STEPS[DEMO.i];
  if (!st) return; // 演示刚结束的那一帧
  const X = (x) => CX + x * RP,
    Y = (y) => CY + y * RP;
  const beat = Math.sin(DEMO.t * 7);
  const pop = 0.7 + 0.3 * Math.min(1, DEMO.t / 0.15); // 每一步开头弹一下
  c.save();
  c.textAlign = "center";
  c.textBaseline = "middle";
  // 词：在"你"的上方
  const ly = Math.max(26, Y(p.y) - p.r * RP * 1.25 - 55);
  demoPill(c, t(st.key), X(p.x), ly, 20 * pop, BLUE, "#fff");
  c.lineWidth = 3;
  if (st.id === "eat" && DEMO.food) {
    // 要吃的那粒：圈出来，上面一个向下的箭头
    const fx = X(DEMO.food.x),
      fy = Y(DEMO.food.y);
    c.strokeStyle = BLUE;
    c.beginPath();
    c.arc(fx, fy, 15 + 2 * beat, 0, TAU);
    c.stroke();
    const ay = fy - 32 + 4 * beat;
    c.fillStyle = BLUE;
    c.beginPath();
    c.moveTo(fx - 9, ay - 10);
    c.lineTo(fx + 9, ay - 10);
    c.lineTo(fx, ay + 3);
    c.closePath();
    c.fill();
  } else if (st.id === "skill" && !DEMO.touch) {
    // 按键提示：放在黏菌下方；按下之前一鼓一鼓地提醒，按下时变蓝
    // （触屏不画：右下角就是技能键本身，闪的是它）
    const down = DEMO.pressed && DEMO.t - DEMO.pressAt < 0.8;
    demoPill(
      c,
      DEMO.touch ? t("dKeyTouch") : t("dKeyMouse"),
      X(p.x),
      Y(p.y) + p.r * RP + 30,
      down ? 16 : 16 + 1.2 * beat,
      down ? BLUE : "#fffdf6",
      down ? "#fff" : BLUE,
      BLUE,
    );
  } else if (st.id === "bite" && !DEMO.prey.dead) {
    // 要咬的那只：圈出来
    c.strokeStyle = BLUE;
    c.beginPath();
    c.arc(
      X(DEMO.prey.x),
      Y(DEMO.prey.y),
      DEMO.prey.r * RP * 1.5 + 3 * beat,
      0,
      TAU,
    );
    c.stroke();
  } else if (st.id === "flee") {
    // 要躲的那只：头上一个红色感叹号（它外圈的红光由画面按规则画）
    const th = DEMO.threat,
      tx = X(th.x),
      ty = Y(th.y) - th.r * RP * 1.25 - 24;
    c.fillStyle = "#e5483a";
    c.beginPath();
    c.arc(tx, ty, 15 + 2 * beat, 0, TAU);
    c.fill();
    c.fillStyle = "#fff";
    c.font = `700 20px ${FONT}`;
    c.fillText("!", tx, ty + 1);
  }
  c.restore();
}

// 用什么输入，技能那步就写哪种按键
window.addEventListener(
  "pointerdown",
  (e) => {
    DEMO.touch = e.pointerType !== "mouse";
  },
  true,
);
window.addEventListener(
  "pointermove",
  (e) => {
    if (e.pointerType === "mouse") DEMO.touch = false;
  },
  true,
);
