const app = document.getElementById("app");
const balanceEl = document.getElementById("coinBalance");
const toastEl = document.getElementById("toast");
const startView = new URLSearchParams(location.search).get("view") === "duel" ? "duel" : "home";

const initialState = {
  coins: 374,
  rating: 1000,
  wins: 0,
  tournaments: 0,
  games: 0,
  bestScore: 0,
  playTimeMs: 0,
  statsVersion: 1,
  giftClaimed: false,
  ownedItems: [],
  targetSkin: "target-default",
  arrowSkin: "arrow-default",
  bowSkin: "bow-default",
  gunSkin: "gun-default",
  armorSkin: "armor-default",
  profileEmoji: "🏹",
  weaponLevel: 0,
  zombieArmor: false,
  duelArmor: false,
  tournamentEntries: [],
  seenNotifications: false,
  soundEnabled: false,
  notificationsEnabled: true
};

function loadState() {
  try {
    const stored = JSON.parse(localStorage.getItem("jaa-oyunu-state"));
    if (!stored || typeof stored !== "object") return { ...initialState };
    const loaded = { ...initialState, ...stored };
    if (!stored.statsVersion) {
      loaded.wins = Math.max(0, (Number(stored.wins) || 0) - 38);
      loaded.games = Math.max(0, (Number(stored.games) || 0) - 52);
      loaded.tournaments = Math.max(0, (Number(stored.tournaments) || 0) - 3);
      loaded.bestScore = Number(stored.bestScore) > 720 ? Number(stored.bestScore) : 0;
      loaded.playTimeMs = 0;
      loaded.statsVersion = 1;
      localStorage.setItem("jaa-oyunu-state", JSON.stringify(loaded));
    }
    return loaded;
  } catch {
    return { ...initialState };
  }
}

const state = loadState();
let activeView = startView;
let tournamentTab = "active";
let rankingTab = "general";
let liveRanking = null;
let liveRankingError = "";
let shopTab = "all";
let friendsTab = "friends";
let profileTab = "stats";
let gameMode = "online";
let selectedGame = "Классика";
let round = null;
let audioContext = null;
let animationFrame = null;
let toastTimer;

const tournaments = [
  { id: "international", name: "Международный турнир", subtitle: "Состязание лучших стрелков", prize: "500 000", status: "Регистрация открыта", statusClass: "", date: "24–30 ноября", icon: "trophy", kind: "active" },
  { id: "friends-cup", name: "Кубок друзей", subtitle: "Сразись с друзьями", prize: "100 000", status: "Скоро", statusClass: "soon", date: "1–5 декабря", icon: "medal", kind: "soon" },
  { id: "weekly", name: "Еженедельный турнир", subtitle: "Новые победы каждую неделю", prize: "50 000", status: "Регистрация открыта", statusClass: "", date: "27–30 ноября", icon: "trophy", kind: "active" },
  { id: "champions", name: "Кубок чемпионов", subtitle: "Итоги уже подведены", prize: "250 000", status: "Завершён", statusClass: "ended", date: "17–22 ноября", icon: "trophy", kind: "results" }
];

