"""Convert the osmdroid tile cache (Layer.sqlite) into z/x/y.png files for Leaflet.
osmdroid key = ((z << z) + x << z) + y
Usage: python tools/tiles_to_png.py tools/android-assets/Layer.sqlite public/tiles
"""
import sqlite3, sys, os
db, out = sys.argv[1], sys.argv[2]
n = 0
for key, tile in sqlite3.connect(db).execute("select key, tile from tiles"):
    for z in range(0, 20):
        if ((key >> z) >> z) == z:
            m = (1 << z) - 1
            x, y = (key >> z) & m, key & m
            d = os.path.join(out, str(z), str(x)); os.makedirs(d, exist_ok=True)
            open(os.path.join(d, f"{y}.png"), "wb").write(tile); n += 1
            break
print("wrote", n, "tiles")
