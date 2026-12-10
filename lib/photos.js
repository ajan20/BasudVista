// Finds the photos you put in public/img/destinations/<destination-id>/ and returns { id: [urls] }.
// Used by the server (live, on every request) and by scripts/build-photos.js (for static hosting).
const fs = require("node:fs");
const path = require("node:path");

const EXT = /\.(jpe?g|png|webp|gif|avif)$/i;
const MAX_MB = 2.5;

function scanPhotos(publicDir) {
  const root = path.join(publicDir, "img", "destinations");
  const photos = {}, warnings = [];
  if (!fs.existsSync(root)) return { photos, warnings };
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const files = fs.readdirSync(path.join(root, entry.name))
      .filter((f) => EXT.test(f) && !f.startsWith("."))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    for (const f of files) {
      const mb = fs.statSync(path.join(root, entry.name, f)).size / 1048576;
      if (mb > MAX_MB) warnings.push(`${entry.name}/${f} is ${mb.toFixed(1)} MB. Resize it to about 1600 px wide so the page loads faster.`);
    }
    if (files.length) photos[entry.name] = files.map((f) => `img/destinations/${entry.name}/${encodeURIComponent(f)}`);
  }
  return { photos, warnings };
}

module.exports = { scanPhotos };