const shopItems = [
  { id: "target-gold", name: "Мишень «Золотой узор»", detail: "Орнамент кочевников и сияющие кольца", icon: "target", price: 240, category: "skins", slot: "target", slotLabel: "targetSkin" },
  { id: "arrow-tulpar", name: "Стрелы «Тулпар»", detail: "Золотое оперение с красным акцентом", icon: "arrow", price: 160, category: "skins", slot: "arrow", slotLabel: "arrowSkin" },
  { id: "bow-nomad", name: "Лук «Кочевник»", detail: "Резной 3D-лук с золотыми узорами", icon: "bow", price: 650, category: "skins", slot: "bow", slotLabel: "bowSkin" },
  { id: "bow-ice", name: "Лук «Ледник»", detail: "Холодная бирюза и светлая тетива из ледников Тянь-Шаня", icon: "bow", price: 520, category: "skins", slot: "bow", slotLabel: "bowSkin" },
  { id: "gun-copper", name: "Пистолет «Медь»", detail: "Тёплый металл, резная рукоять и латунные детали", icon: "target", price: 420, category: "weapons", slotLabel: "gunSkin", preview: "🟠" },
  { id: "gun-night", name: "Пистолет «Ночная сталь»", detail: "Графитовый корпус с бирюзовыми акцентами", icon: "target", price: 580, category: "weapons", slotLabel: "gunSkin", preview: "🌑" },
  { id: "armor-sky", name: "Доспех «Небесный»", detail: "Сине-бирюзовые наручи с серебряной окантовкой", icon: "shield", price: 480, category: "armor", slotLabel: "armorSkin", preview: "🛡️" },
  { id: "armor-gold", name: "Доспех «Золотой барс»", detail: "Золотой орнамент для наручей и наплечников", icon: "shield", price: 720, category: "armor", slotLabel: "armorSkin", preview: "✨" },
  { id: "sticker-yurt-flag", name: "Юрта с флагом", detail: "Праздничная юрта с кыргызским флагом", icon: "users", price: 180, category: "emojis", slotLabel: "profileEmoji", stickerImage: "assets/stickers/yurt-flag.png" },
  { id: "sticker-tulpar-gold", name: "Золотой тулпар", detail: "Нарядный конь — символ скорости и силы", icon: "users", price: 260, category: "emojis", slotLabel: "profileEmoji", stickerImage: "assets/stickers/tulpar.png" },
  { id: "sticker-gem-chest", name: "Сундук самоцветов", detail: "Сверкающая добыча меткого стрелка", icon: "users", price: 320, category: "emojis", slotLabel: "profileEmoji", stickerImage: "assets/stickers/gem-chest.png" },
  { id: "sticker-kalpak-cool", name: "Крутой ак калпак", detail: "Очки, калпак и уверенность чемпиона", icon: "users", price: 220, category: "emojis", slotLabel: "profileEmoji", stickerImage: "assets/stickers/kalpak-cool.png" },
  { id: "sticker-horse-heart", name: "Тулпар с сердцем", detail: "Добрый конь для дружеского профиля", icon: "users", price: 200, category: "emojis", slotLabel: "profileEmoji", stickerImage: "assets/stickers/horse-heart.png" },
  { id: "sticker-crown", name: "Корона хана", detail: "Золотая корона для победителя арены", icon: "users", price: 360, category: "emojis", slotLabel: "profileEmoji", stickerImage: "assets/stickers/crown.png" },
  { id: "sticker-gift", name: "Подарок из аула", detail: "Красный праздничный подарок с золотой лентой", icon: "users", price: 190, category: "emojis", slotLabel: "profileEmoji", stickerImage: "assets/stickers/gift.png" },
  { id: "sticker-lightning", name: "Молния", detail: "Знак быстрой реакции и точного выстрела", icon: "users", price: 240, category: "emojis", slotLabel: "profileEmoji", stickerImage: "assets/stickers/lightning.png" },
  { id: "sticker-star", name: "Звезда Тянь-Шаня", detail: "Золотая звезда мастера стрельбы", icon: "users", price: 280, category: "emojis", slotLabel: "profileEmoji", stickerImage: "assets/stickers/star.png" },
  { id: "sticker-kalpak-dark", name: "Тёмные очки", detail: "Спокойствие и стиль перед решающим выстрелом", icon: "users", price: 220, category: "emojis", slotLabel: "profileEmoji", stickerImage: "assets/stickers/kalpak-dark.png" },
  { id: "sticker-yurt-smile", name: "Улыбка юрты", detail: "Добрая юрта поднимет настроение на арене", icon: "users", price: 180, category: "emojis", slotLabel: "profileEmoji", stickerImage: "assets/stickers/yurt-smile.png" },
  { id: "sticker-horse-laugh", name: "Весёлый тулпар", detail: "Задорный конь празднует каждое попадание", icon: "users", price: 250, category: "emojis", slotLabel: "profileEmoji", stickerImage: "assets/stickers/horse-laugh.png" },
  { id: "sticker-scroll", name: "Свиток славы", detail: "Летопись твоих побед и метких выстрелов", icon: "users", price: 300, category: "emojis", slotLabel: "profileEmoji", stickerImage: "assets/stickers/scroll.png" },
  { id: "sticker-trophy", name: "Кубок чемпиона", detail: "Золотая награда для настоящего мастера", icon: "users", price: 420, category: "emojis", slotLabel: "profileEmoji", stickerImage: "assets/stickers/trophy.png" },
  { id: "pistol-upgrade-1", name: "Усиленный пистолет", detail: "Детализированный пистолет · урон ×2", icon: "target", price: 850, category: "weapons", upgrade: "weaponLevel", level: 1 },
  { id: "pistol-upgrade-2", name: "Пистолет «Буря»", detail: "Тяжёлый ствол и урон ×3", icon: "target", price: 1700, category: "weapons", upgrade: "weaponLevel", level: 2 },
  { id: "zombie-armor", name: "Броня охотника", detail: "В режиме зомби даёт второй шанс при атаке вплотную", icon: "shield", price: 900, category: "armor", upgrade: "zombieArmor" },
  { id: "duel-armor", name: "Доспех дуэлянта", detail: "Добавляет 2 здоровья в каждом раунде дуэли", icon: "shield", price: 1000, category: "armor", upgrade: "duelArmor" },
  { id: "starter", name: "Набор стрелка", detail: "Лук, стрелы и подарок новичку", icon: "gift", price: 180, category: "packs" },
  { id: "coins-500", name: "500 монет", detail: "Монеты для игровых покупок", icon: "coin", price: 0, category: "currency", reward: 500 },
  { id: "coins-1200", name: "1 200 монет", detail: "Выгодный запас монет", icon: "coin", price: 0, category: "currency", reward: 1200 }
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
  skull: '<path d="M12 3a8 8 0 0 0-5 14.2V21h10v-3.8A8 8 0 0 0 12 3Z" /><circle cx="9" cy="11" r="1.2" /><circle cx="15" cy="11" r="1.2" /><path d="M10 16h4m-2 0v5" />',
  target: '<circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5.5" /><circle cx="12" cy="12" r="2" />',
  trophy: '<path d="M8 21h8m-4-4v4M7 4h10v5a5 5 0 0 1-10 0V4Zm0 2H4v2a4 4 0 0 0 4 4m9-6h3v2a4 4 0 0 1-4 4" />',
  user: '<circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" />',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m6-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm6-7a4 4 0 0 1 0 8m2 3a4 4 0 0 1 3 4v2" />',
  wind: '<path d="M3 8h13a3 3 0 1 0-3-3M2 12h17a3 3 0 1 1-3 3M4 16h7a3 3 0 1 1-3 3" />'
};

