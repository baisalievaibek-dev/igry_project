const app = document.getElementById("app");
const balanceEl = document.getElementById("coinBalance");
const toastEl = document.getElementById("toast");
const startView = new URLSearchParams(location.search).get("view") === "duel" ? "duel" : "home";

const initialState = {
  coins: 374,
  rating: 12450,
  wins: 38,
  tournaments: 3,
  games: 52,
  bestScore: 720,
  giftClaimed: false,
  ownedItems: [],
  targetSkin: "target-default",
  arrowSkin: "arrow-default",
  bowSkin: "bow-default",
  tournamentEntries: [],
  seenNotifications: false,
  soundEnabled: false,
  notificationsEnabled: true,
  ownedThemes: [0],
  selectedTheme: 0,
  totalScore: 0,
  nickname: "",
  avatar: "",
  city: "",
  uid: ""
};

function loadState() {
  try {
    const stored = JSON.parse(localStorage.getItem("jaa-oyunu-state"));
    return stored && typeof stored === "object" ? { ...initialState, ...stored } : { ...initialState };
  } catch {
    return { ...initialState };
  }
}

const state = loadState();
let activeView = startView;
let tournamentTab = "active";
let rankingTab = "general";
let shopTab = "all";
let friendsTab = "friends";
let profileTab = "stats";
let gameMode = "online";
let selectedGame = "Классика";
let round = null;
let audioContext = null;
let animationFrame = null;
let toastTimer;

// ---------- серверные данные (друзья/чат/уведомления) ----------
let friendsCache = [];
let friendsResultsCache = [];
let notificationsCache = [];
let unreadBadge = 0;
let activeChatPeer = null;
let chatMessagesCache = [];
let searchResults = [];
let friendsSubTab = "list"; // list | search

function displayName() {
  const stored = (() => { try { return JSON.parse(localStorage.getItem("jaa-oyunu-state") || "{}").nickname } catch { return "" } })();
  return state.nickname || stored || localStorage.getItem("jaa-username") || "JaaPlayer";
}

async function apiCall(path, options = {}) {
  const token = localStorage.getItem("jaa-api-token") || "";
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}), ...(token ? { Authorization: "Bearer " + token } : {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Сервер катасы");
  return data;
}

async function refreshSocial() {
  if (!localStorage.getItem("jaa-api-token")) return;
  try {
    const [n, f, r] = await Promise.all([
      apiCall("/api/notifications"),
      apiCall("/api/friends"),
      apiCall("/api/friends/results")
    ]);
    notificationsCache = n.notifications || [];
    friendsCache = f.friends || [];
    friendsResultsCache = r.results || [];
    unreadBadge = n.unread || 0;
    const bell = document.querySelector(".bell");
    if (bell) bell.querySelector("i").style.display = unreadBadge ? "" : "none";
    // перерисовать открытый экран, если данные изменились (заявки/сообщения приходят без переключения вкладок)
    const sign = JSON.stringify([friendsCache, friendsResultsCache, n.unread]);
    if (sign !== refreshSocial.lastSign) {
      refreshSocial.lastSign = sign;
      if (activeView === "friends" && friendsTab === "friends") render("friends");
    }
  } catch {}
}

async function pushLocalNotification(type, title, body, link = "") {
  // локальные уведомления (достижения, подарки) — на сервере для авторизованных, локально всегда
  notificationsCache.unshift({ id: "local" + Date.now(), type, title, body, link, read: 0, created_at: new Date().toISOString() });
  unreadBadge++;
  const bell = document.querySelector(".bell");
  if (bell) bell.querySelector("i").style.display = "";
}

function notifIcon(type) {
  return { tournament: "🏆", gift: "🎁", achievement: "🎖", friend: "♡", chat: "💬", invite: "📣", info: "📣" }[type] || "📣";
}

function timeAgo(iso) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "азыр";
  if (diff < 3600) return Math.floor(diff / 60) + " мүнөт мурун";
  if (diff < 86400) return Math.floor(diff / 3600) + " саат мурун";
  return new Date(iso).toLocaleDateString("ky-KG");
}

// ---------- шторка уведомлений ----------
function openNotifDrawer() {
  document.getElementById("notifDrawer")?.remove();
  const items = notificationsCache.length
    ? notificationsCache.map(n => `
      <div class="notif-item${Number(n.read) ? "" : " unread"}" data-notif-id="${n.id}" data-notif-link="${n.link || ""}" data-notif-read="${Number(n.read)}">
        <span class="notif-ico">${notifIcon(n.type)}</span>
        <span class="notif-body"><b>${n.title}</b><small>${n.body}</small><small class="notif-time">${timeAgo(n.created_at)}</small></span>
        ${Number(n.read) ? "" : '<span class="notif-dot"></span>'}
      </div>`).join("")
    : `<div class="empty-state"><span>🔔</span>Жаңы билдирмелер жок.</div>`;
  const drawer = document.createElement("div");
  drawer.id = "notifDrawer";
  drawer.innerHTML = `
    <div class="notif-backdrop" data-close-drawer></div>
    <div class="notif-sheet" role="dialog" aria-label="Билдирмелер">
      <div class="notif-head"><b>Билдирмелер</b><button class="small-button secondary" data-close-drawer>Жабуу</button></div>
      <div class="notif-list">${items}</div>
    </div>`;
  document.querySelector(".phone").appendChild(drawer);
  requestAnimationFrame(() => drawer.classList.add("open"));
  drawer.addEventListener("click", async event => {
    const close = event.target.closest("[data-close-drawer]");
    if (close) { drawer.classList.remove("open"); setTimeout(() => drawer.remove(), 250); return; }
    const item = event.target.closest(".notif-item");
    if (!item) return;
    const id = item.dataset.notifId;
    const link = item.dataset.notifLink;
    if (!String(id).startsWith("local") && Number(item.dataset.notifRead) === 0) {
      try { await apiCall("/api/notifications", { method: "POST", body: JSON.stringify({ id: Number(id) }) }); } catch {}
    }
    item.classList.remove("unread");
    item.querySelector(".notif-dot")?.remove();
    drawer.classList.remove("open"); setTimeout(() => drawer.remove(), 250);
    if (link) render(link);
  });
  // пометить все прочитанными локально
  notificationsCache.forEach(n => n.read = 1);
  unreadBadge = 0;
  const bell = document.querySelector(".bell");
  if (bell) bell.querySelector("i").style.display = "none";
}

const tournaments = [
  { id: "international", name: "Международный турнир", subtitle: "Состязание лучших стрелков", prize: "500 000", status: "Регистрация открыта", statusClass: "", date: "24–30 ноября", icon: "trophy", kind: "active" },
  { id: "friends-cup", name: "Кубок друзей", subtitle: "Сразись с друзьями", prize: "100 000", status: "Скоро", statusClass: "soon", date: "1–5 декабря", icon: "medal", kind: "soon" },
  { id: "weekly", name: "Еженедельный турнир", subtitle: "Новые победы каждую неделю", prize: "50 000", status: "Регистрация открыта", statusClass: "", date: "27–30 ноября", icon: "trophy", kind: "active" },
  { id: "champions", name: "Кубок чемпионов", subtitle: "Итоги уже подведены", prize: "250 000", status: "Завершён", statusClass: "ended", date: "17–22 ноября", icon: "trophy", kind: "results" }
];

const players = [
  ["1", "NurKamil", 17870], ["2", "ArzatkcG", 16420], ["3", "Beka_007", 15300],
  ["4", "JaaPlayer", 12450], ["5", "Islam1337", 11870], ["6", "Itenko", 10650],
  ["7", "Adya", 9650], ["8", "KG_Prd", 8122], ["9", "Nursultan", 6110], ["10", "Zhato", 4890]
];
// топ реальных игроков с сервера (ники и аватары из профилей)
let serverTop = [];
async function loadServerTop() {
  if (!localStorage.getItem("jaa-api-token")) return;
  try {
    const data = await apiCall("/api/players/top");
    serverTop = (data.players || []).map(p => ({ name: p.nickname || p.username, score: p.rating, avatar: p.avatar || "", current: false }));
    if (activeView === "ranking") render("ranking");
  } catch {}
}
loadServerTop();

