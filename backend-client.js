let backendToken = localStorage.getItem("jaa-api-token") || "";
let authMode = "login";

async function backendApi(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}), ...(backendToken ? { Authorization: `Bearer ${backendToken}` } : {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Сервер катасы");
  return data;
}

function showBackendAuth() {
  document.getElementById("authOverlay")?.removeAttribute("hidden");
}

function hideBackendAuth() {
  document.getElementById("authOverlay")?.setAttribute("hidden", "");
}

const originalSaveState = saveState;
saveState = function () {
  originalSaveState();
  if (backendToken) {
    backendApi("/api/profile", { method: "PUT", body: JSON.stringify(state) }).catch(() => {});
  }
};

async function syncBackendProfile() {
  if (!backendToken) return;
  try {
    const data = await backendApi("/api/me");
    Object.assign(state, data.profile);
    syncThemeStorage(data.profile);
    originalSaveState();
  } catch {
    backendToken = "";
    localStorage.removeItem("jaa-api-token");
    showBackendAuth();
  }
}

function syncThemeStorage(profile) {
  if (!profile) return;
  try { localStorage.setItem("jaa-theme-state", JSON.stringify({ owned:profile.ownedThemes||[0], selectedTheme:profile.selectedTheme||0 })); } catch {}
}

const authForm = document.getElementById("authForm");
const authSwitch = document.getElementById("authSwitch");

authSwitch?.addEventListener("click", () => {
  authMode = authMode === "login" ? "register" : "login";
  document.getElementById("authTitle").textContent = authMode === "login" ? "Оюнга кирүү" : "Аккаунт түзүү";
  document.getElementById("authSubmit").textContent = authMode === "login" ? "Кирүү" : "Катталуу";
  authSwitch.textContent = authMode === "login" ? "Катталуу" : "Кирүү";
});

authForm?.addEventListener("submit", async event => {
  event.preventDefault();
  const username = document.getElementById("authUsername").value.trim();
  const password = document.getElementById("authPassword").value;
  const errorEl = document.getElementById("authError");
  errorEl.textContent = "Жүктөлүүдө…";
  try {
    const path = authMode === "login" ? "/api/login" : "/api/register";
    const data = await backendApi(path, { method: "POST", body: JSON.stringify({ username, password }) });
    backendToken = data.token;
    localStorage.setItem("jaa-api-token", backendToken);
    localStorage.setItem("jaa-username", data.user.username);
    Object.assign(state, data.profile);
    syncThemeStorage(data.profile);
    originalSaveState();
    hideBackendAuth();
    showToast(authMode === "login" ? `Кош келиңиз, ${data.user.username}!` : "Аккаунтуңуз даяр!");
  } catch (error) {
    errorEl.textContent = error.message;
  }
});

document.addEventListener("click", event => {
  if (event.target.closest("[data-action='start-3d']")) {
    window.location.href = "game.html";
  }
});

const appObserver = new MutationObserver(() => {
  const gameList = document.querySelector(".game-list");
  if (gameList && !document.querySelector(".td-game-card")) {
    gameList.insertAdjacentHTML("afterbegin", `<article class="game-card td-game-card"><div class="game-art">🏔️</div><div class="game-info"><h3>Жаачы 3D</h3><p>Тянь-Шань аймагындагы реалдуу беттеш</p><span class="mode-tag">Жаңы · 3D оюн</span></div><button class="small-button gold-button" data-action="start-3d">Атуу</button></article>`);
  }
});

appObserver.observe(document.getElementById("app"), { childList: true, subtree: true });

if (!backendToken) showBackendAuth();
else syncBackendProfile();