function icon(name, className = "") {
  return `<svg class="icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] || iconPaths.target}</svg>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function saveState() {
  try {
    const previous = JSON.parse(localStorage.getItem("jaa-oyunu-state") || "{}");
    state.playTimeMs = Math.max(Number(state.playTimeMs) || 0, Number(previous.playTimeMs) || 0);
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

function profileAvatarMarkup(className) {
  const equipped = shopItems.find(item => item.slotLabel === "profileEmoji" && item.id === state.profileEmoji);
  const legacyPreview = !equipped && typeof state.profileEmoji === "string" && state.profileEmoji !== "🏹" && !state.profileEmoji.startsWith("sticker-") && !state.profileEmoji.startsWith("emoji-")
    ? state.profileEmoji : "";
  const sticker = equipped?.preview || legacyPreview;
  const badge = equipped?.stickerImage
    ? `<span class="avatar-sticker image-sticker"><img class="avatar-sticker-image" src="${equipped.stickerImage}" alt="${escapeHtml(equipped.name)}"></span>`
    : sticker ? `<span class="avatar-sticker" aria-label="Стикер аватара">${escapeHtml(sticker)}</span>` : "";
  return `<span class="${className}"><span class="avatar-base">${icon("bow")}</span>${badge}</span>`;
}

function tabs(items, active, action, className = "") {
  return `<div class="tabs ${className}" role="tablist">${items.map(([id, label]) => `<button class="tab${id === active ? " active" : ""}" role="tab" aria-selected="${id === active}" data-action="${action}" data-value="${id}">${label}</button>`).join("")}</div>`;
}

function homePage() {
  return `
    <button class="home-profile-card" data-go="profile">
      ${profileAvatarMarkup("home-avatar")}
      <span class="home-player-copy"><b>${escapeHtml(window.currentPlayerName || "Новый игрок")}</b><small>${icon("trophy")} Рейтинг: <strong>${state.rating.toLocaleString("ru-RU")}</strong></small></span>
      <span class="home-player-crown">${icon("shield")}</span>
    </button>
    <section class="hero" aria-label="ASMAN ARCHERY — стрельба из лука в горах Тянь-Шаня">
      <div class="hero-light"></div>
      <div class="hero-copy hero-copy-centered">
        <div class="eyebrow"><span class="eyebrow-mark"></span> ЛЕГЕНДА ТЯНЬ-ШАНЯ</div>
        <div class="hero-game-emblem">${icon("bow")}</div>
        <h1 class="hero-title">ASMAN <span>ARCHERY</span></h1>
        <p class="hero-description">Искусство меткого выстрела.<br>Твоя легенда начинается здесь.</p>
        <button class="hero-cta" data-go="duel">Начать игру <span aria-hidden="true">→</span></button>
      </div>
      <div class="hero-ornament" aria-hidden="true">${icon("mountain")}</div>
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
    { id: "mountain", name: "Горное стрельбище", subtitle: "10–90 метров · физика полёта стрелы", art: "mountain", tag: "Детализированная 3D-сцена, ветер и реалистичная баллистика", bestKey: "zhaachy_mountain_best", style: "3D" },
    { id: "duel", name: "Дуэль с ботом", subtitle: "Тактика · меткость · бонусы", art: "users", tag: "Учитывай ветер, находи уязвимые места и побеждай", bestKey: "zhaachy_duel_best", style: "ПРО · 2D" },
    { id: "tulpar", name: "Тулпар", subtitle: "35 метров · 8 стрел", art: "horse", tag: "Проверь реакцию на резких виражах", bestKey: "zhaachy_tulpar_best", style: "2D" },
    { id: "range", name: "Рубеж на время", subtitle: "30 секунд · 30 стрел", art: "target", tag: "Набери максимум за один короткий забег", bestKey: "zhaachy_range_best", style: "2D" },
    { id: "zombie", name: "Натиск зомби", subtitle: "Бесконечные волны · выживание", art: "skull", tag: "Целься в слабые места и собирай бонусы", bestKey: "zhaachy_zombie_best", style: "АРКАДА · 2D" },
    { id: "birds", name: "Лётный рубеж", subtitle: "Охота на птиц · аркадный режим", art: "target", tag: "Попадай по птицам в горах Тянь-Шаня", bestKey: "zhaachy_birds_best", style: "АРКАДА · 2D" }
  ];
  return `${heading("Испытания", "6 РЕЖИМОВ")}
    <section class="challenge-intro"><span class="challenge-icon">${icon("mountain")}</span><div><b>Шесть испытаний в горах Тянь-Шаня</b><p>Выбирай 3D-стрельбище с физикой стрелы или динамичные аркадные режимы с птицами, соперниками и волнами зомби.</p></div></section>
    <div class="section-heading"><h2>Испытания для тебя</h2><span class="eyebrow">${modes.length} РЕЖИМОВ</span></div>
    <div class="game-list">${modes.map((mode, index) => { let best = 0; try { best = Number(localStorage.getItem(mode.bestKey)) || 0; } catch {} return `<article class="game-card challenge-card challenge-${mode.id}"><div class="game-art">${icon(mode.art)}</div><span class="challenge-index">${mode.style} · ${String(index + 1).padStart(2, "0")}</span><div class="game-info"><h3>${mode.name}</h3><p>${mode.subtitle}</p><span class="mode-tag">${mode.tag}</span><span class="mode-record">${best ? `Твой рекорд · ${best.toLocaleString("ru-RU")}` : "Первый рекорд ещё впереди"}</span></div><button class="small-button gold-button" data-action="start-game" data-value="${mode.id}">Играть в ${mode.id === "mountain" ? "3D" : "2D"}</button></article>`; }).join("")}</div>
    <p class="challenge-note">${icon("shield")} Личный рекорд сохраняется отдельно для каждого режима. Управление работает мышью, клавиатурой и касанием.</p>`;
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
  return `${heading("Турнир", "ПОДРОБНОСТИ")}
    <section class="detail-banner"><span class="trophy-icon">${icon(tournament.icon)}</span><div><h2>${tournament.name}</h2><p>${tournament.date} · ${tournament.status}</p><p class="prize" style="margin-top:7px">${icon("coin")} ${tournament.prize} монет</p></div></section>
    <section class="glass-card"><h3>Правила турнира</h3><ul class="rule-list"><li><span class="rule-check">✓</span>Формат дуэли один на один</li><li><span class="rule-check">✓</span>Игра до пяти побед</li><li><span class="rule-check">✓</span>Двойное выбывание: два шанса</li><li><span class="rule-check">✓</span>Нужно стабильное подключение к интернету</li></ul></section>
    <section class="glass-card"><h3>Сетка турнира</h3><div class="bracket-grid"><div class="bracket-stage"><b>Полуфинал</b><div class="bracket-match"><span>NurKamil</span><span>Beka_007</span></div><div class="bracket-match"><span>Ты</span><span>ArzatkcG</span></div></div><div class="bracket-stage"><b>Финал</b><div class="bracket-match"><span>Победитель 1</span><span>Победитель 2</span></div><small>Второй шанс</small></div><div class="bracket-stage"><b>Чемпион</b><div class="bracket-champion">${icon("trophy")}<small>Ещё не определён</small></div></div></div><p class="bracket-note">При двойном выбывании одно поражение не исключает тебя из турнира.</p></section>
    <section class="glass-card"><h3>Призовой фонд</h3><div class="prize-grid"><div class="prize-place"><span>1</span><b>${Math.round(Number(tournament.prize.replaceAll(" ", "")) * .6).toLocaleString("ru-RU")}</b><small>1-е место</small></div><div class="prize-place"><span>2</span><b>${Math.round(Number(tournament.prize.replaceAll(" ", "")) * .3).toLocaleString("ru-RU")}</b><small>2-е место</small></div><div class="prize-place"><span>3</span><b>${Math.round(Number(tournament.prize.replaceAll(" ", "")) * .1).toLocaleString("ru-RU")}</b><small>3-е место</small></div></div></section>
    <button class="button gold-button full" data-action="join-tournament" data-value="${tournament.id}" ${joined ? "disabled" : ""}>${joined ? "Ты участвуешь ✓" : "Зарегистрироваться"}</button>
    <button class="button secondary full" style="margin-top:9px" data-action="back">← К турнирам</button>`;
}

