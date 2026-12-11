"use strict";
/*
 * 贪吃黏菌 · 规则原型 · 入口：选菌株、输入、界面、主循环
 * 直接双击 index.html 就能玩，不需要服务器。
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
  start: $("start"),
  cards: $("cards"),
  pause: $("pause"),
  end: $("end"),
  endTitle: $("endTitle"),
  endSub: $("endSub"),
  endTable: $("endTable"),
  again: $("again"),
};

let state = "start"; // start | play | pause | end
const mouse = { x: 0, y: 0, has: false };
const me = () => W.slimes[0];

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
el.cards
  .querySelectorAll(".card")
  .forEach((card) =>
    card.addEventListener("click", () => startRound(card.dataset.key)),
  );

function showHud(on) {
  for (const k of ["rank", "timer", "side"])
    el[k].classList.toggle("hidden", !on);
}

function startRound(key) {
  W = newWorld(key);
  state = "play";
  el.start.classList.add("hidden");
  el.end.classList.add("hidden");
  showHud(true);
  const s = me().strain;
  el.strainName.textContent = s.name;
  el.strainTag.textContent = s.tag;
  el.skillIco.textContent = s.icon;
  el.skillName.textContent = s.skill.name;
  el.skillDesc.textContent = s.skill.desc;
  el.passive.textContent = "被动：" + s.passive;
  hudAt = 0;
}

function toStart() {
  W = newWorld("physarum"); // 背景里放一局不动的当摆设
  state = "start";
  showHud(false);
  el.pause.classList.add("hidden");
  el.end.classList.add("hidden");
  el.start.classList.remove("hidden");
  canvas.focus(); // 让键盘事件落到页面上（嵌在别的页面里时尤其需要）
}

// ---------- 结算 ----------
function endRound() {
  state = "end";
  const p = me(),
    place = W.order.indexOf(p) + 1;
  el.endTitle.textContent =
    W.reason === "out" ? "你出局了" : place === 1 ? "胜利！" : `第 ${place} 名`;
  el.endSub.textContent =
    W.reason === "time"
      ? "时间到，按质量排名"
      : W.reason === "last"
        ? "场上只剩你一只"
        : `第 ${Math.ceil(p.deadAt)} 秒出局`;
  el.endTable.innerHTML = W.order
    .map(
      (s, i) => `
    <tr class="${s.isPlayer ? "me" : ""} ${s.dead ? "dead" : ""}">
      <td>${i + 1}</td><td>${s.isPlayer ? "你" : s.name}</td><td>${s.strain.name}</td>
      <td>${s.dead ? "出局" : Math.round(s.mass)}</td>
    </tr>`,
    )
    .join("");
  setTimeout(() => {
    if (state === "end") el.end.classList.remove("hidden");
  }, 900);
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

// ---------- 输入 ----------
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
  if (e.button === 0 && state === "play") useSkill(W, me());
});
el.skillBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  if (state === "play") useSkill(W, me());
});
el.again.addEventListener("click", toStart);
window.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    e.preventDefault();
    if (state === "play") useSkill(W, me());
  } else if (state === "start") {
    // 按物理键位判断：不受输入法、数字小键盘锁定状态影响
    const m =
      /^(?:Digit|Numpad)([1-3])$/.exec(e.code) || /^([1-3])$/.exec(e.key);
    if (m) startRound(STRAINS[Number(m[1]) - 1].key);
  } else if (e.code === "Escape") {
    if (state === "play") {
      state = "pause";
      el.pause.classList.remove("hidden");
    } else if (state === "pause") {
      state = "play";
      el.pause.classList.add("hidden");
    }
  } else if (state === "end" && e.code === "Enter") {
    toStart();
  }
});

// ---------- 主循环 ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (state === "play") {
    const p = me();
    if (mouse.has) {
      p.aimX = (mouse.x - CX) / RP;
      p.aimY = (mouse.y - CY) / RP;
    }
    stepWorld(W, dt);
    if (W.over) endRound();
  } else if (state === "end") {
    stepFx(W, dt);
  } else if (state === "start") {
    for (const s of W.slimes) updateBody(s, dt);
  }
  render(mouse, state === "play" || state === "pause");
  updateHud(now);
  requestAnimationFrame(frame);
}

toStart();
requestAnimationFrame(frame);
