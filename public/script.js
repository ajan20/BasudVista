// BasudVista: all JavaScript in one file.
(function () {
"use strict";

// ==========================================================================
// 1. SHARED HELPERS: icons, category names, search scoring, card templates
// ==========================================================================


const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  heart: '<path d="M12 20.5s-7.5-4.7-9.6-9.4A5.4 5.4 0 0 1 12 6.2a5.4 5.4 0 0 1 9.6 4.9c-2.1 4.7-9.6 9.4-9.6 9.4z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  pin: '<path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  locate: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 6.1A9.8 9.8 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.5 7.6A16.5 16.5 0 0 0 2 12s3.6 7 10 7a9.6 9.6 0 0 0 4.2-1"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  beaches: '<path d="M2 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 20c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2"/><circle cx="16.5" cy="6.5" r="3"/>',
  resorts: '<path d="M3 12a9 9 0 0 1 18 0z"/><path d="M12 12v7a2 2 0 0 0 4 0"/>',
  food: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 2-3 5-3 8h3v10"/>',
  shops: '<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/>',
  landmarks: '<path d="M6 21V4M6 4h11l-2 4 2 4H6"/>',
  parks: '<path d="M12 3 6 12h4l-4 6h12l-4-6h4z"/><path d="M12 18v3"/>',
  lodging: '<path d="M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="1.5"/>',
  services: '<path d="M4 21V9l8-5 8 5v12M9 21v-6h6v6"/>',
  worship: '<path d="M12 3v4M10 5h4M5 21V12l7-5 7 5v9z"/>',
  schools: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',
  calendar: '<rect x="4" y="5" width="16" height="16" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  offline: '<path d="M12 3v12m0 0-4-4m4 4 4-4M5 20h14"/>',
};
const icon = (name, cls = "") =>
  `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.pin}</svg>`;

// Names only. The colors of each category live in css/components.css ([data-cat="beaches"] ...).
const CATEGORIES = {
  beaches: { label: "Beaches" },
  resorts: { label: "Resorts & views" },
  food: { label: "Food & cafes" },
  shops: { label: "Shops" },
  landmarks: { label: "Landmarks" },
  parks: { label: "Parks & sports" },
  lodging: { label: "Lodging" },
  services: { label: "Public services" },
  worship: { label: "Places of worship" },
  schools: { label: "Schools" },
};
// Categories that appear as destination filters (the rest only appear on the map)
const DEST_CATEGORIES = ["beaches", "resorts", "food", "landmarks", "shops"];
const catMeta = (key) => CATEGORIES[key] || { label: key };

function formatDate(iso, opts = { month: "short", day: "numeric", year: "numeric" }) {
  try { return new Date(iso).toLocaleDateString("en-PH", opts); } catch { return ""; }
}

function toast(msg) {
  document.querySelector(".toast")?.remove();
  const el = document.createElement("div");
  el.className = "toast"; el.setAttribute("role", "status"); el.textContent = msg;
  document.body.append(el);
  setTimeout(() => el.remove(), 2600);
}

// --- Geo + search helpers (ported from MapLocation.kt) ---
function distanceKm(aLat, aLng, bLat, bLng) {
  const R = 6371, rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat), dLng = rad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const formatKm = (km) => (km < 1 ? `${Math.round(km * 10) * 100} m` : `${km.toFixed(1)} km`);

function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}
/** Lower = better match. Same ranking as calculateSearchScore() in the Android app. */
function searchScore(query, name, category) {
  const q = query.toLowerCase().trim(), n = name.toLowerCase(), c = category.toLowerCase();
  if (n === q) return 0;
  if (n.includes(q)) return 1;
  if (c.includes(q)) return 2;
  return levenshtein(q, n) + 5;
}
/** Simple filter: every word of the query must appear in the name, area or category label. */
function matchesQuery(query, ...fields) {
  const hay = fields.join(" ").toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

// --- Cards ---
function artHtml(cat, cls = "art") {
  return `<div class="${cls}" data-cat="${esc(cat)}" role="img" aria-label="${esc(catMeta(cat).label)}">${icon(cat)}</div>`;
}
function mediaHtml(dest, { eager = false } = {}) {
  return dest.image
    ? `<img src="${esc(dest.image)}" alt="${esc(dest.name)}" ${eager ? "" : 'loading="lazy"'}>`
    : artHtml(dest.category);
}
const favButton = (dest, isFav) =>
  `<button class="fav" type="button" data-fav="${esc(dest.id)}" aria-pressed="${isFav}" aria-label="${isFav ? "Remove" : "Save"} ${esc(dest.name)} ${isFav ? "from" : "to"} favorites">${icon("heart")}</button>`;
const badge = (key, extra = "") =>
  `<span class="badge ${extra}" data-cat="${esc(key)}"><span class="dot"></span>${esc(catMeta(key).label)}</span>`;

function destCard(d, favs = new Set()) {
  return `<article class="card">
    <div class="card-media">${mediaHtml(d)}${badge(d.category, "badge--onphoto")}${favButton(d, favs.has(d.id))}</div>
    <div class="card-body">
      <h3><a class="stretch" href="#/destination/${encodeURIComponent(d.id)}">${esc(d.name)}</a></h3>
      <p>${esc(d.short)}</p>
      <span class="btn btn--ghost btn--small">View details</span>
    </div>
  </article>`;
}

// ==========================================================================
// 2. DATA + ACCOUNTS: loads destinations/photos/map points; register, login, favorites, visited.
//    Two modes: "server" (node server.js) or "local" (browser localStorage, for any static server)
// ==========================================================================


const USERS_KEY = "bv_users";
const SESSION_KEY = "bv_session";
const ACTIVITY_LIMIT = 30;

let mode = "local";

class ApiError extends Error {
  constructor(message, field) { super(message); this.field = field; }
}

const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage blocked */ } },
  remove(key) { try { localStorage.removeItem(key); } catch { /* ignore */ } },
};

// ---------- validation (the server repeats the same rules) ----------
function validate({ fullName, username, password }, { needName = false } = {}) {
  if (needName && !fullName?.trim()) throw new ApiError("Enter your full name.", "fullName");
  if (!username?.trim()) throw new ApiError("Enter a username.", "username");
  if (needName && !/^[a-zA-Z0-9._-]{3,24}$/.test(username.trim()))
    throw new ApiError("Use 3 to 24 letters, numbers, dots, dashes or underscores.", "username");
  if (!password) throw new ApiError("Enter a password.", "password");
  if (needName && password.length < 6) throw new ApiError("Use at least 6 characters.", "password");
}