function rankingPage() {
  const sorted = liveRanking?.map(player => ({ name: player.username, score: Number(player.rating) || 0 }))
    .sort((a, b) => b.score - a.score)
    .map((player, index) => ({ ...player, place: index + 1 })) || [];
  const filtered = rankingTab === "friends" ? sorted.filter(player => player.name === (window.currentPlayerName || "")) : rankingTab === "regional" ? sorted.slice(0, 7) : sorted;
  const labels = { general: "Рейтинг игроков", regional: "Топ игроков", friends: "Моя позиция" };
  return `${heading("Рейтинг", labels[rankingTab])}
    ${tabs([["general", "Общий"], ["regional", "Топ 7"], ["friends", "Моё место"]], rankingTab, "ranking-tab")}
    <button class="small-button secondary" data-action="refresh-ranking">Обновить рейтинг</button>
    ${liveRanking === null
      ? `<div class="empty-state">${liveRankingError || "Загружаем рейтинг игроков…"}</div>`
      : filtered.length
        ? `<div class="rank-list">${filtered.map(({ place, name, score }) => {
          const current = name === (window.currentPlayerName || "");
          const safeName = escapeHtml(name);
          return `<div class="rank-row${current ? " current" : ""}"><span class="rank-pos${Number(place) <= 3 ? " medal" : ""}">${place}</span><span class="rank-face">${icon("user")}</span><span class="rank-name">${safeName}${current ? '<span class="you-tag">ТЫ</span>' : ""}</span><span class="rank-score"><b>★</b>${score.toLocaleString("ru-RU")}</span></div>`;
        }).join("")}</div>`
        : `<div class="empty-state">${rankingTab === "friends" ? "Пока нет игроков в списке друзей." : "Рейтинг пока пуст."}</div>`}`;
}