const shopItems = [
<<<<<<< HEAD
  { id: "target-gold", name: "Мишень «Золотой узор»", detail: "Орнамент кочевников и сияющие кольца", icon: "target", price: 240, category: "skins", slot: "target", slotLabel: "targetSkin" },
  { id: "arrow-tulpar", name: "Стрелы «Тулпар»", detail: "Золотое оперение с красным акцентом", icon: "arrow", price: 160, category: "skins", slot: "arrow", slotLabel: "arrowSkin" },
  { id: "bow-nomad", name: "Лук «Кочевник»", detail: "Резной лук с традиционным орнаментом", icon: "bow", price: 320, category: "skins", slot: "bow", slotLabel: "bowSkin" },
  { id: "starter", name: "Набор стрелка", detail: "Лук, стрелы и подарок новичку", icon: "gift", price: 180, category: "packs" },
  { id: "coins-500", name: "500 монет", detail: "Монеты для игровых покупок", icon: "coin", price: 0, category: "currency", reward: 500 },
  { id: "coins-1200", name: "1 200 монет", detail: "Выгодный запас монет", icon: "coin", price: 0, category: "currency", reward: 1200 }
=======
  { id: "bow", name: "Күмүш жаа", detail: "Күчтүү, так сокку", icon: "🏹", price: 250, category: "skins" },
  { id: "arrows", name: "Алтын жебелер", detail: "Атайын жасалга · 8 даана", icon: "➶", price: 120, category: "skins" },
  { id: "tulpar", name: "Тулпар скини", detail: "Улуттук өзгөчө жасалга", icon: "🐎", price: 500, category: "skins" },
  { id: "starter", name: "Баштапкы топтом", detail: "Жаа, жебе жана белек", icon: "🎁", price: 180, category: "packs" },
  { id: "coins-500", name: "500 тыйын", detail: "Оюндарың үчүн тыйын", icon: "🪙", price: 0, category: "currency", reward: 500 },
  { id: "coins-1200", name: "1 200 тыйын", detail: "Пайдалуу тыйын топтому", icon: "💰", price: 0, category: "currency", reward: 1200 },
  { id: "theme-sunset", name: "Закат Иссык-Куля", detail: "Кызгылт-көк күнүзү фону", icon: "🌅", price: 300, category: "skins", themeIndex: 1 },
  { id: "theme-winter", name: "Снежная зима", detail: "Ак тоолуу кышкы фон", icon: "❄️", price: 500, category: "skins", themeIndex: 2 },
  { id: "theme-achievement-autumn", name: "Золотая осень", detail: "5 жеңишке жеткенде ачылат", icon: "🍂", price: 0, category: "skins", themeIndex: 3, achievement: true },
  { id: "theme-achievement-night", name: "Звёздная ночь", detail: "10 оюндан кийин ачылат", icon: "🌙", price: 0, category: "skins", themeIndex: 4, achievement: true },
  { id: "theme-achievement-red", name: "Красные скалы", detail: "25 жеңишке жеткенде ачылат", icon: "🏔️", price: 0, category: "skins", themeIndex: 5, achievement: true }
>>>>>>> feature/archery-3d
];

const iconPaths = {
  arrow: '<path d="M3 21 21 3M5 5l14 14m-9-3 3-3m-7 4 3-3m7-7 3-3" />',
  bow: '<path d="M5 3c9 2 9 16 0 18M19 3 5 21m8-9h8m-3-3 3 3-3 3" />',
  chart: '<path d="M4 19V5m0 14h17M8 15l4-4 3 2 5-6" />',
  clock: '<circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />',
  coin: '<circle cx="12" cy="12" r="9" /><path d="M15 8.5c-.7-.7-1.6-1-3-1-1.7 0-3 .8-3 2s1.3 2 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.4-.4-3-1.2M12 6v12" />',
  edit: '<path d="m15 5 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Z" />',
  gift: '<path d="M3 10h18v11H3zM2 6h20v4H2zm10 0v15m0-15H8a2 2 0 1 1 2-2c0 1 2 2 2 2Zm0 0h4a2 2 0 1 0-2-2c0 1-2 2-2 2Z" />',
  horse: '<path d="m4 17 2-5 5-2 3-5 4 2 2 5-3 2-1 5h-3l-1-4-4 1-1 3H4Zm10-9 3 2m-8 2 3 1" />',
  medal: '<circle cx="12" cy="8" r="5" /><path d="m9 12-2 9 5-3 5 3-2-9" />',
  mountain: '<path d="m2 20 7-13 4 7 3-5 6 11H2Zm7-13 2 4m5-2 1 3" />',
  settings: '<circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2L5.9 12l1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1-.1 1.9Z" />',
  shield: '<path d="M12 3 20 6v5c0 5-3.4 8.2-8 10-4.6-1.8-8-5-8-10V6l8-3Z" /><path d="m8.5 12 2.2 2.2 4.8-5" />',
  target: '<circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5.5" /><circle cx="12" cy="12" r="2" />',
  trophy: '<path d="M8 21h8m-4-4v4M7 4h10v5a5 5 0 0 1-10 0V4Zm0 2H4v2a4 4 0 0 0 4 4m9-6h3v2a4 4 0 0 1-4 4" />',
  user: '<circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" />',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m6-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm6-7a4 4 0 0 1 0 8m2 3a4 4 0 0 1 3 4v2" />',
  wind: '<path d="M3 8h13a3 3 0 1 0-3-3M2 12h17a3 3 0 1 1-3 3M4 16h7a3 3 0 1 1-3 3" />'
};

function icon(name, className = "") {
  return `<svg class="icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] || iconPaths.target}</svg>`;
}

function saveState() {
  try {
    localStorage.setItem("jaa-oyunu-state", JSON.stringify(state));
  } catch {
    showToast("Не удалось сохранить данные игры.");
  }
  balanceEl.textContent = state.coins.toLocaleString("ru-RU");
  balanceEl.closest(".coin").setAttribute("aria-label", `Монеты: ${state.coins}`);
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("visible"), 2600);
}

function heading(title, kicker = "") {
  return `<div class="page-heading"><h1 class="page-title">${title}</h1>${kicker ? `<span class="page-kicker">${kicker}</span>` : ""}</div>`;
}

function tabs(items, active, action, className = "") {
  return `<div class="tabs ${className}" role="tablist">${items.map(([id, label]) => `<button class="tab${id === active ? " active" : ""}" role="tab" aria-selected="${id === active}" data-action="${action}" data-value="${id}">${label}</button>`).join("")}</div>`;
}

function homePage() {
  return `
<<<<<<< HEAD
    <button class="home-profile-card" data-go="profile">
      <span class="home-avatar">${icon("user")}</span>
      <span class="home-player-copy"><b>Новый игрок</b><small>${icon("trophy")} Рейтинг: <strong>${state.rating.toLocaleString("ru-RU")}</strong></small></span>
      <span class="home-player-crown">${icon("shield")}</span>
    </button>
    <section class="hero" aria-label="Игры кочевников в горах Тянь-Шаня">
      <div class="hero-light"></div>
      <div class="hero-copy hero-copy-centered">
        <div class="eyebrow"><span class="eyebrow-mark"></span> ЛЕГЕНДА ТЯНЬ-ШАНЯ</div>
        <div class="hero-game-emblem">${icon("bow")}</div>
        <h1 class="hero-title">ЖАА <span>ОЮНУ</span></h1>
        <p class="hero-description">Искусство меткого выстрела.<br>Твоя легенда начинается здесь.</p>
        <button class="hero-cta" data-go="duel">Начать игру <span aria-hidden="true">→</span></button>
      </div>
      <div class="hero-ornament" aria-hidden="true">${icon("mountain")}</div>
=======
    <section class="hero" aria-label="Тоолуу кыргыз айылы">
      <div class="hero-sky"></div><div class="hero-stars"></div>
      <div class="hero-mountain back"></div><div class="hero-mountain"></div><div class="hero-ground"></div>
      <div class="hero-yurt" aria-hidden="true"></div><div class="hero-rider" aria-hidden="true">🏇</div>
      <div class="hero-copy"><div class="eyebrow">Кайрадан кош келдиң!</div><div class="avatar-main" aria-label="Оюнчунун аватары">${state.avatar ? `<img src="${state.avatar}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%">` : "♙"}</div><div class="hero-name">${displayName()}</div><div class="hero-level">♛ <span>Рейтинг</span><strong>${state.rating.toLocaleString("ky-KG")}</strong></div></div>
      <div class="hero-rank-title">ASMAN ARCHERY<span>🏆 &nbsp;${state.wins} жеңиш</span></div>
>>>>>>> feature/archery-3d
    </section>
    <div class="section-heading home-section-heading"><h2>Выбери свой путь</h2><span class="section-caption">АРЕНА УЖЕ ЖДЁТ</span></div>
    <div class="home-menus home-menu-list">
      <button class="menu-card" data-go="duel"><span class="menu-icon">${icon("arrow")}</span><span class="menu-text"><b>Играть</b><small>Выбери режим и выходи на арену</small></span><span class="menu-arrow">›</span></button>
      <button class="menu-card" data-go="tournaments"><span class="menu-icon">${icon("trophy")}</span><span class="menu-text"><b>Турниры</b><small>Сразись за звание чемпиона</small></span><span class="menu-arrow">›</span></button>
      <button class="menu-card" data-go="shop"><span class="menu-icon">${icon("target")}</span><span class="menu-text"><b>Магазин скинов</b><small>Луки, стрелы и мишени</small></span><span class="menu-arrow">›</span></button>
      <button class="menu-card" data-go="ranking"><span class="menu-icon">${icon("chart")}</span><span class="menu-text"><b>Рейтинг</b><small>Сравни результат с лучшими</small></span><span class="menu-arrow">›</span></button>
    </div>
    <section class="daily-gift"><span class="gift-art">${icon("gift")}</span><span class="gift-copy"><b>Ежедневная награда</b><small>${state.giftClaimed ? "Сегодняшняя награда уже получена" : "Забери 5 монет и продолжай игру"}</small></span><button class="small-button ${state.giftClaimed ? "secondary" : "gold-button"}" data-action="gift" ${state.giftClaimed ? "disabled" : ""}>${state.giftClaimed ? "Получено ✓" : "Забрать"}</button></section>
    <button class="friend-invite home-invite" data-go="friends"><span class="menu-icon">${icon("users")}</span><span><b>Зови друзей на арену</b><small>Соберите команду и играйте вместе</small></span><span class="menu-arrow">›</span></button>`;
}

