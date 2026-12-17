# SJEC Campus Navigator

Indoor + outdoor navigation for St Joseph Engineering College. Open `index.html` through any
web server (GitHub Pages works). Pick a start and destination, or tap a building on the 3D campus.

- The start screen links to Faculty Finder, Food Ordering, AI Companion, Campus Hub, and the campus map.
  The map remains the existing navigation app. Food Ordering contains the user-provided College Canteen and
  Lassi Corner menu with prices marked estimated, a cart, and a Supabase/Razorpay checkout path that stays
  disabled until exact outlet prices are confirmed. Faculty Finder uses the public SJEC directory snapshot
  and can switch to Supabase when configured; it lists teaching staff first and links to official profiles
  and Google searches for additional public details. AI and official campus feeds still need their own providers.
- Outdoor map geometry is derived from OpenStreetMap roads and paths; pedestrian access and inferred entrances
  have not been comprehensively field-verified.
- Inside: Academic Block I (LG, UG, 1, 2), Administrative Block (LG, UG, 1), Academic Block II (G, Mezzanine, 1 to 5)
  and Academic Block III (G to 7). The other buildings have their entrance for now.
- Academic Block III room layouts are in `data/block3.js`. The ground floor follows the fire-escape plan and door
  boards, and floors 1-7 use names and numbers from a site check (December 2026). Rooms marked `verify: true` still
  need confirming. Coordinates are illustrative rather than a measured survey. Rooms with a `look` are drawn by
  `js/room-models.js`.
- Rooms in AB-I, AB-II and the Admin Block were traced from the architect's drawings; names are as written on
  the drawings (`verify: true`), so check them on site and fix them in `tools/sjec_plans.json`.
- Walking: the red directional arrow is the first-use default. "Choose Navigation Icon" also offers the
  supplied male and female 2.5D cutouts in `assets/characters/`; the selected indicator follows the same
  live position and heading through indoor and outdoor navigation. The character images are static cutouts
  and do not include walking or idle animation clips. A saved indicator preference is restored on return.

