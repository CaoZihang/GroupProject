"use strict";
/*
 * 贪吃黏菌 · 联机（PeerJS）
 * 房主权威：房主照常跑规则（stepWorld），每 50 毫秒把整局状态拍一张快照发给所有客人；
 * 客人只发指针位置和技能键，本地插值渲染，不跑规则。
 * 房主退出，联机结束；客人掉线，它的那只交给 AI。
 */
const $id = (id) => document.getElementById(id);
const SNAP_MS = 33; // 快照间隔（碎块改事件制之后流量很小，30 张/秒更跟手）
const NET = {
  mode: "solo", // solo | host | client
  room: "",
  joinRoom: null, // 扫码进来的房间码：选完菌株就加入
  myId: 0, // 玩家编号（房主 0，客人 1、2、3…；有人退出后不连续）
  mySlot: -1, // 客人：我的黏菌是场上第几只（按开局名单排，和 myId 不是一回事）
  joined: false, // 客人：已收到房主的欢迎、正式进了房间
  myKey: "physarum", // 客人选的菌株
  hostKey: "physarum", // 房主选的菌株
  fill: true, // 不足 6 人时 AI 补位
  peer: null,
  conn: null, // 客人：和房主的连接
  players: [], // 房主：[{id, name, key, conn}]，id 0 是房主
  snd: [], // 房主：上一张快照之后要带给客人的音效
  snapAt: 0,
  aimAt: 0,
  ax: NaN,
  ay: NaN,
  recvAt: 0, // 客人：上一张快照到达的时刻
  gap: SNAP_MS, // 客人：实测的快照间隔
  crumbs: new Map(), // 客人：碎块 id → 碎块
  seen: new Set(), // 房主：上一张快照里已有的碎块 id（增删事件靠和它对比）
};