function duelPage() {
  const modes = [
<<<<<<< HEAD
    { id: "mountain", name: "Горное стрельбище", subtitle: "Дистанция · 38 м", art: "mountain", tag: "Ветер и движущаяся цель" },
    { id: "wind", name: "Встречный ветер", subtitle: "Дистанция · 46 м", art: "wind", tag: "Сильные порывы ветра" },
    { id: "tulpar", name: "Тулпар", subtitle: "Дистанция · 35 м", art: "horse", tag: "Быстрая движущаяся мишень" },
    { id: "range", name: "Рубеж на время", subtitle: "30 секунд · 30 стрел", art: "target", tag: "Попади как можно больше раз" }
  ];
  return `${heading("Испытания", "ТРЁХМЕРНАЯ СТРЕЛЬБА")}
    <section class="challenge-intro"><span class="challenge-icon">${icon("mountain")}</span><div><b>Тренируй меткость в горах</b><p>Учитывай ветер, высоту и движение мишени. В рубеже на время цель — набрать как можно больше попаданий за 30 секунд и 30 стрел.</p></div></section>
    <div class="section-heading"><h2>Выбери стрельбище</h2><span class="eyebrow">4 ИСПЫТАНИЯ</span></div>
    <div class="game-list">${modes.map((mode, index) => `<article class="game-card challenge-card challenge-${mode.id}"><div class="game-art">${icon(mode.art)}</div><span class="challenge-index">0${index + 1}</span><div class="game-info"><h3>${mode.name}</h3><p>${mode.subtitle}</p><span class="mode-tag">${mode.tag}</span></div><button class="small-button gold-button" data-action="start-3d" data-value="${mode.id}">Играть</button></article>`).join("")}</div>
    <p class="challenge-note">${icon("shield")} За точные попадания начисляются очки. Награда за завершённую игру ограничена.</p>`;
=======
    { name: "Жаа", subtitle: "Классика · 8 жебе", art: "🏹", tag: "Тактык жана күч" },
  ];
  return `${heading("Оюнду баштоо", "Күчүңдү сына")}
    ${tabs([["online", "Онлайн"], ["solo", "Жалгыз ойноо"]], gameMode, "game-mode", "mode-toggle")}
    <div class="section-heading"><h2>Оюн режимин танда</h2><span class="eyebrow">1–8 жебе</span></div>
    <div class="game-list">${modes.map(mode => `<article class="game-card"><div class="game-art">${mode.art}</div><div class="game-info"><h3>${mode.name}</h3><p>${mode.subtitle}</p><span class="mode-tag">${mode.tag}</span></div><button class="small-button" data-action="start-game" data-value="${mode.name}">Ойноо</button></article>`).join("")}</div>
    <article class="game-card"><div class="game-art">🏔️</div><div class="game-info"><h3>Asman Archery</h3><p>Үч өлчөмдүү жаа атуу оюну</p><span class="mode-tag">Жалгыз жана дуэль режимдери</span></div><a class="small-button" href="asman.html" style="text-decoration:none">Ойноо</a></article>
    <div class="section-heading"><h2>Популярдуу оюндар</h2></div>
    <div class="popular-grid">
      <button class="popular-card" data-action="start-game" data-value="Жаа"><span>⚡</span><b>Тез оюн</b><small>Аз убакытта башта</small></button>
      <button class="popular-card" data-go="tournaments"><span>🏆</span><b>Чемпионат</b><small>Байге сени күтөт</small></button>
    </div>`;
>>>>>>> feature/archery-3d
}

function tournamentsPage() {
  const matches = tournaments.filter(t => tournamentTab === "active" ? t.kind === "active" : tournamentTab === "soon" ? t.kind === "soon" : t.kind === "results");
  return `${heading("Турниры", "ПРИЗОВОЙ ФОНД")}
    ${tabs([["active", "Идут сейчас"], ["soon", "Скоро"], ["results", "Завершённые"]], tournamentTab, "tournament-tab")}
    <div class="tournament-list">${matches.length ? matches.map(t => `<article class="tournament-card"><div class="tournament-top"><span class="trophy-icon">${icon(t.icon)}</span><div class="tournament-meta"><h3>${t.name}</h3><p>${t.subtitle}</p></div><span class="status ${t.statusClass}">${t.status}</span></div><div class="tournament-bottom"><span class="tournament-date">${icon("clock")} ${t.date}</span><span class="prize">${icon("coin")} ${t.prize}</span><button class="small-button" data-action="tournament-detail" data-value="${t.id}">${t.kind === "results" ? "Итоги" : "Подробнее"}</button></div></article>`).join("") : `<div class="empty-state"><span>${icon("trophy")}</span>Итоги появятся после завершения турнира.</div>`}</div>`;
}

function tournamentDetailPage(id) {
  const tournament = tournaments.find(item => item.id === id) || tournaments[0];
  const joined = state.tournamentEntries.includes(tournament.id);
<<<<<<< HEAD
  return `${heading("Турнир", "ПОДРОБНОСТИ")}
    <section class="detail-banner"><span class="trophy-icon">${icon(tournament.icon)}</span><div><h2>${tournament.name}</h2><p>${tournament.date} · ${tournament.status}</p><p class="prize" style="margin-top:7px">${icon("coin")} ${tournament.prize} монет</p></div></section>
    <section class="glass-card"><h3>Правила турнира</h3><ul class="rule-list"><li><span class="rule-check">✓</span>Формат дуэли один на один</li><li><span class="rule-check">✓</span>Игра до пяти побед</li><li><span class="rule-check">✓</span>Двойное выбывание: два шанса</li><li><span class="rule-check">✓</span>Нужно стабильное подключение к интернету</li></ul></section>
    <section class="glass-card"><h3>Сетка турнира</h3><div class="bracket-grid"><div class="bracket-stage"><b>Полуфинал</b><div class="bracket-match"><span>NurKamil</span><span>Beka_007</span></div><div class="bracket-match"><span>Ты</span><span>ArzatkcG</span></div></div><div class="bracket-stage"><b>Финал</b><div class="bracket-match"><span>Победитель 1</span><span>Победитель 2</span></div><small>Второй шанс</small></div><div class="bracket-stage"><b>Чемпион</b><div class="bracket-champion">${icon("trophy")}<small>Ещё не определён</small></div></div></div><p class="bracket-note">При двойном выбывании одно поражение не исключает тебя из турнира.</p></section>
    <section class="glass-card"><h3>Призовой фонд</h3><div class="prize-grid"><div class="prize-place"><span>1</span><b>${Math.round(Number(tournament.prize.replaceAll(" ", "")) * .6).toLocaleString("ru-RU")}</b><small>1-е место</small></div><div class="prize-place"><span>2</span><b>${Math.round(Number(tournament.prize.replaceAll(" ", "")) * .3).toLocaleString("ru-RU")}</b><small>2-е место</small></div><div class="prize-place"><span>3</span><b>${Math.round(Number(tournament.prize.replaceAll(" ", "")) * .1).toLocaleString("ru-RU")}</b><small>3-е место</small></div></div></section>
    <button class="button gold-button full" data-action="join-tournament" data-value="${tournament.id}" ${joined ? "disabled" : ""}>${joined ? "Ты участвуешь ✓" : "Зарегистрироваться"}</button>
    <button class="button secondary full" style="margin-top:9px" data-action="back">← К турнирам</button>`;
}

