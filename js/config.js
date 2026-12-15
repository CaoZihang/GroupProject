"use strict";
/*
 * 贪吃黏菌 · 规则原型 · 配置
 * 所有数值都是占位值，靠试玩调；改这里不需要动别的文件。
 * 长度单位：培养皿半径 = 1。时间单位：秒。质量单位：开局质量 = 100。
 */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const angd = (a, b) => {
  const d = a - b;
  return Math.atan2(Math.sin(d), Math.cos(d));
};
const lobe = (a, c, w) => {
  const d = angd(a, c);
  return Math.exp(-(d * d) / (2 * w * w));
};
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

// ---------- 规则数值 ----------
const CFG = {
  ROUND_TIME: 90, // 一局时长
  N_SLIMES: 6, // 参战数量
  START_MASS: 100, // 开局质量
  DEATH_MASS: 50, // 低于它就出局（开局的一半）
  RADIUS_K: 0.0075, // 半径 = K × 根号质量
  BASE_SPEED: 0.29, // 基础速度：直线穿过整个培养皿约 7 秒
  ACCEL: 6, // 速度跟随快慢
  ARRIVE: 3, // 离指针越近越慢
  WALL: 0.955, // 软墙位置
  SPAWN_R: 0.72, // 出生点离圆心的距离

  PILES: 6, // 场上燕麦碎堆数
  PILE_CRUMBS: 5, // 每堆粒数
  CRUMB_MASS: 6, // 每粒质量
  PILE_SPREAD: 0.07, // 一堆里粒子的散布半径
  PILE_MIN_GAP: 0.3, // 新堆和其他东西的最小距离

  BITE_RATIO: 1.1, // 比对方大这么多才能咬
  BITE_TAKE: 0.2, // 咬掉对方质量的比例，直接加给咬的一方（试玩后从 0.4 降到 0.2）
  BITE_SHIELD: 1, // 被咬后多久内不会再被咬
  KNOCK: 0.9, // 被咬后弹开的速度

  DEATH_CRUMB_MASS: 6, // 出局时剩余质量散成的碎块，每块大约这么多

  WINDUP: 0.3, // 所有主动技能的前摇
  SKILL_NO_KILL: true, // 技能不能把对方打到出局线以下
  DASH_TIME: 1,
  DASH_MUL: 2,
  SHAKE_RANGE: 0.24, // 震落的作用半径
  SHAKE_TAKE: 0.3, // 震落打掉的质量比例（掉成碎块，谁都能吃）
  SHAKE_MAX_DROP: 0.5, // 震落单次最多震落自身质量的这个比例
  CRUMB_AIR: 0.5, // 震落掉出的碎块落地前多久不能吃
  NET_RADIUS: 0.075, // 黏网半径
  NET_LIFE: 6, // 黏网存在多久
  NET_STUCK: 3, // 碰网被粘住多久
  NET_DEATH_STUCK: 3, // 咬死发网菌后被网住多久
};

// ---------- AI 难度旋钮 ----------
const DIFF = {
  REACT: [0.25, 0.5], // 反应时间范围（秒）
  AIM_ERR: 0.06, // 瞄准误差
  FLEE_DIST: 0.28, // 逃跑距离基准
  PLAYER_BIAS: 1.0, // 追玩家时的收益倍率；1 = 不特别针对玩家
};