function shopPage() {
  const visible = shopTab === "all" ? shopItems : shopItems.filter(item => item.category === shopTab);
  return `${heading("Мастерская", "АРТЕФАКТЫ КОЧЕВНИКОВ")}
    <section class="shop-banner"><div><span class="eyebrow">СОБЕРИ СВОЙ ОБРАЗ</span><h2>Снаряжение<br>с характером</h2><p>Открывай узоры и настраивай снаряжение для стрельбы.</p></div>${icon("bow")}</section>
    ${tabs([["all", "Всё"], ["skins", "Скины"], ["weapons", "Оружие"], ["armor", "Броня"], ["emojis", "Стикеры"], ["packs", "Наборы"], ["currency", "Монеты"]], shopTab, "shop-tab", "shop-tabs")}
    <div class="shop-grid">${visible.map(item => {
      const owned = state.ownedItems.includes(item.id);
      const equipped = item.slotLabel && state[item.slotLabel] === item.id;
      const actionLabel = item.reward ? "Скоро" : equipped ? "Надето" : item.slotLabel && owned ? "Надеть" : owned ? "Куплено" : "Купить";
      const preview = item.stickerImage
        ? `<img class="shop-sticker-image" src="${item.stickerImage}" alt="${escapeHtml(item.name)}">`
        : item.preview ? `<span class="item-preview${item.slotLabel === "profileEmoji" ? " sticker-item-preview" : ""}">${escapeHtml(item.preview)}</span>` : icon(item.icon);
      return `<article class="shop-grid-card"><div class="item-art item-art-${item.icon}">${preview}</div><h3>${item.name}</h3><p>${item.detail}</p><div class="shop-card-bottom"><span class="shop-price">${item.reward ? "Скоро" : owned ? "Открыто" : `${icon("coin")} ${item.price}`}</span><button class="small-button${equipped || owned && !item.slotLabel ? " secondary" : ""}" data-action="buy" data-value="${item.id}" ${equipped || owned && !item.slotLabel || item.reward ? "disabled" : ""}>${actionLabel}</button></div></article>`;
    }).join("")}</div>
    <p class="page-kicker shop-note">Наборы монет скоро появятся в магазине.</p>`;
}