// ---------- local-mode helpers ----------
async function hashPassword(password, salt) {
  if (globalThis.crypto?.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${password}`));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  let h = 5381; // very weak fallback for non-secure origins (e.g. http://192.168.x.x). Demo only.
  for (const c of `${salt}:${password}`) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0;
  return "x" + h.toString(16);
}
const randomId = () => (globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + Math.random().toString(16).slice(2));
const publicUser = ({ hash, salt, ...rest }) => rest;

function logActivity(user, type, id) {
  user.activity = [{ type, id, at: new Date().toISOString() }, ...(user.activity || [])].slice(0, ACTIVITY_LIMIT);
}
function saveUser(user) {
  const users = store.get(USERS_KEY, []);
  const i = users.findIndex((u) => u.id === user.id);
  if (i >= 0) users[i] = user; else users.push(user);
  store.set(USERS_KEY, users);
}
function localCurrent() {
  const id = store.get(SESSION_KEY, null);
  return id ? store.get(USERS_KEY, []).find((u) => u.id === id) || null : null;
}

async function seedLocalDemo() {
  if (store.get(USERS_KEY, []).length) return;
  const salt = randomId();
  saveUser({
    id: randomId(), fullName: "Demo Traveler", username: "demo", salt, hash: await hashPassword("demo1234", salt),
    createdAt: new Date().toISOString(), favorites: [], visited: [], activity: [],
  });
}

// ---------- server-mode helper ----------
async function call(method, url, body) {
  let res;
  try {
    res = await fetch(url, {
      method, credentials: "same-origin",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch { throw new ApiError("Cannot reach the server. Is it still running?"); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || "Something went wrong.", data.field);
  return data;
}

// ---------- public API ----------
const cache = {};
const loadJson = (url) => (cache[url] ??= fetch(url).then((r) => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); }));

const Api = {
  get mode() { return mode; },

  async init() {
    try {
      const r = await fetch("api/health", { cache: "no-store" });
      const j = r.ok ? await r.json() : null;
      if (j?.app === "basudvista") mode = "server";
    } catch { /* no server: stay in local mode */ }
    if (mode === "local") await seedLocalDemo();
    return mode;
  },

  // Destinations + the photos found in img/destinations/<id>/ (see data/photos.json)
  invalidate() { cache.dests = undefined; },

  destinations: () => (cache.dests ??= (async () => {
    const [list, photos] = await Promise.all([
      loadJson("data/destinations.json"),
      fetch("data/photos.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
    ]);
    return list.map((d) => {
      const images = photos[d.id]?.length ? photos[d.id] : d.image ? [d.image] : [];
      return { ...d, images, image: images[0] || null };
    });
  })()),
  poi: () => loadJson("data/poi.geojson"),
  async destination(id) { return (await this.destinations()).find((d) => d.id === id) || null; },

  async me() {
    if (mode === "server") {
      try { return (await call("GET", "api/me")).user; } catch { return null; }
    }
    const u = localCurrent();
    return u ? publicUser(u) : null;
  },

  async register(input) {
    validate(input, { needName: true });
    const fullName = input.fullName.trim(), username = input.username.trim();
    if (mode === "server") return (await call("POST", "api/register", { fullName, username, password: input.password })).user;
    const users = store.get(USERS_KEY, []);
    if (users.some((u) => u.username.toLowerCase() === username.toLowerCase())) throw new ApiError("That username is taken. Try another.", "username");
    const salt = randomId();
    const user = { id: randomId(), fullName, username, salt, hash: await hashPassword(input.password, salt), createdAt: new Date().toISOString(), favorites: [], visited: [], activity: [] };
    logActivity(user, "join");
    saveUser(user); store.set(SESSION_KEY, user.id);
    return publicUser(user);
  },

  async login(input) {
    validate(input);
    const username = input.username.trim();
    if (mode === "server") return (await call("POST", "api/login", { username, password: input.password })).user;
    const user = store.get(USERS_KEY, []).find((u) => u.username.toLowerCase() === username.toLowerCase());
    if (!user) throw new ApiError("No account with that username.", "username");
    if ((await hashPassword(input.password, user.salt)) !== user.hash) throw new ApiError("Wrong password.", "password");
    logActivity(user, "login"); saveUser(user); store.set(SESSION_KEY, user.id);
    return publicUser(user);
  },

  async logout() {
    if (mode === "server") { try { await call("POST", "api/logout", {}); } catch { /* ignore */ } return; }
    store.remove(SESSION_KEY);
  },

  async setFavorite(destId, on) {
    if (mode === "server") return (await call("PUT", `api/me/favorites/${encodeURIComponent(destId)}`, { on })).user;
    const u = localCurrent(); if (!u) throw new ApiError("Please log in again.");
    const set = new Set(u.favorites); on ? set.add(destId) : set.delete(destId);
    u.favorites = [...set]; logActivity(u, on ? "favorite" : "unfavorite", destId); saveUser(u);
    return publicUser(u);
  },

  async setVisited(destId, on) {
    if (mode === "server") return (await call("PUT", `api/me/visited/${encodeURIComponent(destId)}`, { on })).user;
    const u = localCurrent(); if (!u) throw new ApiError("Please log in again.");
    u.visited = u.visited.filter((v) => v.id !== destId);
    if (on) u.visited.unshift({ id: destId, at: new Date().toISOString() });
    logActivity(u, on ? "visit" : "unvisit", destId); saveUser(u);
    return publicUser(u);
  },

  async updateProfile({ fullName, currentPassword, newPassword }) {
    if (!fullName?.trim()) throw new ApiError("Enter your full name.", "fullName");
    if (newPassword && newPassword.length < 6) throw new ApiError("Use at least 6 characters.", "newPassword");
    if (mode === "server") return (await call("PATCH", "api/me", { fullName: fullName.trim(), currentPassword, newPassword })).user;
    const u = localCurrent(); if (!u) throw new ApiError("Please log in again.");
    if (newPassword) {
      if ((await hashPassword(currentPassword || "", u.salt)) !== u.hash) throw new ApiError("Current password is wrong.", "currentPassword");
      u.salt = randomId(); u.hash = await hashPassword(newPassword, u.salt);
    }
    u.fullName = fullName.trim(); saveUser(u);
    return publicUser(u);
  },

  async deleteAccount() {
    if (mode === "server") { await call("DELETE", "api/me"); return; }
    const id = store.get(SESSION_KEY, null);
    store.set(USERS_KEY, store.get(USERS_KEY, []).filter((u) => u.id !== id));
    store.remove(SESSION_KEY);
  },
};

// ==========================================================================
// 3. MAP KIT: loads Leaflet, your offline tiles, pin icons
// ==========================================================================


const LEAFLET_VERSION = "1.9.4";
const BASUD_CENTER = [14.045, 122.99];
const BLANK_TILE = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src; s.onload = resolve; s.onerror = () => { s.remove(); reject(new Error(`Could not load ${src}`)); };
    document.head.append(s);
  });
}
function loadCss(href) {
  return new Promise((resolve) => {
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.href = href; l.onload = resolve; l.onerror = () => { l.remove(); resolve(); };
    document.head.append(l);
  });
}

let leafletPromise;
function loadLeaflet() {
  leafletPromise ??= (async () => {
    if (window.L) return window.L;
    const cdn = `https://unpkg.com/leaflet@${LEAFLET_VERSION}/dist/`;
    for (const base of ["vendor/leaflet/", cdn]) {
      try {
        await loadScript(base + "leaflet.js");
        await loadCss(base + "leaflet.css");
        if (window.L) return window.L;
      } catch { /* try the next source */ }
    }
    throw new Error("Leaflet could not be loaded");
  })();
  return leafletPromise;
}

