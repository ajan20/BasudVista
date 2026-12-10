// Run this after adding or removing photos when you are NOT using `node server.js`
// (for example with VS Code Live Server, XAMPP or GitHub Pages):
//
//     node scripts/build-photos.js
//
// It also creates an empty photo folder for every destination in destinations.json.
const fs = require("node:fs");
const path = require("node:path");
const { scanPhotos } = require("../lib/photos");

const PUBLIC = path.join(__dirname, "..", "public");
const dests = JSON.parse(fs.readFileSync(path.join(PUBLIC, "data", "destinations.json"), "utf8"));
const ids = new Set(dests.map((d) => d.id));

for (const d of dests) {
  const dir = path.join(PUBLIC, "img", "destinations", d.id);
  fs.mkdirSync(dir, { recursive: true });
  const note = path.join(dir, "PUT-PHOTOS-HERE.txt");
  if (!fs.existsSync(note) && !fs.readdirSync(dir).length)
    fs.writeFileSync(note, `Put photos of ${d.name} in this folder (.jpg, .png or .webp).\nThe first file by name is the cover photo: 01.jpg, 02.jpg, 03.jpg...\n`);
}

const { photos, warnings } = scanPhotos(PUBLIC);
fs.writeFileSync(path.join(PUBLIC, "data", "photos.json"), JSON.stringify(photos, null, 2));

let total = 0;
for (const [id, list] of Object.entries(photos)) { total += list.length; console.log(`${id}: ${list.length} photo${list.length === 1 ? "" : "s"}`); }
console.log(`\n${total} photos across ${Object.keys(photos).length} destinations written to public/data/photos.json`);
for (const id of Object.keys(photos)) if (!ids.has(id)) console.warn(`\nWarning: folder "${id}" does not match any destination id in destinations.json, so it is ignored.`);
warnings.forEach((w) => console.warn("Tip: " + w));
