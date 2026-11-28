# SJEC Navigator – Academic Block III with the campus outside

Open `index.html` through any web server (GitHub Pages works). The page opens on the
SJEC campus seen from above; tap **Academic Block III** to go inside and navigate its floors.

- `data/block3.js`        Block 3 floors, rooms, lifts and stairs (indoor map)
- `data/sjec_outdoor.js`  the campus outside (generated, do not edit by hand)
- `js/outdoor.js`         draws the campus: buildings, terracotta roofs, roads, grounds, trees
- `tools/build_sjec_outdoor.py`  rebuilds `data/sjec_outdoor.js` from the OpenStreetMap
  files in `tools/sjec/` (from the `campus` repo). Needs `pip install shapely`.

Campus building shapes: © OpenStreetMap contributors, ODbL.
