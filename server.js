import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 4173);
const db = new DatabaseSync(path.join(__dirname, "jaa.sqlite"));

db.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    banned INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS profiles (
    user_id INTEGER PRIMARY KEY,
    coins INTEGER NOT NULL DEFAULT 374,
    rating INTEGER NOT NULL DEFAULT 12450,
    wins INTEGER NOT NULL DEFAULT 38,
    tournaments INTEGER NOT NULL DEFAULT 3,
    games INTEGER NOT NULL DEFAULT 52,
    best_score INTEGER NOT NULL DEFAULT 720,
    gift_claimed INTEGER NOT NULL DEFAULT 0,
    tournament_entries TEXT NOT NULL DEFAULT '[]',
    seen_notifications INTEGER NOT NULL DEFAULT 0,
    sound_enabled INTEGER NOT NULL DEFAULT 0,
    notifications_enabled INTEGER NOT NULL DEFAULT 1,
    owned_themes TEXT NOT NULL DEFAULT '[0]',
    selected_theme INTEGER NOT NULL DEFAULT 0,
    total_score INTEGER NOT NULL DEFAULT 0,
    nickname TEXT,
    avatar TEXT,
    city TEXT,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS asman_profiles (
    user_id INTEGER PRIMARY KEY,
    state TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    score INTEGER NOT NULL,
    mode TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS tournaments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    prize INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    starts_at TEXT,
    ends_at TEXT,
    description TEXT NOT NULL DEFAULT '',
    published INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS shop_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    price INTEGER NOT NULL DEFAULT 0,
    icon TEXT NOT NULL DEFAULT '🎁',
    category TEXT NOT NULL DEFAULT 'packs',
    published INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS admin_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS user_uids (
    user_id INTEGER PRIMARY KEY,
    uid TEXT UNIQUE NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS friendships (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    friend_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, friend_id),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(friend_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender_id INTEGER NOT NULL,
    receiver_id INTEGER NOT NULL,
    text TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'chat',
    payload TEXT,
    read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(sender_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(receiver_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    type TEXT NOT NULL DEFAULT 'info',
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    link TEXT NOT NULL DEFAULT '',
    read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admin_id INTEGER,
    action TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(admin_id) REFERENCES users(id) ON DELETE SET NULL
  );
`);

const sessions = new Map();

function loadSessions() {
  // Восстанавливаем сохранённые сессии из базы — чтобы игрок заходил без повторного ввода логина/пароля
  try {
    const rows = db.prepare("SELECT token, user_id FROM sessions").all();
    for (const row of rows) sessions.set(row.token, row.user_id);
  } catch (e) { console.error("Sessions load:", e.message); }
}

function saveSession(token, userId) {
  sessions.set(token, userId);
  try { db.prepare("INSERT OR REPLACE INTO sessions(token,user_id) VALUES (?,?)").run(token, userId); } catch (e) { }
}

function removeSession(token) {
  sessions.delete(token);
  try { db.prepare("DELETE FROM sessions WHERE token=?").run(token); } catch (e) { }
}
const staticTypes = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };

for (const [name, definition] of [["owned_themes", "TEXT NOT NULL DEFAULT '[0]'"], ["selected_theme", "INTEGER NOT NULL DEFAULT 0"], ["total_score", "INTEGER NOT NULL DEFAULT 0"], ["nickname", "TEXT"], ["avatar", "TEXT"], ["city", "TEXT"]]) {
  const exists = db.prepare("PRAGMA table_info(profiles)").all().some(column => column.name === name);
  if (!exists) db.exec(`ALTER TABLE profiles ADD COLUMN ${name} ${definition}`);
}

// колонка read в старых таблицах могла не создаться, если они существовали ранее
if (!db.prepare("PRAGMA table_info(messages)").all().some(c => c.name === "read")) {
  db.exec("ALTER TABLE messages ADD COLUMN read INTEGER NOT NULL DEFAULT 0");
  db.exec("ALTER TABLE messages ADD COLUMN kind TEXT NOT NULL DEFAULT 'chat'");
  db.exec("ALTER TABLE messages ADD COLUMN payload TEXT");
}
if (!db.prepare("PRAGMA table_info(notifications)").all().some(c => c.name === "read")) {
  db.exec("ALTER TABLE notifications ADD COLUMN read INTEGER NOT NULL DEFAULT 0");
}

for (const [name, definition] of [["role", "TEXT NOT NULL DEFAULT 'user'"], ["banned", "INTEGER NOT NULL DEFAULT 0"], ["avatar", "TEXT"], ["nickname", "TEXT"], ["city", "TEXT"]]) {
  const exists = db.prepare("PRAGMA table_info(users)").all().some(column => column.name === name);
  if (!exists) db.exec(`ALTER TABLE users ADD COLUMN ${name} ${definition}`);
}

function json(res, status, value) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(value));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 1_000_000) reject(new Error("Request too large"));
    });
    req.on("end", () => { try { resolve(body ? JSON.parse(body) : {}); } catch { reject(new Error("Invalid JSON")); } });
  });
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  return { salt, hash: crypto.scryptSync(password, salt, 64).toString("hex") };
}

function verifyPassword(password, salt, expected) {
  const actual = crypto.scryptSync(password, salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));
}

function getToken(req) {
  const authorization = req.headers.authorization || "";
  return authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
}

function getUser(req) {
  const token = getToken(req);
  const userId = sessions.get(token);
  return userId ? db.prepare("SELECT id, username FROM users WHERE id = ?").get(userId) : null;
}

function requireUser(req, res) {
  const user = getUser(req);
  if (!user) { json(res, 401, { error: "Кирүү талап кылынат" }); return null; }
  return user;
}

const adminUsername = process.env.ADMIN_USERNAME;
const adminPassword = process.env.ADMIN_PASSWORD;
if (adminUsername && adminPassword) {
  const existing = db.prepare("SELECT id FROM users WHERE username = ?").get(adminUsername);
  if (!existing) {
    const saltHash = hashPassword(adminPassword);
    const created = db.prepare("INSERT INTO users(username, password_hash, password_salt, role) VALUES (?, ?, ?, 'admin')").run(adminUsername, saltHash.hash, saltHash.salt);
    db.prepare("INSERT INTO profiles(user_id,wins,games,best_score,rating) VALUES (?,0,0,0,12450)").run(Number(created.lastInsertRowid));
  } else {
    const saltHash = hashPassword(adminPassword);
    db.prepare("UPDATE users SET role='admin', password_hash=?, password_salt=? WHERE id=?").run(saltHash.hash, saltHash.salt, existing.id);
  }
}

function requireAdmin(req, res) {
  const user = getUser(req);
  if (!user) { json(res, 401, { error: "Кирүү талап кылынат" }); return null; }
  const account = db.prepare("SELECT role, banned FROM users WHERE id = ?").get(user.id);
  if (!account || account.banned || account.role !== "admin") { json(res, 403, { error: "Админдук укук керек" }); return null; }
  return user;
}

function getOrCreateUid(userId) {
  let row = db.prepare("SELECT uid FROM user_uids WHERE user_id=?").get(userId);
  if (!row) {
    let uid;
    do { uid = String(Math.floor(100000 + Math.random() * 900000)); } while (db.prepare("SELECT 1 FROM user_uids WHERE uid=?").get(uid));
    db.prepare("INSERT INTO user_uids(user_id,uid) VALUES (?,?)").run(userId, uid);
    row = { uid };
  }
  return row.uid;
}

function profileFor(userId) {
  const row = db.prepare("SELECT * FROM profiles WHERE user_id = ?").get(userId);
  if (!row) return null;
  let owned;
  try { owned = JSON.parse(row.owned_themes || "[0]"); } catch { owned = [0]; }
  if (!Array.isArray(owned) || !owned.includes(0)) owned = [0, ...(Array.isArray(owned) ? owned : [])];
  if (row.wins >= 5 && !owned.includes(3)) owned.push(3);
  if (row.games >= 10 && !owned.includes(4)) owned.push(4);
  if (row.wins >= 25 && !owned.includes(5)) owned.push(5);
  db.prepare("UPDATE profiles SET owned_themes=? WHERE user_id=?").run(JSON.stringify([...new Set(owned)]), userId);
  const selectedTheme = owned.includes(Number(row.selected_theme)) ? Number(row.selected_theme) : 0;
  return {
    coins: row.coins, rating: row.rating, wins: row.wins, tournaments: row.tournaments,
    games: row.games, bestScore: row.best_score, giftClaimed: Boolean(row.gift_claimed),
    tournamentEntries: JSON.parse(row.tournament_entries || "[]"), seenNotifications: Boolean(row.seen_notifications),
    soundEnabled: Boolean(row.sound_enabled), notificationsEnabled: Boolean(row.notifications_enabled),
    ownedThemes: [...new Set(owned)], selectedTheme,
    totalScore: row.total_score || 0, nickname: row.nickname || "", avatar: row.avatar || "", city: row.city || "",
    uid: getOrCreateUid(userId)
  };
}

function userPublic(userId) {
  const row = db.prepare(`SELECT u.id, u.username, p.nickname, p.avatar, p.city, p.rating, p.wins FROM users u JOIN profiles p ON p.user_id=u.id WHERE u.id=?`).get(userId);
  if (!row) return null;
  return { id: row.id, username: row.username, nickname: row.nickname || row.username, avatar: row.avatar || "", city: row.city || "", rating: row.rating, wins: row.wins };
}

function pushNotification(userId, type, title, body, link = "") {
  db.prepare("INSERT INTO notifications(user_id,type,title,body,link) VALUES (?,?,?,?,?)").run(userId, type, title, body, link);
}

function unreadCount(userId) {
  return db.prepare("SELECT COUNT(*) n FROM notifications WHERE user_id=? AND read=0").get(userId).n
    + db.prepare("SELECT COUNT(*) n FROM messages WHERE receiver_id=? AND read=0").get(userId).n
    + friendRequestsPending(userId).length;
}

function friendRequestsPending(userId) {
  return db.prepare(`SELECT f.id, u.id AS user_id, u.username, p.nickname, p.avatar FROM friendships f JOIN users u ON u.id=f.user_id LEFT JOIN profiles p ON p.user_id=u.id WHERE f.friend_id=? AND f.status='pending'`).all(userId);
}

function friendsOf(userId) {
  return db.prepare(`SELECT u.id, u.username, p.nickname, p.avatar, p.city, p.rating FROM friendships f JOIN users u ON u.id=CASE WHEN f.user_id=? THEN f.friend_id ELSE f.user_id END JOIN profiles p ON p.user_id=u.id WHERE (f.user_id=? OR f.friend_id=?) AND f.status='accepted' ORDER BY u.username`).all(userId, userId, userId);
}

const duelQueue = [];
const duels = new Map();
const duelByUser = new Map();
loadSessions(); // восстанавливаем сессии из базы — авто-вход без повторного логина

function duelSnapshot(duel, userId) {
  return {
    id: duel.id,
    status: duel.status,
    players: duel.players.map(player => ({
      id: player.id,
      name: player.name,
      rating: player.rating,
      score: player.scores.reduce((total, value) => total + value, 0),
      shots: player.scores.length
    })),
    winnerId: duel.winnerId,
    wind: duel.wind,
    meId: userId
  };
}

function finishDuel(duel) {
  if (duel.status !== "active" || duel.players.some(player => player.scores.length < 8)) return;
  const [first, second] = duel.players;
  duel.winnerId = first.scores.reduce((sum, score) => sum + score, 0) === second.scores.reduce((sum, score) => sum + score, 0)
    ? null
    : first.scores.reduce((sum, score) => sum + score, 0) > second.scores.reduce((sum, score) => sum + score, 0)
      ? first.id
      : second.id;
  db.exec("BEGIN");
  try {
    duel.players.forEach(player => {
      const won = duel.winnerId === player.id;
      const draw = duel.winnerId === null;
      const finalScore = player.scores.reduce((sum, score) => sum + score, 0);
      db.prepare(`UPDATE profiles
        SET rating=MAX(0,rating+?), coins=coins+?, wins=wins+?, games=games+1,
            best_score=MAX(best_score,?), total_score=total_score+?
        WHERE user_id=?`).run(won ? 25 : draw ? 0 : -10, won ? 100 : draw ? 30 : 15, won ? 1 : 0,
        finalScore, finalScore, player.id);
      db.prepare("INSERT INTO results(user_id,score,mode) VALUES (?,?,'ARCHERY DUEL')").run(player.id, finalScore);
    });
    db.exec("COMMIT");
    duel.status = "complete";
  } catch (error) {
    db.exec("ROLLBACK");
    duel.winnerId = null;
    throw error;
  }
}

async function handleApi(req, res, pathname) {
  if (req.method === "POST" && pathname === "/api/register") {
    const { username, password } = await readBody(req);
    if (!/^.{3,24}$/.test(username || "") || !/^.{6,100}$/.test(password || "")) return json(res, 400, { error: "Логин 3–24, сырсөз 6–100 символ болушу керек" });
    const exists = db.prepare("SELECT id FROM users WHERE username = ?").get(username.trim());
    if (exists) return json(res, 409, { error: "Мындай логин алынган" });
    const saltHash = hashPassword(password);
    const created = db.prepare("INSERT INTO users(username, password_hash, password_salt) VALUES (?, ?, ?)").run(username.trim(), saltHash.hash, saltHash.salt);
    db.prepare("INSERT INTO profiles(user_id,wins,games,best_score,rating) VALUES (?,0,0,0,12450)").run(Number(created.lastInsertRowid));
    const token = crypto.randomBytes(32).toString("hex");
    saveSession(token, Number(created.lastInsertRowid));
    return json(res, 201, { token, user: { id: Number(created.lastInsertRowid), username: username.trim() }, profile: profileFor(Number(created.lastInsertRowid)) });
  }

  if (req.method === "POST" && pathname === "/api/login") {
    const { username, password } = await readBody(req);
    const row = db.prepare("SELECT * FROM users WHERE username = ?").get((username || "").trim());
    if (!row || !verifyPassword(password || "", row.password_salt, row.password_hash)) return json(res, 401, { error: "Логин же сырсөз туура эмес" });
    if (row.banned) return json(res, 403, { error: "Аккаунт бөгөттөлгөн" });
    const token = crypto.randomBytes(32).toString("hex");
    saveSession(token, row.id);
    return json(res, 200, { token, user: { id: row.id, username: row.username }, profile: profileFor(row.id) });
  }

  const user = getUser(req);
  if (!user) return json(res, 401, { error: "Кирүү талап кылынат" });

  if (pathname === "/api/duels/queue") {
    const activeId = duelByUser.get(user.id);
    const activeDuel = activeId && duels.get(activeId);
    if (activeDuel?.status === "active") {
      return json(res, 200, { status: "matched", duel: duelSnapshot(activeDuel, user.id) });
    }
    if (activeDuel) duelByUser.delete(user.id);
    const now = Date.now();
    for (let index = duelQueue.length - 1; index >= 0; index--) {
      if (now - duelQueue[index].createdAt > 60_000) duelQueue.splice(index, 1);
    }
    if (req.method === "DELETE") {
      const index = duelQueue.findIndex(entry => entry.id === user.id);
      if (index >= 0) duelQueue.splice(index, 1);
      return json(res, 200, { status: "idle" });
    }
    if (req.method === "GET") {
      const waiting = duelQueue.some(entry => entry.id === user.id);
      return json(res, 200, { status: waiting ? "waiting" : "idle" });
    }
    if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });
    const waitingIndex = duelQueue.findIndex(entry => entry.id === user.id);
    if (waitingIndex >= 0) duelQueue.splice(waitingIndex, 1);
    const opponentIndex = duelQueue.findIndex(entry => entry.id !== user.id);
    if (opponentIndex < 0) {
      duelQueue.push({ id: user.id, name: user.username, rating: profileFor(user.id).rating, createdAt: now });
      return json(res, 202, { status: "waiting" });
    }
    const opponent = duelQueue.splice(opponentIndex, 1)[0];
    const duel = {
      id: crypto.randomUUID(),
      status: "active",
      players: [
        { id: opponent.id, name: opponent.name, rating: opponent.rating, scores: [] },
        { id: user.id, name: user.username, rating: profileFor(user.id).rating, scores: [] }
      ],
      winnerId: null,
      wind: Number(((Math.random() - 0.5) * 2.4).toFixed(1)),
      createdAt: now
    };
    duels.set(duel.id, duel);
    duelByUser.set(opponent.id, duel.id);
    duelByUser.set(user.id, duel.id);
    return json(res, 201, { status: "matched", duel: duelSnapshot(duel, user.id) });
  }

  const duelMatch = pathname.match(/^\/api\/duels\/([0-9a-f-]+)$/i);
  if (duelMatch) {
    const duel = duels.get(duelMatch[1]);
    if (!duel) return json(res, 404, { error: "Дуэль табылган жок" });
    const player = duel.players.find(entry => entry.id === user.id);
    if (!player) return json(res, 403, { error: "Бул дуэлге катышпайсың" });
    if (req.method === "GET") {
      return json(res, 200, {
        duel: duelSnapshot(duel, user.id),
        profile: duel.status === "complete" ? profileFor(user.id) : undefined
      });
    }
    if (req.method === "POST") {
      if (duel.status !== "active") return json(res, 409, { error: "Дуэль аяктады" });
      const body = await readBody(req);
      const shotIndex = Number(body.shotIndex);
      const shotScore = Number(body.score);
      if (!Number.isInteger(shotIndex) || shotIndex !== player.scores.length) return json(res, 409, { error: "Выстрел уже принят или его порядок неверный" });
      if (!Number.isInteger(shotScore) || shotScore < 0 || shotScore > 50) return json(res, 400, { error: "Упай 0–50 аралыгында болушу керек" });
      if (shotIndex >= 8) return json(res, 409, { error: "Выстрелов больше нет" });
      player.scores.push(shotScore);
      finishDuel(duel);
      return json(res, 200, {
        duel: duelSnapshot(duel, user.id),
        profile: duel.status === "complete" ? profileFor(user.id) : undefined
      });
    }
    return json(res, 405, { error: "Method not allowed" });
  }

  if (req.method === "GET" && pathname === "/api/me") {
    return json(res, 200, { user, profile: profileFor(user.id) });
  }

  if (pathname === "/api/asman/profile") {
    if (req.method === "GET") {
      const saved = db.prepare("SELECT state FROM asman_profiles WHERE user_id=?").get(user.id);
      return json(res, 200, { profile: saved ? JSON.parse(saved.state) : null });
    }
    if (req.method === "PUT") {
      const state = await readBody(req);
      const categories = {
        bow: ["bow0", "bow1", "bow2"],
        ar: ["ar0", "ar1", "ar2"],
        cl: ["cl0", "cl1", "cl2"],
        suv: ["suv0", "suv1", "suv2"],
        bg: ["bg0", "bg1", "bg2"]
      };
      const validIds = new Set(Object.values(categories).flat());
      const validState = state && typeof state === "object" && !Array.isArray(state)
        && ["coins", "ex", "best", "rt", "wins"].every(key => Number.isSafeInteger(state[key]) && state[key] >= 0 && state[key] <= 1_000_000_000)
        && typeof state.nick === "string" && state.nick.length > 0 && state.nick.length <= 12
        && Array.isArray(state.own) && state.own.length <= validIds.size
        && state.own.every(id => validIds.has(id)) && new Set(state.own).size === state.own.length
        && state.own.every(id => categories[id.replace(/\d+$/, "")]?.includes(id))
        && state.sel && typeof state.sel === "object" && !Array.isArray(state.sel)
        && Object.keys(categories).every(category => categories[category].includes(state.sel[category]) && state.own.includes(state.sel[category]));
      if (!validState) return json(res, 400, { error: "Туура эмес Asman профили" });
      db.prepare(`INSERT INTO asman_profiles(user_id,state) VALUES (?,?)
        ON CONFLICT(user_id) DO UPDATE SET state=excluded.state,updated_at=CURRENT_TIMESTAMP`).run(user.id, JSON.stringify(state));
      return json(res, 200, { ok: true });
    }
    return json(res, 405, { error: "Method not allowed" });
  }

  if (req.method === "PUT" && pathname === "/api/profile") {
    const state = await readBody(req);
    db.prepare(`UPDATE profiles SET coins=?, rating=?, wins=?, tournaments=?, games=?, best_score=?, gift_claimed=?, tournament_entries=?, seen_notifications=?, sound_enabled=?, notifications_enabled=?, total_score=?, nickname=?, avatar=?, city=?, updated_at=CURRENT_TIMESTAMP WHERE user_id=?`)
      .run(Number(state.coins || 0), Number(state.rating || 0), Number(state.wins || 0), Number(state.tournaments || 0), Number(state.games || 0), Number(state.bestScore || 0), state.giftClaimed ? 1 : 0, JSON.stringify(state.tournamentEntries || []), state.seenNotifications ? 1 : 0, state.soundEnabled ? 1 : 0, state.notificationsEnabled ? 1 : 0, Number(state.totalScore || 0), String(state.nickname || "").slice(0, 24), String(state.avatar || "").slice(0, 300000), String(state.city || "").slice(0, 40), user.id);
    return json(res, 200, { profile: profileFor(user.id) });
  }

  if (req.method === "GET" && pathname === "/api/profile/badges") {
    return json(res, 200, { badges: profileFor(user.id) });
  }

  // ---------- поиск игроков (для добавления в друзья) ----------
  if (req.method === "GET" && pathname === "/api/players/search") {
    const q = String(new URL(req.url, "http://x").searchParams.get("q") || "").trim().replace(/^0+/, "");
    if (!q) return json(res, 200, { players: [] });
    const byUid = /^\d{5,6}$/.test(q) ? db.prepare(`SELECT u.id,u.username,p.nickname,p.avatar,p.city,p.rating,u2.uid FROM users u JOIN profiles p ON p.user_id=u.id JOIN user_uids u2 ON u2.user_id=u.id WHERE u2.uid=? AND u.id!=?`).get(q, user.id) : null;
    const byName = db.prepare(`SELECT u.id,u.username,p.nickname,p.avatar,p.city,p.rating,u2.uid FROM users u JOIN profiles p ON p.user_id=u.id JOIN user_uids u2 ON u2.user_id=u.id WHERE (u.username LIKE ? OR p.nickname LIKE ?) AND u.id!=? LIMIT 12`).all("%" + q + "%", "%" + q + "%", user.id);
    const players = [...(byUid ? [byUid] : []), ...byName].slice(0, 12);
    const rel = db.prepare("SELECT user_id,friend_id,status FROM friendships WHERE (user_id=? AND friend_id=?) OR (user_id=? AND friend_id=?)");
    players.forEach(p => {
      p.relation = rel.get(user.id, p.id, p.id, user.id)?.status || "none";
    });
    return json(res, 200, { players });
  }

  // ---------- друзья ----------
  if (pathname === "/api/friends") {
    if (req.method === "GET") {
      const accepted = friendsOf(user.id).map(f => ({ ...f, relation: "accepted" }));
      const incoming = friendRequestsPending(user.id).map(f => ({ ...f, relation: "pending_in" }));
      const outgoing = db.prepare(`SELECT u.id,u.username,p.nickname,p.avatar,p.city,p.rating FROM friendships f JOIN users u ON u.id=f.friend_id LEFT JOIN profiles p ON p.user_id=u.id WHERE f.user_id=? AND f.status='pending'`).all(user.id).map(f => ({ ...f, relation: "pending_out" }));
      return json(res, 200, { friends: [...incoming, ...accepted, ...outgoing] });
    }
    if (req.method === "POST") {
      const { targetId } = await readBody(req);
      const target = Number(targetId);
      if (!Number.isInteger(target) || target === user.id) return json(res, 400, { error: "Туура эмес оюнчу" });
      const exists = db.prepare("SELECT id,status,friend_id FROM friendships WHERE (user_id=? AND friend_id=?) OR (user_id=? AND friend_id=?)").get(user.id, target, target, user.id);
      if (exists) {
        if (exists.status === "pending" && exists.friend_id === user.id) {
          db.prepare("UPDATE friendships SET status='accepted' WHERE id=?").run(exists.id);
          pushNotification(target, "friend", "Достук кабыл алынды", user.username + " эми сенин досуң", "friends");
          return json(res, 200, { ok: true, status: "accepted" });
        }
        return json(res, 200, { ok: true, status: exists.status });
      }
      db.prepare("INSERT INTO friendships(user_id,friend_id,status) VALUES (?,?,?)").run(user.id, target, "pending");
      pushNotification(target, "friend", "Достук сунушу", user.username + " сени досдукка кошууну сурады", "friends");
      return json(res, 201, { ok: true, status: "pending" });
    }
    if (req.method === "DELETE") {
      const { targetId } = await readBody(req);
      db.prepare("DELETE FROM friendships WHERE (user_id=? AND friend_id=?) OR (user_id=? AND friend_id=?)").run(user.id, Number(targetId), Number(targetId), user.id);
      return json(res, 200, { ok: true });
    }
  }

  // ---------- чат ----------
  if (pathname === "/api/chat") {
    const peer = Number(new URL(req.url, "http://x").searchParams.get("with")) || null;
    if (req.method === "GET" && peer) {
      const msgs = db.prepare(`SELECT m.id, m.sender_id, m.receiver_id, m.text, m.created_at, m.read, u.username AS sender_name, p.avatar AS sender_avatar FROM messages m JOIN users u ON u.id=m.sender_id LEFT JOIN profiles p ON p.user_id=m.sender_id WHERE (m.sender_id=? AND m.receiver_id=?) OR (m.sender_id=? AND m.receiver_id=?) ORDER BY m.id ASC LIMIT 200`).all(user.id, peer, peer, user.id);
      db.prepare("UPDATE messages SET read=1 WHERE receiver_id=? AND sender_id=? AND read=0").run(user.id, peer);
      return json(res, 200, { messages: msgs });
    }
    if (req.method === "POST") {
      const body = await readBody(req);
      const receiver = Number(body.to);
      const text = String(body.text || "").slice(0, 500).trim();
      const kind = body.kind === "invite" ? "invite" : "chat";
      if (!Number.isInteger(receiver) || !text) return json(res, 400, { error: "Бош билдирүү" });
      db.prepare("INSERT INTO messages(sender_id,receiver_id,text,kind,payload) VALUES (?,?,?,?,?)").run(user.id, receiver, text, kind, body.payload ? JSON.stringify(body.payload).slice(0, 500) : null);
      pushNotification(receiver, kind === "invite" ? "invite" : "chat", kind === "invite" ? "Турнирге чакыруу!" : "Жаңы билдирүү", user.username + ": " + text.slice(0, 60), kind === "invite" ? "tournaments" : "friends");
      return json(res, 201, { ok: true });
    }
  }

  // ---------- уведомления (колокольчик) ----------
  if (pathname === "/api/notifications") {
    if (req.method === "GET") {
      const notes = db.prepare("SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 50").all(user.id);
      return json(res, 200, { notifications: notes, unread: unreadCount(user.id), requests: friendRequestsPending(user.id).length });
    }
    if (req.method === "POST") {
      const body = await readBody(req);
      if (body.all) db.prepare("UPDATE notifications SET read=1 WHERE user_id=?").run(user.id);
      else if (Number.isInteger(Number(body.id))) db.prepare("UPDATE notifications SET read=1 WHERE id=? AND user_id=?").run(Number(body.id), user.id);
      return json(res, 200, { ok: true, unread: unreadCount(user.id) });
    }
  }

  // ---------- реальные игроки для друзей/рейтинга ----------
  if (req.method === "GET" && pathname === "/api/players/top") {
    const rows = db.prepare(`SELECT u.id,u.username,p.nickname,p.avatar,p.city,p.rating,p.wins FROM profiles p JOIN users u ON u.id=p.user_id WHERE u.banned=0 ORDER BY p.rating DESC LIMIT 50`).all();
    return json(res, 200, { players: rows });
  }

  if (req.method === "POST" && pathname === "/api/results") {
    const { score, mode } = await readBody(req);
    db.prepare("INSERT INTO results(user_id, score, mode) VALUES (?, ?, ?)").run(user.id, Number(score || 0), String(mode || "classic").slice(0, 50));
    return json(res, 201, { ok: true });
  }

  if (req.method === "GET" && pathname === "/api/friends/results") {
    const results = db.prepare(`
      SELECT r.id, r.score, r.mode, r.created_at,
             u.username, p.nickname, p.avatar
      FROM results r
      JOIN users u ON u.id = r.user_id
      JOIN profiles p ON p.user_id = r.user_id
      JOIN friendships f ON f.status = 'accepted'
        AND ((f.user_id = ? AND f.friend_id = r.user_id)
          OR (f.friend_id = ? AND f.user_id = r.user_id))
      WHERE u.banned = 0
      ORDER BY r.id DESC
      LIMIT 50
    `).all(user.id, user.id);
    return json(res, 200, { results });
  }

  if (req.method === "GET" && pathname === "/api/ranking") {
    const rows = db.prepare(`SELECT u.username, p.rating, p.wins FROM users u JOIN profiles p ON p.user_id=u.id ORDER BY p.rating DESC, p.wins DESC LIMIT 50`).all();
    return json(res, 200, { ranking: rows });
  }

  if (pathname.startsWith("/api/admin/")) {
    if (!requireAdmin(req, res)) return;

    if (req.method === "GET" && pathname === "/api/admin/users") {
      const users = db.prepare(`SELECT u.id, u.username, u.role, u.banned, u.created_at, p.coins, p.rating, p.wins, p.games, p.best_score FROM users u JOIN profiles p ON p.user_id=u.id ORDER BY u.id DESC`).all();
      const results = db.prepare("SELECT r.id, r.score, r.mode, r.created_at, u.username FROM results r JOIN users u ON u.id=r.user_id ORDER BY r.id DESC LIMIT 100").all();
      return json(res, 200, { users, results });
    }

    if (req.method === "PUT" && pathname.startsWith("/api/admin/users/")) {
      const userId = Number(pathname.split("/").pop());
      if (!Number.isInteger(userId)) return json(res, 400, { error: "Туура эмес колдонуучу ID" });
      const update = await readBody(req);
      const account = db.prepare("SELECT id FROM users WHERE id=?").get(userId);
      if (!account) return json(res, 404, { error: "Колдонуучу табылган жок" });
      if (typeof update.banned === "boolean") db.prepare("UPDATE users SET banned=? WHERE id=?").run(update.banned ? 1 : 0, userId);
      if (Number.isInteger(update.coins)) db.prepare("UPDATE profiles SET coins=? WHERE user_id=?").run(Math.max(0, update.coins), userId);
      if (Number.isInteger(update.rating)) db.prepare("UPDATE profiles SET rating=? WHERE user_id=?").run(Math.max(0, update.rating), userId);
      return json(res, 200, { ok: true });
    }

    if (req.method === "DELETE" && pathname.startsWith("/api/admin/users/")) {
      const userId = Number(pathname.split("/").pop());
      if (!Number.isInteger(userId)) return json(res, 400, { error: "Туура эмес колдонуучу ID" });
      const account = db.prepare("SELECT id, username FROM users WHERE id=?").get(userId);
      if (!account) return json(res, 404, { error: "Колдонуучу табылган жок" });
      db.prepare("DELETE FROM users WHERE id=?").run(userId);
      db.prepare("INSERT INTO audit_logs(admin_id, action, details) VALUES (?, 'update_user', ?)").run(user.id, `user_id=${userId}`);
      return json(res, 200, { ok: true });
    }

    if (req.method === "GET" && pathname === "/api/admin/dashboard") {
      const stats = {
        users: db.prepare("SELECT COUNT(*) AS n FROM users").get().n,
        banned: db.prepare("SELECT COUNT(*) AS n FROM users WHERE banned=1").get().n,
        results: db.prepare("SELECT COUNT(*) AS n FROM results").get().n,
        tournaments: db.prepare("SELECT COUNT(*) AS n FROM tournaments").get().n,
        rating: db.prepare("SELECT COALESCE(SUM(rating),0) AS n FROM profiles").get().n
      };
      const users = db.prepare(`SELECT u.id,u.username,u.role,u.banned,u.created_at,p.coins,p.rating,p.wins,p.games,p.best_score FROM users u JOIN profiles p ON p.user_id=u.id ORDER BY u.id DESC`).all();
      const results = db.prepare("SELECT r.id,r.score,r.mode,r.created_at,u.username FROM results r JOIN users u ON u.id=r.user_id ORDER BY r.id DESC LIMIT 100").all();
      const tournaments = db.prepare("SELECT * FROM tournaments ORDER BY id DESC").all();
      const logs = db.prepare("SELECT a.*,u.username AS admin_name FROM audit_logs a LEFT JOIN users u ON u.id=a.admin_id ORDER BY a.id DESC LIMIT 100").all();
      const settingsRows = db.prepare("SELECT * FROM admin_settings").all();
      const settings = Object.fromEntries(settingsRows.map(row => [row.key,row.value]));
      const shop = db.prepare("SELECT * FROM shop_items ORDER BY id DESC").all();
      return json(res, 200, { stats, users, results, tournaments, settings, logs, shop });
    }

    if (pathname === "/api/admin/tournaments") {
      if (req.method === "GET") return json(res, 200, { tournaments: db.prepare("SELECT * FROM tournaments ORDER BY id DESC").all() });
      if (req.method === "POST") {
        const body = await readBody(req);
        if (!String(body.title || "").trim()) return json(res, 400, { error: "Аткарымдын аталышы талап кылынат" });
        const created = db.prepare("INSERT INTO tournaments(title,subtitle,prize,status,starts_at,ends_at,description,published) VALUES (?,?,?,?,?,?,?,?)").run(String(body.title).trim(), String(body.subtitle || ""), Math.max(0, Number(body.prize || 0)), String(body.status || "active"), body.starts_at || body.start || null, body.ends_at || body.end || null, String(body.description || ""), body.published === false ? 0 : 1);
        db.prepare("INSERT INTO audit_logs(admin_id, action, details) VALUES (?, 'create_tournament', ?)").run(user.id, `id=${created.lastInsertRowid}`);
        return json(res, 201, { tournament: db.prepare("SELECT * FROM tournaments WHERE id=?").get(created.lastInsertRowid) });
      }
    }

    if (pathname.startsWith("/api/admin/tournaments/")) {
      const id = Number(pathname.split("/").pop());
      if (req.method === "PUT") {
        const body = await readBody(req);
        db.prepare("UPDATE tournaments SET title=?,subtitle=?,prize=?,status=?,starts_at=?,ends_at=?,description=?,published=? WHERE id=?").run(String(body.title || "").trim(), String(body.subtitle || ""), Math.max(0, Number(body.prize || 0)), String(body.status || "active"), body.starts_at || body.start || null, body.ends_at || body.end || null, String(body.description || ""), body.published === false ? 0 : 1, id);
        db.prepare("INSERT INTO audit_logs(admin_id, action, details) VALUES (?, 'update_tournament', ?)").run(user.id, `id=${id}`);
        return json(res, 200, { tournament: db.prepare("SELECT * FROM tournaments WHERE id=?").get(id) });
      }
      if (req.method === "DELETE") {
        db.prepare("DELETE FROM tournaments WHERE id=?").run(id);
        db.prepare("INSERT INTO audit_logs(admin_id, action, details) VALUES (?, 'delete_tournament', ?)").run(user.id, `id=${id}`);
        return json(res, 200, { ok: true });
      }
    }

    if (pathname === "/api/admin/settings" && req.method === "PUT") {
      const body = await readBody(req);
      const statement = db.prepare("INSERT INTO admin_settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value");
      for (const [key, value] of Object.entries(body)) statement.run(key, typeof value === "string" ? value : JSON.stringify(value));
      db.prepare("INSERT INTO audit_logs(admin_id, action, details) VALUES (?, 'update_settings', '')").run(user.id);
      return json(res, 200, { ok: true });
    }

    if (pathname === "/api/admin/shop") {
      if (req.method === "POST") {
        const body = await readBody(req);
        if (!String(body.name || "").trim()) return json(res, 400, { error: "Аты талап кылынат" });
        const created = db.prepare("INSERT INTO shop_items(name,detail,price,icon,category,published) VALUES (?,?,?,?,?,?)").run(String(body.name).trim(), String(body.detail || ""), Math.max(0, Number(body.price || 0)), String(body.icon || "🎁"), String(body.category || "packs"), body.published === false ? 0 : 1);
        db.prepare("INSERT INTO audit_logs(admin_id, action, details) VALUES (?, 'create_shop_item', ?)").run(user.id, `id=${created.lastInsertRowid}`);
        return json(res, 201, { ok: true });
      }
      if (req.method === "GET") return json(res, 200, { shop: db.prepare("SELECT * FROM shop_items ORDER BY id DESC").all() });
    }

    if (pathname.startsWith("/api/admin/shop/")) {
      const id = Number(pathname.split("/").pop());
      if (req.method === "PUT") {
        const body = await readBody(req);
        db.prepare("UPDATE shop_items SET name=?,detail=?,price=?,icon=?,category=?,published=? WHERE id=?").run(String(body.name || "").trim(), String(body.detail || ""), Math.max(0, Number(body.price || 0)), String(body.icon || "🎁"), String(body.category || "packs"), body.published === false ? 0 : 1, id);
        db.prepare("INSERT INTO audit_logs(admin_id, action, details) VALUES (?, 'update_shop_item', ?)").run(user.id, `id=${id}`);
        return json(res, 200, { ok: true });
      }
      if (req.method === "DELETE") {
        db.prepare("DELETE FROM shop_items WHERE id=?").run(id);
        db.prepare("INSERT INTO audit_logs(admin_id, action, details) VALUES (?, 'delete_shop_item', ?)").run(user.id, `id=${id}`);
        return json(res, 200, { ok: true });
      }
    }
  }

  if (req.method === "GET" && pathname === "/api/tournaments") {
    const tournaments = db.prepare("SELECT * FROM tournaments WHERE published=1 ORDER BY id DESC").all();
    return json(res, 200, { tournaments });
  }

  if (req.method === "GET" && pathname === "/api/shop") {
    return json(res, 200, { shop: db.prepare("SELECT * FROM shop_items WHERE published=1 ORDER BY id DESC").all() });
  }

  if (pathname === "/api/themes") {
    if (req.method === "GET") {
      const profile = profileFor(user.id);
      const themes = [
        { id:0, name:"Джайлоо", price:0, source:"free" },
        { id:1, name:"Закат Иссык-Куля", price:300, source:"shop" },
        { id:2, name:"Снежная зима", price:500, source:"shop" },
        { id:3, name:"Золотая осень", price:0, source:"achievement", requirement:"5 жеңиш" },
        { id:4, name:"Звёздная ночь", price:0, source:"achievement", requirement:"10 оюн" },
        { id:5, name:"Красные скалы", price:0, source:"achievement", requirement:"25 жеңиш" }
      ].map(theme => ({ ...theme, owned: profile.ownedThemes.includes(theme.id) }));
      return json(res, 200, { themes, selectedTheme: profile.selectedTheme, coins: profile.coins });
    }
  }

  if (req.method === "POST" && pathname === "/api/themes/purchase") {
    const body = await readBody(req);
    const themeId = Number(body.themeId);
    const prices = { 1:300, 2:500 };
    if (!Object.prototype.hasOwnProperty.call(prices, themeId)) return json(res, 400, { error: "Бул фон адистик жетишкендик же толук параметр менен ачылат" });
    const profileRow = db.prepare("SELECT * FROM profiles WHERE user_id=?").get(user.id);
    let owned = JSON.parse(profileRow.owned_themes || "[0]");
    if (owned.includes(themeId)) return json(res, 409, { error: "Бул фон буга чейин ачылган" });
    const price = prices[themeId];
    if (profileRow.coins < price) return json(res, 400, { error: "Тыйын жетишсиз" });
    owned.push(themeId);
    db.prepare("UPDATE profiles SET coins=coins-?, owned_themes=?, selected_theme=? WHERE user_id=?").run(price, JSON.stringify([...new Set(owned)]), themeId, user.id);
    return json(res, 200, { profile: profileFor(user.id) });
  }

  if (req.method === "POST" && pathname === "/api/themes/select") {
    const body = await readBody(req);
    const themeId = Number(body.themeId);
    const profile = profileFor(user.id);
    if (!profile.ownedThemes.includes(themeId)) return json(res, 403, { error: "Бул фон ачыла элек" });
    db.prepare("UPDATE profiles SET selected_theme=? WHERE user_id=?").run(themeId, user.id);
    return json(res, 200, { profile: profileFor(user.id) });
  }

  return json(res, 404, { error: "API endpoint табылган жок" });
}

async function serveStatic(req, res, pathname) {
  let relative = pathname === "/" ? "index.html" : decodeURIComponent(pathname.slice(1));
  if (relative.includes("..")) return json(res, 403, { error: "Forbidden" });
  const file = path.join(__dirname, relative);
  try {
    const data = await fs.readFile(file);
    res.writeHead(200, { "Content-Type": staticTypes[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-cache" });
    res.end(data);
  } catch (error) { console.error("Static file error:", file, error.message); json(res, 404, { error: "Page not found" }); }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    if (url.pathname.startsWith("/api/")) await handleApi(req, res, url.pathname);
    else await serveStatic(req, res, url.pathname);
  } catch (error) {
    json(res, error.message === "Request too large" ? 413 : 500, { error: error.message || "Server error" });
  }
});

server.listen(port, "0.0.0.0", () => console.log(`ЖАА ОЮНУ сервери иштеп турат: http://0.0.0.0:${port}`));
