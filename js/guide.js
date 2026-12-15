"use strict";
/*
 * 贪吃黏菌 · 新手提示
 * 开局头几秒在屏幕下方给一句话：一步做到了（或到时间）就换下一句，全部过完消失。
 * 只读对局状态、不改规则，单人和联机共用。每次打开页面只在第一局出现。
 */
const GUIDE = {
  box: document.getElementById("guide"),
  on: false, // 这一局要不要显示
  seen: false, // 本次打开页面已经显示过一局
  steps: [], // 这一局的提示列表
  i: -1, // 现在是第几条（-1：还没开始）
  t: 0, // 这一条已经显示了多久
  touch: window.matchMedia("(pointer: coarse)").matches, // 用手还是用鼠标
  builtTouch: false, // 提示是按哪种输入写的
  done: null, // 玩家已经做到的事
  lx: 0,
  ly: 0,
  lm: 0,
  lp: 0, // 上一帧的鼓胀程度
  dist: 0, // 累计走了多远
  gain: 0, // 累计长了多少质量
};
const GUIDE_MIN = 2.5; // 每条至少显示这么久，保证读得完

// 用手操作时，技能键在屏幕的哪个角（返回 i18n.js 里的键：lt rt lb rb）
function guideCorner() {
  const r = document.getElementById("skillBtn").getBoundingClientRect();
  return (
    (r.left + r.width / 2 < window.innerWidth / 2 ? "l" : "r") +
    (r.top + r.height / 2 < window.innerHeight / 2 ? "t" : "b")
  );
}

function guideSteps() {
  const s = strainT(me().strain);
  const press = GUIDE.touch
    ? t("gTap", t("corner_" + guideCorner()))
    : t("gPress");
  return [
    {
      id: "move",
      max: 5,
      html: GUIDE.touch ? t("gMoveTouch") : t("gMoveMouse"),
    },
    { id: "eat", max: 8, html: t("gEat") },
    { id: "skill", max: 8, html: press + t("gSkill", s.guide) },
    { id: "bite", max: 8, html: t("gBite") },
    { id: "flee", max: 6, html: t("gFlee") },
  ];
}

function guideHide() {
  GUIDE.on = false;
  GUIDE.box.classList.add("hidden");
}

/** 进入对局时调用：第一局开始提示，之后的局不再打扰 */
function guideStart() {
  if (GUIDE.seen) return guideHide();
  GUIDE.seen = true;
  GUIDE.on = true;
  GUIDE.i = -1;
  GUIDE.t = 0;
  GUIDE.done = {};
  GUIDE.builtTouch = GUIDE.touch;
  GUIDE.steps = guideSteps();
  const p = me();
  GUIDE.lx = p.x;
  GUIDE.ly = p.y;
  GUIDE.lm = p.mass;
  GUIDE.lp = p.pulse;
  GUIDE.dist = 0;
  GUIDE.gain = 0;
}

/** 对局中每帧调用 */
function guideTick(dt) {
  if (!GUIDE.on) return;
  const p = me();
  // 玩家已经做到了哪些事
  GUIDE.dist += Math.hypot(p.x - GUIDE.lx, p.y - GUIDE.ly);
  GUIDE.lx = p.x;
  GUIDE.ly = p.y;
  if (p.mass > GUIDE.lm) GUIDE.gain += p.mass - GUIDE.lm;
  GUIDE.lm = p.mass;
  if (GUIDE.dist > 0.1) GUIDE.done.move = true;
  if (GUIDE.gain > 3) GUIDE.done.eat = true;
  if (p.windup > 0) GUIDE.done.skill = true;
  // 咬到别人时自己会猛地鼓一下（1）；吃到碎块只鼓 0.3，不算
  if (p.pulse - GUIDE.lp > 0.5) GUIDE.done.bite = true;
  GUIDE.lp = p.pulse;
  if (p.dead) return guideHide();

  if (GUIDE.touch !== GUIDE.builtTouch) {
    // 中途换了鼠标/手指：说法跟着换
    GUIDE.builtTouch = GUIDE.touch;
    GUIDE.steps = guideSteps();
    GUIDE.i = Math.min(GUIDE.i, GUIDE.steps.length - 1);
    if (GUIDE.i >= 0) GUIDE.box.innerHTML = GUIDE.steps[GUIDE.i].html;
  }

  GUIDE.t += dt;
  const st = GUIDE.steps[GUIDE.i];
  // 还没到换下一条的时候：这一条没到时间，而且（没做到，或者还没读够时间）
  if (st && GUIDE.t < st.max && !(GUIDE.done[st.id] && GUIDE.t >= GUIDE_MIN))
    return;
  GUIDE.i++;
  GUIDE.t = 0;
  const nx = GUIDE.steps[GUIDE.i];
  if (!nx) return guideHide();
  GUIDE.box.innerHTML = nx.html;
  GUIDE.box.classList.remove("hidden");
}

// 用什么输入就说什么话
window.addEventListener(
  "pointerdown",
  (e) => {
    GUIDE.touch = e.pointerType !== "mouse";
  },
  true,
);
window.addEventListener(
  "pointermove",
  (e) => {
    if (e.pointerType === "mouse") GUIDE.touch = false;
  },
  true,
);
