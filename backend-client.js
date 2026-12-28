let backendToken = localStorage.getItem("jaa-api-token") || "";
let authMode = "login";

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
    localStorage.setItem("jaa-username", data.user.username);
    Object.assign(state, data.profile);
    syncThemeStorage(data.profile);
    originalSaveState();
    hideBackendAuth();
    showToast(authMode === "login" ? `Добро пожаловать, ${data.user.username}!` : "Аккаунт готов к игре.");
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