function profilePage() {
  const winRate = state.games ? Math.round((state.wins / state.games) * 100) : 0;
  const playSeconds = Math.floor((Number(state.playTimeMs) || 0) / 1000);
  const playTime = `${String(Math.floor(playSeconds / 3600)).padStart(2, "0")}:${String(Math.floor(playSeconds / 60) % 60).padStart(2, "0")}:${String(playSeconds % 60).padStart(2, "0")}`;
  const playerId = Number(window.currentPlayerId) > 0 ? `ID ${window.currentPlayerId}` : "Локальный профиль";
  return `${heading("Профиль", "ПУТЬ СТРЕЛКА")}
    <section class="profile-card">${profileAvatarMarkup("profile-avatar")}<div class="profile-head"><h2>${escapeHtml(window.currentPlayerName || "Игрок")}</h2><p>${playerId}</p><span class="profile-badge">${icon("shield")} Стрелок степи</span></div><button class="chat-button" data-action="edit-profile" aria-label="Изменить профиль">${icon("edit")}</button></section>
    <div class="profile-stats"><div class="profile-stat"><b>${state.rating.toLocaleString("ru-RU")}</b><small>Рейтинг</small></div><div class="profile-stat"><b>${state.wins}</b><small>Победы</small></div><div class="profile-stat"><b>${state.tournamentEntries.length}</b><small>Записи в турнир</small></div></div>
    ${tabs([["stats", "Статистика"], ["settings", "Настройки"]], profileTab, "profile-tab")}
    ${profileTab === "stats"
      ? `<section class="glass-card"><h3>Твоя статистика</h3><div class="stat-list"><div class="stat-row"><span>${icon("clock")} Время в игре</span><b>${playTime}</b></div><div class="stat-row"><span>${icon("chart")} Завершено игр</span><b>${state.games}</b></div><div class="stat-row"><span>${icon("trophy")} Доля побед</span><b>${winRate}%</b></div><div class="stat-row"><span>${icon("target")} Лучший результат</span><b>${state.bestScore} очков</b></div></div></section>`
      : `<section class="glass-card"><h3>Настройки игры</h3><div class="stat-list"><div class="stat-row"><span>Звуковые эффекты</span><button class="small-button ${state.soundEnabled ? "" : "secondary"}" data-action="toggle-pref" data-value="soundEnabled">${state.soundEnabled ? "Включены" : "Выключены"}</button></div><div class="stat-row"><span>Уведомления</span><button class="small-button ${state.notificationsEnabled ? "" : "secondary"}" data-action="toggle-pref" data-value="notificationsEnabled">${state.notificationsEnabled ? "Включены" : "Выключены"}</button></div><div class="stat-row"><span>ID игрока</span><b>012546</b></div></div></section>`}
    <div class="profile-actions"><button class="button secondary" data-action="settings">${icon("settings")} Настройки</button><button class="button secondary" data-action="logout">Выйти ↗</button></div>`;
}

