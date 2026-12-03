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
const staticTypes = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };

for (const [name, definition] of [["owned_themes", "TEXT NOT NULL DEFAULT '[0]'"], ["selected_theme", "INTEGER NOT NULL DEFAULT 0"]]) {
  const exists = db.prepare("PRAGMA table_info(profiles)").all().some(column => column.name === name);
  if (!exists) db.exec(`ALTER TABLE profiles ADD COLUMN ${name} ${definition}`);
}

for (const [name, definition] of [["role", "TEXT NOT NULL DEFAULT 'user'"], ["banned", "INTEGER NOT NULL DEFAULT 0"]]) {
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
    ownedThemes: [...new Set(owned)], selectedTheme
  };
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
    sessions.set(token, Number(created.lastInsertRowid));
    return json(res, 201, { token, user: { id: Number(created.lastInsertRowid), username: username.trim() }, profile: profileFor(Number(created.lastInsertRowid)) });
  }

  if (req.method === "POST" && pathname === "/api/login") {
    const { username, password } = await readBody(req);
    const row = db.prepare("SELECT * FROM users WHERE username = ?").get((username || "").trim());
    if (!row || !verifyPassword(password || "", row.password_salt, row.password_hash)) return json(res, 401, { error: "Логин же сырсөз туура эмес" });
    if (row.banned) return json(res, 403, { error: "Аккаунт бөгөттөлгөн" });
    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, row.id);
    return json(res, 200, { token, user: { id: row.id, username: row.username }, profile: profileFor(row.id) });
  }

  const user = getUser(req);
  if (!user) return json(res, 401, { error: "Кирүү талап кылынат" });

  if (req.method === "GET" && pathname === "/api/me") {
    return json(res, 200, { user, profile: profileFor(user.id) });
  }

  if (req.method === "PUT" && pathname === "/api/profile") {
    const state = await readBody(req);
    db.prepare(`UPDATE profiles SET coins=?, rating=?, wins=?, tournaments=?, games=?, best_score=?, gift_claimed=?, tournament_entries=?, seen_notifications=?, sound_enabled=?, notifications_enabled=?, updated_at=CURRENT_TIMESTAMP WHERE user_id=?`)
      .run(Number(state.coins || 0), Number(state.rating || 0), Number(state.wins || 0), Number(state.tournaments || 0), Number(state.games || 0), Number(state.bestScore || 0), state.giftClaimed ? 1 : 0, JSON.stringify(state.tournamentEntries || []), state.seenNotifications ? 1 : 0, state.soundEnabled ? 1 : 0, state.notificationsEnabled ? 1 : 0, user.id);
    return json(res, 200, { profile: profileFor(user.id) });
  }

  if (req.method === "POST" && pathname === "/api/results") {
    const { score, mode } = await readBody(req);
    db.prepare("INSERT INTO results(user_id, score, mode) VALUES (?, ?, ?)").run(user.id, Number(score || 0), String(mode || "classic").slice(0, 50));
    return json(res, 201, { ok: true });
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