const mapOptions = (extra = {}) => ({
  center: BASUD_CENTER, zoom: 13, minZoom: 12, maxZoom: 18, zoomControl: false,
  maxBounds: [[13.85, 122.8], [14.2, 123.2]], maxBoundsViscosity: 0.8, ...extra,
});

/** Tiles from public/tiles (exported from the app's Layer.sqlite). Missing tiles fall back to online OSM. */
function baseTileLayer(L) {
  const layer = L.tileLayer("tiles/{z}/{x}/{y}.png", {
    minZoom: 12, maxZoom: 18, maxNativeZoom: 16,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  });
  layer.on("tileerror", (e) => {
    const tile = e.tile;
    if (tile.dataset.fallback) { tile.src = BLANK_TILE; return; } // online tile failed too: leave it empty
    tile.dataset.fallback = "1";
    const { x, y, z } = e.coords;
    tile.src = `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
  });
  return layer;
}

/** Round teardrop pin, colored by category. */
function pinIcon(L, category, { small = false } = {}) {
  const size = small ? 24 : 36;
  return L.divIcon({
    className: "",
    html: `<div class="pin ${small ? "pin--sm" : ""}" data-cat="${category}">${icon(category)}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, small ? 29 : 43],
    popupAnchor: [0, small ? -30 : -44],
  });
}

const directionsUrl = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

// ==========================================================================
// 4. THE APP: shared state, page chrome (header/footer), small utilities
// ==========================================================================

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];

const state = { user: null };   // the logged-in user (or null)
const views = {};               // one entry per screen: { enter(params, args), leave() }

/** Change screen. `replace` swaps the current history entry instead of adding one. */
function go(path, { replace = false } = {}) {
  if (replace) location.replace("#" + path); else location.hash = "#" + path;
}
function safeNext(next) {   // only allow redirects to our own screens
  return typeof next === "string" && /^\/[A-Za-z0-9/_\-?=&%.,+]*$/.test(next) && !next.startsWith("/login") ? next : "/";
}
const hydrateIcons = () => $$("[data-icon]").forEach((el) => { el.innerHTML = icon(el.dataset.icon); });

function updateChrome() {
  const u = state.user;
  $("#user-area").hidden = !u;
  if (u) {
    $("#user-avatar").textContent = (u.fullName.trim()[0] || "?").toUpperCase();
    $("#user-name").textContent = u.fullName.split(" ")[0];
  }
  $("#storage-note").textContent = "Accounts stored " + (Api.mode === "server" ? "on the server" : "in this browser only");
}

function initChrome() {
  hydrateIcons();
  $("#burger").addEventListener("click", () => {
    const open = $("#nav").classList.toggle("is-open");
    $("#burger").setAttribute("aria-expanded", open);
  });
  $$("[data-logout]").forEach((b) => b.addEventListener("click", async () => {
    await Api.logout(); state.user = null; updateChrome(); go("/login", { replace: true });
  }));
  $("#skip-link").addEventListener("click", (e) => { e.preventDefault(); $("#main").focus(); });
  $("#head-search").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = $("#head-search-input").value.trim();
    $("#head-search-input").value = "";
    go("/destinations" + (q ? "?q=" + encodeURIComponent(q) : ""));
  });
}

/** One click handler for every heart button inside `root`. */
function bindFavs(root, onChange) {
  root.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-fav]");
    if (!btn) return;
    e.preventDefault(); e.stopPropagation();
    const on = btn.getAttribute("aria-pressed") !== "true";
    try {
      state.user = await Api.setFavorite(btn.dataset.fav, on);
      syncFavButtons(root);
      toast(on ? "Saved to favorites" : "Removed from favorites");
      onChange?.();
    } catch (err) { toast(err.message); }
  });
}
function syncFavButtons(root) {
  const favs = new Set(state.user.favorites);
  $$("[data-fav]", root).forEach((b) => {
    const on = favs.has(b.dataset.fav);
    const name = b.getAttribute("aria-label").replace(/^(Save|Remove) /, "").replace(/ (to|from) favorites$/, "");
    b.setAttribute("aria-pressed", on);
    b.setAttribute("aria-label", `${on ? "Remove" : "Save"} ${name} ${on ? "from" : "to"} favorites`);
  });
}

// ==========================================================================
// SCREEN 1: LOGIN  (#/login)
// ==========================================================================
function initLogin() {
  const form = $("#auth-form"), formError = $("#auth-form-error"), submit = $("#auth-submit");
  let tab = "login", nextPath = "/";

  function clearErrors() {
    formError.hidden = true;
    $$("[data-error]", form).forEach((e) => (e.textContent = ""));
    $$(".input", form).forEach((i) => i.removeAttribute("aria-invalid"));
  }
  function showError(err) {
    clearErrors();
    const slot = err.field && $(`[data-error="${err.field}"]`, form);
    if (slot) {
      slot.textContent = err.message;
      const input = $("#auth-" + err.field); input?.setAttribute("aria-invalid", "true"); input?.focus();
    } else { formError.textContent = err.message; formError.hidden = false; }
  }
  function setTab(next) {
    tab = next;
    const reg = tab === "register";
    $("#tab-login").setAttribute("aria-selected", !reg);
    $("#tab-register").setAttribute("aria-selected", reg);
    $$('[data-only="register"]').forEach((el) => (el.hidden = !reg));
    $("#auth-title").textContent = reg ? "Join BasudVista" : "Welcome back";
    $("#auth-subtitle").textContent = reg ? "Make an account to save places and track your visits." : "Log in to continue to BasudVista.";
    submit.textContent = reg ? "Create account" : "Log in";
    $("#auth-password").autocomplete = reg ? "new-password" : "current-password";
    clearErrors();
  }

  // show / hide password
  $$("[data-toggle]").forEach((btn) => {
    const input = $("#" + btn.dataset.toggle);
    btn.innerHTML = icon("eye");
    btn.addEventListener("click", () => {
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.innerHTML = icon(show ? "eyeOff" : "eye");
      btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
    });
  });

  async function run(action) {
    submit.disabled = true;
    try {
      state.user = await action();
      updateChrome();
      go(nextPath, { replace: true });
    } catch (err) {
      showError(err instanceof ApiError ? err : new ApiError("Something went wrong. Try again."));
    } finally { submit.disabled = false; }
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const data = {
      fullName: $("#auth-fullName").value, username: $("#auth-username").value,
      password: $("#auth-password").value, confirm: $("#auth-confirm").value,
    };
    run(async () => {
      if (tab === "register") {
        if (data.password !== data.confirm) throw new ApiError("Passwords do not match.", "confirm");
        return Api.register(data);
      }
      return Api.login(data);
    });
  });
  $("#tab-login").addEventListener("click", () => setTab("login"));
  $("#tab-register").addEventListener("click", () => setTab("register"));
  $("#auth-demo").addEventListener("click", () => run(() => Api.login({ username: "demo", password: "demo1234" })));

  views.login = {
    async enter(params) {
      nextPath = safeNext(params.get("next"));
      form.reset();
      $$("[data-toggle]").forEach((b) => { $("#" + b.dataset.toggle).type = "password"; b.innerHTML = icon("eye"); });
      setTab(params.get("tab") === "register" ? "register" : "login");
      $("#auth-mode-note").textContent = Api.mode === "server" ? "" : "Demo mode: accounts are saved in this browser only.";
      // the pictures on the left come from the photo folders
      try {
        const withPhotos = (await Api.destinations()).filter((d) => d.image);
        [["#auth-a", withPhotos[0]], ["#auth-b", withPhotos[1]]].forEach(([sel, d]) => {
          $(sel).hidden = !d; if (d) { $(sel).src = d.image; }
        });
        $("#auth-photos").hidden = !withPhotos.length;
      } catch { $("#auth-photos").hidden = true; }
    },
  };
}