const r3 = (v) => Math.round(v * 1000) / 1000;
const strainName = (key) => strainT(STRAINS.find((s) => s.key === key)).name;
const peerIdOf = (room) => "slime-" + room;
const roomUrl = (room) => location.href.split(/[?#]/)[0] + "?room=" + room;
const netMsg = (t) => ($id("netMsg").textContent = t);
const lobbyMsg = (t) => ($id("lobbyMsg").textContent = t);

function roomCode() {
  // 去掉容易看错的 0 O 1 I
  const CH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += CH[Math.floor(Math.random() * CH.length)];
  return s;
}

function sendAll(m) {
  for (const p of NET.players) if (p.conn && p.conn.open) p.conn.send(m);
}

/**
 * 销毁一个 Peer。先摘掉"断线自动重连"：destroy() 内部会触发一次 disconnected，
 * 不摘的话它会顺手又连一次，留下一条没人管的连接。
 */
function killPeer(peer) {
  if (!peer) return;
  try {
    peer.removeAllListeners("disconnected");
    peer.destroy();
  } catch (e) {}
}

function netCleanup() {
  // 先改模式：下面关连接会同步触发"连接断了"的处理，不能让它再当自己还在联机
  NET.mode = "solo";
  if (NET.conn) {
    try {
      NET.conn.close();
    } catch (e) {}
  }
  killPeer(NET.peer);
  NET.conn = null;
  NET.peer = null;
  NET.players = [];
  NET.snd = [];
  NET.crumbs = new Map();
  NET.seen = new Set();
  NET.joinRoom = null;
  NET.recvAt = 0;
  NET.joined = false;
  NET.mySlot = -1;
}

/** 离开房间：房主先通知客人 */
function netLeave() {
  if (NET.mode === "host") sendAll({ t: "bye" });
  netCleanup();
  toTitle();
}

/** 客人：进不了房间，回到联机入口 */
function netFail(msg) {
  if (NET.mode !== "client") return;
  const room = NET.room;
  netCleanup();
  state = "net";
  showOverlay("net");
  $id("roomIn").value = room;
  netMsg(msg);
}

/** 客人：联机断了（房主退出） */
function netLost(msg) {
  if (NET.mode !== "client") return;
  netCleanup();
  toTitle();
  $id("titleMsg").textContent = msg;
}

/* ---------- 房间 ---------- */

function netHost() {
  if (NET.peer) return;
  const room = roomCode();
  NET.mode = "host";
  NET.room = room;
  NET.myId = 0;
  NET.fill = $id("fillChk").checked;
  NET.players = [{ id: 0, name: t("host"), key: NET.hostKey, conn: null }];
  netMsg(t("creating"));
  let opened = false;
  const peer = new Peer(peerIdOf(room));
  NET.peer = peer;
  peer.on("open", () => {
    opened = true;
    netLobby();
    lobbySync();
  });
  peer.on("connection", netHostConn);
  peer.on("disconnected", () => peer.reconnect());
  peer.on("error", (e) => {
    if (NET.peer !== peer) return; // 已经离开这个房间了
    if (e.type === "unavailable-id" && !opened) {
      // 房间码撞上了别人的：换一个重试
      killPeer(peer);
      NET.peer = null;
      netHost();
    } else if (!opened) {
      killPeer(peer);
      NET.peer = null;
      NET.mode = "solo";
      netMsg(t("createFail", e.type));
    } else {
      lobbyMsg(t("signalProblem", e.type));
    }
  });
}

function netHostConn(conn) {
  conn.on("data", (m) => netHostData(conn, m));
  conn.on("close", () => netHostDrop(conn));
  conn.on("error", () => netHostDrop(conn));
}

function netHostDrop(conn) {
  const i = NET.players.findIndex((p) => p.conn === conn);
  if (i < 0) return;
  NET.players.splice(i, 1);
  if (state === "play" && W) {
    const s = W.slimes[conn.slot];
    if (s && !s.dead && s.ctrl === "remote") {
      s.ctrl = "ai"; // 掉线的客人：交给 AI
      initAI(s, W.rnd);
    }
  }
  if (state === "lobby") lobbySync();
}

function netHostData(conn, m) {
  if (!m || typeof m !== "object") return;
  if (m.t === "hello") {
    if (state !== "lobby") return conn.send({ t: "busy" });
    if (NET.players.length >= CFG.N_SLIMES) return conn.send({ t: "full" });
    let id = 1;
    while (NET.players.some((p) => p.id === id)) id++;
    conn.slot = id;
    const key = STRAINS.some((s) => s.key === m.key) ? m.key : "physarum";
    NET.players.push({ id, name: t("player", id + 1), key, conn });
    conn.send({ t: "welcome", id, room: NET.room });
    lobbySync();
    return;
  }
  const p = NET.players.find((q) => q.conn === conn);
  if (!p) return;
  if (m.t === "key" && state === "lobby") {
    // 房间里换菌株：同步给所有人
    if (STRAINS.some((s) => s.key === m.key)) {
      p.key = m.key;
      lobbySync();
    }
    return;
  }
  if (m.t === "again") {
    if (state === "end") netToLobby();
    return;
  }
  if (state !== "play" || !W) return;
  const s = W.slimes[conn.slot];
  if (!s || s.dead || s.ctrl !== "remote") return;
  if (m.t === "a") {
    s.aimX = +m.x || 0;
    s.aimY = +m.y || 0;
  } else if (m.t === "skill") useSkill(W, s);
}

function netJoin(room, key) {
  NET.mode = "client";
  NET.room = room;
  NET.myKey = key;
  NET.myId = -1;
  NET.mySlot = -1;
  NET.joined = false;
  NET.conn = null;
  netLobby();
  lobbyMsg(t("connecting"));
  const peer = new Peer();
  NET.peer = peer;
  peer.on("open", () => {
    const conn = peer.connect(peerIdOf(room), { reliable: true });
    NET.conn = conn;
    conn.on("open", () => conn.send({ t: "hello", key }));
    conn.on("data", netClientData);
    conn.on("close", () => netLost(t("lost")));
    conn.on("error", () => netLost(t("lost")));
  });
  peer.on("disconnected", () => peer.reconnect());
  peer.on("error", (e) => {
    if (NET.peer !== peer) return; // 已经离开这个房间了
    // 进了房间以后，信令连接抖动由上面的自动重连处理，对局的数据通道不受影响，不能把人踢出去
    if (NET.joined) return;
    if (e.type === "peer-unavailable") netFail(t("noRoom", room));
    else netFail(t("connectFail", e.type));
  });
}

/* ---------- 房间界面 ---------- */

function netLobby() {
  W = newWorld("physarum"); // 背景摆设
  state = "lobby";
  showHud(false);
  showOverlay("lobby");
  clearConfetti();
  if (SFX.ctx) bgmStart();
  const host = NET.mode === "host";
  $id("qrBox").classList.toggle("hidden", !host);
  $id("fillRow").classList.toggle("hidden", !host);
  $id("goBtn").classList.toggle("hidden", !host);
  $id("lobbyTitle").textContent = t("room", NET.room);
  $id("lobbyList").innerHTML = "";
  lobbyMsg("");
  lobbyStrain();
  if (host) {
    const url = roomUrl(NET.room);
    $id("lobbyUrl").textContent = url;
    const qr = qrcode(0, "M");
    qr.addData(url);
    qr.make();
    $id("qr").innerHTML = qr.createSvgTag({
      cellSize: 4,
      margin: 2,
      alt: t("qrAlt"),
    });
    if (location.protocol === "file:") lobbyMsg(t("fileWarn"));
  }
}

function lobbyStrain() {
  const box = $id("myStrain");
  if (NET.mode === "client" && NET.myId < 0) {
    box.innerHTML = '<span class="mine">' + t("joining") + "</span>";
    return;
  }
  // 房主和已加入的客人都能在房间里换菌株：房主存本地，客人报给房主
  const mine = NET.mode === "host" ? NET.hostKey : NET.myKey;
  box.innerHTML =
    '<span class="mine">' +
    t("myStrain") +
    "</span>" +
    STRAINS.map(
      (s) =>
        `<button type="button" data-key="${s.key}" class="${s.key === mine ? "on" : ""}">${strainT(s).name}</button>`,
    ).join("");
  box.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => {
      const key = b.dataset.key;
      if (key === mine) return;
      sfxInit();
      sfxPick(key, 0.45);
      if (NET.mode === "host") {
        NET.hostKey = key;
        lobbyStrain();
        lobbySync();
      } else {
        NET.myKey = key;
        lobbyStrain();
        if (NET.conn && NET.conn.open) NET.conn.send({ t: "key", key });
      }
    }),
  );
}