// ---------- 菌株（加新菌株就是在这里加一项） ----------
const STRAINS = [
  {
    key: "physarum",
    name: "绒泡菌",
    tag: "快",
    icon: "⚡",
    speedMul: 1.15,
    omega: 11,
    zeta: 0.42,
    trailLife: 3.2,
    skill: { name: "冲刺", desc: "1 秒内速度翻倍", cd: 5 },
    passive: "移动快 15%",
    play: "抢食、追击、逃跑",
    guide: "冲刺：1 秒内速度翻倍，追人或逃命时用", // 新手提示里的一句话
    en: {
      name: "Physarum",
      tag: "Fast",
      skill: { name: "Dash", desc: "Double speed for 1 second" },
      passive: "Moves 15% faster",
      play: "Forage, chase, flee",
      guide: "Dash: double speed for 1 second — use it to chase or escape",
    },
    pal: {
      core: "#fff7b8",
      mid: "#ffd426",
      edge: "#f0a500",
      line: "#a86a00",
      vein: "#c48600",
      membrane: "rgba(255,250,205,0.6)",
      spec: 0.4,
      trail: "#ffd426",
      trailA: 0.1,
    },
  },
  {
    key: "coal",
    name: "煤绒菌",
    tag: "壮",
    icon: "💥",
    speedMul: 1.0,
    foodMul: 1.1, // 被动：吃燕麦碎堆里的燕麦碎多长 10%（出局、震落掉出来的碎块不算）
    omega: 17,
    zeta: 0.6,
    trailLife: 4.5,
    skill: {
      name: "震落",
      desc: "震落周围黏菌三成质量，单次最多震落自身的一半",
      cd: 12,
    },
    passive: "吃燕麦碎多长 10%",
    play: "以小博大",
    guide: "震落：把周围的黏菌震掉三成质量，掉出来的碎块谁都能吃",
    en: {
      name: "Coal Slime",
      tag: "Tough",
      skill: {
        name: "Shake",
        desc: "Shake 30% of the mass off nearby slimes (at most half your own mass)",
      },
      passive: "Gains 10% more from oat flakes",
      play: "Punch above your weight",
      guide:
        "Shake: knock 30% of the mass off nearby slimes — anyone can eat the crumbs",
    },
    pal: {
      core: "#55555f",
      mid: "#27272c",
      edge: "#111114",
      line: "#ff8a3c",
      membrane: "rgba(175,175,190,0.5)",
      spec: 0.16,
      trail: "#000000",
      trailA: 0.32,
    },
  },
  {
    key: "net",
    name: "发网菌",
    tag: "黏",
    icon: "🕸️",
    speedMul: 1.0,
    omega: 13,
    zeta: 0.5,
    trailLife: 6,
    skill: { name: "黏网", desc: "在身后留一张网，碰到的被粘住 3 秒", cd: 4 },
    passive: "出局时，咬死它的那只被网住 3 秒",
    play: "设陷阱、控场",
    guide: "黏网：在身后留一张网，碰到的被粘住 3 秒",
    en: {
      name: "Net Slime",
      tag: "Sticky",
      skill: {
        name: "Web",
        desc: "Leave a web behind you; anything that touches it is stuck for 3 seconds",
      },
      passive: "When eliminated, whoever bit it is stuck for 3 seconds",
      play: "Set traps, control the dish",
      guide:
        "Web: leave a web behind you — anything that touches it is stuck for 3 seconds",
    },
    pal: {
      core: "#ffffff",
      mid: "#d6f3e2",
      edge: "#8fd0b2",
      line: "#ffffff",
      membrane: "rgba(255,255,255,0.75)",
      spec: 0.32,
      trail: "#ffffff",
      trailA: 0.5,
    },
  },
];
/** 当前语言下菌株的文字：英文在 en 里，中文就是菌株本身 */
const strainT = (s) => (LANG === "en" ? s.en : s);

// 明场下的配色修正
const LIGHT_OVER = {
  physarum: {
    edge: "#d99600",
    membrane: "rgba(150,100,0,0.55)",
    vein: "#a86c00",
    trail: "#c89600",
    trailA: 0.16,
  },
  coal: { membrane: "rgba(20,20,25,0.6)", trail: "#2a2a2e", trailA: 0.09 },
  net: {
    mid: "#c9efdc",
    edge: "#62b894",
    membrane: "rgba(40,130,100,0.55)",
    trail: "#3f9a78",
    trailA: 0.45,
  },
};
for (const s of STRAINS) Object.assign(s.pal, LIGHT_OVER[s.key]);

// ---------- 明场 ----------
const THEME = {
  bench: ["#ded9cc", "#b9b3a3"],
  agar: ["#f4efe0", "#e3dcc7"],
  grid: "rgba(100,85,50,0.075)",
  glass: "rgba(255,255,255,0.85)",
  glassHi: "rgba(255,255,255,1)",
  dishShadow: "rgba(70,60,30,0.35)",
  shadow: "rgba(70,55,20,0.38)",
  shadowBlur: 0.06,
  shadowOff: 0.022,
  food: {
    fill: "#dcb96a",
    edge: "#96753a",
    glow: "rgba(80,60,20,0.45)",
    glowK: 0.9,
  },
};

const AI_NAMES = [
  "团子",
  "墨点",
  "粘粘",
  "灰灰",
  "小斑",
  "阿福",
  "豆包",
  "芝麻",
];
const AI_NAMES_EN = [
  "Blob",
  "Inky",
  "Sticky",
  "Ash",
  "Spot",
  "Lucky",
  "Bean",
  "Sesame",
];
const BLUE = "#2f7bff";
const FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
