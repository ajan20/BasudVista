"""Build the website data files from the Android app assets.

  python tools/build_data.py

Reads : tools/android-assets/map.geojson + export.geojson  (OpenStreetMap exports used by the app)
Writes: public/data/poi.geojson   (cleaned, categorised points of interest for the map)

public/data/destinations.json is hand-edited (it replaces SpotRepository in Spot.kt).
"""
import json, re, os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

CATEGORY_LABELS = {
    "beaches": "Beaches", "resorts": "Resorts & views", "food": "Food & cafes",
    "shops": "Shops", "landmarks": "Landmarks", "parks": "Parks & sports",
    "lodging": "Lodging", "services": "Public services", "worship": "Places of worship",
    "schools": "Schools",
}


def pretty(s):
    return s.replace("_", " ").strip().capitalize()


def classify(p):
    """Return (category_key, subtype) or None to skip the feature."""
    g = lambda k: str(p.get(k, "")).lower()
    amenity, shop, leisure, tourism = g("amenity"), g("shop"), g("leisure"), g("tourism")
    historic, man_made, office = g("historic"), g("man_made"), g("office")

    if p.get("category", "").lower() == "beach":
        return "beaches", "Beach resort"
    if tourism in ("hotel", "guest_house", "camp_site"):
        return "lodging", pretty(tourism)
    if tourism in ("viewpoint", "attraction", "picnic_site") or leisure in ("resort", "swimming_pool"):
        return "resorts", pretty(leisure or tourism)
    if amenity == "cafe":
        return "food", "Cafe"
    if amenity in ("restaurant", "fast_food"):
        cuisine = pretty(g("cuisine")) if g("cuisine") else ""
        return "food", (cuisine + " " + ("restaurant" if amenity == "restaurant" else "fast food")).strip()
    if shop in ("bakery", "deli"):
        return "food", pretty(shop)
    if historic:
        return "landmarks", pretty(p.get("memorial") or historic)
    if man_made == "bridge":
        return "landmarks", "Bridge"
    if leisure in ("sports_centre", "park"):
        return "parks", pretty(leisure.replace("sports_centre", "sports center"))
    if amenity == "school":
        return "schools", "School"
    if amenity == "place_of_worship":
        return "worship", "Place of worship"
    if amenity in ("townhall", "police", "fire_station", "hospital", "marketplace", "pharmacy", "bank") or office in ("government", "financial"):
        return "services", pretty(amenity or office)
    if shop:
        return "shops", pretty(shop)
    return None


def main():
    seen, out = set(), []
    # Names already used as hand-written destinations are drawn as big pins, so skip them here.
    dests = json.load(open(os.path.join(ROOT, "public/data/destinations.json"), encoding="utf-8"))
    dest_names = {re.sub(r"\W+", "", d["name"].lower()) for d in dests}

    for fname in ("map.geojson", "export.geojson"):
        data = json.load(open(os.path.join(HERE, "android-assets", fname), encoding="utf-8"))
        for f in data["features"]:
            p = f["properties"]
            name = (p.get("name") or "").strip()
            if not name or f["geometry"]["type"] != "Point":
                continue
            lon, lat = f["geometry"]["coordinates"][:2]
            norm = re.sub(r"\W+", "", name.lower())
            key = (norm, round(lat, 3), round(lon, 3))
            if key in seen or norm in dest_names:
                continue
            cls = classify(p)
            if not cls:
                continue
            seen.add(key)
            props = {"id": "poi-" + str(p.get("@id", "")).replace("/", "-"), "name": name,
                     "category": cls[0], "subtype": cls[1]}
            if p.get("description"):
                props["description"] = p["description"]
            street = p.get("addr:street")
            if street:
                props["address"] = street
            out.append({"type": "Feature", "properties": props,
                        "geometry": {"type": "Point", "coordinates": [round(lon, 6), round(lat, 6)]}})

    out.sort(key=lambda f: (f["properties"]["category"], f["properties"]["name"]))
    fc = {"type": "FeatureCollection", "categories": CATEGORY_LABELS, "features": out}
    with open(os.path.join(ROOT, "public/data/poi.geojson"), "w", encoding="utf-8") as fh:
        json.dump(fc, fh, ensure_ascii=False, separators=(",", ":"))
    from collections import Counter
    print(len(out), "points", dict(Counter(f["properties"]["category"] for f in out)))


if __name__ == "__main__":
    main()