function lobbyDraw(players, fill) {
  let html = players
    .slice()
    .sort((a, b) => a.id - b.id) // 按编号排：有人退出后加入顺序和编号对不上
    .map(
      (p) =>
        `<div class="pl"><span>${p.id + 1} · ${p.name}${p.id === NET.myId ? t("youSuffix") : ""}</span><b>${strainName(p.key)}</b></div>`,
    )
    .join("");
  const rest = CFG.N_SLIMES - players.length;
  if (fill && rest > 0)
    html += `<div class="pl ai"><span>${t("restN", rest)}</span><b>${t("aiFill")}</b></div>`;
  $id("lobbyList").innerHTML = html;
}

/** 房主：把自己的房间状态刷新到界面上，并告诉所有客人 */
function lobbySync() {
  if (NET.mode !== "host") return;
  const list = NET.players.map((p) => ({
    id: p.id,
    name: p.name,
    key: p.id === 0 ? NET.hostKey : p.key,
  }));
  lobbyDraw(list, NET.fill);
  sendAll({ t: "lobby", players: list, fill: NET.fill });
}

/** 房主：开始对局 */
function netStart() {
  if (NET.mode !== "host") return;
  const slots = NET.players.map((p) => ({
    pid: p.id,
    key: p.id === 0 ? NET.hostKey : p.key,
    name: p.name,
    human: true,
  }));
  if (NET.fill)
    while (slots.length < CFG.N_SLIMES)
      slots.push({ key: null, name: null, human: false });
  if (slots.length < 2) return lobbyMsg(t("needTwo"));
  W = newWorldRoster(slots);
  for (const p of NET.players)
    if (p.conn) p.conn.slot = slots.findIndex((s) => s.pid === p.id);
  NET.snd = [];
  NET.snapAt = 0;
  NET.seen = new Set(); // 新一局：所有碎块都当作新增发出去
  sendAll({
    t: "init",
    slimes: W.slimes.map((s, i) => ({
      id: s.id,
      pid: slots[i].human ? slots[i].pid : -1, // 玩家编号：客人靠它认哪只是自己的
      key: s.key,
      name: s.name,
      x: r3(s.x),
      y: r3(s.y),
      h: r3(s.heading),
    })),
  });
  sfxInit();
  sfx("start", null, 0.22);
  bgmStart();
  enterPlay();
}

