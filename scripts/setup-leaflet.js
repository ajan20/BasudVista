// Saves Leaflet into public/vendor/leaflet so the map library works without the internet.
//   node scripts/setup-leaflet.js        (needs internet once)
const fs = require("node:fs");
const path = require("node:path");
const https = require("node:https");

const VERSION = "1.9.4";
const BASE = `https://unpkg.com/leaflet@${VERSION}/dist/`;
const OUT = path.join(__dirname, "..", "public", "vendor", "leaflet");
fs.mkdirSync(OUT, { recursive: true });

function download(file) {
  return new Promise((resolve, reject) => {
    https.get(BASE + file, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        https.get(new URL(res.headers.location, BASE), (r2) => pipe(r2, file, resolve, reject)).on("error", reject);
      } else pipe(res, file, resolve, reject);
    }).on("error", reject);
  });
}
function pipe(res, file, resolve, reject) {
  if (res.statusCode !== 200) return reject(new Error(`${file}: HTTP ${res.statusCode}`));
  res.pipe(fs.createWriteStream(path.join(OUT, file))).on("finish", resolve).on("error", reject);
}

(async () => {
  for (const f of ["leaflet.js", "leaflet.css"]) { await download(f); console.log("saved", f); }
  console.log(`\nLeaflet ${VERSION} is now in public/vendor/leaflet. The map will use it automatically.`);
})().catch((e) => { console.error("Download failed:", e.message, "\nCheck your internet connection and try again."); process.exit(1); });