// ==========================================================================
// SCREEN 2: HOME  (#/)
// ==========================================================================
function initHome() {
  $("#plan-category").insertAdjacentHTML("beforeend", DEST_CATEGORIES.map((k) => `<option value="${k}">${esc(catMeta(k).label)}</option>`).join(""));
  bindFavs($("#featured"));

  // The trip form sends the same inputs as the Android "Find destinations" form to the map
  $("#plan").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = new FormData(e.target), params = new URLSearchParams();
    for (const key of ["q", "category", "type", "date"]) if (f.get(key)) params.set(key, f.get(key).trim());
    const interests = f.getAll("interest");
    if (interests.length) params.set("interests", interests.join(","));
    go("/map" + (params.size ? "?" + params : ""));
  });

  views.home = {
    async enter() {
      const [dests, poi] = await Promise.all([Api.destinations(), Api.poi()]);
      const today = new Date(); today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
      $("#plan-date").min = today.toISOString().slice(0, 10);

      // Pictures come from the photo folders. No photos yet: show the logo instead.
      const withPhotos = dests.filter((d) => d.image).sort((a, b) => Number(!!b.featured) - Number(!!a.featured));
      const featured = (withPhotos.length ? withPhotos : dests.filter((d) => d.featured)).slice(0, 3);
      [["#hero-a", withPhotos[0]], ["#hero-b", withPhotos[1]]].forEach(([sel, d]) => {
        $(sel).hidden = !d; if (d) { $(sel).src = d.image; $(sel).alt = d.name; }
      });
      $("#hero-logo").hidden = Boolean(withPhotos[0]);

      const favs = new Set(state.user.favorites);
      $("#featured").innerHTML = featured.map((d) => `
        <div class="feature-wrap">
          <a class="feature" href="#/destination/${encodeURIComponent(d.id)}">
            ${d.image ? `<img src="${esc(d.image)}" alt="" loading="lazy">` : artHtml(d.category)}
            <div class="feature-body">
              ${badge(d.category)}
              <h3>${esc(d.name)}</h3>
              <p>${esc(d.short)}</p>
            </div>
          </a>
          ${favButton(d, favs.has(d.id))}
        </div>`).join("");
      const credits = [...new Set(featured.filter((d) => d.image).map((d) => d.credit).filter(Boolean))];
      $("#credits").textContent = credits.length ? "Photos: " + credits.join(", ") : "";

      const counts = Object.fromEntries(DEST_CATEGORIES.map((k) => [k, dests.filter((d) => d.category === k).length]));
      $("#cats").innerHTML = DEST_CATEGORIES.filter((k) => counts[k]).map((k) => `
        <a class="cat" data-cat="${k}" href="#/destinations?category=${k}">
          <span class="ico">${icon(k)}</span>
          <span><strong>${esc(catMeta(k).label)}</strong><span>${counts[k]} ${counts[k] === 1 ? "place" : "places"}</span></span>
        </a>`).join("");
      $("#map-stat").textContent = `${poi.features.length + dests.length} places pinned on the map of Basud, from beaches and resorts to eateries, shops and public services.`;
    },
  };
}

// ==========================================================================
// SCREEN 3: DESTINATIONS  (#/destinations?q=...&category=...)
// ==========================================================================
function initDestinations() {
  let dests = [], query = "", category = "";
  $("#dest-search-icon").innerHTML = icon("search");

  function render() {
    const list = dests
      .filter((d) => (!category || d.category === category) && matchesQuery(query, d.name, d.area, d.short, catMeta(d.category).label))
      .sort((a, b) => Number(!!b.image) - Number(!!a.image) || a.name.localeCompare(b.name));   // places with photos first
    const favs = new Set(state.user.favorites);
    $("#dest-count").textContent = `${list.length} ${list.length === 1 ? "place" : "places"}`;
    $("#dest-grid").innerHTML = list.length
      ? list.map((d) => destCard(d, favs)).join("")
      : `<div class="empty"><h3>No places match “${esc(query)}”</h3><p>Try a shorter name, or clear the filters to see every destination.</p><button class="btn btn--ghost btn--small" type="button" id="dest-clear">Clear filters</button></div>`;
    const p = new URLSearchParams();
    if (query) p.set("q", query);
    if (category) p.set("category", category);
    history.replaceState(null, "", "#/destinations" + (p.size ? "?" + p : ""));   // keep the address shareable
  }

  $("#dest-search").addEventListener("input", (e) => { query = e.target.value.trim(); render(); });
  $("#dest-chips").addEventListener("change", (e) => { category = e.target.value; render(); });
  $("#dest-grid").addEventListener("click", (e) => {
    if (!e.target.closest("#dest-clear")) return;
    query = ""; category = ""; $("#dest-search").value = ""; $("#dest-chips input[value='']").checked = true; render();
  });
  bindFavs($("#dest-grid"));

  views.destinations = {
    async enter(params) {
      dests = await Api.destinations();
      query = params.get("q") || "";
      category = DEST_CATEGORIES.includes(params.get("category")) ? params.get("category") : "";
      $("#dest-search").value = query;
      const keys = DEST_CATEGORIES.filter((k) => dests.some((d) => d.category === k));
      $("#dest-chips").innerHTML = [["", "All"], ...keys.map((k) => [k, catMeta(k).label])].map(([k, label]) =>
        `<label class="pill"><input type="radio" name="dest-cat" value="${k}" ${k === category ? "checked" : ""}><span>${esc(label)}</span></label>`).join("");
      render();
    },
  };
}

