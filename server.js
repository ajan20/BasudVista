// BasudVista local web server. No dependencies: only Node.js 18+ is needed.
//
//   node server.js            ->  http://localhost:3000
//   PORT=8080 node server.js  ->  another port
//
// Serves the site from ./public and adds a small JSON API for accounts, favorites and visited places.
// Users are stored in ./data/users.json (passwords hashed with scrypt).

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const { GoogleGenAI } = require("@google/genai");
const { scanPhotos } = require("./lib/photos");
const { loadBasudStore } = require("./lib/rag-store");

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.join(__dirname, "public");
const DATA_DIR = path.join(__dirname, "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const ACTIVITY_LIMIT = 30;

const ai = new GoogleGenAI({});
const basudStore = loadBasudStore(__dirname);

const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".geojson": "application/geo+json; charset=utf-8",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".webp": "image/webp",
  ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8", ".woff2": "font/woff2",
};

// ---------- storage ----------
fs.mkdirSync(DATA_DIR, { recursive: true });
let users = [];
try { users = JSON.parse(fs.readFileSync(USERS_FILE, "utf8")); } catch { users = []; }

function saveUsers() {
  const tmp = USERS_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(users, null, 2));
  fs.renameSync(tmp, USERS_FILE); // atomic swap so a crash never leaves a half-written file
}

const destinationIds = new Set(
  JSON.parse(fs.readFileSync(path.join(PUBLIC, "data", "destinations.json"), "utf8")).map((d) => d.id)
);

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  return { salt, hash: crypto.scryptSync(password, salt, 64).toString("hex") };
}
function checkPassword(user, password) {
  const a = Buffer.from(user.hash, "hex"), b = crypto.scryptSync(password, user.salt, 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function newUser(fullName, username, password) {
  return {
    id: crypto.randomUUID(), fullName, username, ...hashPassword(password),
    createdAt: new Date().toISOString(), favorites: [], visited: [], activity: [],
  };
}
if (!users.some((u) => u.username === "demo")) {
  users.push(newUser("Demo Traveler", "demo", "demo1234"));
  saveUsers();
}
const publicUser = ({ hash, salt, ...rest }) => rest;
function logActivity(user, type, id) {
  user.activity = [{ type, id, at: new Date().toISOString() }, ...user.activity].slice(0, ACTIVITY_LIMIT);
}

// ---------- sessions (in memory: restarting the server logs everyone out) ----------
const sessions = new Map(); // token -> { userId, expires }
function startSession(res, user) {
  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(token, { userId: user.id, expires: Date.now() + SESSION_MS });
  res.setHeader("Set-Cookie", `bv_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MS / 1000}`);
}
function endSession(req, res) {
  const token = readCookie(req, "bv_session");
  if (token) sessions.delete(token);
  res.setHeader("Set-Cookie", "bv_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
}
function readCookie(req, name) {
  const m = (req.headers.cookie || "").split(/;\s*/).find((c) => c.startsWith(name + "="));
  return m ? m.slice(name.length + 1) : null;
}
function currentUser(req) {
  const s = sessions.get(readCookie(req, "bv_session"));
  if (!s) return null;
  if (s.expires < Date.now()) { sessions.delete(readCookie(req, "bv_session")); return null; }
  return users.find((u) => u.id === s.userId) || null;
}

// ---------- tiny helpers ----------
class HttpError extends Error { constructor(status, message, field) { super(message); this.status = status; this.field = field; } }
const send = (res, status, body) => {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
};
function readJson(req) {
  return new Promise((resolve, reject) => {
    if (!/^application\/json/i.test(req.headers["content-type"] || "")) return reject(new HttpError(415, "Send JSON."));
    let size = 0; const chunks = [];
    req.on("data", (c) => { size += c.length; if (size > 100_000) { reject(new HttpError(413, "Request too large.")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString() || "{}")); } catch { reject(new HttpError(400, "Invalid JSON.")); } });
    req.on("error", reject);
  });
}
const str = (v, max = 100) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// crude brute-force guard: 8 failed logins per minute per IP
const failures = new Map();
function checkRate(ip) {
  const now = Date.now(), recent = (failures.get(ip) || []).filter((t) => now - t < 60_000);
  failures.set(ip, recent);
  if (recent.length >= 8) throw new HttpError(429, "Too many attempts. Wait a minute and try again.");
}
const noteFailure = (ip) => failures.get(ip)?.push(Date.now());

// ---------- AI travel assistant ----------
async function handleAssistantRequest(req, res) {
  try {
    const { message, history = [], activePlaceId = null } = await readJson(req);
    if (!message || typeof message !== "string" || !message.trim()) {
      return send(res, 400, { error: "Message is required." });
    }

    const { items: contextItems } = basudStore.retrieve(message, {
      activePlaceId,
      topK: 8,
    });

    const contextBlock = contextItems
      .map((item) => `- [ID: ${item.id}] ${item.text}`)
      .join("\n");

    const systemInstruction = `
You are the BasudVista travel assistant for Basud, Camarines Norte.
Rules:
1. Answer using ONLY the retrieved local records below. Do not invent places outside this list.
2. If a detail (like exact opening hours, admission fees, or shelter status) is not in the records, say that it is not listed in the current BasudVista dataset rather than guessing.
3. For routes or itineraries, group nearby stops logically and mention why each stop fits the request.
4. Keep responses concise, practical, and friendly.

Retrieved Local Records:
${contextBlock || "(No matching local records found.)"}
`.trim();

    const contents = [
      ...history
        .filter((m) => m && (m.role === "user" || m.role === "model") && typeof m.text === "string")
        .slice(-6)
        .map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
      { role: "user", parts: [{ text: message.trim() }] },
    ];

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents,
      config: {
        systemInstruction,
        temperature: 0.3,
      },
    });

    return send(res, 200, {
      reply: response.text || "I couldn't generate a response right now.",
      referencedPlaces: contextItems.map(({ id, name, category, coords }) => ({
        id,
        name,
        category,
        coords,
      })),
    });
  } catch (err) {
    if (err instanceof HttpError) return send(res, err.status, { error: err.message, field: err.field });
    console.error("Assistant error:", err);
    return send(res, 500, { error: "Failed to process travel assistant request." });
  }
}

