let backendToken = localStorage.getItem("jaa-api-token") || "";
let authMode = "login";
let rankingLoaded = false;
let rankingRequest = null;
let lastSyncedRating = state.rating;

async function backendApi(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}), ...(backendToken ? { Authorization: `Bearer ${backendToken}` } : {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Ошибка сервера.");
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
    const ratingChanged = state.rating !== lastSyncedRating;
    lastSyncedRating = state.rating;
    backendApi("/api/profile", { method: "PUT", body: JSON.stringify(state) })
      .then(() => {
        if (ratingChanged) {
          rankingLoaded = false;
          loadRanking(true);
        }
      })
      .catch(() => {});
  }
};

async function syncBackendProfile() {
  if (!backendToken) return;
  try {
    const data = await backendApi("/api/me");
    window.currentPlayerName = data.user.username;
    window.currentPlayerId = data.user.id;
    Object.assign(state, data.profile);
    lastSyncedRating = state.rating;
    originalSaveState();
    render();
    loadRanking();
  } catch {
    backendToken = "";
    localStorage.removeItem("jaa-api-token");
    showBackendAuth();
  }
}

async function loadRanking(force = false) {
  if (!backendToken || rankingRequest || (rankingLoaded && !force)) return rankingRequest;
  rankingRequest = backendApi("/api/ranking")
    .then(data => {
      if (!Array.isArray(data.ranking)) throw new Error("Сервер вернул неверный формат рейтинга.");
      rankingLoaded = true;
      window.setLiveRanking?.(data.ranking);
    })
    .catch(error => {
      window.setLiveRanking?.(null, error.message || "Не удалось загрузить рейтинг.");
    })
    .finally(() => { rankingRequest = null; });
  return rankingRequest;
}

window.addEventListener("ranking-request", event => loadRanking(Boolean(event.detail?.refresh)));

const authForm = document.getElementById("authForm");
const authSwitch = document.getElementById("authSwitch");

authSwitch?.addEventListener("click", () => {
  authMode = authMode === "login" ? "register" : "login";
  document.getElementById("authTitle").textContent = authMode === "login" ? "Войти в игру" : "Создать аккаунт";
  document.getElementById("authSubmit").textContent = authMode === "login" ? "Войти" : "Зарегистрироваться";
  authSwitch.textContent = authMode === "login" ? "Регистрация" : "Войти";
});

authForm?.addEventListener("submit", async event => {
  event.preventDefault();
  const username = document.getElementById("authUsername").value.trim();
  const password = document.getElementById("authPassword").value;
  const errorEl = document.getElementById("authError");
  errorEl.textContent = "Загрузка…";
  try {
    const path = authMode === "login" ? "/api/login" : "/api/register";
    const data = await backendApi(path, { method: "POST", body: JSON.stringify({ username, password }) });
    backendToken = data.token;
    localStorage.setItem("jaa-api-token", backendToken);
    window.currentPlayerName = data.user.username;
    window.currentPlayerId = data.user.id;
    Object.assign(state, data.profile);
    lastSyncedRating = state.rating;
    originalSaveState();
    hideBackendAuth();
    render();
    showToast(authMode === "login" ? `Добро пожаловать, ${data.user.username}!` : "Аккаунт готов к игре. Начальный рейтинг — 1 000 очков.");
    rankingLoaded = false;
    loadRanking(true);
  } catch (error) {
    errorEl.textContent = error.message;
  }
});

document.addEventListener("click", event => {
  const startButton = event.target.closest("[data-action='start-3d']");
  if (startButton) window.location.href = `game.html?mode=${encodeURIComponent(startButton.dataset.value || "mountain")}`;
});

if (!backendToken) showBackendAuth();
else syncBackendProfile();