// ==========================================================================
// SCREEN 4: DESTINATION DETAIL  (#/destination/<id>)
// ==========================================================================
function initDetail() {
  let miniMap = null;
  const stopMini = () => { miniMap?.remove(); miniMap = null; };

  views.destination = {
    leave: stopMini,
    async enter(params, args) {
      stopMini();
      const id = decodeURIComponent(args[0] || "");
      const [dest, poi] = await Promise.all([Api.destination(id), Api.poi()]);
      const view = $("#detail-view");

      if (!dest) {
        document.title = "Destination not found · BasudVista";
        view.innerHTML = `<div class="wrap not-found"><div class="empty"><h1>We could not find that place</h1><p>The link may be old. Pick a destination from the list instead.</p><a class="btn" href="#/destinations">Browse destinations</a></div></div>`;
        return;
      }
      document.title = `${dest.name} · BasudVista`;
      const m = catMeta(dest.category);
      const images = dest.images?.length ? dest.images : dest.image ? [dest.image] : [];

      // places within 2 km, from the map data
      const nearby = poi.features
        .map((f) => ({ p: f.properties, km: distanceKm(dest.lat, dest.lng, f.geometry.coordinates[1], f.geometry.coordinates[0]) }))
        .filter((x) => x.km <= 2 && !["schools", "worship"].includes(x.p.category))
        .sort((a, b) => a.km - b.km).slice(0, 5);

      view.innerHTML = `
        <section class="detail-hero">
          <div class="media" id="detail-media">${mediaHtml(dest, { eager: true })}</div>
          <div class="title"><div class="wrap">
            <div class="badges">${badge(dest.category)}${dest.area ? `<span class="badge">${icon("pin")} ${esc(dest.area)}</span>` : ""}${(dest.travel || []).map((t) => `<span class="badge">${esc(t)}</span>`).join("")}</div>
            <h1>${esc(dest.name)}</h1>
          </div></div>
        </section>
        ${images.length > 1 ? `<div class="wrap"><div class="thumbs" role="group" aria-label="Photos of ${esc(dest.name)}">${images.map((src, n) => `<button type="button" data-photo="${n}" aria-label="Show photo ${n + 1}" aria-current="${n === 0}"><img src="${esc(src)}" alt=""></button>`).join("")}</div></div>` : ""}
        <div class="wrap detail">
          <div class="stack">
            <section><h2>About this place</h2><p class="about">${esc(dest.description)}</p></section>
            ${dest.highlights?.length ? `<section><h2>Good to know</h2><ul class="highlights">${dest.highlights.map((h) => `<li>${icon("check")}<span>${esc(h)}</span></li>`).join("")}</ul></section>` : ""}
            ${nearby.length ? `<section><h2>Nearby on the map</h2><ul class="nearby">${nearby.map((n) => `<li><a href="#/map?focus=${encodeURIComponent(n.p.id)}"><span><strong>${esc(n.p.name)}</strong><br><small>${esc(catMeta(n.p.category).label)}</small></span><small>${formatKm(n.km)}</small></a></li>`).join("")}</ul></section>` : ""}
            ${dest.credit && images.length ? `<p class="photo-credit">Photo: ${esc(dest.credit)}</p>` : ""}
          </div>
          <aside class="stack" aria-label="Actions">
            <div class="panel">
              <button class="btn btn--ghost" type="button" id="detail-fav">${icon("heart")}<span></span></button>
              <button class="btn btn--green" type="button" id="detail-visit">${icon("check")}<span></span></button>
              <a class="btn btn--sun" href="#/map?focus=${encodeURIComponent(dest.id)}">${icon("map")} Show on the big map</a>
              <a class="btn btn--ghost" href="${directionsUrl(dest.lat, dest.lng)}" target="_blank" rel="noopener">${icon("compass")} Get directions</a>
              <p class="photo-credit" id="detail-visit-note" aria-live="polite"></p>
            </div>
            <div class="panel">
              <div class="mini-map" id="detail-mini" role="region" aria-label="Location of ${esc(dest.name)}"></div>
              <dl class="facts">
                <div><dt>Category</dt><dd>${esc(m.label)}</dd></div>
                <div><dt>Coordinates</dt><dd>${dest.lat.toFixed(4)}, ${dest.lng.toFixed(4)}</dd></div>
              </dl>
            </div>
          </aside>
        </div>`;

      // photo gallery: thumbnails swap the big picture
      $$("[data-photo]", view).forEach((btn) => btn.addEventListener("click", () => {
        $("#detail-media img").src = images[Number(btn.dataset.photo)];
        $$("[data-photo]", view).forEach((b) => b.setAttribute("aria-current", b === btn));
      }));

      // favorite + visited
      const favBtn = $("#detail-fav"), visitBtn = $("#detail-visit"), note = $("#detail-visit-note");
      function paint() {
        const isFav = state.user.favorites.includes(dest.id);
        const visit = state.user.visited.find((v) => v.id === dest.id);
        favBtn.classList.toggle("is-on", isFav);
        favBtn.setAttribute("aria-pressed", isFav);
        $("span", favBtn).textContent = isFav ? "Saved to favorites" : "Save to favorites";
        $("span", visitBtn).textContent = visit ? "Visited. Tap to undo" : "Mark as visited";
        note.textContent = visit ? `You visited on ${formatDate(visit.at)}.` : "";
      }
      favBtn.addEventListener("click", async () => {
        const on = !state.user.favorites.includes(dest.id);
        try { state.user = await Api.setFavorite(dest.id, on); paint(); toast(on ? "Saved to favorites" : "Removed from favorites"); } catch (e) { toast(e.message); }
      });
      visitBtn.addEventListener("click", async () => {
        const on = !state.user.visited.some((v) => v.id === dest.id);
        try { state.user = await Api.setVisited(dest.id, on); paint(); toast(on ? "Marked as visited" : "Visit removed"); } catch (e) { toast(e.message); }
      });
      paint();

      // mini map
      const box = $("#detail-mini");
      try {
        const L = await loadLeaflet();
        if (!box.isConnected) return;   // the visitor already left this screen
        miniMap = L.map(box, mapOptions({ center: [dest.lat, dest.lng], zoom: 15, scrollWheelZoom: false, maxBounds: null, zoomControl: true }));
        baseTileLayer(L).addTo(miniMap);
        L.marker([dest.lat, dest.lng], { icon: pinIcon(L, dest.category), title: dest.name }).addTo(miniMap);
      } catch {
        box.innerHTML = `<div class="mini-msg"><p>The map could not load. Use “Get directions” instead.</p></div>`;
      }
    },
  };
}