function friendsPage() {
  const friends = [
    { name: "NurKamil", id: "012545", online: true }, { name: "ArzatkcG", id: "012548", online: true },
    { name: "Beka_007", id: "012547", online: false }, { name: "Aijan_KG", id: "012549", online: true },
    { name: "Itenko", id: "012532", online: false }
  ];
  let content;
  if (friendsTab === "friends") {
    content = `<div class="friend-list">${friends.map(friend => `<div class="friend-row"><span class="friend-avatar">${icon("user")}</span><span class="friend-meta"><b>${friend.name}</b><small>ID ${friend.id} · ${friend.online ? "В сети" : "Не в сети"}</small></span><span class="friend-status${friend.online ? "" : " offline"}" aria-label="${friend.online ? "В сети" : "Не в сети"}"></span><button class="chat-button" data-action="open-chat" data-value="${friend.name}" aria-label="Открыть чат с игроком ${friend.name}">${icon("users")}</button></div>`).join("")}</div><section class="friend-invite"><h3>Зови друзей в игру</h3><p>Соберите команду и испытайте себя в турнирах.</p><button class="button" data-action="invite">${icon("users")} Пригласить</button></section>`;
  } else if (friendsTab === "invite") {
    content = `<section class="friend-invite" style="margin-top:0"><h3>Пригласи друга</h3><p>Поделись приглашением и выходите на стрельбище вместе.</p><button class="button full" data-action="invite">${icon("users")} Поделиться приглашением</button></section><div class="section-heading"><h2>Твой код игрока</h2></div><div class="notice">Твой ID: <b>012546</b><br>Отправь его другу, чтобы он нашёл тебя в игре.</div>`;
  } else {
    content = `<section class="glass-card"><h3>Последние сообщения</h3><div class="chat-preview"><div class="chat-bubble">NurKamil<br>Сыграем вместе в турнире сегодня?<span class="chat-time">14:32</span></div><div class="chat-bubble mine">Да, я готов.<span class="chat-time">14:34</span></div><div class="chat-bubble">Beka_007<br>Новый игровой режим очень интересный.<span class="chat-time">Вчера</span></div></div></section><button class="button full" data-action="open-chat" data-value="NurKamil">${icon("users")} Написать NurKamil</button>`;
  }
  return `${heading("Друзья", "ИГРАЙТЕ ВМЕСТЕ")}
    ${tabs([["friends", "Друзья"], ["invite", "Пригласить"], ["chat", "Сообщения"]], friendsTab, "friends-tab")}
    ${content}`;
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
  if (view === "ranking") window.dispatchEvent(new CustomEvent("ranking-request"));
  if (view === "game") {
    drawGame();
    if (selectedGame === "Тулпар" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      animationFrame = requestAnimationFrame(animateGame);
    }
  }
}

window.setLiveRanking = (ranking, error = "") => {
  liveRanking = ranking;
  liveRankingError = error;
  if (activeView === "ranking") render("ranking");
};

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
  window.profileTracker?.start();
  render("game");
}