/** 结算后"再来一局"：回房间 */
function netAgain() {
  if (NET.mode === "host") netToLobby();
  else if (
    NET.mode === "client" &&
    NET.conn &&
    NET.conn.open &&
    state === "end"
  )
    NET.conn.send({ t: "again" });
}

function netToLobby() {
  NET.snd = [];
  netLobby();
  lobbySync();
}

/* ---------- 房主：快照 ---------- */

/** 规则里每响一声，记下来，下一张快照带给客人 */
function netTapSfx(name, s) {
  if (NET.mode !== "host" || state !== "play" || !s || s.id === undefined)
    return;
  if (name === "deny") return;
  NET.snd.push([name, s.id]);
}

function netSnap() {
  const w = W;
  const m = {
    t: "s",
    tm: r3(w.time),
    sl: w.slimes.map((s) => [
      s.id,
      r3(s.x),
      r3(s.y),
      r3(s.vx),
      r3(s.vy),
      Math.round(s.mass * 10) / 10,
      r3(s.cd),
      r3(s.windup),
      r3(s.dashT),
      r3(s.stuckT),
      r3(s.stuckMax),
      r3(s.shieldT),
      s.dead ? 1 : 0,
      r3(s.deadAt),
      r3(s.heading),
      r3(s.pulse),
    ]),
    nt: w.nets.map((n) => [
      r3(n.x),
      r3(n.y),
      n.r,
      r3(n.life),
      r3(n.t),
      n.owner,
    ]),
    fx: w.fx,
    snd: NET.snd,
  };
  // 碎块事件制：燕麦堆的碎块静止不动、咬合散出的带初速度自己衰减，
  // 只在"新增/被吃掉"时通知客人，不再每张快照全量重发坐标
  const cur = new Set(),
    add = [];
  const mark = (c, flying) => {
    cur.add(c.id);
    if (!NET.seen.has(c.id))
      add.push([
        c.id,
        r3(c.x),
        r3(c.y),
        r3(c.size),
        r3(c.mass),
        flying ? r3(c.vx) : 0,
        flying ? r3(c.vy) : 0,
        flying ? r3(c.air) : 0,
      ]);
  };
  for (const p of w.piles) for (const c of p.crumbs) mark(c, false);
  for (const c of w.crumbs) mark(c, true);
  const del = [];
  for (const id of NET.seen) if (!cur.has(id)) del.push(id);
  NET.seen = cur;
  if (add.length) m.add = add;
  if (del.length) m.del = del;
  NET.snd = [];
  if (w.over) {
    m.over = 1;
    m.reason = w.reason;
    m.order = w.order.map((s) => s.id);
  }
  return m;
}

/** 每帧调用：到点就发一张；对局结束那一张必须发出去 */
function netHostFrame(now) {
  if (!W.over && now - NET.snapAt < SNAP_MS) return;
  NET.snapAt = now;
  sendAll(netSnap());
}

/* ---------- 客人 ---------- */

function netClientData(m) {
  if (!m || typeof m !== "object") return;
  switch (m.t) {
    case "welcome":
      NET.myId = m.id;
      NET.joined = true;
      lobbyStrain();
      lobbyMsg(t("waitHost"));
      break;
    case "lobby":
      if (state !== "lobby") {
        // 房主回到房间了（点了"再来一局"）：不管这边停在哪个界面，都跟着回房间
        state = "lobby";
        showHud(false);
        showOverlay("lobby");
        clearConfetti();
        if (SFX.ctx) bgmStart();
      }
      lobbyDraw(m.players, m.fill);
      lobbyMsg(t("waitHost"));
      break;
    case "init":
      netClientInit(m);
      break;
    case "s":
      netClientSnap(m);
      break;
    case "pause":
      setPause(!!m.on);
      break;
    case "busy":
      netFail(t("busy"));
      break;
    case "full":
      netFail(t("full"));
      break;
    case "bye":
      netLost(t("hostLeft"));
      break;
  }
}