// ==========================================================================
// SCREEN 5: MAP  (#/map?q=...&category=...&focus=<id>)
// ==========================================================================
function initMap() {
  const INTEREST_CATS = { beaches: ["beaches"], nature: ["resorts", "parks"], food: ["food"] };
  let items = [], byId = new Map(), catKeys = [];
  let params = new URLSearchParams(), query = "", active = new Set(), selectedId = null, me = null;
  let L = null, map = null, group = null;
  const markers = new Map();
  let watchId = null, meMarker = null, meCircle = null, firstFix = true, toastTimer;

  $("#map-search-icon").innerHTML = icon("search");
  $("#map-locate-icon").innerHTML = icon("locate");
  $("#map-handle-icon").innerHTML = icon("list");

  // ----- sidebar -----
  function visibleItems() {
    const list = items.filter((i) => active.has(i.category) && (!query || matchesQuery(query, i.name, i.sub || "", catMeta(i.category).label)));
    if (query) list.sort((a, b) => searchScore(query, a.name, catMeta(a.category).label) - searchScore(query, b.name, catMeta(b.category).label));
    else if (me) list.sort((a, b) => distanceKm(me.lat, me.lng, a.lat, a.lng) - distanceKm(me.lat, me.lng, b.lat, b.lng));
    else list.sort((a, b) => (a.kind === "dest" ? 0 : 1) - (b.kind === "dest" ? 0 : 1) || a.name.localeCompare(b.name));
    return list;
  }
  function renderList() {
    const list = visibleItems();
    $("#map-list-head").textContent = `${list.length} ${list.length === 1 ? "place" : "places"}${me ? ", nearest first" : ""}`;
    $("#map-list").innerHTML = list.length
      ? list.map((i) => `<li><button class="place ${i.id === selectedId ? "is-active" : ""}" type="button" data-id="${esc(i.id)}" data-cat="${esc(i.category)}">
          <span class="pin-ico">${icon(i.category)}</span>
          <span><strong>${esc(i.name)}</strong><small>${esc(catMeta(i.category).label)}${i.sub ? " · " + esc(i.sub) : ""}</small></span>
          ${me ? `<span class="dist">${formatKm(distanceKm(me.lat, me.lng, i.lat, i.lng))}</span>` : ""}
        </button></li>`).join("")
      : `<li class="empty"><h3>Nothing matches</h3><p>Turn on more categories or clear the search.</p></li>`;
    return list;
  }
  function renderChips() {
    $("#map-chips").innerHTML = catKeys.map((k) => {
      const n = items.filter((i) => i.category === k).length;
      return `<label class="pill" data-cat="${k}"><input type="checkbox" value="${k}" ${active.has(k) ? "checked" : ""}><span><i class="dot"></i>${esc(catMeta(k).label)} ${n}</span></label>`;
    }).join("");
  }
  function renderTrip() {
    const bits = [];
    if (params.get("q")) bits.push(`“${params.get("q")}”`);
    if (params.get("category")) bits.push(catMeta(params.get("category")).label);
    if (params.get("type")) bits.push(params.get("type") + " trip");
    if (params.get("date")) bits.push(formatDate(params.get("date") + "T00:00"));
    const box = $("#map-trip");
    box.hidden = !bits.length;
    if (bits.length) box.innerHTML = `<span>Planning: ${esc(bits.join(" · "))}</span><a href="#/map" class="trip-clear">Clear</a>`;
  }
  function setSheet(open) {
    $("#map-side").classList.toggle("is-open", open);
    $("#map-handle").setAttribute("aria-expanded", open);
  }
  function showToast(msg) {
    $(".map-toast")?.remove();
    const el = document.createElement("div");
    el.className = "map-toast"; el.setAttribute("role", "status"); el.textContent = msg;
    $(".map-canvas").append(el);
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.remove(), 3000);
  }

  // ----- map -----
  function popupHtml(i) {
    const m = catMeta(i.category);
    const media = i.dest ? `<div class="pop-media">${i.dest.image ? `<img src="${esc(i.dest.image)}" alt="">` : artHtml(i.category)}</div>` : "";
    const guide = i.dest ? `<a class="pop-link" href="#/destination/${encodeURIComponent(i.id)}">View guide</a>` : "";
    return `${media}<div class="pop-body"><strong>${esc(i.name)}</strong><small>${esc(m.label)}${i.sub ? " · " + esc(i.sub) : ""}</small>
      <div class="pop-actions">${guide}<a class="pop-link" href="${directionsUrl(i.lat, i.lng)}" target="_blank" rel="noopener">Directions</a></div></div>`;
  }
  function markerFor(i) {
    if (!markers.has(i.id)) {
      const mk = L.marker([i.lat, i.lng], { icon: pinIcon(L, i.category, { small: i.kind === "poi" }), title: i.name, riseOnHover: true, zIndexOffset: i.kind === "dest" ? 500 : 0 });
      mk.bindPopup(() => popupHtml(i), { maxWidth: 240, minWidth: 230 });
      mk.on("click", () => markActive(i.id, { scroll: true }));
      markers.set(i.id, mk);
    }
    return markers.get(i.id);
  }
  function drawMarkers(list) {
    if (!map) return;
    group.clearLayers();
    list.forEach((i) => group.addLayer(markerFor(i)));
  }
  function fitTo(list) {
    if (!map || !list.length) return;
    if (list.length === 1) { map.setView([list[0].lat, list[0].lng], 16); return; }
    map.fitBounds(L.latLngBounds(list.map((i) => [i.lat, i.lng])), { padding: [50, 50], maxZoom: 15 });
  }
  function markActive(id, { scroll = false } = {}) {
    selectedId = id;
    $$("#map-list .place").forEach((b) => b.classList.toggle("is-active", b.dataset.id === id));
    if (scroll) $(`#map-list .place[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest" });
  }
  function refresh({ fit = true } = {}) {
    const list = renderList();
    drawMarkers(list);
    if (fit) fitTo(list);
    return list;
  }
  function select(id) {
    const i = byId.get(id);
    if (!i) return;
    if (!active.has(i.category)) { active.add(i.category); renderChips(); refresh({ fit: false }); }
    markActive(id);
    if (map) {
      const mk = markerFor(i);
      if (!group.hasLayer(mk)) group.addLayer(mk);
      let opened = false;
      const open = () => { if (!opened) { opened = true; mk.openPopup(); } };
      map.flyTo([i.lat, i.lng], Math.max(map.getZoom(), 16), { duration: 0.8 });
      map.once("moveend", open);
      setTimeout(open, 1300);   // in case the map was already there and never fires moveend
    }
    if (matchMedia("(max-width: 860px)").matches) setSheet(false);
  }

  // ----- live location (browser Geolocation API) -----
  function stopLocating() {
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    watchId = null; me = null; firstFix = true;
    meMarker?.remove(); meCircle?.remove(); meMarker = meCircle = null;
    $("#map-locate").classList.remove("is-on"); $("#map-locate").setAttribute("aria-pressed", "false");
    renderList();
  }
  function startLocating() {
    if (!navigator.geolocation) { showToast("This browser cannot share your location."); return; }
    $("#map-locate").classList.add("is-on"); $("#map-locate").setAttribute("aria-pressed", "true");
    watchId = navigator.geolocation.watchPosition((pos) => {
      me = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      const ll = [me.lat, me.lng];
      if (!meMarker) {
        meMarker = L.marker(ll, { icon: L.divIcon({ className: "", html: '<div class="me-dot"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }), keyboard: false, zIndexOffset: 1000 }).addTo(map);
        meCircle = L.circle(ll, { radius: pos.coords.accuracy, weight: 1, color: "#1a73e8", fillOpacity: 0.1 }).addTo(map);
      } else { meMarker.setLatLng(ll); meCircle.setLatLng(ll).setRadius(pos.coords.accuracy); }
      if (firstFix) {
        firstFix = false;
        const nearest = Math.min(...items.map((i) => distanceKm(me.lat, me.lng, i.lat, i.lng)));
        if (nearest > 40) showToast("You are far from Basud. Showing distances anyway.");
        else map.flyTo(ll, 15);
      }
      renderList();
    }, (err) => {
      stopLocating();
      showToast(err.code === 1 ? "Location is blocked. Allow it in your browser settings and try again." : "Could not find your location. Try again outdoors.");
    }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 });
  }

  // ----- events (bound once) -----
  $("#map-list").addEventListener("click", (e) => {
    const b = e.target.closest(".place");
    if (!b) return;
    if (map) select(b.dataset.id);
    else if (byId.get(b.dataset.id)?.dest) go("/destination/" + encodeURIComponent(b.dataset.id));
  });
  $("#map-chips").addEventListener("change", (e) => {
    e.target.checked ? active.add(e.target.value) : active.delete(e.target.value);
    refresh();
  });
  $("#map-search").addEventListener("input", (e) => { query = e.target.value.trim(); refresh({ fit: false }); });
  $("#map-search-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const list = refresh({ fit: false });
    if (!list.length) return;
    if (query) { select(list[0].id); showToast(`Closest match: ${list[0].name}`); } else fitTo(list);
  });
  $("#map-handle").addEventListener("click", () => setSheet(!$("#map-side").classList.contains("is-open")));
  $("#map-locate").addEventListener("click", () => {
    if (watchId !== null) stopLocating(); else if (map) startLocating();
  });

  async function createMap() {
    try {
      L = await loadLeaflet();
      map = L.map("map", mapOptions());
      baseTileLayer(L).addTo(map);
      L.control.zoom({ position: "bottomright" }).addTo(map);
      L.control.scale({ imperial: false, position: "bottomleft" }).addTo(map);
      group = L.layerGroup().addTo(map);
      $("#map-msg").hidden = true;
    } catch (err) {
      console.error(err);
      $("#map-msg").innerHTML = `<div><h2>The map library did not load</h2>
        <p>Leaflet is loaded from the internet the first time. Connect once and reload, or save it for offline use by running <code>node scripts/setup-leaflet.js</code>. The list on the left still works.</p></div>`;
      $("#map-msg").hidden = false;
      $("#map-locate").disabled = true;
    }
  }

  views.map = {
    leave() { if (watchId !== null) stopLocating(); },
    async enter(p) {
      params = p;
      const [dests, poi] = await Promise.all([Api.destinations(), Api.poi()]);
      // one flat list of everything that can appear on the map
      items = [
        ...dests.map((d) => ({ id: d.id, kind: "dest", name: d.name, category: d.category, sub: d.area, lat: d.lat, lng: d.lng, dest: d })),
        ...poi.features.map((f) => ({
          id: f.properties.id, kind: "poi", name: f.properties.name, category: f.properties.category,
          sub: f.properties.subtype, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0],
        })),
      ];
      byId = new Map(items.map((i) => [i.id, i]));
      catKeys = Object.keys(CATEGORIES).filter((k) => items.some((i) => i.category === k));

      // starting filters come from the address (the Home trip form sets these)
      query = params.get("q") || "";
      active = new Set(catKeys.filter((k) => !["schools", "worship"].includes(k)));
      if (catKeys.includes(params.get("category"))) active = new Set([params.get("category")]);
      else if (params.get("interests")) {
        const wanted = params.get("interests").split(",").flatMap((i) => INTEREST_CATS[i] || []).filter((k) => catKeys.includes(k));
        if (wanted.length) active = new Set(wanted);
      }
      selectedId = null;
      $("#map-search").value = query;
      renderChips(); renderTrip(); setSheet(false);
      refresh({ fit: false });

      if (!map) await createMap(); else map.invalidateSize();
      if (!map) return;
      const focus = params.get("focus");
      const list = refresh({ fit: !focus });
      if (focus && byId.has(focus)) select(focus);
      else if (params.get("q") && list.length) { select(list[0].id); showToast(`Closest match: ${list[0].name}`); }
    },
  };
}

// ==========================================================================
// SCREEN 6: PROFILE  (#/profile?tab=favorites|visited|activity|settings)
// ==========================================================================
function initProfile() {
  let dests = [], byId = new Map(), tab = "favorites";
  const TABS = ["favorites", "visited", "activity", "settings"];

  function header() {
    const u = state.user;
    $("#profile-avatar").textContent = u.fullName.trim()[0]?.toUpperCase() || "?";
    $("#profile-name").textContent = u.fullName;
    $("#profile-meta").textContent = `@${u.username} · member since ${formatDate(u.createdAt, { month: "long", year: "numeric" })}`;
    $("#profile-stat-fav").textContent = u.favorites.length;
    $("#profile-stat-visit").textContent = u.visited.length;
  }
  const emptyState = (title, text) => `<div class="empty"><h3>${title}</h3><p>${text}</p><a class="btn" href="#/destinations">Browse destinations</a></div>`;
  const ACTIVITY_TEXT = {
    join: () => "You created your account",
    login: () => "You logged in",
    favorite: (d) => `You saved ${d} to favorites`,
    unfavorite: (d) => `You removed ${d} from favorites`,
    visit: (d) => `You marked ${d} as visited`,
    unvisit: (d) => `You removed ${d} from your visited places`,
  };

  const tabViews = {
    favorites() {
      const favs = new Set(state.user.favorites);
      const list = state.user.favorites.map((id) => byId.get(id)).filter(Boolean);
      return list.length
        ? `<div class="grid">${list.map((d) => destCard(d, favs)).join("")}</div>`
        : emptyState("No favorites yet", "Tap the heart on any destination to keep it here for your trip plan.");
    },
    visited() {
      const list = state.user.visited.map((v) => ({ v, d: byId.get(v.id) })).filter((x) => x.d);
      return list.length
        ? `<ul class="visit-list">${list.map(({ v, d }) => `<li class="visit">
            <div class="thumb">${mediaHtml(d)}</div>
            <div><a href="#/destination/${encodeURIComponent(d.id)}">${esc(d.name)}</a><small>Visited ${formatDate(v.at)}</small></div>
            <button class="btn-quiet" type="button" data-unvisit="${esc(d.id)}">Remove</button></li>`).join("")}</ul>`
        : emptyState("No visited places yet", "Open a destination and choose “Mark as visited” to start your travel log.");
    },
    activity() {
      const rows = (state.user.activity || []).map((a) => {
        const name = byId.get(a.id)?.name || "a place";
        return `<li>${esc((ACTIVITY_TEXT[a.type] || (() => "Activity"))(name))}<small>${formatDate(a.at, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</small></li>`;
      });
      return rows.length ? `<ul class="activity">${rows.join("")}</ul>` : emptyState("No activity yet", "Saving places and logging visits will show up here.");
    },
    settings() {
      return `<div class="settings">
        <form class="panel form" id="profile-form" novalidate>
          <h2>Your details</h2>
          <div class="field"><label for="set-fullName">Full name</label><input class="input" id="set-fullName" name="fullName" value="${esc(state.user.fullName)}" autocomplete="name"><span class="field-error" data-error="fullName"></span></div>
          <div class="field"><label for="set-username">Username</label><input class="input" id="set-username" value="${esc(state.user.username)}" disabled></div>
          <button class="btn" type="submit">Save changes</button><p class="ok" id="ok-profile" role="status"></p>
        </form>
        <form class="panel form" id="password-form" novalidate>
          <h2>Change password</h2>
          <div class="field"><label for="set-currentPassword">Current password</label><input class="input" id="set-currentPassword" name="currentPassword" type="password" autocomplete="current-password"><span class="field-error" data-error="currentPassword"></span></div>
          <div class="field"><label for="set-newPassword">New password</label><input class="input" id="set-newPassword" name="newPassword" type="password" autocomplete="new-password"><span class="field-error" data-error="newPassword"></span></div>
          <button class="btn" type="submit">Update password</button><p class="ok" id="ok-password" role="status"></p>
        </form>
        <div class="panel">
          <h2>Delete account</h2>
          <p>This removes your account, favorites and travel log. It cannot be undone.</p>
          <button class="btn btn--danger" type="button" id="delete-account">Delete my account</button>
        </div>
      </div>`;
    },
  };

  function render() {
    header();
    $$("#profile-tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === tab));
    $("#profile-panel").innerHTML = tabViews[tab]();
    history.replaceState(null, "", tab === "favorites" ? "#/profile" : `#/profile?tab=${tab}`);
    if (tab === "settings") wireSettings();
  }
  function fieldError(form, err) {
    $$("[data-error]", form).forEach((e) => (e.textContent = ""));
    const slot = err.field && $(`[data-error="${err.field}"]`, form);
    if (slot) slot.textContent = err.message; else if (err.message) toast(err.message);
  }
  function wireSettings() {
    $("#profile-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        state.user = await Api.updateProfile({ fullName: $("#set-fullName").value });
        header(); updateChrome(); fieldError(e.target, { message: "" }); $("#ok-profile").textContent = "Saved.";
      } catch (err) { $("#ok-profile").textContent = ""; fieldError(e.target, err instanceof ApiError ? err : new ApiError("Could not save.")); }
    });
    $("#password-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const newPassword = $("#set-newPassword").value;
        if (!newPassword) throw new ApiError("Enter a new password.", "newPassword");
        state.user = await Api.updateProfile({ fullName: state.user.fullName, currentPassword: $("#set-currentPassword").value, newPassword });
        e.target.reset(); fieldError(e.target, { message: "" }); $("#ok-password").textContent = "Password updated.";
      } catch (err) { $("#ok-password").textContent = ""; fieldError(e.target, err instanceof ApiError ? err : new ApiError("Could not update.")); }
    });
    $("#delete-account").addEventListener("click", async () => {
      if (!confirm("Delete your account and everything saved in it?")) return;
      try { await Api.deleteAccount(); state.user = null; updateChrome(); go("/login", { replace: true }); } catch (err) { toast(err.message); }
    });
  }

  $("#profile-tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]");
    if (b) { tab = b.dataset.tab; render(); }
  });
  $("#profile-panel").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-unvisit]");
    if (!b) return;
    try { state.user = await Api.setVisited(b.dataset.unvisit, false); render(); toast("Visit removed"); } catch (err) { toast(err.message); }
  });
  bindFavs($("#profile-panel"), () => { if (tab === "favorites") render(); else header(); });   // un-saving removes the card

  views.profile = {
    async enter(params) {
      dests = await Api.destinations();
      byId = new Map(dests.map((d) => [d.id, d]));
      tab = TABS.includes(params.get("tab")) ? params.get("tab") : "favorites";
      render();
    },
  };
}