Voice
- "Ask by voice" in English, ಕನ್ನಡ, हिन्दी, മലയാളം or తెలుగు (same engine as HospiNavi): say a place ("where is the
  library?", "ಕ್ಯಾಂಟೀನ್ ಎಲ್ಲಿದೆ", "लाइब्रेरी कहाँ है") or a room ("room 3702", "physics lab"); the route appears and
  the answer is spoken when a matching browser voice is available. Telugu speech recognition and synthesis depend on
  browser/device support; typing works as a fallback. Or type in any language. Campus words are in data/sjec_voice.js.
- While walking, the 🔈 button next to "AR view" reads each direction out loud.
- Links can use room numbers: ?to=3702

Routing
- Shortest-distance routes use Dijkstra's algorithm over the existing corridor, connector and mapped-path graph.
  Every selected graph edge is returned with its distance; the displayed distance is summed from those same edges.
  Lift waiting time affects the time estimate, not the route distance. Cross-building trips cannot shortcut through
  unrelated building corridors. Routes are rendered along the returned graph nodes without smoothing shortcuts.
- The campus data combines OpenStreetMap roads, plan-derived indoor corridors and a small set of manually
  field-checked paths. Some building entrances and road connections are inferred, and the graph still has
  disconnected components. The map and routes are therefore illustrative, not survey-verified navigation;
  confirm pedestrian access, entrances and missing connections on site. A disconnected destination is reported
  instead of being joined by a straight-line fallback.

QR codes
- Tap "QR codes" for a printable code for every place: pick "Campus" for all buildings, the main gate and outdoor
  places (hostels, guest house, staff residences, amphitheatre, grounds...), or a block and floor for its rooms.
- Scanning one opens the site with that place as the start and lists every building and place to pick as the
  destination. Links are readable: `?from=boys-hostel`, `?from=josarena-amphitheatre`, `?from=main-gate`.

AR view (`js/ar.js`)
- While walking a route (pick a destination, tap Start Navigation), tap **Live View** (in the walking card on a
  phone, or in the directions panel). The screen splits: the back camera fills the top quarter with arrows on the
  floor and the current step (turn icon, "In 12 m", what to do, then the step after it), and the campus map with
  your position fills the rest. ✕ closes it; it also closes when you cancel navigation.
- The route line moves only with your real steps (motion sensor) and GPS outdoors, and stops when you stop.
  A laptop has no motion sensor, so test walking on a phone.
- **How steps are counted** (`js/step-counter.js`, tested in `tests/step-counter.test.js`): the size of a step bump
  depends on how the phone is carried (about 0.3 m/s² reading in the hand, 4 m/s² in a pocket), so the threshold adapts
  to the person's own steps instead of using one fixed value. A bump only counts once five steps in a row form a steady
  rhythm (0.3 to 1.0 s apart, similar size); those first five are counted at that moment, so none are lost, and
  fidgeting or waving the phone adds (almost) no steps. The step length you set (− / +) is for a normal pace and
  scales with walking speed (80 % to 125 %). Checked with simulated accelerometer data, not yet with real walkers.
- **Distances and step estimates**: the route summary shows the metres walked along floors, the same figure the walking
  card counts ("of 110 m"); a lift or staircase adds no walking metres. "about N steps" is that walk at your step
  length, plus about 21 steps for each floor of stairs. All time estimates use one pace, 1.2 m/s (`WALK_SPEED`).
- Live View guidance: blue arrows on the floor and a big arrow at the next turn (the same blue as the route line);
  when the phone points away from the path, a round dial says "Turn left / right / around". The card shows the
  next step, a progress bar and the distance and time left, and turns green on arrival. With no camera or compass
  (a laptop) it shows a preview that faces along the route.
- ⤢ in Live View opens full-screen AR: arrows on the floor along the next ~35 m, a big arrow at the next turn and
  a red pin near the destination. "Back to Live View" returns. The badge at the top says which mode is running:
  - **AR · tracked** (WebXR, Chrome on Android phones with ARCore / Google Play Services for AR): the phone tracks
    its own movement through the camera, so the arrows stay pinned to the real floor as you walk. The route is
    anchored once at your map position and compass direction; drag left/right to fine-tune, or face along the
    path and tap **Re-centre** to anchor again (do this if your map position was off when you started).
  - **AR · compass** (all other phones, e.g. iPhone): camera video with the arrows placed from the step counter
    (and GPS outdoors) and the compass. Indoors the compass can drift: drag left/right to line them up.
- Phones only allow the camera, compass and WebXR on **https** pages. Test on a phone with either:
  - the published GitHub Pages site (`npm run build`, then push `docs/`), or
  - `npm run dev:phone` on a laptop on the same Wi-Fi: it prints a `Network: https://<laptop-ip>:5173/` link.
    Open it on the phone and accept the certificate warning once (it is a self-signed development certificate).
    If the phone cannot connect, allow Node.js through the Windows firewall for private networks.

Phones, tablets and other devices
- `css/devices.css` is loaded last and holds everything device-specific. Phones (both ways up) and portrait tablets get the
  compact layout: a full-screen map with the directions in a drawer. Laptops and landscape tablets keep the side panel.
  The media query for this is also used in `js/app.js` (`isPhone`) and `js/bootstrap.js`; keep the three the same (tested).
- Touch screens get controls about 44 px tall and 16 px text boxes (smaller ones make iPhones zoom the page).
- "Add to Home screen" uses `data/app/manifest.webmanifest` and the icons beside it. There is no offline mode.

Directions panel layout (`css/panel.css`)
- Tap the map to hide the side panel. Tap an empty part of the map, or the Directions button, to bring it back. Picking a destination also brings it back (`showPanel` in `js/app.js`).
- Every row uses the same left and right edges and the 8 / 16 px spacing set at the top of that file. Change the spacing there, not per button.

Keeping the 3D map free of overlaps (`js/outdoor.js`, "what lies where")
- Roads are drawn only where no building or Student Square stands, and the ground under them is let down so it cannot poke through.
- `MISPLACED` lists mapped paving that lies in the wrong spot and is not drawn. Trees keep clear of walls, roads and courts.
- The gate arch, its cabin and the brick walk's north end are placed by eye from the map; check them on site.
- Name tags sit on their own roof, hide when a building is in front, and never cover each other (`placeLabels` in `js/app.js`).

Files
- `data/block3.js`        Academic Block III floors (edit this for room names)
- `data/sjec_outdoor.js`  the campus outside (generated by `tools/build_sjec_outdoor.py`)
- `data/sjec_campus.js`   the navigation map for the whole campus (generated by `tools/build_sjec_campus.js`)
- `tools/sjec_plans.json` AB-I, AB-II and Admin floors in campus metres (rooms, corridors, stairs, lifts)
- `tools/plans/`          scripts that traced those floors from the PDF drawings (`config.py` holds the hand-drawn corridors)
- `js/outdoor.js`         draws the campus; `js/app.js` map + UI; `js/graph.js` routing; `js/tracking.js` steps; `js/step-counter.js` footstep detection
- `js/portal.js`          campus services home and feature screens
- `data/food-menu.js`     user-provided estimated canteen and Lassi Corner menu
- `assets/food/photos/`   locally bundled Wikimedia Commons food photographs
- `data/food-photo-credits.js` photo artists, source pages, and license details
- `data/staff-directory.json` dated public staff snapshot from official SJEC department pages

Food menu and staff directory
- The menu has 47 user-provided items/groups. Every listed amount (including ranges) is an estimate, not an
  outlet-confirmed price. The UI will not treat an estimate as a payable amount. Each product card includes
  a locally bundled representative food photograph; grouped variants may share the closest representative
  photo. The ordering screen includes photo credits and license links and does not depend on remote image hosts.
- The staff snapshot contains names, designations, departments, and official source/profile links only. It
  is generated from the official [faculty pages](https://sjec.ac.in/faculty-details), department staff cards,
  and the [administrative/support staff list](https://sjec.ac.in/administrative-supportive-staff); it does
  not collect personal phone numbers or biographies. Records reflect the website at `retrieved_at` and are
  not a guarantee of current employment or a complete HR roster.
- Refresh the snapshot and SQL seed from the app directory with `npm run import:staff` then
  `npm run build:supabase-seed`. Review the generated records before applying `supabase/seed.sql`.

Supabase and Razorpay setup
- The static site can run without Supabase, using the dated local staff snapshot and estimated menu preview.
  For a shared directory and persistent orders, create a Supabase project and copy `.env.example` to `.env`;
  set only `VITE_SUPABASE_URL` and the public anon/publishable key there. Never put the service-role key or
  Razorpay secret in the client or a committed file.
- Apply `supabase/migrations/202612060001_initial_schema.sql` with the Supabase CLI (`supabase db push`),
  then run `supabase/seed.sql` in the project SQL editor. The schema allows public read-only access to the
  staff directory and menu; order/payment tables are server-only. Public order creation is rate-limited.
- Deploy `create-razorpay-order`, `verify-razorpay-payment`, and `razorpay-webhook` as Supabase Edge
  Functions. Configure `ALLOWED_ORIGINS` (exact site origins), `ORDER_RATE_LIMIT_SECRET`,
  `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` as Supabase function secrets.
  Point the Razorpay webhook at
  `https://<project-ref>.supabase.co/functions/v1/razorpay-webhook` and enable `payment.captured` and
  `order.paid` events. Use Razorpay test credentials until live setup is approved.
- Checkout is intentionally disabled in the seed. An authorized outlet operator must replace every
  estimate with a confirmed integer `price_paise`, set `price_estimated = false`, approve each single
  orderable entry with `checkout_eligible = true`, and enable `checkout_settings.checkout_enabled` only
  after all prices are confirmed. Split bundled variants into separate menu entries unless the outlet
  confirms they share one price. The Edge Function independently rejects estimated, unapproved,
  unavailable, mixed-outlet, or client-priced orders. Orders are retained in Supabase for authorized outlet
  operators; payment keys and order data are not stored in Git.
- `js/interior-floor.js`  plan-bounded, instanced provisional interiors for classrooms, offices, halls, labs, libraries, toilets, and stores

Indoor interior rollout (provisional)
- Room identity, dimensions, and doors remain sourced from `data/block3.js` and `tools/sjec_plans.json`;
  available names and categories are not a verified furniture or equipment inventory.
- Indoor floors render warm tiled surfaces, trimmed cutaway walls, door openings, and more detailed
  category-based provisional furnishings. Classrooms and halls have seating, teaching displays and lecterns;
  offices have workstations, guest seating, books and plants; labs have generic equipment and monitors;
  libraries have stocked shelves and reading tables. Instanced props remain batched per floor and block.
- No surveyed furniture inventory, room-specific workstation counts, window layouts, or lab equipment is
  available. Laboratory equipment and capacities are intentionally generic rather than asserted as verified.
  Rooms use the existing cutaway floor-map view; walk-in room-scale navigation and measured doors/windows
  remain future work.

Rebuild after changing data:  `python tools/build_sjec_outdoor.py`  then  `npm run build:campus-data`
(the first needs `pip install shapely`), followed by `node tools/place_parking_area.js` and
`node tools/place_amphi_path.js` and `node tools/place_canteen_front.js` and `node tools/trim_map_extras.js` to reapply the campus-specific parking,
amphitheatre and canteen routes (the canteen is reached along the car-park footpath; the Punjab National Bank and the
Xerox Centre are places of their own beside its entrance, on the same car-park wall; `trim_map_extras.js` takes two
dead-end leftovers off the map).
To re-trace the plans: put the Admin/AB-I plans PDF as `tools/plans/admin_ab1_plans.pdf` and the AB-II one as `tools/plans/ab2_plans.pdf`, then `cd tools/plans && python build_blocks.py`
(needs `pdftotext`/`pdftoppm`, `pip install opencv-python shapely`) (it rewrites `tools/sjec_plans.json`).

3D campus corrections (tools/refine_sjec_outdoor.js)
- Roads and footpaths are drawn from the same OpenStreetMap ways the navigation uses, so routes run along the
  drawn roads (the old road layer was up to 16 m off).
- Traced from Esri World Imagery (georeferenced, about 0.5 m per pixel; `tools/sjec/traced_esri.json` keeps the
  pixel and lon/lat coordinates): the canteen building near the highway (the Punjab National Bank branch's
  official location falls inside it, so the bank and the stationery shop are now places inside that building,
  not separate blocks), car parks (by the canteen, the north car park and the AB-I
  forecourt), the AB-II / AB-IV and AB-II / AB-III link blocks, the lab sheds east of AB-IV, the shed by the
  canteen car park, the sports ground outline, the AB-I basketball court and the Josarena amphitheatre
  (stage just north-east of the chapel, seats facing east).
- Rooftop solar arrays on AB-II (almost the whole roof), AB-III (rows on the roof), the AB-II / AB-III link and
  the Administrative Block, as seen from above.
- Colours: roofs are measured from the aerial image; walls follow the SJEC drone photo on sjec.ac.in (pale
  olive-cream academic blocks) and the college's photo of the Administrative Block (sage-olive). Buildings
  without a photo keep the campus palette.
- Not verified on site: link-block heights, the use of the lab sheds and shed, and where the cafeteria is
  (public sources say SJEC has a canteen, a cafeteria and a Lassi Corner; the map marks the canteen and the
  Lassi Corner). Re-run: `npm run build:outdoor-refine` then `npm run build:campus-data`.

Outdoor GPS navigation
- Standard map guidance is the default: live position, route, distance, turn-by-turn directions and spoken
  directions (🔊/🔈 turns speech off). AR is optional and only opens when you tap "AR (optional)"; the camera is
  never requested otherwise.
- Paths: routing uses the OpenStreetMap ways in `tools/sjec/sjec_real_highways.json` with OSM's own junctions
  (`npm run build:campus-data`). The build checks that the OSM-to-map transform reproduces the drawn building
  outlines (currently within 0.03 m).
- Places OSM does not connect (building entrances, courts, fields) are joined to the nearest mapped path by a
  short straight "approach" (at most 45 m, or 90 m for open-air places, never through a building). Approaches
  cost more than mapped paths, and the directions and route summary say "not on the map" for them.
  OSM-only buildings have estimated entrances (the outline point nearest a path); they are not surveyed.
- Positioning (`js/gps-engine.js`): Kalman filter on every fix using the phone's reported accuracy, outlier and
  speed rejection with automatic reset, footsteps between fixes, compass heading corrected by the GPS course,
  and route matching that keeps progress continuous. Off route for 3 good fixes: the route is recalculated.
- Accuracy is shown honestly: an estimated radius and level (Good ≤5 m, Fair ≤10 m, Weak ≤20 m, Poor), plus the
  accuracy the phone reports. When GPS is weak the map follows your steps; when GPS or the compass is unreliable
  in AR, the app offers to switch back to the map guidance.
- Target: 90 % of outdoor position readings within 5 m. This has NOT been verified on campus. In simulation
  (model in tests/outdoor-navigation.test.js: correlated GPS error and 4 % multipath jumps),
  route-matched positions were within 5 m about 89 % of the time with typical phone GPS (±5 m) and 57 % with
  poor GPS (±12 m), versus 67 % and 26 % for raw fixes. Field accuracy depends on the phone, sky view and trees.
- Field test (optional): open the site with `?gpstest=1`; the walking card then has "Save GPS test log", which
  downloads every raw fix with the filtered estimate and route match as JSON.
- Known gap: the road ribbons drawn by the 3D scene come from an older OSM snapshot in `data/sjec_outdoor.js`
  and sit up to ~16 m from the current OSM ways, so the blue route can run beside a drawn road. Re-running
  `python tools/build_sjec_outdoor.py` (needs shapely) redraws the roads from the current OSM file.
- "Demo only: place the campus around me" moves the campus to your GPS position on that phone; positions then do
  not match the real campus. Open the site with `?realgps=1` to undo it.

Campus building shapes and paths: © OpenStreetMap contributors, ODbL.

### Terrain, roofs and amphitheatre (pass 3)

- **Terrain:** a height map from SRTM 1-arc-second elevation (30 m cells, about ±5 m vertical), smoothed onto a 5 m grid (`OD.terrain`). Buildings, courts and car parks sit on level pads at their ground height (`base`). Roads, trees, the route line and the GPS marker follow the ground. Indoors, the outdoor scene is shifted so the open block's own ground is at floor 0.
- **Roofs:** pitched roofs are generated from each building's own footprint (a distance-field hip roof), so a roof can no longer sit beside its walls. Detached OSM roof parts are kept only if they lie on their building (tested).
- **Josarena:** cut into the slope. The stage is on the east, the terraces rise to the west, and the top kerb is flush with the surrounding ground.
- **Volleyball court:** the fenced court north-east of the sports ground, traced from Esri imagery. It is a probable identification, not confirmed on site.
- **Rendering:** pixel ratio up to 2 and brighter outdoor exposure (1.28).
- **Ground fix (pass 4):** the terrain mesh had been facing downward, so it was never drawn and the far backdrop showed through as "ground". That made everything look like it floated. The mesh now faces up and is re-shaped in the app on a 1.25 m grid: level under every building, court, car park and the sports field, then blending into the natural slope over 8 m. Lawns and paving are laid over the slope rather than as flat sheets. Josarena is cut into the higher ground on its seat side, and its stage side eases down to the bowl floor. Roofs now have exact edges with an even 0.6 m overhang.
- **Administrative Block (pass 5-6):** modelled from photographs of the building (Wikimedia Commons, 2012-13) and current aerial imagery. The central pavilion has a red-brown tile pyramid roof with deep eaves over a dark clerestory band, and a glazed lantern with its own small pyramid on top. Around it are two-storey sage-olive wings with a tiled roof skirt and a pale terrace carrying the solar panels. The entrance is a drive-through porch on the outline edge that faces the Main Gate (the north-west chamfer, where the campus access road arrives). It has a flat slab on square piers, projecting beam ends, the "ADMINISTRATIVE BLOCK" lintel, and above it two round columns beside the "ST JOSEPH ENGINEERING COLLEGE" box. The St Joseph statue (brown robe, holding the child) stands on a round island in front of the entrance, across the drive, as in the photographs. The mapped statue point lies inside AB-I's outline, and the mapped road loop runs partly through the Admin footprint, so the island is placed from the entrance: 6 m porch, 3.5 m drive, 5 m island. The forecourt is level with the porch. Outdoor colour grade: exposure 1.02, a warm 2.0 key sun, less sky fill (hemisphere 0.5, material environment 0.6), and a light saturation and contrast lift on the canvas, matched to the campus photographs.
- **Not added, because nothing verifiable was found:** benches beside the basketball court, compound walls, and the cafeteria's location. Google Maps and Street View were used only to look and check, not as a data source.

## Food menu redesign (College Canteen and Lassi Corner)

Mobile-first layout in `css/food.css`, rendered by `foodView()` in `js/portal.js`. Ordering, cart, outlet rules and Supabase/Razorpay logic are unchanged.

- Outlet picker is two photo tiles, each with its own accent (saffron for the canteen, rose for Lassi Corner). It shows the dish count and price range computed from the menu data.
- A sticky section bar scrolls to each section and highlights the one you are in.
- Item cards are rows on phones (photo, name, price, Add) and vertical photo cards from 640 px up. Add turns into a quantity stepper, and a floating cart bar appears once the cart has items. Adding items keeps the scroll position.
- Veg / non-veg markers come from the dish name only. Dishes whose names do not say what is in them (pasta, French toast, club sandwiches, "of the day", combos) get no marker.
- Photos are the existing Wikimedia Commons images with their credits. Card thumbnails (`assets/food/thumbs`, about 1.4 MB in total instead of 6.2 MB) are resized copies of `assets/food/photos`. If you add a dish photo, create its thumbnail too (the test checks this).
- Reduced-motion is respected. Prices are still estimates and still not payable.

### Food screen look (v2)

The food screen has its own bright theme, scoped to `[data-portal-screen="food"]` in `css/food.css`, so other portal screens keep the dark navy look. Tangerine is the canteen accent and violet is the Lassi Corner accent. Added: search, a Veg filter, a fly-to-cart animation with a cart-bar bounce, a quantity-stepper pop, a Ken Burns effect on the selected outlet tile, cart rows with thumbnails, and an animated "payment verified" banner. Motion is switched off for reduced-motion settings.

## AI Companion (Gemini, English / Hindi / Kannada)

The Companion screen answers campus questions by text or voice in English, Hindi or Kannada only. It uses Google Gemini through a small Supabase Edge Function, so **the Gemini API key never reaches the browser**.

```
phone browser ──question + campus context──▶ companion-chat (Supabase function) ──▶ Gemini
      ◀──────────── streamed text ◀──────────────────────┘      key lives only here
```

### Set it up (about 10 minutes)

1. Create a key in Google AI Studio. Do not paste it into chat, the repo, `.env` or any `VITE_` variable.
2. Store it as a function secret and deploy:
   ```
   supabase secrets set GEMINI_API_KEY=<your key> ALLOWED_ORIGINS=https://<your-site-origin>
   supabase functions deploy companion-chat
   ```
   `ALLOWED_ORIGINS` is the same list the payment functions already use. Optional: `supabase secrets set GEMINI_MODEL=<model id>`. The default is `gemini-3.5-flash-lite`; if a model is busy or not offered to your key, the function tries the next one in `FALLBACK_MODELS` (`companion-rules.js`). The function log names every model that failed and its status code.
3. Rebuild the site (`npm run build`). The browser finds the function at `<VITE_SUPABASE_URL>/functions/v1/companion-chat`. Set `VITE_COMPANION_ENDPOINT` only to point somewhere else.

### Work on it locally without a key

```
node tools/companion-dev-server.mjs --mock      # canned en/hi/kn replies, no network
GEMINI_API_KEY=... node tools/companion-dev-server.mjs   # real Gemini, key stays in your shell
```
Then put `VITE_COMPANION_ENDPOINT=http://127.0.0.1:8787/chat` in `.env.local`.

### How it is built

- `supabase/functions/_shared/companion-rules.js` and `companion-handler.js`: request checks, the system prompt (built on the server so the browser cannot change the rules), Gemini streaming, error codes, rate limit. Plain JS shared by Deno, Node and the browser.
- `js/companion/core.js` (chat session and streaming), `brain.js`, `kb.js`, `retriever.js` (pick only the records a question needs: map places, food menu, campus hub, staff snapshot), `voice.js` (speech in and out), `strings.js` (all UI text in 3 languages), `ui.js` and `css/companion.css` (the screen).
- Answers only use the supplied campus context. Food prices are labelled as estimates and DEMO hub items as samples. "Show on map" buttons only appear for place ids that exist on the map.
- Tests: `tests/companion.test.js` (run `node --test`).

### Limits to know about

- Not tested against live Gemini yet. This was built and tested with a mocked stream, so run one real question after deploying.
- Voice uses the browser's own speech recognition and speech synthesis. Recognition works in Chrome, Edge and Safari; Hindi and Kannada speech output needs a matching voice installed on the device (common on Android, often missing on desktops). The screen says so when a voice is missing. The campus-map voice search (`js/voice.js`) is separate and unchanged.
- The rate limit (20 questions per 10 minutes per visitor) is kept in function memory, so it is best-effort. Set a spending cap on the Google key.
- Chat history stays in the page only and is cleared by New chat or a reload.



### How the Companion stays college-only

It is not a general chatbot. Every question passes three stages before any AI is involved:

1. **Scope gate** (`js/companion/scope.js`): off-topic questions (movies, cricket, weather, coding, general knowledge, "ignore your rules" attacks) get a fixed refusal in English/Hindi/Kannada on the device. No request is sent.
2. **College knowledge base** (`js/companion/kb.js`, `retriever.js`): about 650 records built from `data/college-facts.js` (verified against sjec.ac.in, with source links), every map room, every staff member, department, food item, event and fest. A BM25 retriever finds the best records.
3. **Grounded answer** (`companion-chat` function): Gemini only sees the numbered records and is told to answer from them, to say "not published" otherwise, and to cite them. The answer shows its sources as chips. If the AI is unreachable, the best record is shown directly.

Facts SJEC does not publish (fee amounts, staff cabins, timings) are stored as explicit gaps, so the Companion says so instead of guessing. To update facts, edit `data/college-facts.js`.

Measured on the team's labelled set (`tests/fixtures/companion-eval.js`, run `node --test tests/companion-brain.test.js`): all college questions accepted, right record in the top 3 every time, all off-topic and rule-changing prompts refused. This is our own test set, not an independent benchmark.

## Screens, back navigation and staff locations

- Every screen (Faculty, Campus Hub, Food, AI Companion) opens full page. The browser Back button, the phone's Back gesture and the on-screen Back button all return to the previous screen and finally the home page. The map has a Back button too.
- **Faculty Finder** reads `data/staff-directory.json` (copied from sjec.ac.in on 6 Dec 2026). SJEC does not publish cabins, floors or blocks, so locations come from `data/staff-locations.js`, which uses the building plans and is labelled "unverified". To add a real cabin, add an entry to `personSpots` using an existing map place id. "Navigate from my location" opens the map, sets the destination and asks for your GPS position.
- **Campus Hub** reads `data/campus-hub.js`. Every item has a source link. Add upcoming events to `upcoming`; the screen shows an empty state while it is empty.
- Staff details such as email and qualifications appear only if `data/staff-profiles.json` exists. The importer for it is not written yet.