function finalizeRound() {
  if (!round || !round.finished || round.finalized) return false;
  round.finalized = true;
  state.games += 1;
  state.bestScore = Math.max(state.bestScore, round.score);
  const won = round.score > 25;
  if (won) {
    const reward = Math.min(5, Math.max(1, Math.round(round.score / 20)));
    state.coins += reward;
    state.wins += 1;
    state.rating += 20 + Math.round(round.score / 10);
    showToast(`Победа! +${reward} монет · рейтинг повышен.`);
  } else {
    state.rating = Math.max(0, state.rating - 5);
    showToast("Раунд завершён. Удачи в следующем!");
  }
  window.profileTracker?.pause();
  saveState();
  return true;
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

function buyItem(id) {
  const item = shopItems.find(entry => entry.id === id);
  if (!item) return;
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
  if (item.upgrade && (item.upgrade === "weaponLevel" ? state.weaponLevel >= item.level : state[item.upgrade])) {
    showToast("Это улучшение уже установлено.");
    return;
  }
  if (state.coins < item.price) {
    showToast("Недостаточно монет. Побеждай в игре или забери ежедневную награду.");
    return;
  }
  state.coins -= item.price;
  state.ownedItems.push(item.id);
  if (item.slotLabel) state[item.slotLabel] = item.id;
  if (item.upgrade) {
    if (item.upgrade === "weaponLevel") state.weaponLevel = item.level;
    else state[item.upgrade] = true;
  }
  saveState();
  showToast(item.slotLabel ? `${item.name}: скин открыт и надет.` : `${item.name}: покупка завершена.`);
  render("shop");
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
  } else if (action === "start-2d") {
    window.location.href = value === "mountain" ? `assets/${encodeURIComponent("Asman Archery 2.html")}` : value === "duel" ? `assets/${encodeURIComponent("Дуэль лучников Pro.html")}` : ["birds", "zombie"].includes(value) ? `assets/claude.html?mode=${value}` : `birds.html?mode=${encodeURIComponent(value)}`;
  } else if (action === "tournament-tab") {
    tournamentTab = value;
    render("tournaments");
  } else if (action === "ranking-tab") {
    rankingTab = value;
    render("ranking");
  } else if (action === "refresh-ranking") {
    window.dispatchEvent(new CustomEvent("ranking-request", { detail: { refresh: true } }));
  } else if (action === "shop-tab") {
    shopTab = value;
    render("shop");
  } else if (action === "friends-tab") {
    friendsTab = value;
    render("friends");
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
      showToast("Ежедневная награда получена: +5 монет.");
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
      showToast("Ты зарегистрирован в турнире.");
      render("tournament-detail");
    }
  } else if (action === "start-game") {
    window.location.href = value === "mountain" ? `assets/${encodeURIComponent("Asman Archery 2.html")}` : value === "duel" ? `assets/${encodeURIComponent("Дуэль лучников Pro.html")}` : ["birds", "zombie"].includes(value) ? `assets/claude.html?mode=${value}` : `birds.html?mode=${encodeURIComponent(value || "mountain")}`;
  } else if (action === "back-to-games" || action === "back") {
    window.profileTracker?.pause();
    round = null;
    render(action === "back" ? "tournaments" : "duel");
  } else if (action === "new-round") {
    if (round?.finished) finalizeRound();
    newRound();
  } else if (action === "finish-round") {
    if (!finalizeRound()) return;
    round = null;
    render("duel");
  } else if (action === "invite") {
    try {
      if (navigator.share) await navigator.share({ title: "ASMAN ARCHERY", text: "Сыграем вместе в ASMAN ARCHERY? Мой ID: 012546" });
      else if (navigator.clipboard) {
        await navigator.clipboard.writeText("ASMAN ARCHERY — сыграем вместе в игру о стрельбе из лука! Мой ID: 012546");
        showToast("Приглашение скопировано.");
      } else showToast("Мой ID игрока: 012546");
    } catch (error) {
      if (error.name !== "AbortError") showToast("Не удалось отправить приглашение. Попробуй ещё раз.");
    }
  } else if (action === "open-chat") {
    friendsTab = "chat";
    render("friends");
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
  }
});

document.getElementById("brandButton").addEventListener("click", () => render("home"));
window.addEventListener("resize", () => { if (activeView === "game") drawGame(); });
saveState();
render(startView);