// ---------- API ----------
async function handleApi(req, res, pathname) {
  const method = req.method;
  if (pathname === "/api/health" && method === "GET") return send(res, 200, { ok: true, app: "basudvista" });

  if (pathname === "/api/register" && method === "POST") {
    const b = await readJson(req);
    const fullName = str(b.fullName), username = str(b.username, 24), password = typeof b.password === "string" ? b.password : "";
    if (!fullName) throw new HttpError(400, "Enter your full name.", "fullName");
    if (!/^[a-zA-Z0-9._-]{3,24}$/.test(username)) throw new HttpError(400, "Use 3 to 24 letters, numbers, dots, dashes or underscores.", "username");
    if (password.length < 6 || password.length > 200) throw new HttpError(400, "Use at least 6 characters.", "password");
    if (users.some((u) => u.username.toLowerCase() === username.toLowerCase())) throw new HttpError(409, "That username is taken. Try another.", "username");
    const user = newUser(fullName, username, password);
    logActivity(user, "join");
    users.push(user); saveUsers(); startSession(res, user);
    return send(res, 201, { user: publicUser(user) });
  }

  if (pathname === "/api/login" && method === "POST") {
    const ip = req.socket.remoteAddress || "?";
    checkRate(ip);
    const b = await readJson(req);
    const username = str(b.username, 24), password = typeof b.password === "string" ? b.password : "";
    const user = users.find((u) => u.username.toLowerCase() === username.toLowerCase());
    if (!user) { noteFailure(ip); throw new HttpError(401, "No account with that username.", "username"); }
    if (!checkPassword(user, password)) { noteFailure(ip); throw new HttpError(401, "Wrong password.", "password"); }
    logActivity(user, "login"); saveUsers(); startSession(res, user);
    return send(res, 200, { user: publicUser(user) });
  }

  if (pathname === "/api/logout" && method === "POST") { endSession(req, res); return send(res, 200, { ok: true }); }

  // everything below needs a logged-in user
  const user = currentUser(req);
  if (!user) throw new HttpError(401, "Please log in.");

  if (pathname === "/api/me" && method === "GET") return send(res, 200, { user: publicUser(user) });

  if (pathname === "/api/me" && method === "PATCH") {
    const b = await readJson(req);
    const fullName = str(b.fullName);
    if (!fullName) throw new HttpError(400, "Enter your full name.", "fullName");
    if (b.newPassword) {
      if (typeof b.newPassword !== "string" || b.newPassword.length < 6) throw new HttpError(400, "Use at least 6 characters.", "newPassword");
      if (!checkPassword(user, typeof b.currentPassword === "string" ? b.currentPassword : "")) throw new HttpError(403, "Current password is wrong.", "currentPassword");
      Object.assign(user, hashPassword(b.newPassword));
    }
    user.fullName = fullName; saveUsers();
    return send(res, 200, { user: publicUser(user) });
  }

  if (pathname === "/api/me" && method === "DELETE") {
    users = users.filter((u) => u.id !== user.id); saveUsers(); endSession(req, res);
    return send(res, 200, { ok: true });
  }

  const m = pathname.match(/^\/api\/me\/(favorites|visited)\/([\w-]+)$/);
  if (m && method === "PUT") {
    const [, kind, destId] = m;
    if (!destinationIds.has(destId)) throw new HttpError(404, "Unknown destination.");
    const on = Boolean((await readJson(req)).on);
    if (kind === "favorites") {
      user.favorites = user.favorites.filter((id) => id !== destId);
      if (on) user.favorites.push(destId);
      logActivity(user, on ? "favorite" : "unfavorite", destId);
    } else {
      user.visited = user.visited.filter((v) => v.id !== destId);
      if (on) user.visited.unshift({ id: destId, at: new Date().toISOString() });
      logActivity(user, on ? "visit" : "unvisit", destId);
    }
    saveUsers();
    return send(res, 200, { user: publicUser(user) });
  }

  throw new HttpError(404, "Not found.");
}

