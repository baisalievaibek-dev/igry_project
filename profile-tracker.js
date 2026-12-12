(() => {
  const STORAGE_KEY = "jaa-oyunu-state";
  const TOKEN_KEY = "jaa-api-token";
  let running = false;
  let hidden = document.visibilityState !== "visible";
  let lastTick = performance.now();
  let pendingMs = 0;
  let lastServerSync = 0;

  function readProfile() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {}; }
    catch { return {}; }
  }

  function writeProfile(profile, sync = false) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(profile)); }
    catch (error) { console.warn("Не удалось сохранить статистику игры.", error); }
    const token = localStorage.getItem(TOKEN_KEY);
    const now = Date.now();
    if (sync && token && (sync === "final" || now - lastServerSync > 15000)) {
      lastServerSync = now;
      fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(profile),
        keepalive: sync === "final"
      }).catch(() => {});
    }
  }

  function flush(force = false, sync = false) {
    const now = performance.now();
    if (running && !hidden) pendingMs += Math.max(0, now - lastTick);
    lastTick = now;
    if (!force && pendingMs < 5000) return;
    if (pendingMs <= 0 && !sync) return;
    const profile = readProfile();
    profile.playTimeMs = Math.max(0, Number(profile.playTimeMs) || 0) + pendingMs;
    pendingMs = 0;
    writeProfile(profile, sync);
  }

  window.profileTracker = {
    start() { flush(true); running = true; lastTick = performance.now(); },
    pause() { flush(true, true); running = false; lastTick = performance.now(); },
    resume() { if (!running) { running = true; lastTick = performance.now(); } },
    finish({ score = 0, won = false, update } = {}) {
      flush(true);
      running = false;
      const profile = readProfile();
      profile.games = Math.max(0, Number(profile.games) || 0) + 1;
      if (won) profile.wins = Math.max(0, Number(profile.wins) || 0) + 1;
      profile.bestScore = Math.max(0, Number(profile.bestScore) || 0, Number(score) || 0);
      if (typeof update === "function") update(profile);
      writeProfile(profile, "final");
    }
  };

  setInterval(() => flush(false, true), 1000);
  document.addEventListener("visibilitychange", () => {
    const now = performance.now();
    if (document.visibilityState === "hidden") {
      if (running && !hidden) pendingMs += Math.max(0, now - lastTick);
      hidden = true;
      lastTick = now;
      flush(true, true);
    } else {
      hidden = false;
      lastTick = now;
    }
  });
  addEventListener("pagehide", () => flush(true, true));
})();