/** 开局：照名单建一个空壳世界，位置由第一张快照填 */
function netClientInit(m) {
  const rnd = mulberry32((Math.random() * 4294967296) >>> 0);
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
    multi: true,
  };
  for (const d of m.slimes) {
    const mine = d.pid === NET.myId; // 按玩家编号认自己，不是按场上第几只
    if (mine) NET.mySlot = d.id;
    const s = makeSlime(d.id, d.key, mine, d.name, 0, rnd);
    s.x = s.aimX = s.x0 = s.x1 = d.x;
    s.y = s.aimY = s.y0 = s.y1 = d.y;
    s.heading = s.h0 = s.h1 = d.h;
    s.m0 = s.m1 = s.mass;
    for (const p of s.pts) {
      p.x = d.x + Math.cos(p.a) * s.r;
      p.y = d.y + Math.sin(p.a) * s.r;
      p.vx = p.vy = 0;
    }
    w.slimes.push(s);
  }
  W = w;
  NET.crumbs = new Map();
  NET.recvAt = 0;
  NET.gap = SNAP_MS;
  NET.ax = NET.ay = NaN;
  sfxInit();
  sfx("start", null, 0.22);
  bgmStart();
  enterPlay();
}

function netClientSnap(m) {
  const w = W;
  if (!w) return;
  const now = performance.now();
  if (NET.recvAt)
    NET.gap = lerp(NET.gap, clamp(now - NET.recvAt, 20, 200), 0.2);
  NET.recvAt = now;
  w.time = m.tm;
  for (const a of m.sl) {
    const s = w.slimes[a[0]];
    if (!s) continue;
    s.x0 = s.x1;
    s.y0 = s.y1;
    s.m0 = s.m1;
    s.h0 = s.h1;
    s.x1 = a[1];
    s.y1 = a[2];
    s.m1 = a[5];
    s.h1 = a[14];
    s.vx = a[3];
    s.vy = a[4];
    s.cd = a[6];
    s.windup = a[7];
    s.dashT = a[8];
    s.stuckT = a[9];
    s.stuckMax = a[10];
    s.shieldT = a[11];
    if (a[12] && !s.dead) {
      s.dead = true;
      s.deadAt = a[13];
    }
    s.pulse = a[15];
  }
  // 碎块事件：新增的建一个（带初速度，本地漂移），删掉的是被吃掉的
  if (m.add)
    for (const a of m.add) {
      if (NET.crumbs.has(a[0])) continue;
      const c = mkCrumb(a[1], a[2], a[3], a[4], w.rnd);
      c.id = a[0];
      c.vx = a[5];
      c.vy = a[6];
      c.air = a[7];
      NET.crumbs.set(a[0], c);
      w.crumbs.push(c);
    }
  if (m.del) {
    const del = new Set(m.del);
    for (const id of del) NET.crumbs.delete(id);
    w.crumbs = w.crumbs.filter((c) => !del.has(c.id));
  }
  w.nets = m.nt.map((a) => ({
    x: a[0],
    y: a[1],
    r: a[2],
    life: a[3],
    t: a[4],
    owner: a[5],
    caught: [],
  }));
  w.fx = m.fx;
  for (const [name, id] of m.snd) {
    const s = w.slimes[id];
    sfx(name, s);
    if (id === NET.mySlot)
      if (name === "biteHit" || name === "biteHurt")
        w.shake = Math.max(w.shake, 1);
      else if (name === "shakeHit") w.shake = Math.max(w.shake, 0.8);
  }
  if (m.over && !w.over) {
    w.over = true;
    w.reason = m.reason;
    w.order = m.order.map((id) => w.slimes[id]);
  }
}

