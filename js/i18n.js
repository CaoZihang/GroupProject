"use strict";
/*
 * 贪吃黏菌 · 规则原型 · 语言
 * 默认英文；标题页和选菌页右上角的按钮可以切到中文。只换界面文字，不影响对局。
 * 固定的文字标在 index.html 的 data-i18n 上；带参数的用 t("键", 值)。
 */
let LANG = "en";
const TXT = {
  en: {
    docTitle: "Greedy Slime · Rules Prototype",
    gameName: "Greedy Slime",
    langSwitch: "中文",
    // 对局界面
    rank: "RANKING",
    yourStrain: "YOUR SLIME",
    muteLabel: "Sound on/off (M)",
    skillLabel: "Use skill",
    keys: "Mouse: move<br>Space / Left click: skill<br>Esc: pause<br>M: sound",
    // 标题、选菌
    titleSub:
      "Eat oat flakes to grow. Bite smaller slimes, flee from bigger ones.<br>After 90 seconds, the heaviest slime wins.",
    startSub:
      "Eat oat flakes to grow. Bite smaller slimes, flee from bigger ones. The heaviest slime wins after 90 seconds.",
    begin: "Start Game",
    netBtn: "Multiplayer",
    pickStrain: "Pick a slime to start (click a card)",
    joinPick: "Joining room {0}: pick a slime",
    // 菌株卡片
    cSkill: "Skill",
    cPassive: "Passive",
    cPlay: "Style",
    colon: ": ",
    cd: "(cooldown {0}s)",
    passivePrefix: "Passive: ",
    // 暂停、结算
    paused: "Paused",
    pauseHint: "Press Esc to resume",
    hostPaused: "The host paused the game",
    again: "Play Again",
    orEnter: "or press Enter",
    you: "You",
    out: "Out",
    youOut: "You're out!",
    place1: "Champion!",
    place2: "Runner-up!",
    place3: "Third place!",
    placeN: "#{0}",
    m1: "Champion",
    m2: "Runner-up",
    m3: "Third place",
    reasonTime: "Time's up — ranked by mass",
    reasonLast: "Only one slime left",
    reasonOut: "Out at {0}s",
    placeSuffix: " · #{0}",
    // 联机
    netTitle: "Multiplayer",
    netSub:
      "One room code, up to 6 players. If the host leaves, the match ends.<br>Make sure every device is on the same WiFi.",
    hostBtn: "Create Room (I'll host)",
    roomPh: "Room code",
    joinBtn: "Join Room",
    back: "Back",
    qrHint:
      "Friends can scan the code or type the room code to join (same WiFi required)",
    fill: "Fill with AI when fewer than 6",
    go: "Start Match",
    leave: "Leave Room",
    room: "Room {0}",
    qrAlt: "QR code to join the room",
    host: "Host",
    player: "Player {0}",
    youSuffix: " (you)",
    myStrain: "My slime",
    restN: "{0} more",
    aiFill: "AI fills in",
    creating: "Creating room…",
    createFail: "Could not create room: {0}",
    signalProblem: "Trouble with the signaling server: {0}",
    connecting: "Connecting to host…",
    joining: "Joining…",
    waitHost: "Waiting for the host to start…",
    lost: "Connection to the host was lost. The match is over.",
    hostLeft: "The host has left. The match is over.",
    noRoom: "Room {0} doesn't exist, or the host is offline",
    connectFail: "Connection failed ({0})",
    busy: "The match has started. Try again when the host is back in the room.",
    full: "The room is full (6 players max)",
    badCode: "Enter a 6-character room code",
    needTwo:
      "Need at least 2 slimes: wait for a friend to join, or tick AI fill",
    fileWarn:
      "This page was opened as a local file, so the QR code and link won't work for others. Use the deployed URL for multiplayer.",
    // 新手提示
    gMoveMouse: "<b>Move the mouse</b> and your slime follows the pointer",
    gMoveTouch: "<b>Tap anywhere</b> and your slime moves there",
    gEat: "<b>Eat the oat flakes</b> to grow bigger",
    gPress: "<b>Space or left click</b>",
    gTap: "tap the button in the <b>{0}</b>",
    gSkill: " to use your skill — {0}",
    gBite:
      "<b>Touch a smaller slime</b> to bite it (no key needed) — the mass you bite is yours",
    gFlee:
      '<i class="ring"></i>Slimes <b>glowing red</b> are bigger than you. If one touches you, it bites. Run!',
    corner_lt: "top-left corner",
    corner_rt: "top-right corner",
    corner_lb: "bottom-left corner",
    corner_rb: "bottom-right corner",
  },
  zh: {
    docTitle: "贪吃黏菌 · 规则原型",
    gameName: "贪吃黏菌",
    langSwitch: "English",
    rank: "排名",
    yourStrain: "你的菌株",
    muteLabel: "音效开关（M）",
    skillLabel: "放技能",
    keys: "移动鼠标：跟随<br>空格 / 左键：技能<br>Esc：暂停<br>M：音效开关",
    titleSub:
      "吃燕麦碎长大，咬比自己小的，躲比自己大的。<br>90 秒后质量最大的一只获胜。",
    startSub:
      "吃燕麦碎长大，咬比自己小的，躲比自己大的。90 秒后质量最大的一只获胜。",
    begin: "开始游戏",
    netBtn: "联机对战",
    pickStrain: "选一种菌株开始（点击卡片）",
    joinPick: "加入房间 {0}：选一种菌株",
    cSkill: "主动",
    cPassive: "被动",
    cPlay: "打法",
    colon: "：",
    cd: "（冷却 {0} 秒）",
    passivePrefix: "被动：",
    paused: "已暂停",
    pauseHint: "按 Esc 继续",
    hostPaused: "房主已暂停",
    again: "再来一局",
    orEnter: "或按 Enter",
    you: "你",
    out: "出局",
    youOut: "你出局了",
    place1: "冠军！",
    place2: "亚军！",
    place3: "季军！",
    placeN: "第 {0} 名",
    m1: "冠军",
    m2: "亚军",
    m3: "季军",
    reasonTime: "时间到，按质量排名",
    reasonLast: "场上只剩一只",
    reasonOut: "第 {0} 秒出局",
    placeSuffix: " · 第 {0} 名",
    netTitle: "联机对战",
    netSub:
      "同一个房间码，最多 6 人。房主退出，联机结束。<br>请确保所有设备连在同一个 WiFi 下。",
    hostBtn: "创建房间（我当房主）",
    roomPh: "房间码",
    joinBtn: "加入房间",
    back: "返回",
    qrHint: "同伴扫码或输入房间码加入（需连同一个 WiFi）",
    fill: "不足 6 只时用 AI 补位",
    go: "开始对局",
    leave: "离开房间",
    room: "房间 {0}",
    qrAlt: "加入房间的二维码",
    host: "房主",
    player: "玩家{0}",
    youSuffix: "（你）",
    myStrain: "我的菌株",
    restN: "其余 {0} 只",
    aiFill: "AI 补位",
    creating: "正在创建房间…",
    createFail: "创建失败：{0}",
    signalProblem: "和信令服务器的连接出了点问题：{0}",
    connecting: "正在连接房主…",
    joining: "正在加入…",
    waitHost: "等待房主开始…",
    lost: "和房主的连接中断了，联机结束",
    hostLeft: "房主已退出，联机结束",
    noRoom: "房间 {0} 不存在，或房主不在线",
    connectFail: "连接失败（{0}）",
    busy: "对局已经开始，等房主回到房间后再试",
    full: "房间已满（最多 6 人）",
    badCode: "请输入 6 位房间码",
    needTwo: "至少要有 2 只：等一位同伴加入，或勾上 AI 补位",
    fileWarn:
      "现在是直接打开的本地文件，扫码和链接同伴打不开；联机要用部署后的网址",
    gMoveMouse: "<b>移动鼠标</b>，黏菌会跟着指针走",
    gMoveTouch: "<b>手指点哪里</b>，黏菌就往哪里走",
    gEat: "<b>去吃燕麦碎</b>，越吃越大",
    gPress: "<b>按空格或鼠标左键</b>",
    gTap: "点<b>{0}</b>的按钮",
    gSkill: "放技能 —— {0}",
    gBite: "<b>碰到比你小的</b>黏菌就会咬它一口（不用按键），咬来的质量归你",
    gFlee:
      '<i class="ring"></i>外圈<b>发红光的</b>比你大，被它碰到会被咬，快躲开',
    corner_lt: "左上角",
    corner_rt: "右上角",
    corner_lb: "左下角",
    corner_rb: "右下角",
  },
};

/** 取一条文字；{0} {1} 换成后面的参数 */
function t(key, ...args) {
  let s = TXT[LANG][key] ?? TXT.en[key] ?? key;
  args.forEach((a, i) => (s = s.replace("{" + i + "}", a)));
  return s;
}

/** 把当前语言刷到页面上：带 data-i18n 的元素换成对应文字，再让各脚本重画自己的动态文字 */
function applyLang() {
  document.documentElement.lang = LANG === "en" ? "en" : "zh-CN";
  document.title = t("docTitle");
  for (const el of document.querySelectorAll("[data-i18n]"))
    el.innerHTML = t(el.dataset.i18n);
  for (const el of document.querySelectorAll("[data-i18n-ph]"))
    el.placeholder = t(el.dataset.i18nPh);
  for (const el of document.querySelectorAll("[data-i18n-label]")) {
    el.title = t(el.dataset.i18nLabel);
    el.setAttribute("aria-label", el.title);
  }
  for (const el of document.querySelectorAll(".langBtn"))
    el.textContent = t("langSwitch");
  if (typeof onLangChange === "function") onLangChange();
}
