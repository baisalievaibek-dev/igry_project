const app = document.getElementById("app");
const balanceEl = document.getElementById("coinBalance");
const toastEl = document.getElementById("toast");

const initialState = {
  coins: 374,
  rating: 12450,
  wins: 38,
  tournaments: 3,
  games: 52,
  bestScore: 720,
  giftClaimed: false,
  tournamentEntries: [],
  seenNotifications: false,
  soundEnabled: false,
  notificationsEnabled: true,
  ownedThemes: [0],
  selectedTheme: 0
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
let activeView = "home";
let tournamentTab = "active";
let rankingTab = "general";
let shopTab = "all";
let friendsTab = "friends";
let profileTab = "stats";
let gameMode = "online";
let selectedGame = "Жаа";
let round = null;
let audioContext = null;
let animationFrame = null;
let toastTimer;

const tournaments = [
  { id: "international", name: "Эл аралык турнир", subtitle: "Эң мыктылар таймашы", prize: "500 000", status: "Катталуу ачык", statusClass: "", date: "24–30 ноябрь", icon: "🏆", kind: "active" },
  { id: "friends-cup", name: "Достор турнири", subtitle: "Досторуң менен күч сынаш", prize: "100 000", status: "Жакында", statusClass: "soon", date: "1–5 декабрь", icon: "🏅", kind: "soon" },
  { id: "weekly", name: "Апталык турнир", subtitle: "Апта сайын жаңы жеңиш", prize: "50 000", status: "Катталуу ачык", statusClass: "", date: "27–30 ноябрь", icon: "🏆", kind: "active" },
  { id: "champions", name: "Чемпиондор кубогу", subtitle: "Жыйынтыктар жарыяланды", prize: "250 000", status: "Аяктады", statusClass: "ended", date: "17–22 ноябрь", icon: "🏆", kind: "results" }
];

const players = [
  ["1", "NurKamil", 17870], ["2", "ArzatkcG", 16420], ["3", "Beka_007", 15300],
  ["4", "JaaPlayer", 12450], ["5", "Islam1337", 11870], ["6", "Itenko", 10650],
  ["7", "Adya", 9650], ["8", "KG_Prd", 8122], ["9", "Nursultan", 6110], ["10", "Zhato", 4890]
];

const shopItems = [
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
];

const icons = { home: "⌂", duel: "🏹", tournaments: "♜", shop: "◇", ranking: "♛", friends: "♡", profile: "♙" };

function saveState() {
  try {
    localStorage.setItem("jaa-oyunu-state", JSON.stringify(state));
  } catch {
    showToast("Оюн маалыматтарын сактоо мүмкүн болгон жок.");
  }
  balanceEl.textContent = state.coins.toLocaleString("ky-KG");
  balanceEl.closest(".coin").setAttribute("aria-label", `Тыйындар: ${state.coins}`);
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
    <section class="hero" aria-label="Тоолуу кыргыз айылы">
      <div class="hero-sky"></div><div class="hero-stars"></div>
      <div class="hero-mountain back"></div><div class="hero-mountain"></div><div class="hero-ground"></div>
      <div class="hero-yurt" aria-hidden="true"></div><div class="hero-rider" aria-hidden="true">🏇</div>
      <div class="hero-copy"><div class="eyebrow">Кайрадан кош келдиң!</div><div class="avatar-main" aria-label="Оюнчунун аватары">♙</div><div class="hero-name">Жаңы оюнчу</div><div class="hero-level">♛ <span>Рейтинг</span><strong>${state.rating.toLocaleString("ky-KG")}</strong></div></div>
      <div class="hero-rank-title">ЖАА ОЮНУ<span>🏆 &nbsp;${state.wins} жеңиш</span></div>
    </section>
    <div class="home-menus">
      <button class="menu-card" data-go="duel"><span class="menu-icon">🏹</span><span class="menu-text"><b>Оюнду баштоо</b><small>Жааңды колуңа ал</small></span></button>
      <button class="menu-card" data-go="tournaments"><span class="menu-icon">🏆</span><span class="menu-text"><b>Турнирлер</b><small>Байгелер үчүн таймаш</small></span></button>
      <button class="menu-card" data-go="shop"><span class="menu-icon">◇</span><span class="menu-text"><b>Дүкөн</b><small>Жаңы буюмдарды ал</small></span></button>
      <button class="menu-card" data-go="ranking"><span class="menu-icon">♛</span><span class="menu-text"><b>Рейтинг</b><small>Мыкты оюнчулар</small></span></button>
      <button class="menu-card" data-go="friends"><span class="menu-icon">♡</span><span class="menu-text"><b>Достор</b><small>Досторуң менен ойно</small></span></button>
      <button class="menu-card" data-go="profile"><span class="menu-icon">♙</span><span class="menu-text"><b>Профиль</b><small>Жетишкендиктериң</small></span></button>
    </div>
    <section class="daily-gift"><span class="gift-art">🎁</span><span class="gift-copy"><b>Күндөлүк белек!</b><small>${state.giftClaimed ? "Бүгүнкү белегиңди алып койдуң" : "Кирип, 50 тыйын белекке ал"}</small></span><button class="small-button ${state.giftClaimed ? "secondary" : "gold-button"}" data-action="gift" ${state.giftClaimed ? "disabled" : ""}>${state.giftClaimed ? "Алынды ✓" : "Алуу"}</button></section>`;
}

function duelPage() {
  const modes = [
    { name: "Жаа", subtitle: "Классика · 8 жебе", art: "🏹", tag: "Тактык жана күч" },
    { name: "Хан Ордо", subtitle: "Дистанция · x1.5 упай", art: "🎯", tag: "Алыстан бутага ал" },
    { name: "Тулпар", subtitle: "Кыймылдаган бута", art: "🐎", tag: "Рефлексиңди сына" }
  ];
  return `${heading("Оюнду баштоо", "Күчүңдү сына")}
    ${tabs([["online", "Онлайн"], ["solo", "Жалгыз ойноо"]], gameMode, "game-mode", "mode-toggle")}
    <div class="section-heading"><h2>Оюн режимин танда</h2><span class="eyebrow">1–8 жебе</span></div>
    <div class="game-list">${modes.map(mode => `<article class="game-card"><div class="game-art">${mode.art}</div><div class="game-info"><h3>${mode.name}</h3><p>${mode.subtitle}</p><span class="mode-tag">${mode.tag}</span></div><button class="small-button" data-action="start-game" data-value="${mode.name}">Ойноо</button></article>`).join("")}</div>
    <div class="section-heading"><h2>Популярдуу оюндар</h2></div>
    <div class="popular-grid">
      <button class="popular-card" data-action="start-game" data-value="Хан Ордо"><span>♛</span><b>Атайын режим</b><small>Хан Ордо</small></button>
      <button class="popular-card" data-action="start-game" data-value="Жаа"><span>⚡</span><b>Тез оюн</b><small>Аз убакытта башта</small></button>
      <button class="popular-card" data-go="tournaments"><span>🏆</span><b>Чемпионат</b><small>Байге сени күтөт</small></button>
    </div>`;
}

function tournamentsPage() {
  const matches = tournaments.filter(t => tournamentTab === "active" ? t.kind === "active" : tournamentTab === "soon" ? t.kind === "soon" : t.kind === "results");
  return `${heading("Турнирлер", "Байге фонду")}
    ${tabs([["active", "Активдүү"], ["soon", "Жакында"], ["results", "Жыйынтыктар"]], tournamentTab, "tournament-tab")}
    <div class="tournament-list">${matches.length ? matches.map(t => `<article class="tournament-card"><div class="tournament-top"><span class="trophy-icon">${t.icon}</span><div class="tournament-meta"><h3>${t.name}</h3><p>${t.subtitle}</p></div><span class="status ${t.statusClass}">${t.status}</span></div><div class="tournament-bottom"><span class="tournament-date">◷ &nbsp;${t.date}</span><span class="prize">◉ ${t.prize}</span><button class="small-button" data-action="tournament-detail" data-value="${t.id}">${t.kind === "results" ? "Көрүү" : "Толук"}</button></div></article>`).join("") : `<div class="empty-state"><span>🏆</span>Жыйынтыктар жакында жарыяланат.</div>`}</div>`;
}

function tournamentDetailPage(id) {
  const tournament = tournaments.find(item => item.id === id) || tournaments[0];
  const joined = state.tournamentEntries.includes(tournament.id);
  return `${heading("Турнирге кошулуу", "🏆")}
    <section class="detail-banner"><span class="trophy-icon">${tournament.icon}</span><div><h2>${tournament.name}</h2><p>${tournament.date} · ${tournament.status}</p><p class="prize" style="margin-top:7px">◉ ${tournament.prize} тыйын</p></div></section>
    <section class="glass-card"><h3>Турнирдин эрежелери</h3><ul class="rule-list"><li><span class="rule-check">✓</span>1ге 1 форматында беттеш</li><li><span class="rule-check">✓</span>5 жеңишке чейин ойно</li><li><span class="rule-check">✓</span>Double Elimination — эки мүмкүнчүлүк</li><li><span class="rule-check">✓</span>Туруктуу интернет байланышы керек</li></ul></section>
    <section class="glass-card"><h3>Турнирдин тору</h3><div class="bracket-grid"><div class="bracket-stage"><b>Жарым финал</b><div class="bracket-match"><span>NurKamil</span><span>Beka_007</span></div><div class="bracket-match"><span>Сен</span><span>ArzatkcG</span></div></div><div class="bracket-stage"><b>Финал</b><div class="bracket-match"><span>Жеңүүчү 1</span><span>Жеңүүчү 2</span></div><small>Кайра мүмкүнчүлүк</small></div><div class="bracket-stage"><b>Чемпион</b><div class="bracket-champion">🏆<small>Аныктала элек</small></div></div></div><p class="bracket-note">Double Elimination: бир беттештен жеңилсең да, кайра таймашууга мүмкүнчүлүк бар.</p></section>
    <section class="glass-card"><h3>Байге фонду</h3><div class="prize-grid"><div class="prize-place"><span>🥇</span><b>${Math.round(Number(tournament.prize.replaceAll(" ", "")) * .6).toLocaleString("ky-KG")}</b><small>1-орун</small></div><div class="prize-place"><span>🥈</span><b>${Math.round(Number(tournament.prize.replaceAll(" ", "")) * .3).toLocaleString("ky-KG")}</b><small>2-орун</small></div><div class="prize-place"><span>🥉</span><b>${Math.round(Number(tournament.prize.replaceAll(" ", "")) * .1).toLocaleString("ky-KG")}</b><small>3-орун</small></div></div></section>
    <button class="button gold-button full" data-action="join-tournament" data-value="${tournament.id}" ${joined ? "disabled" : ""}>${joined ? "Катталдың ✓" : "Турнирге катталуу"}</button>
    <button class="button secondary full" style="margin-top:9px" data-action="back">← Турнирлерге кайтуу</button>`;
}

function rankingPage() {
  const sorted = players.map(([, name, score]) => ({ name, score: name === "JaaPlayer" ? state.rating : score }))
    .sort((a, b) => b.score - a.score)
    .map((player, index) => ({ ...player, place: index + 1 }));
  const filtered = rankingTab === "friends" ? sorted.filter(player => ["JaaPlayer", "Beka_007", "NurKamil"].includes(player.name)) : rankingTab === "regional" ? sorted.slice(0, 7) : sorted;
  const labels = { general: "Жалпы рейтинг", regional: "Аймактык рейтинг", friends: "Достордун рейтинги" };
  return `${heading("Рейтинг", labels[rankingTab])}
    ${tabs([["general", "Жалпы"], ["regional", "Аймактык"], ["friends", "Достор"]], rankingTab, "ranking-tab")}
    <div class="rank-list">${filtered.map(({ place, name, score }) => {
      const current = name === "JaaPlayer";
      const medal = Number(place) <= 3 ? ["🥇", "🥈", "🥉"][Number(place) - 1] : place;
      return `<div class="rank-row${current ? " current" : ""}"><span class="rank-pos${Number(place) <= 3 ? " medal" : ""}">${medal}</span><span class="rank-face">${current ? "♙" : ["🧑", "👩", "👨"][Number(place) % 3]}</span><span class="rank-name">${name}${current ? '<span class="you-tag">СЕН</span>' : ""}</span><span class="rank-score"><b>★</b>${score.toLocaleString("ky-KG")}</span></div>`;
    }).join("")}</div>`;
}

function shopPage() {
  const visible = shopTab === "all" ? shopItems : shopItems.filter(item => item.category === shopTab);
  return `${heading("Магазин", "Жаңа көрк кош")}
    ${tabs([["all", "Баары"], ["skins", "Скиндер"], ["packs", "Пакеттер"], ["currency", "Валюта"]], shopTab, "shop-tab")}
    <div class="shop-grid">${visible.map(item => {
      const owned = item.themeIndex !== undefined && Array.isArray(state.ownedThemes) && state.ownedThemes.includes(item.themeIndex);
      const label = item.themeIndex !== undefined ? (owned ? "Ачылган ✓" : item.achievement ? "Жетишкендик" : "Сатып алуу") : (item.reward ? "Алуу" : "Сатып алуу");
      const price = item.themeIndex !== undefined ? (item.achievement ? "Жетишкендик" : `◉ ${item.price}`) : (item.reward ? "Белек" : `◉ ${item.price}`);
      return `<article class="shop-grid-card"><div class="item-art">${item.icon}</div><h3>${item.name}</h3><p>${item.detail}</p><div class="shop-card-bottom"><span class="shop-price">${price}</span><button class="small-button ${owned ? "secondary" : ""}" data-action="buy" data-value="${item.id}" ${owned ? "disabled" : ""}>${label}</button></div></article>`;
    }).join("")}</div>
    <p class="page-kicker" style="margin:12px 2px">Тыйын топтомдорун сатып алуу жакында ачылат.</p>`;
}

function profilePage() {
  const winRate = state.games ? Math.round((state.wins / state.games) * 100) : 0;
  return `${heading("Профиль", "Оюнчу")}
    <section class="profile-card"><div class="profile-avatar">♙</div><div class="profile-head"><h2>JaaPlayer</h2><p>UID: 012546 · Бишкек</p><span class="profile-badge">♛ &nbsp;Жаа чебери</span></div><button class="chat-button" data-action="edit-profile" aria-label="Профилди өзгөртүү">✎</button></section>
    <div class="profile-stats"><div class="profile-stat"><b>${state.rating.toLocaleString("ky-KG")}</b><small>Рейтинг</small></div><div class="profile-stat"><b>${state.wins}</b><small>Жеңиштер</small></div><div class="profile-stat"><b>${state.tournaments}</b><small>Турнирлер</small></div></div>
    ${tabs([["stats", "Статистика"], ["settings", "Жөндөөлөр"]], profileTab, "profile-tab")}
    ${profileTab === "stats"
      ? `<section class="glass-card"><h3>Оюндагы көрсөткүчтөр</h3><div class="stat-list"><div class="stat-row"><span>◷ &nbsp;Оюн убактысы</span><b>${Math.floor(state.games * 4.5 / 60)} саат ${Math.round(state.games * 4.5 % 60)} мүн</b></div><div class="stat-row"><span>◎ &nbsp;Оюндардын саны</span><b>${state.games}</b></div><div class="stat-row"><span>♛ &nbsp;Жеңиш пайызы</span><b>${winRate}%</b></div><div class="stat-row"><span>🎯 &nbsp;Эң жакшы натыйжа</span><b>${state.bestScore} упай</b></div></div></section>`
      : `<section class="glass-card"><h3>Оюндун жөндөөлөрү</h3><div class="stat-list"><div class="stat-row"><span>🔊 &nbsp;Үн эффекттери</span><button class="small-button ${state.soundEnabled ? "" : "secondary"}" data-action="toggle-pref" data-value="soundEnabled">${state.soundEnabled ? "Күйүк" : "Өчүк"}</button></div><div class="stat-row"><span>♧ &nbsp;Билдирмелер</span><button class="small-button ${state.notificationsEnabled ? "" : "secondary"}" data-action="toggle-pref" data-value="notificationsEnabled">${state.notificationsEnabled ? "Күйүк" : "Өчүк"}</button></div><div class="stat-row"><span>🪪 &nbsp;Оюнчу ID</span><b>012546</b></div></div></section>`}
    <div class="profile-actions"><button class="button secondary" data-action="settings">⚙ Жөндөөлөр</button><button class="button secondary" data-action="logout">Чыгуу ↗</button></div>`;
}

function friendsPage() {
  const friends = [
    { name: "NurKamil", id: "012545", online: true }, { name: "ArzatkcG", id: "012548", online: true },
    { name: "Beka_007", id: "012547", online: false }, { name: "Aijan_KG", id: "012549", online: true },
    { name: "Itenko", id: "012532", online: false }
  ];
  let content;
  if (friendsTab === "friends") {
    content = `<div class="friend-list">${friends.map(friend => `<div class="friend-row"><span class="friend-avatar">${friend.name === "Aijan_KG" ? "👩" : "♙"}</span><span class="friend-meta"><b>${friend.name}</b><small>ID ${friend.id} · ${friend.online ? "Азыр онлайн" : "Офлайн"}</small></span><span class="friend-status${friend.online ? "" : " offline"}" aria-label="${friend.online ? "Онлайн" : "Офлайн"}"></span><button class="chat-button" data-action="open-chat" data-value="${friend.name}" aria-label="${friend.name} менен чат">▰</button></div>`).join("")}</div><section class="friend-invite"><h3>Досуңду оюнга чакыр!</h3><p>Досторуң менен бир команда болуп, турнирлерде жеңишке жет.</p><button class="button" data-action="invite">♡ &nbsp;Чакыруу</button></section>`;
  } else if (friendsTab === "invite") {
    content = `<section class="friend-invite" style="margin-top:0"><h3>Досуңду чакыр</h3><p>Чакыруу шилтемесин бөлүшүп, досуң менен жаа ойноп башта!</p><button class="button full" data-action="invite">♡ &nbsp;Чакыруу шилтемесин бөлүшүү</button></section><div class="section-heading"><h2>Досторуңдун коду</h2></div><div class="notice">Сенин оюнчу ID: <b>012546</b><br>Досуңду чакырыш үчүн ID номериңди жөнөт.</div>`;
  } else {
    content = `<section class="glass-card"><h3>Акыркы билдирүүлөр</h3><div class="chat-preview"><div class="chat-bubble">NurKamil<br>Бүгүн турнирге чогуу катышабызбы?<span class="chat-time">14:32</span></div><div class="chat-bubble mine">Ооба, даярмын! 🏹<span class="chat-time">14:34</span></div><div class="chat-bubble">Beka_007<br>Жаңы оюн режими аябай кызык экен<span class="chat-time">Кечээ</span></div></div></section><button class="button full" data-action="open-chat" data-value="NurKamil">♡ &nbsp;NurKamil менен сүйлөшүү</button>`;
  }
  return `${heading("Достор", "Бирге ойно")}
    ${tabs([["friends", "Достор"], ["invite", "Чакыруу"], ["chat", "Чат"]], friendsTab, "friends-tab")}
    ${content}`;
}

function render(view = activeView) {
  if (animationFrame !== null) cancelAnimationFrame(animationFrame);
  animationFrame = null;
  activeView = view;
  document.querySelectorAll(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.view === view || (view === "tournament-detail" && button.dataset.view === "tournaments") || (view === "game" && button.dataset.view === "home")));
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
  return `${heading(selectedGame, gameMode === "online" ? "Онлайн беттеш" : "Жеке оюн")}
    <section class="game-panel"><div class="game-hud"><strong>🏹 &nbsp;${arrowsLeft} жебе калды</strong><span>◉ ${score} упай</span></div><canvas class="game-canvas" id="gameCanvas" aria-label="Жааны тартып бутага атуу оюну"></canvas><p class="game-hint">${arrowsLeft ? "Жебени артка тартып бутага багытта да, кое бер!" : "Раунд аяктады — натыйжаңды көр."}</p>${!arrowsLeft ? `<p class="round-result">Раунддун жыйынтыгы: ${score} упай</p>` : ""}<div class="game-stats"><span>💨 Шамал: <b>${round.wind > 0 ? "+" : ""}${round.wind} м/с</b></span><span>⛰️ Аралык: <b>${round.distance} м</b></span></div></section>
    ${!arrowsLeft
      ? `<button class="button full gold-button" data-action="finish-round">${score > 25 ? `Жеңиш! +${Math.max(12, Math.round(score / 5))} тыйын алуу` : "Раундду бүтүрүү"}</button><button class="button secondary full" style="margin-top:9px" data-action="new-round">Кайра ойноо</button>`
      : `<button class="button secondary full" data-action="back-to-games">Оюндан чыгуу</button>`}`;
}

function newRound() {
  round = {
    shots: [],
    score: 0,
    wind: Math.floor(Math.random() * 9) - 4,
    distance: selectedGame === "Хан Ордо" ? 65 : 35 + Math.floor(Math.random() * 25),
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

  const rings = [
    { radius: radius, color: "#e8d6b7" }, { radius: radius * .8, color: "#796fe0" },
    { radius: radius * .61, color: "#e46779" }, { radius: radius * .41, color: "#e8d6b7" },
    { radius: radius * .21, color: "#f0bf59" }
  ];
  rings.forEach(ring => {
    context.beginPath();
    context.arc(cx, cy, ring.radius, 0, Math.PI * 2);
    context.fillStyle = ring.color;
    context.fill();
    context.strokeStyle = "rgba(255,255,255,.55)";
    context.lineWidth = 1;
    context.stroke();
  });
  context.strokeStyle = "rgba(244,242,255,.85)";
  context.lineWidth = 3;
  context.beginPath();
  context.arc(ox, oy, 25, -Math.PI * .74, Math.PI * .74);
  context.stroke();
  context.strokeStyle = "rgba(193,189,235,.8)";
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
  context.strokeStyle = color;
  context.lineWidth = 2.5;
  context.beginPath();
  context.moveTo(-20, 0);
  context.lineTo(13, 0);
  context.stroke();
  context.fillStyle = color;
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
  const multiplier = selectedGame === "Хан Ордо" ? 1.5 : 1;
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
  }

  if (state.coins < item.price) { showToast("Тыйын жетишсиз. Оюнда жеңишке жет же күндөлүк белекти ал!"); return; }
  state.coins -= item.price;
  if (item.themeIndex !== undefined) {
    state.ownedThemes = Array.isArray(state.ownedThemes) ? [...new Set([...state.ownedThemes,item.themeIndex])] : [0,item.themeIndex];
    try { localStorage.setItem("jaa-theme-state", JSON.stringify({ owned:state.ownedThemes, selectedTheme:item.themeIndex })); } catch {}
  }
  saveState(); showToast(`${item.name} сатып алынды!`); render("shop");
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
      state.coins += 50;
      saveState();
      showToast("Күндөлүк белегиң: +50 тыйын! 🎁");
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
      showToast("Турнирге ийгиликтүү катталдың! 🏆");
      render("tournament-detail");
    }
  } else if (action === "start-game") {
    selectedGame = value || "Жаа";
    newRound();
  } else if (action === "back-to-games" || action === "back") {
    round = null;
    render(action === "back" ? "tournaments" : "duel");
  } else if (action === "new-round") {
    newRound();
  } else if (action === "finish-round") {
    if (!round || !round.finished || round.finalized) return;
    round.finalized = true;
    state.games += 1;
    state.bestScore = Math.max(state.bestScore, round.score);
    if (round.score > 25) {
      const reward = Math.max(12, Math.round(round.score / 5));
      state.coins += reward;
      state.wins += 1;
      state.rating += 20 + Math.round(round.score / 10);
      saveState();
      showToast(`Жеңиш! +${reward} тыйын · рейтинг жогорулады`);
    } else {
      state.rating = Math.max(0, state.rating - 5);
      saveState();
      showToast("Раунд аяктады. Кийинкисинде ийгилик!");
    }
    round = null;
    render("duel");
  } else if (action === "invite") {
    try {
      if (navigator.share) await navigator.share({ title: "ЖАА ОЮНУ", text: "Достор менен жаа атуу оюнун ойнойлу! Менин оюнчу ID: 012546" });
      else if (navigator.clipboard) {
        await navigator.clipboard.writeText("ЖАА ОЮНУ — Достор менен жаа атуу оюнун ойнойлу! Менин ID: 012546");
        showToast("Чакыруу шилтемеси көчүрүлдү! 📋");
      } else showToast("Менин оюнчу ID: 012546");
    } catch (error) {
      if (error.name !== "AbortError") showToast("Чакыруу жөнөтүлгөн жок. Кайра аракет кыл.");
    }
  } else if (action === "open-chat") {
    friendsTab = "chat";
    render("friends");
    showToast(`${value} менен чат ачылды`);
  } else if (action === "edit-profile") {
    showToast("Профилди өзгөртүү жакында кошулат.");
  } else if (action === "logout") {
    showToast("Аккаунттан чыгуу азырынча жеткиликтүү эмес.");
  } else if (action === "notifications") {
    if (!state.notificationsEnabled) {
      showToast("Билдирмелер жөндөөлөрдөн өчүрүлгөн.");
    } else {
      state.seenNotifications = true;
      saveState();
      showToast("Жаңы билдирмелер жок. Оюнуңду уланта бер!");
    }
  }
});

document.getElementById("brandButton").addEventListener("click", () => render("home"));
window.addEventListener("resize", () => { if (activeView === "game") drawGame(); });
saveState();
render("home");