/** 客人每帧：在上一张和这一张快照之间插值，只推进外观 */
function netClientFrame(dt, now) {
  const w = W;
  const a = NET.recvAt ? clamp((now - NET.recvAt) / NET.gap, 0, 1) : 1;
  for (const s of w.slimes) {
    if (s.dead) continue;
    s.x = lerp(s.x0, s.x1, a);
    s.y = lerp(s.y0, s.y1, a);
    s.mass = lerp(s.m0, s.m1, a);
    s.r = radiusOf(s.mass);
    s.heading = s.h0 + angd(s.h1, s.h0) * a;
    s.speed = Math.hypot(s.vx, s.vy);
    if (s.pulse > 0) s.pulse = Math.max(0, s.pulse - dt * 3);
    if (s.shieldT > 0) s.shieldT -= dt;
    nearestFood(w, s);
    updateBody(s, dt);
  }
  // 碎块本地漂移：和房主同一套衰减公式（纯视觉，吃没吃到以房主为准）
  for (const c of w.crumbs) {
    if (c.air > 0) c.air -= dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    const k = Math.exp(-dt * 5);
    c.vx *= k;
    c.vy *= k;
    const d = Math.hypot(c.x, c.y);
    if (d > 0.93) {
      c.x *= 0.93 / d;
      c.y *= 0.93 / d;
    }
  }
  for (const n of w.nets) {
    n.t += dt;
    n.life -= dt;
  }
  stepFx(w, dt);
  // 把自己的指针位置发给房主（变了才发）
  const p = meSlime(w);
  if ((mouse.has || touchMode) && now - NET.aimAt >= 33) {
    NET.aimAt = now;
    const x = r3(p.aimX),
      y = r3(p.aimY);
    if ((x !== NET.ax || y !== NET.ay) && NET.conn && NET.conn.open) {
      NET.ax = x;
      NET.ay = y;
      NET.conn.send({ t: "a", x, y });
    }
  }
}

/** 客人按技能：冷却中的按键直接在本地响一声，不发出去 */
function netPressSkill() {
  const p = W && meSlime(W);
  if (!p || p.dead || p.cd > 0 || p.windup > 0 || p.stuckT > 0)
    return sfx("deny", null);
  if (NET.conn && NET.conn.open) NET.conn.send({ t: "skill" });
}

/* ---------- 接线 ---------- */

$id("netBtn").addEventListener("click", () => {
  sfxInit();
  goLandscape();
  state = "net";
  showOverlay("net");
  netMsg("");
  $id("titleMsg").textContent = "";
});
$id("netBack").addEventListener("click", toTitle);
$id("hostBtn").addEventListener("click", netHost);
$id("joinBtn").addEventListener("click", () => {
  const room = $id("roomIn").value.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(room)) return netMsg(t("badCode"));
  NET.joinRoom = room;
  state = "start";
  showOverlay("start");
  refreshStartSub();
});
$id("roomIn").addEventListener("keydown", (e) => {
  if (e.key === "Enter") $id("joinBtn").click();
});
$id("fillChk").addEventListener("change", () => {
  NET.fill = $id("fillChk").checked;
  lobbySync();
});
$id("goBtn").addEventListener("click", netStart);
$id("leaveBtn").addEventListener("click", netLeave);

// 房主切到后台：浏览器会停掉计时器，对局会卡住所有人，所以自动暂停
document.addEventListener("visibilitychange", () => {
  if (document.hidden && NET.mode === "host" && state === "play")
    setPause(true);
});
// 房主关页面：告诉客人联机结束
window.addEventListener("pagehide", () => {
  if (NET.mode === "host") sendAll({ t: "bye" });
});

if (typeof Peer === "undefined" || typeof qrcode === "undefined")
  $id("netBtn").classList.add("hidden");

// 扫码进来的：链接里带着房间码，直接请它选菌株
{
  const scan = new URLSearchParams(location.search).get("room");
  if (scan && /^[A-Za-z0-9]{6}$/.test(scan)) {
    NET.joinRoom = scan.toUpperCase();
    state = "start";
    showOverlay("start");
    refreshStartSub();
  }
}

applyLang(); // 所有脚本都加载完了：默认英文，页面上的文字按当前语言刷一遍