// ==========================================================================
// 5. ROUTER: shows one screen at a time, based on the address after the #
//    #/  #/login  #/destinations  #/destination/<id>  #/map  #/profile
// ==========================================================================
const TITLES = {
  login: "Log in · BasudVista",
  home: "BasudVista · Tourism guide to Basud, Camarines Norte",
  destinations: "Destinations · BasudVista",
  destination: "Destination · BasudVista",
  map: "Explore map · BasudVista",
  profile: "Your profile · BasudVista",
};
let currentName = null, routeToken = 0;

function parseHash() {
  const raw = location.hash.replace(/^#/, "") || "/";
  const [path, qs = ""] = raw.split("?");
  const parts = path.split("/").filter(Boolean);
  const first = parts[0] ?? "home";
  return { name: first, args: parts.slice(1), params: new URLSearchParams(qs), full: raw };
}

async function route() {
  const token = ++routeToken;
  const { name, args, params, full } = parseHash();
  if (!views[name]) return go("/", { replace: true });
  if (name !== "login" && !state.user) return go("/login?next=" + encodeURIComponent(full), { replace: true });
  if (name === "login" && state.user) return go(safeNext(params.get("next")), { replace: true });

  if (currentName && currentName !== name) views[currentName].leave?.();
  currentName = name;
  Api.invalidate();   // so photos you just added to a folder show up

  $$("[data-view]").forEach((v) => (v.hidden = v.dataset.view !== name));
  document.body.dataset.route = name;
  document.title = TITLES[name];
  const navKey = name === "destination" ? "destinations" : name;
  $$("[data-nav]").forEach((a) => (a.dataset.nav === navKey ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  $("#nav").classList.remove("is-open"); $("#burger").setAttribute("aria-expanded", "false");
  if (name !== "map") window.scrollTo(0, 0);

  await views[name].enter(params, args);
  if (token === routeToken) document.body.classList.add("is-ready");
}

// ==========================================================================
// 6. START
// ==========================================================================
(async function start() {
  await Api.init();
  state.user = await Api.me();
  initChrome(); updateChrome();
  initLogin(); initHome(); initDestinations(); initDetail(); initMap(); initProfile();
  window.addEventListener("hashchange", route);
  await route();
})().catch((err) => { console.error(err); document.body.classList.add("is-ready"); });
})();


// ai

(() => {
  const toggleBtn = document.getElementById("bv-assistant-toggle");
  const panel = document.getElementById("bv-assistant-panel");
  const closeBtn = document.getElementById("bv-assistant-close");
  const form = document.getElementById("bv-assistant-form");
  const input = document.getElementById("bv-assistant-input");
  const messagesEl = document.getElementById("bv-assistant-messages");
  const chips = document.querySelectorAll(".bv-chip");

  if (!toggleBtn || !panel || !form || !input || !messagesEl) return;

  const history = [];

  function appendMessage(role, text) {
    const div = document.createElement("div");
    div.className = `bv-msg ${role === "user" ? "bv-msg-user" : "bv-msg-bot"}`;
    div.textContent = text;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  toggleBtn.addEventListener("click", () => {
    panel.classList.toggle("hidden");
    if (!panel.classList.contains("hidden")) input.focus();
  });

  closeBtn?.addEventListener("click", () => panel.classList.add("hidden"));

  async function sendPrompt(text) {
    const trimmed = text.trim();
    if (!trimmed) return;

    appendMessage("user", trimmed);
    history.push({ role: "user", text: trimmed });
    input.value = "";
    input.disabled = true;

    const thinkingDiv = document.createElement("div");
    thinkingDiv.className = "bv-msg bv-msg-bot";
    thinkingDiv.textContent = "Checking Basud destinations and POIs...";
    messagesEl.appendChild(thinkingDiv);

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          history: history.slice(-6),
          activePlaceId: window.selectedBasudPlaceId || null
        })
      });
      const data = await res.json();
      thinkingDiv.remove();

      const reply = data.reply || data.error || "No response received.";
      appendMessage("model", reply);
      history.push({ role: "model", text: reply });
    } catch (err) {
      thinkingDiv.remove();
      appendMessage("model", "Could not reach the assistant server.");
    } finally {
      input.disabled = false;
      input.focus();
    }
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    sendPrompt(input.value);
  });

  chips.forEach((chip) => {
    chip.addEventListener("click", () => {
      panel.classList.remove("hidden");
      sendPrompt(chip.dataset.prompt || "");
    });
  });
})();