function rankingPage() {
  const sorted = players.map(([, name, score]) => ({ name, score: name === "JaaPlayer" ? state.rating : score }))
    .sort((a, b) => b.score - a.score)
    .map((player, index) => ({ ...player, place: index + 1 }));
  const filtered = rankingTab === "friends" ? sorted.filter(player => ["JaaPlayer", "Beka_007", "NurKamil"].includes(player.name)) : rankingTab === "regional" ? sorted.slice(0, 7) : sorted;
  const labels = { general: "Рейтинг игроков", regional: "Лучшие игроки региона", friends: "Рейтинг друзей" };
  return `${heading("Рейтинг", labels[rankingTab])}
    ${tabs([["general", "Общий"], ["regional", "Регион"], ["friends", "Друзья"]], rankingTab, "ranking-tab")}
    <div class="rank-list">${filtered.map(({ place, name, score }) => {
      const current = name === "JaaPlayer";
      return `<div class="rank-row${current ? " current" : ""}"><span class="rank-pos${Number(place) <= 3 ? " medal" : ""}">${place}</span><span class="rank-face">${icon(current ? "user" : "user")}</span><span class="rank-name">${name}${current ? '<span class="you-tag">ТЫ</span>' : ""}</span><span class="rank-score"><b>★</b>${score.toLocaleString("ru-RU")}</span></div>`;
=======
  return `${heading("Турнирге кошулуу", "🏆")}
    <section class="detail-banner"><span class="trophy-icon">${tournament.icon}</span><div><h2>${tournament.name}</h2><p>${tournament.date} · ${tournament.status}</p><p class="prize" style="margin-top:7px">◉ ${tournament.prize} тыйын</p></div></section>
    <section class="glass-card"><h3>Турнирдин эрежелери</h3><ul class="rule-list"><li><span class="rule-check">✓</span>1ге 1 форматында беттеш</li><li><span class="rule-check">✓</span>5 жеңишке чейин ойно</li><li><span class="rule-check">✓</span>Double Elimination — эки мүмкүнчүлүк</li><li><span class="rule-check">✓</span>Туруктуу интернет байланышы керек</li></ul></section>
    <section class="glass-card"><h3>Турнирдин тору</h3><div class="bracket-grid"><div class="bracket-stage"><b>Жарым финал</b><div class="bracket-match"><span>NurKamil</span><span>Beka_007</span></div><div class="bracket-match"><span>Сен</span><span>ArzatkcG</span></div></div><div class="bracket-stage"><b>Финал</b><div class="bracket-match"><span>Жеңүүчү 1</span><span>Жеңүүчү 2</span></div><small>Кайра мүмкүнчүлүк</small></div><div class="bracket-stage"><b>Чемпион</b><div class="bracket-champion">🏆<small>Аныктала элек</small></div></div></div><p class="bracket-note">Double Elimination: бир беттештен жеңилсең да, кайра таймашууга мүмкүнчүлүк бар.</p></section>
    <section class="glass-card"><h3>Байге фонду</h3><div class="prize-grid"><div class="prize-place"><span>🥇</span><b>${Math.round(Number(tournament.prize.replaceAll(" ", "")) * .6).toLocaleString("ky-KG")}</b><small>1-орун</small></div><div class="prize-place"><span>🥈</span><b>${Math.round(Number(tournament.prize.replaceAll(" ", "")) * .3).toLocaleString("ky-KG")}</b><small>2-орун</small></div><div class="prize-place"><span>🥉</span><b>${Math.round(Number(tournament.prize.replaceAll(" ", "")) * .1).toLocaleString("ky-KG")}</b><small>3-орун</small></div></div></section>
    <button class="button gold-button full" data-action="join-tournament" data-value="${tournament.id}" ${joined ? "disabled" : ""}>${joined ? "Катталдың ✓" : "Турнирге катталуу"}</button>
    <button class="button secondary full" style="margin-top:9px" data-action="invite-friend-tournament" data-value="${tournament.id}">📣 &nbsp;Досуңду чакыруу</button>
    <button class="button secondary full" style="margin-top:9px" data-action="back">← Турнирлерге кайтуу</button>`;
}

function rankingPage() {
  // реальный игрок — на первом месте списка-заглушки заменяем на свой профиль
  const me = { name: displayName(), score: state.rating, avatar: state.avatar, current: true };
  const rows = serverTop.length ? serverTop.filter(p => !p.current) : players.filter(([, name]) => name !== "JaaPlayer").map(([, name, score]) => ({ name, score, avatar: "", current: false }));
  const sorted = [...rows, me].sort((a, b) => b.score - a.score).map((p, i) => ({ ...p, place: i + 1 }));
  const friendNames = friendsCache.filter(f => f.relation === "accepted").map(f => f.nickname || f.username);
  const filtered = rankingTab === "friends" ? sorted.filter(p => p.current || friendNames.includes(p.name)) : rankingTab === "regional" ? sorted.slice(0, 7) : sorted;
  const labels = { general: "Жалпы рейтинг", regional: "Аймактык рейтинг", friends: "Достордун рейтинги" };
  return `${heading("Рейтинг", labels[rankingTab])}
    ${tabs([["general", "Жалпы"], ["regional", "Аймактык"], ["friends", "Достор"]], rankingTab, "ranking-tab")}
    <div class="rank-list">${filtered.map(({ place, name, score, avatar, current }) => {
      const medal = Number(place) <= 3 ? ["🥇", "🥈", "🥉"][Number(place) - 1] : place;
      const face = avatar ? `<img class="rank-face" src="${avatar}" alt="" style="width:34px;height:34px;border-radius:50%;object-fit:cover">` : `<span class="rank-face">${current ? "♙" : ["🧑", "👩", "👨"][Number(place) % 3]}</span>`;
      return `<div class="rank-row${current ? " current" : ""}"><span class="rank-pos${Number(place) <= 3 ? " medal" : ""}">${medal}</span>${face}<span class="rank-name">${name}${current ? '<span class="you-tag">СЕН</span>' : ""}</span><span class="rank-score"><b>★</b>${score.toLocaleString("ky-KG")}</span></div>`;
>>>>>>> feature/archery-3d
    }).join("")}</div>`;
}

function shopPage() {
  const visible = shopTab === "all" ? shopItems : shopItems.filter(item => item.category === shopTab);
<<<<<<< HEAD
  return `${heading("Мастерская", "АРТЕФАКТЫ КОЧЕВНИКОВ")}
    <section class="shop-banner"><div><span class="eyebrow">СОБЕРИ СВОЙ ОБРАЗ</span><h2>Снаряжение<br>с характером</h2><p>Открывай узоры и настраивай снаряжение для стрельбы.</p></div>${icon("bow")}</section>
    ${tabs([["all", "Всё"], ["skins", "Скины"], ["packs", "Наборы"], ["currency", "Монеты"]], shopTab, "shop-tab")}
    <div class="shop-grid">${visible.map(item => {
      const owned = state.ownedItems.includes(item.id);
      const equipped = item.slotLabel && state[item.slotLabel] === item.id;
      const actionLabel = item.reward ? "Скоро" : equipped ? "Надето" : item.slotLabel && owned ? "Надеть" : owned ? "Куплено" : "Купить";
      return `<article class="shop-grid-card"><div class="item-art item-art-${item.icon}">${icon(item.icon)}</div><h3>${item.name}</h3><p>${item.detail}</p><div class="shop-card-bottom"><span class="shop-price">${item.reward ? "Скоро" : owned ? "Открыто" : `${icon("coin")} ${item.price}`}</span><button class="small-button${equipped || owned && !item.slotLabel ? " secondary" : ""}" data-action="buy" data-value="${item.id}" ${equipped || owned && !item.slotLabel || item.reward ? "disabled" : ""}>${actionLabel}</button></div></article>`;
    }).join("")}</div>
    <p class="page-kicker shop-note">Наборы монет скоро появятся в магазине.</p>`;
=======
  return `${heading("Магазин", "Жаңа көрк кош")}
    ${tabs([["all", "Баары"], ["skins", "Скиндер"], ["packs", "Пакеттер"], ["currency", "Валюта"]], shopTab, "shop-tab")}
    <div class="shop-grid">${visible.map(item => {
      const owned = item.themeIndex !== undefined && Array.isArray(state.ownedThemes) && state.ownedThemes.includes(item.themeIndex);
      const label = item.themeIndex !== undefined ? (owned ? "Ачылган ✓" : item.achievement ? "Жетишкендик" : "Сатып алуу") : (item.reward ? "Алуу" : "Сатып алуу");
      const price = item.themeIndex !== undefined ? (item.achievement ? "Жетишкендик" : `◉ ${item.price}`) : (item.reward ? "Белек" : `◉ ${item.price}`);
      return `<article class="shop-grid-card"><div class="item-art">${item.icon}</div><h3>${item.name}</h3><p>${item.detail}</p><div class="shop-card-bottom"><span class="shop-price">${price}</span><button class="small-button ${owned ? "secondary" : ""}" data-action="buy" data-value="${item.id}" ${owned ? "disabled" : ""}>${label}</button></div></article>`;
    }).join("")}</div>
    <p class="page-kicker" style="margin:12px 2px">Тыйын топтомдорун сатып алуу жакында ачылат.</p>`;
>>>>>>> feature/archery-3d
}

function profilePage() {
  const winRate = state.games ? Math.round((state.wins / state.games) * 100) : 0;
<<<<<<< HEAD
  return `${heading("Профиль", "ПУТЬ СТРЕЛКА")}
    <section class="profile-card"><div class="profile-avatar">${icon("user")}</div><div class="profile-head"><h2>JaaPlayer</h2><p>ID 012546 · Бишкек</p><span class="profile-badge">${icon("shield")} Стрелок степи</span></div><button class="chat-button" data-action="edit-profile" aria-label="Изменить профиль">${icon("edit")}</button></section>
    <div class="profile-stats"><div class="profile-stat"><b>${state.rating.toLocaleString("ru-RU")}</b><small>Рейтинг</small></div><div class="profile-stat"><b>${state.wins}</b><small>Победы</small></div><div class="profile-stat"><b>${state.tournaments}</b><small>Турниры</small></div></div>
    ${tabs([["stats", "Статистика"], ["settings", "Настройки"]], profileTab, "profile-tab")}
    ${profileTab === "stats"
      ? `<section class="glass-card"><h3>Твоя статистика</h3><div class="stat-list"><div class="stat-row"><span>${icon("clock")} Время в игре</span><b>${Math.floor(state.games * 4.5 / 60)} ч ${Math.round(state.games * 4.5 % 60)} мин</b></div><div class="stat-row"><span>${icon("chart")} Сыграно раундов</span><b>${state.games}</b></div><div class="stat-row"><span>${icon("trophy")} Доля побед</span><b>${winRate}%</b></div><div class="stat-row"><span>${icon("target")} Лучший результат</span><b>${state.bestScore} очков</b></div></div></section>`
      : `<section class="glass-card"><h3>Настройки игры</h3><div class="stat-list"><div class="stat-row"><span>Звуковые эффекты</span><button class="small-button ${state.soundEnabled ? "" : "secondary"}" data-action="toggle-pref" data-value="soundEnabled">${state.soundEnabled ? "Включены" : "Выключены"}</button></div><div class="stat-row"><span>Уведомления</span><button class="small-button ${state.notificationsEnabled ? "" : "secondary"}" data-action="toggle-pref" data-value="notificationsEnabled">${state.notificationsEnabled ? "Включены" : "Выключены"}</button></div><div class="stat-row"><span>ID игрока</span><b>012546</b></div></div></section>`}
    <div class="profile-actions"><button class="button secondary" data-action="settings">${icon("settings")} Настройки</button><button class="button secondary" data-action="logout">Выйти ↗</button></div>`;
=======
  const avatarHtml = state.avatar ? `<img class="profile-avatar" src="${state.avatar}" alt="Аватар">` : `<div class="profile-avatar">♙</div>`;
  return `${heading("Профиль", "Оюнчу")}
    <section class="profile-card">${avatarHtml}<div class="profile-head"><h2>${displayName()}</h2><p>UID: ${state.uid || "——"}${state.city ? " · " + state.city : ""}</p><span class="profile-badge">♛ &nbsp;Жаа чебери</span></div><button class="chat-button" data-action="edit-profile" aria-label="Профилди өзгөртүү">✎</button></section>
    <div class="profile-stats"><div class="profile-stat"><b>${state.rating.toLocaleString("ky-KG")}</b><small>Рейтинг</small></div><div class="profile-stat"><b>${state.wins}</b><small>Жеңиштер</small></div><div class="profile-stat"><b>${state.tournaments}</b><small>Турнирлер</small></div></div>
    ${tabs([["stats", "Статистика"], ["settings", "Жөндөөлөр"]], profileTab, "profile-tab")}
    ${profileTab === "stats"
      ? `<section class="glass-card"><h3>Оюндагы көрсөткүчтөр</h3><div class="stat-list"><div class="stat-row"><span>◷ &nbsp;Оюн убактысы</span><b>${Math.floor(state.games * 4.5 / 60)} саат ${Math.round(state.games * 4.5 % 60)} мүн</b></div><div class="stat-row"><span>◎ &nbsp;Оюндардын саны</span><b>${state.games}</b></div><div class="stat-row"><span>♛ &nbsp;Жеңиш пайызы</span><b>${winRate}%</b></div><div class="stat-row"><span>🎯 &nbsp;Эң жакшы натыйжа</span><b>${state.bestScore} упай</b></div></div></section>`
      : `<section class="glass-card"><h3>Оюндун жөндөөлөрү</h3><div class="stat-list"><div class="stat-row"><span>🔊 &nbsp;Үн эффекттери</span><button class="small-button ${state.soundEnabled ? "" : "secondary"}" data-action="toggle-pref" data-value="soundEnabled">${state.soundEnabled ? "Күйүк" : "Өчүк"}</button></div><div class="stat-row"><span>♧ &nbsp;Билдирмелер</span><button class="small-button ${state.notificationsEnabled ? "" : "secondary"}" data-action="toggle-pref" data-value="notificationsEnabled">${state.notificationsEnabled ? "Күйүк" : "Өчүк"}</button></div><div class="stat-row"><span>🪪 &nbsp;Оюнчу ID</span><b>${state.uid || "——"}</b></div></div></section>`}
    <div class="profile-actions"><button class="button secondary" data-action="settings">⚙ Жөндөөлөр</button><button class="button secondary" data-action="logout">Чыгуу ↗</button></div>`;
>>>>>>> feature/archery-3d
}

function friendAvatar(f, size = "") {
  return f.avatar ? `<img class="friend-avatar ${size}" src="${f.avatar}" alt="">` : `<span class="friend-avatar ${size}">${f.nickname === "Aijan_KG" ? "👩" : "♙"}</span>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function friendsPage() {
  let content;
  if (friendsTab === "friends") {
<<<<<<< HEAD
    content = `<div class="friend-list">${friends.map(friend => `<div class="friend-row"><span class="friend-avatar">${icon("user")}</span><span class="friend-meta"><b>${friend.name}</b><small>ID ${friend.id} · ${friend.online ? "В сети" : "Не в сети"}</small></span><span class="friend-status${friend.online ? "" : " offline"}" aria-label="${friend.online ? "В сети" : "Не в сети"}"></span><button class="chat-button" data-action="open-chat" data-value="${friend.name}" aria-label="Открыть чат с игроком ${friend.name}">${icon("users")}</button></div>`).join("")}</div><section class="friend-invite"><h3>Зови друзей в игру</h3><p>Соберите команду и испытайте себя в турнирах.</p><button class="button" data-action="invite">${icon("users")} Пригласить</button></section>`;
  } else if (friendsTab === "invite") {
    content = `<section class="friend-invite" style="margin-top:0"><h3>Пригласи друга</h3><p>Поделись приглашением и выходите на стрельбище вместе.</p><button class="button full" data-action="invite">${icon("users")} Поделиться приглашением</button></section><div class="section-heading"><h2>Твой код игрока</h2></div><div class="notice">Твой ID: <b>012546</b><br>Отправь его другу, чтобы он нашёл тебя в игре.</div>`;
  } else {
    content = `<section class="glass-card"><h3>Последние сообщения</h3><div class="chat-preview"><div class="chat-bubble">NurKamil<br>Сыграем вместе в турнире сегодня?<span class="chat-time">14:32</span></div><div class="chat-bubble mine">Да, я готов.<span class="chat-time">14:34</span></div><div class="chat-bubble">Beka_007<br>Новый игровой режим очень интересный.<span class="chat-time">Вчера</span></div></div></section><button class="button full" data-action="open-chat" data-value="NurKamil">${icon("users")} Написать NurKamil</button>`;
=======
    if (friendsSubTab === "search") {
      content = `<section class="glass-card"><h3>Оюнчу тапуу</h3><p class="page-kicker">ID (6 цифр) же ат (логин) боюнча издеп, достукка кош.</p>
        <div class="search-row"><input id="playerQuery" placeholder="ID же ат…" autocomplete="off"><button class="small-button gold-button" data-action="search-players">Издөө</button></div>
        <div id="searchResults">${searchResults.map(p => {
          const rel = p.relation;
          const btn = rel === "accepted" ? `<button class="small-button secondary" disabled>Досуң</button>`
            : rel === "pending_out" ? `<button class="small-button secondary" disabled>Жөнөтүлдү…</button>`
            : rel === "pending_in" ? `<button class="small-button gold-button" data-action="add-friend" data-value="${p.id}">Кабыл алуу</button>`
            : `<button class="small-button gold-button" data-action="add-friend" data-value="${p.id}">+ Достук</button>`;
          return `<div class="friend-row">${friendAvatar(p)}<span class="friend-meta"><b>${p.nickname || p.username}</b><small>ID ${p.uid || "——"} · ★ ${p.rating.toLocaleString("ky-KG")}</small></span>${btn}</div>`;
        }).join("")}</div></section>
        <button class="button secondary full" style="margin-top:9px" data-action="friends-sub" data-value="list">← Достордун тизмеси</button>`;
    } else {
      const incoming = friendsCache.filter(f => f.relation === "pending_in");
      const list = friendsCache.filter(f => f.relation === "accepted");
      const out = friendsCache.filter(f => f.relation === "pending_out");
      const recentResults = friendsResultsCache.length
        ? friendsResultsCache.map(result => {
          const name = escapeHtml(result.nickname || result.username);
          const mode = escapeHtml(result.mode);
          const playedAt = new Date(result.created_at).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" });
          return `<div class="friend-row">${friendAvatar(result)}<span class="friend-meta"><b>${name}</b><small>${mode} · ${playedAt}</small></span><strong>${Number(result.score)} уп.</strong></div>`;
        }).join("")
        : `<div class="empty-state"><span>🏹</span>Достор азырынча оюн жыйынтыгын бөлүшө элек.</div>`;
      content = `${incoming.length ? `<section class="glass-card"><h3>Достук сунуштары (${incoming.length})</h3>${incoming.map(f => `<div class="friend-row">${friendAvatar(f)}<span class="friend-meta"><b>${f.nickname || f.username}</b><small>Достукка сурады</small></span><button class="small-button gold-button" data-action="add-friend" data-value="${f.id}">Кабыл алуу</button></div>`).join("")}</section>` : ""}
        <div class="friend-list">${list.length ? list.map(f => `<div class="friend-row">${friendAvatar(f)}<span class="friend-meta"><b>${f.nickname || f.username}</b><small>ID ${f.uid || "——"} · ★ ${(f.rating || 0).toLocaleString("ky-KG")}</small></span><button class="small-button" data-action="open-chat" data-value="${f.id}" aria-label="Чат">💬</button><button class="chat-button danger" data-action="remove-friend" data-value="${f.id}" aria-label="Өчүрүү">✕</button></div>`).join("") : `<div class="empty-state"><span>♡</span>Достор азыр жок. Издөө аркылуу кош!</div>`}</div>
        <section class="glass-card"><h3>Акыркы оюн жыйынтыктары</h3>${recentResults}</section>
        ${out.length ? `<section class="glass-card"><h3>Жөнөтүлгөн сунуштар</h3>${out.map(f => `<div class="friend-row">${friendAvatar(f)}<span class="friend-meta"><b>${f.nickname || f.username}</b><small>Жооп күтүлүүдө…</small></span></div>`).join("")}</section>` : ""}
        <button class="button full" data-action="friends-sub" data-value="search">🔍 &nbsp;Оюнчу тапуу (ID же ат боюнча)</button>
        <section class="friend-invite"><h3>Досуңду оюнга чакыр!</h3><p>Досторуң менен бир команда болуп, турнирлерде жеңишке жет.</p><button class="button" data-action="invite">♡ &nbsp;Чакыруу</button></section>`;
    }
  } else if (friendsTab === "invite") {
    content = `<section class="friend-invite" style="margin-top:0"><h3>Досуңду чакыр</h3><p>Чакыруу шилтемесин бөлүшүп, досуң менен жаа ойноп башта!</p><button class="button full" data-action="invite">♡ &nbsp;Чакыруу шилтемесин бөлүшүү</button></section><div class="section-heading"><h2>Досторуңдун коду</h2></div><div class="notice">Сенин оюнчу ID: <b>${state.uid || "——"}</b><br>Досуңду чакырыш үчүн ID номериңди жөнөт. Ал өзү бул ID менен сени тапып, достукка кошот.</div>`;
  } else if (friendsTab === "chat" && activeChatPeer) {
    const peer = friendsCache.find(f => f.id === activeChatPeer) || { nickname: "Чат", avatar: "" };
    const msgs = chatMessagesCache.map(m => {
      const mine = m.sender_id === (m.myId ?? -1) || m.mine;
      return `<div class="chat-bubble${mine ? " mine" : ""}">${m.sender_name && !mine ? `<b>${m.sender_name}</b><br>` : ""}${m.text}<span class="chat-time">${new Date(m.created_at).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}</span></div>`;
    }).join("");
    content = `<div class="chat-header">${friendAvatar(peer)}<b>${peer.nickname || peer.username}</b></div>
      <div class="chat-box" id="chatBox">${msgs || '<div class="empty-state"><span>💬</span>Биринчи билдирүүңдү жөнөт!</div>'}</div>
      <div class="chat-inputrow"><input id="chatInput" placeholder="Билдирүү жаз…" autocomplete="off"><button class="small-button gold-button" data-action="send-chat">➤</button></div>
      <button class="button secondary full" style="margin-top:9px" data-action="back-to-friends">← Досторго кайтуу</button>`;
  } else {
    const withChat = friendsCache.filter(f => f.relation === "accepted");
    content = `<section class="glass-card"><h3>Досторуң менен сүйлөш</h3>${withChat.length ? withChat.map(f => `<div class="friend-row">${friendAvatar(f)}<span class="friend-meta"><b>${f.nickname || f.username}</b></span><button class="small-button gold-button" data-action="open-chat" data-value="${f.id}">💬 Ачуу</button></div>`).join("") : `<div class="empty-state"><span>♡</span>Достор жок — алгач достукка кош.</div>`}</section>`;
>>>>>>> feature/archery-3d
  }
  return `${heading("Друзья", "ИГРАЙТЕ ВМЕСТЕ")}
    ${tabs([["friends", "Друзья"], ["invite", "Пригласить"], ["chat", "Сообщения"]], friendsTab, "friends-tab")}
    ${content}`;
}

// ---------- редактор профиля (модальное окно) ----------
function openProfileEditor() {
  document.getElementById("profileEditor")?.remove();
  const editor = document.createElement("div");
  editor.id = "profileEditor";
  editor.innerHTML = `
    <div class="notif-backdrop" data-close-editor></div>
    <div class="notif-sheet" role="dialog" aria-label="Профилди өзгөртүү">
      <div class="notif-head"><b>Профилди өзгөртүү</b><button class="small-button secondary" data-close-editor>Жабуу</button></div>
      <div class="editor-body">
        <div class="avatar-edit">
          <div id="avatarPreview" class="profile-avatar big">${state.avatar ? `<img src="${state.avatar}" alt="">` : "♙"}</div>
          <div class="avatar-actions">
            <input type="file" id="avatarFile" accept="image/*" hidden>
            <button class="small-button" data-action="pick-avatar">🖼 Галереядан</button>
            <button class="small-button secondary" data-action="clear-avatar">Өчүрүү</button>
          </div>
        </div>
        <label class="editor-label">Никнейм<input id="nickInput" maxlength="24" value="${state.nickname || ""}" placeholder="Атыңды жаз"></label>
        <label class="editor-label">Шаар<input id="cityInput" maxlength="40" value="${state.city || ""}" placeholder="Бишкек"></label>
        <button class="button gold-button full" data-action="save-profile">Сактоо</button>
      </div>
    </div>`;
  document.querySelector(".phone").appendChild(editor);
  requestAnimationFrame(() => editor.classList.add("open"));
  let pendingAvatar = state.avatar;
  editor.addEventListener("click", event => {
    if (event.target.closest("[data-close-editor]")) { editor.classList.remove("open"); setTimeout(() => editor.remove(), 250); return; }
    if (event.target.closest("[data-action='pick-avatar']")) editor.querySelector("#avatarFile").click();
    if (event.target.closest("[data-action='clear-avatar']")) { pendingAvatar = ""; editor.querySelector("#avatarPreview").innerHTML = "♙"; }
    if (event.target.closest("[data-action='save-profile']")) {
      state.nickname = editor.querySelector("#nickInput").value.trim().slice(0, 24);
      state.city = editor.querySelector("#cityInput").value.trim().slice(0, 40);
      state.avatar = pendingAvatar;
      saveState();
      const token = localStorage.getItem("jaa-api-token");
      if (token) apiCall("/api/profile", { method: "PUT", body: JSON.stringify(state) }).catch(() => {});
      editor.classList.remove("open"); setTimeout(() => editor.remove(), 250);
      showToast("Профиль сакталды! ✅");
      render("profile");
    }
  });
  editor.addEventListener("change", event => {
    const file = event.target.closest("#avatarFile")?.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { showToast("Сүрөт өтө чоң (макс 2 МБ)"); return; }
    const reader = new FileReader();
    reader.onload = () => {
      // сжимаем до 256×256 для экономии места
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        const s = Math.min(img.width, img.height);
        c.width = c.height = 256;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256);
        pendingAvatar = c.toDataURL("image/jpeg", .85);
        editor.querySelector("#avatarPreview").innerHTML = `<img src="${pendingAvatar}" alt="">`;
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function render(view = activeView) {
  if (animationFrame !== null) cancelAnimationFrame(animationFrame);
  animationFrame = null;
  activeView = view;
  document.querySelectorAll(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.view === view || (view === "tournament-detail" && button.dataset.view === "tournaments") || (view === "game" && button.dataset.view === "duel")));
  const screens = {
    home: homePage,
    duel: duelPage,
    tournaments: tournamentsPage,
    ranking: rankingPage,
    shop: shopPage,
    profile: profilePage,
    friends: friendsPage
  };
  app.innerHTML = view === "tournament-detail"
    ? tournamentDetailPage(render.detailId)
    : view === "game"
      ? gamePage()
      : (screens[view] || homePage)();
  app.scrollTop = 0;
  app.querySelectorAll(".screen-enter").forEach(element => element.classList.remove("screen-enter"));
  app.firstElementChild?.classList.add("screen-enter");
  if (view === "game") {
    drawGame();
    if (selectedGame === "Тулпар" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      animationFrame = requestAnimationFrame(animateGame);
    }
  }
}

function animateGame() {
  if (activeView !== "game" || selectedGame !== "Тулпар") return;
  drawGame();
  animationFrame = requestAnimationFrame(animateGame);
}

function gamePage() {
  const arrowsLeft = round ? Math.max(0, 8 - round.shots.length) : 8;
  const score = round ? round.score : 0;
  return `${heading(selectedGame, gameMode === "online" ? "СОСТЯЗАНИЕ" : "ТРЕНИРОВКА")}
    <section class="game-panel"><div class="game-hud"><strong>${icon("arrow")} ${arrowsLeft} стрел осталось</strong><span>${score} очков</span></div><canvas class="game-canvas" id="gameCanvas" aria-label="Перетяни тетиву, чтобы выстрелить по мишени"></canvas><p class="game-hint">${arrowsLeft ? "Нажми на лук, оттяни тетиву и отпусти, чтобы выстрелить." : "Раунд завершён. Посмотри свой результат."}</p>${!arrowsLeft ? `<p class="round-result">Результат раунда: ${score} очков</p>` : ""}<div class="game-stats"><span>${icon("wind")} Ветер: <b>${round.wind > 0 ? "+" : ""}${round.wind} м/с</b></span><span>${icon("mountain")} Дистанция: <b>${round.distance} м</b></span></div></section>
    ${!arrowsLeft
      ? `<button class="button full gold-button" data-action="finish-round">${score > 25 ? `Забрать победу · +${Math.max(12, Math.round(score / 5))} монет` : "Завершить раунд"}</button><button class="button secondary full" style="margin-top:9px" data-action="new-round">Играть ещё раз</button>`
      : `<button class="button secondary full" data-action="back-to-games">Выйти из раунда</button>`}`;
}

function newRound() {
  round = {
    shots: [],
    score: 0,
    wind: Math.floor(Math.random() * 9) - 4,
    distance: selectedGame === "Ханский двор" ? 65 : 35 + Math.floor(Math.random() * 25),
    dragging: false,
    pointer: null,
    finished: false
  };
  render("game");
}

function drawGame() {
  const canvas = document.getElementById("gameCanvas");
  if (!canvas || !round) return;
  const rect = canvas.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(rect.width * scale);
  canvas.height = Math.round(rect.height * scale);
  const context = canvas.getContext("2d");
  if (!context) return;
  context.scale(scale, scale);
  const width = rect.width;
  const height = rect.height;
  const ox = width * .23;
  const oy = height * .77;
  const distanceFactor = round.distance / 45;
  const radius = Math.min(width, height) * .28 / distanceFactor;
  const target = targetPosition(width, height);
  const cx = target.x;
  const cy = target.y;

  const sky = context.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#202448");
  sky.addColorStop(.64, "#3a3b68");
  sky.addColorStop(1, "#1a2940");
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);
  context.fillStyle = "rgba(255,215,154,.75)";
  context.beginPath();
  context.arc(width * .78, height * .17, 15, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#5b608d";
  context.beginPath();
  context.moveTo(0, height * .65);
  context.lineTo(width * .2, height * .31);
  context.lineTo(width * .35, height * .62);
  context.lineTo(width * .57, height * .27);
  context.lineTo(width * .8, height * .68);
  context.lineTo(width, height * .38);
  context.lineTo(width, height);
  context.lineTo(0, height);
  context.fill();
  context.fillStyle = "#27374a";
  context.fillRect(0, height * .79, width, height * .21);

  const ringColors = state.targetSkin === "target-gold"
    ? ["#f1d59a", "#284b43", "#d99a54", "#f7e5b6", "#b98142"]
    : ["#e8d6b7", "#796fe0", "#e46779", "#e8d6b7", "#f0bf59"];
  const rings = ringColors.map((color, index) => ({ radius: radius * (1 - index * .2), color }));
  rings.forEach(ring => {
    context.beginPath();
    context.arc(cx, cy, ring.radius, 0, Math.PI * 2);
    context.fillStyle = ring.color;
    context.fill();
    context.strokeStyle = "rgba(255,255,255,.55)";
    context.lineWidth = 1;
    context.stroke();
  });
  const bowColor = state.bowSkin === "bow-nomad" ? "#e1b573" : "rgba(244,242,255,.85)";
  context.strokeStyle = bowColor;
  context.lineWidth = 3;
  context.beginPath();
  context.arc(ox, oy, 25, -Math.PI * .74, Math.PI * .74);
  context.stroke();
  context.strokeStyle = state.bowSkin === "bow-nomad" ? "rgba(221,164,92,.85)" : "rgba(193,189,235,.8)";
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(ox - 18, oy - 20);
  context.lineTo(ox + 5, oy);
  context.lineTo(ox - 18, oy + 20);
  context.stroke();

  round.shots.forEach(shot => drawArrow(context, shot.x, shot.y, shot.angle, "#ffc66c"));
  if (round.dragging && round.pointer) {
    const dx = ox - round.pointer.x;
    const dy = oy - round.pointer.y;
    drawArrow(context, ox + dx * .27, oy + dy * .27, Math.atan2(-dy, dx), "#f2e7ff");
    context.setLineDash([4, 5]);
    context.strokeStyle = "rgba(238,223,255,.45)";
    context.beginPath();
    context.moveTo(ox, oy);
    context.lineTo(round.pointer.x, round.pointer.y);
    context.stroke();
    context.setLineDash([]);
  }
}

function targetPosition(width, height) {
  if (selectedGame !== "Тулпар") return { x: width * .78, y: height * .39 };
  const time = Date.now();
  return {
    x: width * .78 + Math.sin(time / 430) * width * .105,
    y: height * .39 + Math.sin(time / 720) * height * .025
  };
}

function drawArrow(context, x, y, angle, color) {
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  const shaftColor = state.arrowSkin === "arrow-tulpar" ? "#f5d894" : color;
  const featherColor = state.arrowSkin === "arrow-tulpar" ? "#d85845" : color;
  context.strokeStyle = shaftColor;
  context.lineWidth = 2.5;
  context.beginPath();
  context.moveTo(-20, 0);
  context.lineTo(13, 0);
  context.stroke();
  context.fillStyle = shaftColor;
  context.beginPath();
  context.moveTo(19, 0);
  context.lineTo(9, -5);
  context.lineTo(10, 5);
  context.closePath();
  context.fill();
  context.beginPath();
  context.moveTo(-17, 0);
  context.lineTo(-23, -5);
  context.moveTo(-17, 0);
  context.lineTo(-23, 5);
  context.strokeStyle = featherColor;
  context.stroke();
  context.restore();
}

function playShotSound() {
  if (!state.soundEnabled || !window.AudioContext) return;
  audioContext ??= new window.AudioContext();
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = "triangle";
  oscillator.frequency.value = 350;
  gain.gain.setValueAtTime(.055, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + .12);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + .12);
}

function shootAt(x, y) {
  const canvas = document.getElementById("gameCanvas");
  if (!canvas || !round || round.shots.length >= 8) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ox = width * .23;
  const oy = height * .77;
  const power = Math.min(1.7, Math.hypot(ox - x, oy - y) / (height * .38));
  const target = targetPosition(width, height);
  const distanceFactor = round.distance / 45;
  const windOffset = round.wind * width * .006 * distanceFactor;
  const impactX = target.x + (ox - x) * 1.18 * distanceFactor + windOffset;
  const impactY = target.y + (oy - y) * .93 * distanceFactor + (1 - power) * height * .13 * distanceFactor;
  const offset = Math.hypot(impactX - target.x, impactY - target.y);
  const radius = Math.min(width, height) * .28 / distanceFactor;
  const points = offset < radius * .21 ? 10 : offset < radius * .41 ? 8 : offset < radius * .61 ? 6 : offset < radius * .8 ? 4 : offset < radius ? 2 : 0;
  const multiplier = selectedGame === "Ханский двор" ? 1.5 : 1;
  const earned = Math.round(points * multiplier);
  const angle = Math.atan2(impactY - oy, impactX - ox);
  round.shots.push({ x: Math.max(target.x - radius, Math.min(target.x + radius, impactX)), y: Math.max(target.y - radius, Math.min(target.y + radius, impactY)), angle, points: earned });
  round.score += earned;
  playShotSound();
  if (navigator.vibrate) navigator.vibrate(12);
  if (round.shots.length === 8) round.finished = true;
  render("game");
}

async function buyItem(id) {
  const item = shopItems.find(entry => entry.id === id);
  if (!item) return;
<<<<<<< HEAD
  if (item.reward) {
    showToast("Покупка монет скоро станет доступна.");
    return;
  }
  if (state.ownedItems.includes(item.id)) {
    if (!item.slotLabel) return;
    state[item.slotLabel] = item.id;
    saveState();
    showToast(`${item.name}: скин надет.`);
    render("shop");
    return;
  }
  if (state.coins < item.price) {
    showToast("Недостаточно монет. Побеждай в игре или забери ежедневную награду.");
    return;
=======
  if (item.reward) { showToast("Тыйын топтомдору азырынча жеткиликтүү эмес."); return; }

  if (item.themeIndex !== undefined) {
    const owned = Array.isArray(state.ownedThemes) && state.ownedThemes.includes(item.themeIndex);
    if (owned) { showToast(`${item.name} буга чейин ачылган.`); return; }
    if (item.achievement) { showToast(`${item.detail}`); return; }
    const token = localStorage.getItem("jaa-api-token") || "";
    if (token) {
      try {
        const response = await fetch("/api/themes/purchase", { method:"POST", headers:{"Content-Type":"application/json","Authorization":"Bearer "+token}, body:JSON.stringify({ themeId:item.themeIndex }) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Сатып алуу катасы");
        Object.assign(state, data.profile); saveState();
        try { localStorage.setItem("jaa-theme-state", JSON.stringify({ owned:state.ownedThemes, selectedTheme:data.profile.selectedTheme })); } catch {}
        showToast(`${item.name} ачылды!`); render("shop"); return;
      } catch (error) { showToast(error.message); return; }
    }
>>>>>>> feature/archery-3d
  }

  if (state.coins < item.price) { showToast("Тыйын жетишсиз. Оюнда жеңишке жет же күндөлүк белекти ал!"); return; }
  state.coins -= item.price;
<<<<<<< HEAD
  state.ownedItems.push(item.id);
  if (item.slotLabel) state[item.slotLabel] = item.id;
  saveState();
  showToast(item.slotLabel ? `${item.name}: скин открыт и надет.` : `${item.name}: покупка завершена.`);
  render("shop");
=======
  if (item.themeIndex !== undefined) {
    state.ownedThemes = Array.isArray(state.ownedThemes) ? [...new Set([...state.ownedThemes,item.themeIndex])] : [0,item.themeIndex];
    try { localStorage.setItem("jaa-theme-state", JSON.stringify({ owned:state.ownedThemes, selectedTheme:item.themeIndex })); } catch {}
  }
  saveState(); showToast(`${item.name} сатып алынды!`); render("shop");
>>>>>>> feature/archery-3d
}

app.addEventListener("pointerdown", event => {
  if (activeView !== "game" || !round || round.shots.length >= 8) return;
  const canvas = event.target.closest("#gameCanvas");
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  const ox = rect.width * .23;
  const oy = rect.height * .77;
  if (Math.hypot(x - ox, y - oy) > 61) return;
  round.dragging = true;
  round.pointer = { x, y };
  canvas.setPointerCapture(event.pointerId);
  event.preventDefault();
  drawGame();
});

app.addEventListener("pointermove", event => {
  if (activeView !== "game" || !round?.dragging) return;
  const canvas = event.target.closest("#gameCanvas");
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  round.pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  drawGame();
});

app.addEventListener("pointerup", event => {
  if (activeView !== "game" || !round?.dragging) return;
  const canvas = app.querySelector("#gameCanvas");
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  round.dragging = false;
  shootAt(event.clientX - rect.left, event.clientY - rect.top);
});

document.addEventListener("click", async event => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.view) {
    render(button.dataset.view);
    if (button.dataset.view === "friends" || button.dataset.view === "profile") refreshSocial().then(() => { if (activeView === button.dataset.view) { friendsSubTab = "list"; render(button.dataset.view); } });
    return;
  }
  if (button.dataset.go) {
    render(button.dataset.go);
    return;
  }
  const { action, value } = button.dataset;
  if (action === "game-mode") {
    gameMode = value;
    render("duel");
  } else if (action === "tournament-tab") {
    tournamentTab = value;
    render("tournaments");
  } else if (action === "ranking-tab") {
    rankingTab = value;
    render("ranking");
  } else if (action === "shop-tab") {
    shopTab = value;
    render("shop");
  } else if (action === "friends-tab") {
    friendsTab = value;
    render("friends");
    refreshSocial().then(() => { if (activeView === "friends") render("friends"); });
  } else if (action === "profile-tab") {
    profileTab = value;
    render("profile");
  } else if (action === "settings") {
    profileTab = "settings";
    render("profile");
  } else if (action === "toggle-pref") {
    state[value] = !state[value];
    saveState();
    render("profile");
  } else if (action === "gift") {
    if (!state.giftClaimed) {
      state.giftClaimed = true;
      state.coins += 5;
      saveState();
<<<<<<< HEAD
      showToast("Ежедневная награда получена: +5 монет.");
=======
      pushLocalNotification("gift", "Күндөлүк белек 🎁", "+50 тыйын алдың!", "shop");
      showToast("Күндөлүк белегиң: +50 тыйын! 🎁");
>>>>>>> feature/archery-3d
      render("home");
    }
  } else if (action === "buy") {
    buyItem(value);
  } else if (action === "tournament-detail") {
    render.detailId = value;
    render("tournament-detail");
  } else if (action === "join-tournament") {
    if (!state.tournamentEntries.includes(value)) {
      state.tournamentEntries.push(value);
      state.tournaments += 1;
      saveState();
<<<<<<< HEAD
      showToast("Ты зарегистрирован в турнире.");
=======
      pushLocalNotification("tournament", "Катталуу түзүлдү 🏆", `${tournaments.find(item => item.id === value)?.name || "Турнир"} — сен катышуучусуң!`, "tournaments");
      showToast("Турнирге ийгиликтүү катталдың! 🏆");
>>>>>>> feature/archery-3d
      render("tournament-detail");
    }
  } else if (action === "start-game") {
    window.location.href = `game.html?mode=${encodeURIComponent(value || "mountain")}`;
  } else if (action === "back-to-games" || action === "back") {
    round = null;
    render(action === "back" ? "tournaments" : "duel");
  } else if (action === "new-round") {
    newRound();
  } else if (action === "finish-round") {
    if (!round || !round.finished || round.finalized) return;
    round.finalized = true;
    const finalScore = round.score;
    state.games += 1;
<<<<<<< HEAD
    state.bestScore = Math.max(state.bestScore, round.score);
    if (round.score > 25) {
      const reward = Math.min(5, Math.max(1, Math.round(round.score / 20)));
=======
    state.bestScore = Math.max(state.bestScore, finalScore);
    if (finalScore > 25) {
      const reward = Math.max(12, Math.round(finalScore / 5));
>>>>>>> feature/archery-3d
      state.coins += reward;
      state.wins += 1;
      state.rating += 20 + Math.round(finalScore / 10);
      saveState();
      showToast(`Победа! +${reward} монет · рейтинг повышен.`);
    } else {
      state.rating = Math.max(0, state.rating - 5);
      saveState();
      showToast("Раунд завершён. Удачи в следующем!");
    }
    if (localStorage.getItem("jaa-api-token")) {
      apiCall("/api/results", {
        method: "POST",
        body: JSON.stringify({ score: finalScore, mode: selectedGame })
      }).catch(error => showToast(`Жыйынтык серверге сакталган жок: ${error.message}`));
    }
    round = null;
    render("duel");
  } else if (action === "invite") {
    try {
<<<<<<< HEAD
      if (navigator.share) await navigator.share({ title: "ЖАА ОЮНУ", text: "Сыграем вместе в игру о стрельбе из лука? Мой ID: 012546" });
      else if (navigator.clipboard) {
        await navigator.clipboard.writeText("ЖАА ОЮНУ — сыграем вместе в игру о стрельбе из лука! Мой ID: 012546");
        showToast("Приглашение скопировано.");
      } else showToast("Мой ID игрока: 012546");
=======
      if (navigator.share) await navigator.share({ title: "Asman Archery", text: "Достор менен жаа атуу оюнун ойнойлу! Менин оюнчу ID: 012546" });
      else if (navigator.clipboard) {
        await navigator.clipboard.writeText("Asman Archery — Достор менен жаа атуу оюнун ойнойлу! Менин ID: 012546");
        showToast("Чакыруу шилтемеси көчүрүлдү! 📋");
      } else showToast("Менин оюнчу ID: 012546");
>>>>>>> feature/archery-3d
    } catch (error) {
      if (error.name !== "AbortError") showToast("Не удалось отправить приглашение. Попробуй ещё раз.");
    }
  } else if (action === "open-chat") {
    activeChatPeer = Number(value);
    friendsTab = "chat";
    render("friends");
<<<<<<< HEAD
    showToast(`Открыт чат с игроком ${value}.`);
  } else if (action === "edit-profile") {
    showToast("Редактирование профиля скоро появится.");
  } else if (action === "logout") {
    showToast("Выход из аккаунта скоро появится.");
  } else if (action === "notifications") {
    if (!state.notificationsEnabled) {
      showToast("Уведомления отключены в настройках.");
    } else {
      state.seenNotifications = true;
      saveState();
      showToast("Новых уведомлений нет. Продолжай игру!");
    }
=======
    loadChat(activeChatPeer);
  } else if (action === "send-chat") {
    sendChatMessage();
  } else if (action === "back-to-friends") {
    activeChatPeer = null;
    friendsTab = "friends";
    render("friends");
  } else if (action === "edit-profile") {
    openProfileEditor();
  } else if (action === "friends-sub") {
    friendsSubTab = value;
    render("friends");
  } else if (action === "search-players") {
    const q = document.getElementById("playerQuery")?.value?.trim();
    if (!q) return;
    try {
      const data = await apiCall("/api/players/search?q=" + encodeURIComponent(q));
      searchResults = data.players || [];
      if (!searchResults.length) showToast("Табылган жок. ID же атты текшер.");
      render("friends");
    } catch (error) { showToast(error.message); }
  } else if (action === "add-friend") {
    try {
      const data = await apiCall("/api/friends", { method: "POST", body: JSON.stringify({ targetId: Number(value) }) });
      showToast(data.status === "accepted" ? "Достук кабыл алынды! ♡" : data.status === "pending" ? "Достук суранычы жөнөтүлдү! ♡" : "Досуң буга чейин эле.");
      await refreshSocial();
      render("friends");
    } catch (error) { showToast(error.message); }
  } else if (action === "remove-friend") {
    try {
      await apiCall("/api/friends", { method: "DELETE", body: JSON.stringify({ targetId: Number(value) }) });
      showToast("Достордон өчүрүлдү.");
      await refreshSocial();
      render("friends");
    } catch (error) { showToast(error.message); }
  } else if (action === "logout") {
    localStorage.removeItem("jaa-api-token");
    showToast("Аккаунттан чыктың. Кайра кире аласың.");
    location.reload();
  } else if (action === "notifications") {
    await refreshSocial();
    openNotifDrawer();
  } else if (action === "invite-friend-tournament") {
    // приглашение друга на турнир
    const accepted = friendsCache.filter(f => f.relation === "accepted");
    if (!accepted.length) { showToast("Алгач достукка кош!"); return; }
    const t = tournaments.find(item => item.id === (value || render.detailId)) || tournaments[0];
    const drawer = document.getElementById("notifDrawer");
    drawer?.remove();
    const picker = document.createElement("div");
    picker.id = "profileEditor";
    picker.innerHTML = `
      <div class="notif-backdrop" data-close-picker></div>
      <div class="notif-sheet"><div class="notif-head"><b>Кимди чакырам?</b><button class="small-button secondary" data-close-picker>Жабуу</button></div>
      <div class="notif-list">${accepted.map(f => `<div class="notif-item" data-invite-peer="${f.id}"><span class="notif-ico">${f.avatar ? `<img class="friend-avatar" src="${f.avatar}" alt="">` : "♙"}</span><span class="notif-body"><b>${f.nickname || f.username}</b></span></div>`).join("")}</div></div>`;
    document.querySelector(".phone").appendChild(picker);
    requestAnimationFrame(() => picker.classList.add("open"));
    picker.addEventListener("click", async event => {
      if (event.target.closest("[data-close-picker]")) { picker.classList.remove("open"); setTimeout(() => picker.remove(), 250); return; }
      const peer = event.target.closest("[data-invite-peer]");
      if (!peer) return;
      const fid = Number(peer.dataset.invitePeer);
      picker.classList.remove("open"); setTimeout(() => picker.remove(), 250);
      try {
        await apiCall("/api/chat", { method: "POST", body: JSON.stringify({ to: fid, kind: "invite", text: `${t.name} турнирине чакырам! 🏆 Байге: ${t.prize} тыйын`, payload: { tournament: t.id } }) });
        showToast("Чакыруу жөнөтүлдү! 📣");
        await refreshSocial();
      } catch (error) { showToast(error.message); }
    });
>>>>>>> feature/archery-3d
  }
});

// ---------- чат: загрузка и отправка ----------
let myServerId = null;
async function loadChat(peerId) {
  if (!peerId) return;
  try {
    const me = await apiCall("/api/me");
    myServerId = me.user.id;
    const data = await apiCall("/api/chat?with=" + peerId);
    chatMessagesCache = (data.messages || []).map(m => ({ ...m, mine: m.sender_id === myServerId }));
    render("friends");
  } catch (error) { showToast(error.message); }
}

async function sendChatMessage() {
  const input = document.getElementById("chatInput");
  const text = input?.value?.trim();
  if (!text || !activeChatPeer) return;
  input.value = "";
  try {
    await apiCall("/api/chat", { method: "POST", body: JSON.stringify({ to: activeChatPeer, text }) });
    chatMessagesCache.push({ sender_id: myServerId, text, created_at: new Date().toISOString(), mine: true });
    render("friends");
  } catch (error) { showToast(error.message); }
}

// Enter в чате и в поиске
app.addEventListener("keydown", event => {
  if (event.key !== "Enter") return;
  if (event.target.id === "chatInput") { event.preventDefault(); sendChatMessage(); }
  if (event.target.id === "playerQuery") { event.preventDefault(); document.querySelector("[data-action='search-players']")?.click(); }
});

// социальные данные: раз в 30 сек и при загрузке
refreshSocial();
setInterval(refreshSocial, 30000);

document.getElementById("brandButton").addEventListener("click", () => render("home"));
window.addEventListener("resize", () => { if (activeView === "game") drawGame(); });
saveState();
render(startView);