// ---------- static files ----------
function serveStatic(req, res, pathname) {
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405); return res.end(); }
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { res.writeHead(400); return res.end(); }
  if (rel.endsWith("/")) rel += "index.html";
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end("Forbidden"); }
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }); return res.end("Not found"); }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Content-Length": stat.size,
      "Cache-Control": ext === ".png" && rel.startsWith("/tiles/") ? "public, max-age=604800" : "no-cache",
      "X-Content-Type-Options": "nosniff",
    });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  try {
    if (pathname === "/data/photos.json") return send(res, 200, scanPhotos(PUBLIC).photos); // live: drop photos in a folder and refresh
    if (pathname === "/api/assistant" && req.method === "POST") return await handleAssistantRequest(req, res);
    if (pathname.startsWith("/api/")) await handleApi(req, res, pathname);
    else serveStatic(req, res, pathname === "/" ? "/index.html" : pathname);
  } catch (err) {
    if (err instanceof HttpError) return send(res, err.status, { error: err.message, field: err.field });
    console.error(err);
    send(res, 500, { error: "Something went wrong on the server." });
  }
});

server.listen(PORT, () => {
  console.log(`\nBasudVista is running.\n\n  On this computer:  http://localhost:${PORT}`);
  for (const addrs of Object.values(os.networkInterfaces()))
    for (const a of addrs || []) if (a.family === "IPv4" && !a.internal) console.log(`  On your network:   http://${a.address}:${PORT}   (phones on the same Wi-Fi)`);
  console.log("\nDemo login: demo / demo1234     Stop the server with Ctrl+C\n");
});