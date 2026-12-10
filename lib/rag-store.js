const fs = require("fs");
const path = require("path");

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

function distanceKm(coordA, coordB) {
  if (!coordA || !coordB) return Infinity;
  const [lat1, lon1] = coordA;
  const [lat2, lon2] = coordB;
  const R = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeDestinations(rawDest) {
  const list = Array.isArray(rawDest)
    ? rawDest
    : Array.isArray(rawDest?.destinations)
      ? rawDest.destinations
      : [];

  return list.map((item, idx) => {
    const lat = Number(item.lat ?? item.latitude ?? item.coords?.[0]);
    const lng = Number(item.lng ?? item.lon ?? item.longitude ?? item.coords?.[1]);
    const hasCoords = Number.isFinite(lat) && Number.isFinite(lng);
    const name = item.name || item.title || `Destination ${idx + 1}`;
    const category = item.category || item.type || "destination";
    const description = item.description || item.summary || "";
    const tags = Array.isArray(item.tags) ? item.tags.join(", ") : item.tags || "";

    const text = [
      `Name: ${name}`,
      `Source: destinations.json`,
      `Category: ${category}`,
      item.barangay || item.location ? `Location: ${item.barangay || item.location}` : "",
      tags ? `Tags: ${tags}` : "",
      description ? `Description: ${description}` : "",
      hasCoords ? `Coordinates: ${lat}, ${lng}` : ""
    ]
      .filter(Boolean)
      .join(" | ");

    return {
      id: String(item.id ?? item.slug ?? `dest-${idx}`),
      name,
      category,
      coords: hasCoords ? [lat, lng] : null,
      text
    };
  });
}

function normalizePoiGeoJson(rawGeoJson) {
  const features = Array.isArray(rawGeoJson?.features) ? rawGeoJson.features : [];

  return features.map((feat, idx) => {
    const props = feat.properties || {};
    const geom = feat.geometry || {};
    // GeoJSON coordinates are typically [longitude, latitude]
    const rawCoords = Array.isArray(geom.coordinates) ? geom.coordinates : [];
    const lng = Number(rawCoords[0]);
    const lat = Number(rawCoords[1]);
    const hasCoords = Number.isFinite(lat) && Number.isFinite(lng);

    const name = props.name || props.title || props.label || `POI ${idx + 1}`;
    const category = props.category || props.amenity || props.tourism || props.type || "poi";
    const description = props.description || props.notes || "";

    const text = [
      `Name: ${name}`,
      `Source: poi.geojson`,
      `Category: ${category}`,
      description ? `Description: ${description}` : "",
      hasCoords ? `Coordinates: ${lat}, ${lng}` : ""
    ]
      .filter(Boolean)
      .join(" | ");

    return {
      id: String(props.id ?? feat.id ?? `poi-${idx}`),
      name,
      category,
      coords: hasCoords ? [lat, lng] : null,
      text
    };
  });
}

function loadBasudStore(rootDir = process.cwd()) {
  const destPath = path.join(rootDir, "public", "data", "destinations.json");
  const poiPath = path.join(rootDir, "public", "data", "poi.geojson");

  const destData = fs.existsSync(destPath)
    ? JSON.parse(fs.readFileSync(destPath, "utf8"))
    : [];
  const poiData = fs.existsSync(poiPath)
    ? JSON.parse(fs.readFileSync(poiPath, "utf8"))
    : { type: "FeatureCollection", features: [] };

  const items = [...normalizeDestinations(destData), ...normalizePoiGeoJson(poiData)];

  function retrieve(query, { activePlaceId = null, topK = 8 } = {}) {
    const q = (query || "").toLowerCase();
    const terms = q.split(/[^a-z0-9]+/).filter((t) => t.length > 1);

    const activeItem = activePlaceId
      ? items.find((i) => i.id === String(activePlaceId))
      : null;

    // Detect if query mentions a specific place in our dataset
    const mentionedItem = items.find((i) =>
      i.name.length > 2 && q.includes(i.name.toLowerCase())
    );
    const anchor = mentionedItem || activeItem || null;

    const wantsRainyOrIndoor = /rain|rainy|wet|storm|indoor|shelter|cafe|café|coffee|food|eat|eatery/.test(q);
    const wantsRouteOrNearby = /route|itinerary|half-day|day trip|near|nearby|around|cluster|stop/.test(q);

    const scored = items.map((item) => {
      const hay = item.text.toLowerCase();
      let score = 0;

      for (const term of terms) {
        if (hay.includes(term)) score += 3;
      }

      if (anchor && item.id === anchor.id) {
        score += 10;
      } else if (wantsRouteOrNearby && anchor?.coords && item.coords) {
        const km = distanceKm(anchor.coords, item.coords);
        if (km <= 3) score += 6;
        else if (km <= 8) score += 3;
      }

      if (wantsRainyOrIndoor) {
        if (/cafe|café|coffee|eatery|restaurant|food|shop|store|indoor|covered/.test(hay)) {
          score += 4;
        }
        if (/beach|open|trail|viewpoint/.test(hay)) {
          score -= 1;
        }
      }

      return { item, score };
    });

    scored.sort((a, b) => b.score - a.score);
    const top = scored.slice(0, topK).map((s) => s.item);

    return { items: top, anchor };
  }

  return { items, retrieve };
}

module.exports = { loadBasudStore, distanceKm };