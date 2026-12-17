/* AR walking view: the phone's camera with the route drawn over it.
   "Live View" (the button while navigating) splits the screen: the back camera with the arrows and the
   step-by-step instruction in the top quarter, the campus map in the other three quarters. ⤢ in it opens
   the full-screen AR below; "Back to Live View" returns.
   The route is shown as blue arrows lying on the floor for the next ~25 m, up to a few metres past the first sharp
   turn, and the current instruction sits on top. Two modes:
   - WebXR (Chrome on Android phones with ARCore): the phone tracks its own movement through the camera, so the
     arrows stay pinned to the real floor while you walk. The route is anchored once, at your position on the map
     and the compass direction you face; drag left/right to fine-tune, "Re-centre" to anchor again.
   - Compass AR (everything else, e.g. iPhone): camera video with the arrows drawn from the step tracker (and GPS
     outdoors) and the compass. Indoors the compass can be off by a bit: drag left or right to line them up.
   Both need the https site (camera / motion sensors / WebXR are blocked on plain http). */
(function () {
  const T3 = window.THREE, $ = (id) => document.getElementById(id);
  const NAV = window.BlockNav; if (!NAV || !T3) return;
  const TR = () => NAV.tracking;
  const S = { on: false, stream: null, alpha: null, beta: 0, gamma: 0, abs: false, yawFix: 0, dragX: null, renderer: null, raf: 0, autoYaw: null, noteText: '', noteAt: 0 };

  // ---- overlay DOM ----
  const ov = document.createElement('div'); ov.id = 'ar'; ov.hidden = true;
  ov.innerHTML = `
    <video id="arVideo" playsinline muted autoplay></video>
    <canvas id="arCanvas"></canvas>
    <div class="ar-top"><span class="ar-mode" id="arMode"></span><b id="arHead"></b><span id="arText"></span></div>
    <div class="ar-turn" id="arTurn" hidden></div>
    <div class="ar-guide" id="arGuide" hidden aria-live="polite">
      <span class="ar-guide-dial"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 7 37 33l-13-6-13 6z"/></svg></span>
      <b id="arGuideTxt"></b>
    </div>
    <div class="ar-note" id="arNote"></div>

    <div class="ar-fallback" id="arFallback" hidden role="alert"><span id="arFallbackText"></span><button class="btn" id="arToMap" type="button">Use map guidance</button><button class="btn" id="arKeep" type="button">Keep AR</button></div>
    <div class="ar-live-top"><span class="ar-live-badge"><i></i>Live View</span>
      <span class="ar-live-btns"><button type="button" id="arFull" title="Full-screen AR" aria-label="Full-screen AR">⤢</button><button type="button" id="arLiveClose" title="Close Live View" aria-label="Close Live View">✕</button></span></div>
    <div class="ar-live" id="arLive">
      <span class="ar-live-ico" id="arLiveIco" aria-hidden="true"></span>
      <span class="ar-live-txt"><b id="arLiveHead"></b><span id="arLiveText"></span><small id="arLiveThen"></small></span>
      <span class="ar-live-prog"><i class="ar-live-track"><i id="arLiveBar"></i></i><em id="arLiveLeft"></em></span>
    </div>
    <div class="ar-bot">
      <button class="btn" id="arExit">Exit AR</button>
      <button class="btn" id="arRecenter" type="button" title="Face along the corridor you will walk, then tap" hidden>Line up</button>
      <span id="arMeta"></span>
    </div>`;
  document.body.appendChild(ov);
  const css = document.createElement('style');
  css.textContent = `
  #ar { position: fixed; inset: 0; z-index: 50; background: #1d2430; overflow: hidden; touch-action: none; color: #fff; font-family: inherit; }
  #ar[hidden] { display: none; }
  #arVideo, #arCanvas { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .ar-top { position: absolute; left: 12px; right: 12px; top: max(12px, env(safe-area-inset-top)); background: rgba(14,22,32,.78); border-radius: 14px; padding: 12px 14px; display: grid; gap: 2px; }
  .ar-top b { font-size: 26px; line-height: 1.1; }
  .ar-top span { font-size: 16px; opacity: .92; }
  .ar-turn { position: absolute; top: 50%; transform: translateY(-50%); font-size: 54px; text-shadow: 0 2px 10px rgba(0,0,0,.6); background: rgba(14,22,32,.55); border-radius: 50%; width: 84px; height: 84px; display: grid; place-items: center; }
  .ar-turn.l { left: 10px; } .ar-turn.r { right: 10px; } .ar-turn.b { left: 50%; transform: translate(-50%, -50%); font-size: 20px; width: auto; height: auto; border-radius: 12px; padding: 10px 14px; }
  .ar-turn[hidden] { display: none; }
  .ar-note { position: absolute; left: 12px; right: 12px; bottom: calc(76px + env(safe-area-inset-bottom)); text-align: center; font-size: 13px; text-shadow: 0 1px 4px rgba(0,0,0,.8); }
  .ar-bot { position: absolute; left: 12px; right: 12px; bottom: max(12px, env(safe-area-inset-bottom)); display: flex; gap: 8px; align-items: center; justify-content: space-between; }
  .ar-bot .btn { background: rgba(255,255,255,.92); color: #13202e; border: 0; }
  .ar-bot span { font-size: 13px; text-shadow: 0 1px 4px rgba(0,0,0,.8); }
  .ar-fallback { position: absolute; left: 12px; right: 12px; top: 50%; transform: translateY(-50%); display: grid; gap: 10px; padding: 14px; border-radius: 14px; background: rgba(14,22,32,.92); font-size: 15px; line-height: 1.4; text-align: center; }
  .ar-fallback[hidden] { display: none; }
  .ar-fallback .btn { background: rgba(255,255,255,.92); color: #13202e; border: 0; }
  .ar-fallback #arKeep { background: transparent; color: #fff; border: 1px solid rgba(255,255,255,.4); }
  #ar.xr { background: transparent; }
  #ar.xr #arVideo, #ar.xr #arCanvas { display: none; }
  /* Live View: top quarter of the map area, the map keeps the rest */
  #ar.split { position: relative; inset: auto; z-index: 4; grid-row: 1; grid-column: -2 / -1; align-self: start; height: var(--live-h); border-bottom: 2px solid rgba(78,162,239,.55); box-shadow: 0 6px 18px rgba(0,0,0,.35); }
  .app.live-on { --live-h: max(25dvh, 176px); }
  .app.live-on > .map { grid-row: 1; grid-column: -2 / -1; margin-top: var(--live-h); }
  .app.live-on .walkchip .wc-row:not(.wc-btns), .app.live-on .outside-hint { display: none; }
  @media (max-width: 760px) {   /* phone: one row of buttons under the map, view buttons just above it */
    .app.live-on .walkchip { right: max(12px, env(safe-area-inset-right, 0px)); padding: 8px 10px; }
    .app.live-on #wcLive { display: none; }
    .app.live-on .camera-controls { bottom: calc(max(12px, env(safe-area-inset-bottom, 0px)) + 66px); }
  }
  #ar.split .ar-top, #ar.split .ar-bot, #ar.split .ar-fallback { display: none; }
  #ar.split .ar-turn { top: 44%; width: 50px; height: 50px; font-size: 28px; }
  #ar.split .ar-turn.b { font-size: 14px; width: auto; height: auto; padding: 7px 10px; }
  #ar.split .ar-note { top: 40px; bottom: auto; font-size: 11px; opacity: .9; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ar-live-top, .ar-live { display: none; }
  #ar.split .ar-live-top { display: flex; position: absolute; left: 10px; right: 10px; top: 8px; justify-content: space-between; align-items: center; }
  .ar-live-badge { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; padding: 4px 9px; border-radius: 999px; background: rgba(8,14,25,.62); }
  .ar-live-badge i { width: 7px; height: 7px; border-radius: 50%; background: #ff4d4f; box-shadow: 0 0 0 3px rgba(255,77,79,.25); animation: arLivePulse 1.6s ease-in-out infinite; }
  @keyframes arLivePulse { 50% { opacity: .35; } }
  .ar-live-btns { display: flex; gap: 6px; }
  .ar-live-btns button { width: 32px; height: 32px; border-radius: 50%; border: 0; background: rgba(8,14,25,.62); color: #fff; font-size: 15px; line-height: 1; cursor: pointer; }
  #ar.split .ar-live { display: grid; grid-template-columns: 44px 1fr; gap: 10px; align-items: center; position: absolute; left: 10px; right: 10px; bottom: 10px; padding: 8px 12px 8px 8px; border-radius: 14px; background: rgba(8,14,25,.8); border: 1px solid rgba(255,255,255,.08); }
  .ar-live-ico { width: 44px; height: 44px; border-radius: 11px; background: #1a73e8; display: grid; place-items: center; }
  .ar-live-ico.end { background: #e0533d; } .ar-live-ico.vert { background: #8e5cf0; }
  .ar-live-ico svg { width: 26px; height: 26px; fill: none; stroke: #fff; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
  .ar-live-txt { display: grid; min-width: 0; line-height: 1.25; }
  .ar-live-txt b { font-size: 17px; }
  .ar-live-txt span { font-size: 13px; opacity: .95; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .ar-live-txt small { font-size: 11px; opacity: .65; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ar-live-txt small:empty { display: none; }
  /* no camera picture (laptop, or permission refused): a calm sky-to-floor backdrop under the 3D floor grid */
  #ar.nocam { background: linear-gradient(180deg, #2b4466 0%, #1c2d45 34%, #121c2b 62%, #0b121d 100%); }
  /* guidance dial: where to go, relative to where the phone points */
  .ar-guide { position: absolute; left: 50%; top: 46%; transform: translate(-50%, -50%); display: grid; justify-items: center; gap: 6px; pointer-events: none; z-index: 2; }
  .ar-guide[hidden] { display: none; }
  .ar-guide-dial { width: 76px; height: 76px; border-radius: 50%; background: rgba(255,255,255,.94); box-shadow: 0 8px 26px rgba(0,0,0,.35), 0 0 0 6px rgba(26,115,232,.22); display: grid; place-items: center; }
  .ar-guide-dial svg { width: 46px; height: 46px; fill: #1a73e8; transform: rotate(var(--rot, 0deg)); transition: transform .25s ease-out; }
  .ar-guide b { font-size: 14px; font-weight: 700; padding: 3px 10px; border-radius: 999px; background: rgba(8,14,25,.72); }
  .ar-guide.back .ar-guide-dial { box-shadow: 0 8px 26px rgba(0,0,0,.35), 0 0 0 6px rgba(255,170,60,.35); }
  .ar-guide.back svg { fill: #e8820c; }
  #ar.split .ar-guide { top: 34%; grid-auto-flow: column; align-items: center; gap: 8px; }
  #ar.split .ar-guide-dial { width: 54px; height: 54px; }
  #ar.split .ar-guide-dial svg { width: 32px; height: 32px; }
  #ar.split .ar-guide b { font-size: 12px; padding: 2px 8px; }
  .ar-note { transition: opacity .6s; }
  #ar.split .ar-note.fade { opacity: 0; }
  #ar.split .ar-guide:not([hidden]) ~ .ar-note { opacity: 0; }
  .ar-live-top, #ar.split .ar-live { z-index: 3; }
  #ar.split .ar-live { grid-template-columns: 40px 1fr; row-gap: 5px; column-gap: 10px; padding: 7px 12px 8px 8px; bottom: 8px; }
  #ar.split .ar-live-ico { width: 40px; height: 40px; border-radius: 10px; }
  #ar.split .ar-live-ico svg { width: 24px; height: 24px; }
  #ar.split .ar-live-txt b { font-size: 16px; }
  #ar.split .ar-live-txt span { font-size: 13px; -webkit-line-clamp: 1; }
  .ar-live-prog { grid-column: 1 / -1; display: flex; align-items: center; gap: 10px; }
  .ar-live-track { flex: 1; height: 4px; border-radius: 4px; background: rgba(255,255,255,.14); overflow: hidden; }
  .ar-live-track i { display: block; height: 100%; width: 0; border-radius: inherit; background: linear-gradient(90deg, #29a8ff, #1a73e8); transition: width .4s ease-out; }
  .ar-live-prog em { font-style: normal; font-size: 11px; opacity: .8; white-space: nowrap; font-variant-numeric: tabular-nums; }
  #ar.split .ar-live.done { background: rgba(10,60,36,.88); border-color: rgba(60,220,140,.35); }
  .ar-live.done .ar-live-ico { background: #19a35b; }
  .ar-live.done .ar-live-track i { background: #3ddc84; }
  @media (max-height: 640px) { #ar.split .ar-live-txt small { display: none; } }
  .ar-mode { justify-self: start; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; padding: 2px 8px; border-radius: 999px; background: rgba(25,195,125,.25); color: #b8f5d8; }`;
  document.head.appendChild(css);

  // ---- 3D scene: you stand at the origin, eyes 1.5 m up; x = east, z = south (map north = -z) ----
  const EYE = 1.35;   // phones are held about chest-to-eye height; the floor is this far below the camera
  const scene = new T3.Scene(), cam = new T3.PerspectiveCamera(62, 1, 0.1, 120);
  cam.position.set(0, EYE, 0);
  scene.add(new T3.HemisphereLight(0xffffff, 0x445566, 1.0));
  // The route is shown as flat arrows lying on the floor, one every SP metres, pointing the way. Each is fixed to a point of
  // the route (so they slide under you as you walk), fades in at your feet and out in the distance, and is hidden where
  // a real wall stands in front of it. Blue with a white edge, so they read on dark and light floors.
  const SP = 1.3, CHEV_MAX = 28, ribVis = new Float32Array(CHEV_MAX).fill(1);
  const chevMat = new T3.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T3.DoubleSide });
  const CHEV = [[0, 0.36], [0.45, -0.12], [0.45, -0.36], [0, 0.06], [-0.45, -0.36], [-0.45, -0.12]];   // tip, then round the outline
  function chevLayer(order, rgb) {
    const g = new T3.BufferGeometry();
    const pos = new T3.BufferAttribute(new Float32Array(CHEV_MAX * 18), 3), col = new T3.BufferAttribute(new Float32Array(CHEV_MAX * 24), 4);
    pos.setUsage(T3.DynamicDrawUsage); col.setUsage(T3.DynamicDrawUsage);
    g.setAttribute('position', pos); g.setAttribute('color', col);
    const idx = []; for (let i = 0; i < CHEV_MAX; i++) { const o = i * 6; idx.push(o, o + 1, o + 2, o, o + 2, o + 3, o, o + 3, o + 4, o, o + 4, o + 5); }
    g.setIndex(idx); g.setDrawRange(0, 0);
    const m = new T3.Mesh(g, chevMat); m.frustumCulled = false; m.renderOrder = order; m.visible = false; scene.add(m);
    return { m, g, pos, col, rgb };
  }
  const chevLayers = [{ L: chevLayer(1, [1, 1, 1]), scale: 1.25, y: 0.012, a: 0.9 }, { L: chevLayer(2, [0.12, 0.45, 1]), scale: 1, y: 0.016, a: 1 }];
  const pin = new T3.Group();     // destination marker
  { const m = new T3.MeshStandardMaterial({ color: 0xe0533d, emissive: 0x6b1e12 });
    const ball = new T3.Mesh(new T3.SphereGeometry(0.45, 20, 14), m); ball.position.y = 2.6;
    const cone = new T3.Mesh(new T3.ConeGeometry(0.3, 1.2, 16), m); cone.rotation.x = Math.PI; cone.position.y = 1.9;
    pin.add(ball, cone); }
  scene.add(pin);
  // faint floor grid, shown only when there is no camera picture, so the preview still reads as a floor
  const grid = new T3.GridHelper(160, 80, 0x5a7fae, 0x34507a);
  grid.material.transparent = true; grid.material.opacity = 0.35; grid.material.depthWrite = false; grid.visible = false;
  scene.add(grid);

  // ---- phone orientation -> camera ----
  const zee = new T3.Vector3(0, 0, 1), q0 = new T3.Quaternion(), q1 = new T3.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)), eul = new T3.Euler(), qYaw = new T3.Quaternion();
  function onOrient(e) {
    if (e.alpha === null || e.alpha === undefined) return;
    let a = e.alpha;
    if (typeof e.webkitCompassHeading === 'number' && !isNaN(e.webkitCompassHeading)) { a = 360 - e.webkitCompassHeading; S.abs = true; S.compassAcc = typeof e.webkitCompassAccuracy === 'number' && e.webkitCompassAccuracy >= 0 ? e.webkitCompassAccuracy : undefined; }   // iPhone: true heading
    else if (e.absolute || e.type === 'deviceorientationabsolute') S.abs = true;
    else if (S.abs) return;   // keep the absolute source once we have one
    S.alpha = a; S.beta = e.beta || 0; S.gamma = e.gamma || 0;
  }
  function screenAngle() { try { return (screen.orientation && screen.orientation.angle) || window.orientation || 0; } catch (e) { return 0; } }
  function applyOrientation(c = cam, withFix = true) {
    if (S.alpha === null) {   // no compass: look along the route ahead (a preview), a little down
      c.quaternion.setFromEuler(new T3.Euler(S.split ? -0.17 : -0.15, -(S.autoYaw || 0), 0, 'YXZ'));
      if (withFix) { qYaw.setFromAxisAngle(new T3.Vector3(0, 1, 0), S.yawFix * Math.PI / 180); c.quaternion.premultiply(qYaw); }
      return;
    }
    const d = Math.PI / 180;
    eul.set(S.beta * d, S.alpha * d, -S.gamma * d, 'YXZ');
    c.quaternion.setFromEuler(eul); c.quaternion.multiply(q1); c.quaternion.multiply(q0.setFromAxisAngle(zee, -screenAngle() * d));
    if (withFix) { qYaw.setFromAxisAngle(new T3.Vector3(0, 1, 0), S.yawFix * d); c.quaternion.premultiply(qYaw); }
  }
  // which way a camera looks, as a map bearing (degrees clockwise from north)
  function camBearing(c = cam) { const v = new T3.Vector3(0, 0, -1).applyQuaternion(c.quaternion); return (Math.atan2(v.x, -v.z) * 180 / Math.PI + 360) % 360; }
  const compassCam = new T3.PerspectiveCamera();
  function compassBearing() { if (S.alpha === null || !S.abs) return null; applyOrientation(compassCam, false); return camBearing(compassCam); }

  // ---- route ahead of you ----
  const LOOK_AHEAD = 38, RIB_LEN = 24, RIB_MAX = 200;   // metres of route used for the compass dial / drawn on the floor
  const wrap180 = (a) => ((a + 540) % 360) - 180;
  // points every `step` metres along a polyline (map metres), not including its start
  function resample(line, step, max) {
    const out = []; let carry = step, run = 0;
    for (let i = 1; i < line.length && run < max; i++) {
      const a = line[i - 1], b = line[i], L = Math.hypot(b.x - a.x, b.y - a.y);
      let at = carry;
      while (at <= L && run + at <= max) { const k = at / L; out.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }); at += step; }
      carry = at - L; run += L;
    }
    return out;
  }
  // the stretch worth drawing on the floor: up to RIB_LEN m, and no further than a few metres past the first sharp turn
  // (beyond a corner the path would be drawn straight over the wall in front of you)
  function ribbonLine(line) {
    const out = [line[0]]; let run = 0, limit = RIB_LEN;
    for (let i = 1; i < line.length && run < limit; i++) {
      const a = line[i - 1], b = line[i], L = Math.hypot(b.x - a.x, b.y - a.y);
      if (run + L > limit) { const k = (limit - run) / L; out.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }); break; }
      out.push(b); run += L;
      const c = line[i + 1];
      if (c && limit === RIB_LEN) {
        const turn = Math.abs(wrap180(Math.atan2(c.x - b.x, c.y - b.y) * 180 / Math.PI - Math.atan2(b.x - a.x, b.y - a.y) * 180 / Math.PI));
        if (turn > 40) limit = Math.min(limit, run + 7);
      }
    }
    return out;
  }
  function aheadPoints(t) {
    const tr = TR(); if (!tr || !tr.route) return null;
    const R = tr.route(); if (!R) return null;
    const st = tr.state;
    // the distance walked jumps a step at a time: glide to it, so the path slides under you instead of snapping
    const dt = S.vt ? Math.min(0.1, Math.max(0, (t - S.vt) / 1000)) : 0; S.vt = t;
    if (S.vr !== R || S.vs !== st.stage || S.vd === undefined || Math.abs(st.d - S.vd) > 6) { S.vr = R; S.vs = st.stage; S.vd = st.d; }
    else S.vd += (st.d - S.vd) * (1 - Math.exp(-dt / 0.22));
    const d0 = S.vd, here = tr.positionAt(d0, st.stage); if (!here) return null;
    const segs = R.segs.filter((s) => s.stage === st.stage);
    const end = segs.length ? segs[segs.length - 1].d0 + segs[segs.length - 1].len : d0;
    const line = [{ x: here.x, y: here.y }];
    for (const s of segs) {
      const e = s.d0 + s.len;
      if (e <= d0 + 0.01) continue;
      if (s.d0 > d0 + LOOK_AHEAD) break;
      const p = e <= d0 + LOOK_AHEAD ? s.b : (() => { const k = (d0 + LOOK_AHEAD - s.d0) / s.len; return { x: s.a.x + (s.b.x - s.a.x) * k, y: s.a.y + (s.b.y - s.a.y) * k }; })();
      const q = line[line.length - 1];
      if (Math.hypot(p.x - q.x, p.y - q.y) > 0.05) line.push({ x: p.x, y: p.y });
      if (e > d0 + LOOK_AHEAD) break;
    }
    const last = R.segs.length ? R.segs[R.segs.length - 1] : null;
    const finalStage = st.stage === R.stops.length;
    return { here, line, pts: resample(line, 1.6, LOOK_AHEAD), rib: ribbonLine(line), vd: d0, d: st.d, end, dest: finalStage && last ? last.b : null, atStop: !!st.holding };
  }
  const W = (p, here) => new T3.Vector3(p.x - here.x, 0, -(p.y - here.y));

  // world points -> a gently rounded path, no segment longer than `dense` metres (so fades and wall tests follow the path)
  function smoothPath(pw, radius, dense) {
    const out = [pw[0]];
    for (let i = 1; i < pw.length - 1; i++) {
      const p = pw[i], a = pw[i - 1], b = pw[i + 1];
      const v1x = p.x - a.x, v1z = p.z - a.z, v2x = b.x - p.x, v2z = b.z - p.z, l1 = Math.hypot(v1x, v1z), l2 = Math.hypot(v2x, v2z);
      if (l1 < 1e-3 || l2 < 1e-3) continue;
      const turn = Math.abs(wrap180((Math.atan2(v2x, -v2z) - Math.atan2(v1x, -v1z)) * 180 / Math.PI));
      if (turn < 6) { out.push(p); continue; }
      const r = Math.min(radius, l1 * 0.45, l2 * 0.45), sx = p.x - v1x / l1 * r, sz = p.z - v1z / l1 * r, ex = p.x + v2x / l2 * r, ez = p.z + v2z / l2 * r;
      for (let k = 0; k <= 5; k++) { const u = k / 5, w0 = (1 - u) * (1 - u), w1 = 2 * u * (1 - u), w2 = u * u; out.push({ x: w0 * sx + w1 * p.x + w2 * ex, z: w0 * sz + w1 * p.z + w2 * ez }); }
    }
    if (pw.length > 1) out.push(pw[pw.length - 1]);
    const fine = [out[0]];
    for (let i = 1; i < out.length; i++) {
      const a = out[i - 1], b = out[i], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / dense);
      for (let k = 1; k <= n; k++) fine.push({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n });
    }
    return fine.slice(0, RIB_MAX);
  }
  // Put the arrows along the path. pw = the path in world coordinates starting under you; vd = metres walked along the route
  // (arrows keep their place on the route, so they glide under you as you walk).
  function setChevrons(pw, vd, floorY, seen) {
    const n = pw.length, cum = [0];
    for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pw[i].x - pw[i - 1].x, pw[i].z - pw[i - 1].z));
    const total = cum[n - 1];
    let k = 0, s = SP - (((vd % SP) + SP) % SP); if (s < 0.9) s += SP;
    for (; s < total - 0.15 && k < CHEV_MAX; s += SP, k++) {
      let i = 1; while (i < n - 1 && cum[i] < s) i++;
      const a = pw[i - 1], b = pw[i], seg = cum[i] - cum[i - 1] || 1, u = Math.max(0, Math.min(1, (s - cum[i - 1]) / seg));
      const px = a.x + (b.x - a.x) * u, pz = a.z + (b.z - a.z) * u;
      let tx = b.x - a.x, tz = b.z - a.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      const fade = Math.max(0, Math.min(1, (s - 0.9) / 1.2)) * (1 - Math.max(0, Math.min(1, (s - 10) / 10)));
      ribVis[k] += ((seen ? seen(px, floorY + 0.03, pz) : 1) - ribVis[k]) * 0.3;   // 0 where a real wall stands in front of that spot
      const al = 0.95 * fade * fade * (3 - 2 * fade) * ribVis[k];
      chevLayers.forEach(({ L, scale, y, a: la }) => {
        for (let j = 0; j < 6; j++) {
          const lx = CHEV[j][0] * scale, ly = CHEV[j][1] * scale, o = k * 6 + j;
          L.pos.array[3 * o] = px + tx * ly - tz * lx; L.pos.array[3 * o + 1] = floorY + y; L.pos.array[3 * o + 2] = pz + tz * ly + tx * lx;
          L.col.array[4 * o] = L.rgb[0]; L.col.array[4 * o + 1] = L.rgb[1]; L.col.array[4 * o + 2] = L.rgb[2]; L.col.array[4 * o + 3] = al * la;
        }
      });
    }
    chevLayers.forEach(({ L }) => { L.pos.needsUpdate = L.col.needsUpdate = true; L.g.setDrawRange(0, k * 12); L.m.visible = k > 0; });
  }

  // While you walk you are nearly always walking along the route, so the direction you move is the best compass there
  // is (indoors the real one is thrown off by steel and wiring). Turn the view slowly until the route lines up with
  // where the phone points. Not while you are dragging it by hand, and only when the phone points roughly along the path.
  function autoAlign(A, look, up, t, dt) {
    if (A.d !== S.lastD) { if (S.lastD !== undefined && A.d > S.lastD) S.walkT = t; S.lastD = A.d; }
    if (!S.walkT || t - S.walkT > 1800 || t - (S.dragT || 0) < 8000 || Math.abs(up) > 0.75 || A.atStop) return;
    const tgt = A.pts[1] || A.pts[0]; if (!tgt) return;
    const want = (Math.atan2(tgt.x - A.here.x, tgt.y - A.here.y) * 180 / Math.PI + 360) % 360, diff = wrap180(want - look);
    if (Math.abs(diff) > 55 || Math.abs(diff) < 1.5) return;
    S.yawFix -= Math.max(-5 * dt, Math.min(5 * dt, diff * 2 * dt));   // up to 5 degrees a second
  }

  // Lay the route into the 3D scene. toWorld maps a map point (metres, x east / y north) to scene x/z, floorY is the
  // floor height and lookBearing where the phone points (degrees).
  function placeRoute(A, t, toWorld, floorY, lookBearing, hasHeading, seen, dense) {
    chevLayers.forEach(({ L }) => { L.m.visible = false; }); pin.visible = false;
    const gd = $('arGuide');
    if (!A) { gd.hidden = true; return; }
    if (A.rib.length > 1) {
      const pw = smoothPath(A.rib.map((p) => { const v = toWorld(p); return { x: v.x, z: v.z }; }), 1.7, 1.5);
      if (pw.length > 1) setChevrons(pw, A.vd, floorY, seen);
    }
    if (A.dest && Math.hypot(A.dest.x - A.here.x, A.dest.y - A.here.y) < 60) { const v = toWorld(A.dest); pin.position.set(v.x, floorY, v.z); pin.visible = true; pin.rotation.y = t / 700; }
    // the path is off to the side or behind you: the dial points the way to turn (needs a real heading)
    const tgt = A.pts[1] || A.pts[A.pts.length - 1];
    if (tgt && !A.atStop && hasHeading) {
      const want = (Math.atan2(tgt.x - A.here.x, tgt.y - A.here.y) * 180 / Math.PI + 360) % 360;
      const diff = wrap180(want - lookBearing), ad = Math.abs(diff);
      gd.hidden = ad < 30;
      if (!gd.hidden) {
        gd.classList.toggle('back', ad > 150);
        gd.style.setProperty('--rot', `${Math.round(diff)}deg`);
        $('arGuideTxt').textContent = ad > 150 ? 'Turn around' : diff > 0 ? 'Turn right' : 'Turn left';
      }
    } else gd.hidden = true;
  }
  // mirror the walking card
  const shown = {};
  const setText = (id, v) => { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } };   // writing the same text again would redo the page layout every frame
  function mirrorCard() {
    const head = $('wkHead'), text = $('wkText'), count = $('wkCount');
    setText('arHead', head ? head.textContent : '');
    setText('arText', text ? text.textContent : '');
    // in tracked AR the status shows what the phone is doing: real floor found, depth sensor on, path lined up with where you walk
    setText('arMeta', (count ? count.textContent : '') + (XR.session ? ` · floor ${XR.measured ? '✓' : '…'} · depth ${XR.dInfo ? '✓' : '–'} · aligned ${XR.trust ? '✓' : '…'}` : ''));
  }

  // Live View instruction card: the turn icon, what to do and what comes after it
  const ICONS = {
    walk: '<path d="M12 20V5M6 11l6-6 6 6"/>',
    left: '<path d="M16 20v-7a4 4 0 0 0-4-4H5M9 5 5 9l4 4"/>',
    right: '<path d="M8 20v-7a4 4 0 0 1 4-4h7M15 5l4 4-4 4"/>',
    back: '<path d="M8 20V10a4.5 4.5 0 0 1 9 0v5M13.5 12l3.5 3.5 3.5-3.5"/>',
    end: '<path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>',
    stairs: '<path d="M4 20h5v-5h5v-5h6"/>',
    lift: '<path d="M7 3h10v18H7zM10 9.5l2-2 2 2M10 14.5l2 2 2-2"/>',
  };
  let liveKey = '', progKey = '';
  function liveCard() {
    const tr = TR(), v = tr && tr.view && tr.view();
    const R0 = tr && tr.route && tr.route();
    if (R0 && tr.state) {
      const total = R0.total || 1, done = Math.min(total, tr.state.d), left = Math.max(0, total - done);
      const pk = `${Math.round(done)}|${Math.round(total)}|${!!(v && v.arrived)}`;
      if (pk !== progKey) {
        progKey = pk;
        $('arLiveBar').style.width = `${Math.round(done / total * 100)}%`;
        $('arLiveLeft').textContent = v && v.arrived ? `${Math.round(total)} m walked` : `${Math.round(left)} m · ${Math.max(1, Math.round(left / (NAV.walkSpeed || 1.2) / 60))} min`;
        $('arLive').classList.toggle('done', !!(v && v.arrived));
      }
    }
    const head = v ? v.head : ($('wkHead') || {}).textContent || '', main = v ? v.main : ($('wkText') || {}).textContent || '';
    const kind = v ? (ICONS[v.icon] ? v.icon : 'walk') : 'walk';
    const then = v && v.then ? 'Then: ' + v.then : '';
    const key = head + '|' + main + '|' + kind + '|' + then;
    if (key === liveKey) return; liveKey = key;
    const ico = $('arLiveIco');
    ico.className = 'ar-live-ico' + (kind === 'end' ? ' end' : kind === 'stairs' || kind === 'lift' ? ' vert' : '');
    ico.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[kind]}</svg>`;
    $('arLiveHead').textContent = head;
    $('arLiveText').textContent = main.replace(' Tap the button when you get there.', '');
    $('arLiveThen').textContent = then;
  }
  // the camera picture is cropped to fill the view, so narrow the 3D camera to the part of the picture you see
  let fovKey = '';
  // Live View: the instruction card covers the bottom of the strip, so the camera picture and the 3D view are both
  // centred in the open area above it (moved together, so the arrows stay lined up with the camera picture).
  // w x h is the strip; the picture is laid out in a taller w x F box whose centre sits at yc.
  function fitCamera(w, h) {
    let F = h, y0 = 0;
    if (S.split) {
      const card = $('arLive'), top = card.offsetTop || h;
      const yc = Math.max(h * 0.28, Math.min(h / 2, (top + 34) / 2));   // middle of the area between the badge row and the card
      F = Math.round(2 * (h - yc)); y0 = Math.round(h - 2 * yc);
    }
    const v = $('arVideo'), vw = v.videoWidth, vh = v.videoHeight, key = `${w}x${h}x${F}x${vw}x${vh}x${S.split}`;
    if (key === fovKey) return; fovKey = key;
    v.style.top = y0 ? `${-y0}px` : ''; v.style.height = y0 ? `${F}px` : '';
    if (y0) cam.setViewOffset(w, F, 0, y0, w, h); else cam.clearViewOffset();
    h = F;
    let fov = S.split ? 52 : 62;
    if (vw && vh) {
      const half = 31.5 * Math.PI / 180;                       // phone cameras see about 63° along the long side
      const tanV = vh >= vw ? Math.tan(half) : Math.tan(half) * vh / vw;
      const frac = h / (vh * Math.max(w / vw, h / vh));        // share of the picture's height left after cropping
      fov = 2 * Math.atan(frac * tanV) * 180 / Math.PI;
    }
    cam.fov = fov; cam.aspect = w / Math.max(1, h); cam.updateProjectionMatrix();
  }

  // compass AR: you stand at the origin; the camera turns with the phone's sensors
  const qSmooth = new T3.Quaternion(), vLook = new T3.Vector3();
  new ResizeObserver((es) => { const r = es[0].contentRect; S.w = r.width; S.h = r.height; S.fit = true; }).observe(ov);
  $('arVideo').addEventListener('loadedmetadata', () => { S.fit = true; });
  function frame(t) {
    if (!S.on) return;
    S.raf = requestAnimationFrame(frame);
    if (S.lastT && t - S.lastT < 30) return;   // about 30 frames a second: plenty for arrows, and half the load of 60
    const dt = S.lastT ? Math.min(0.1, (t - S.lastT) / 1000) : 0.033; S.lastT = t;
    const w = S.w || ov.clientWidth, h = S.h || ov.clientHeight, pr = S.renderer.getPixelRatio();
    if (S.renderer.domElement.width !== Math.round(w * pr) || S.renderer.domElement.height !== Math.round(h * pr)) { S.renderer.setSize(w, h, false); S.fit = true; }
    if (S.fit || t - (S.fitAt || 0) > 800) { S.fit = false; S.fitAt = t; fitCamera(w, h); }
    const A = aheadPoints(t);
    if (S.alpha === null && A) {   // no compass: ease the view round to face the route a few metres ahead
      const tgt = A.pts[1] || A.pts[A.pts.length - 1];
      if (tgt && Math.hypot(tgt.x - A.here.x, tgt.y - A.here.y) > 0.5) {
        const want = Math.atan2(tgt.x - A.here.x, tgt.y - A.here.y);
        S.autoYaw = S.autoYaw === null ? want : S.autoYaw + Math.atan2(Math.sin(want - S.autoYaw), Math.cos(want - S.autoYaw)) * 0.06;
      }
    }
    applyOrientation();
    if (S.alpha !== null) {   // the sensors jitter a little: settle the view over ~60 ms so the path does not shake
      if (S.sq) qSmooth.slerp(cam.quaternion, 1 - Math.exp(-dt / 0.06)); else { qSmooth.copy(cam.quaternion); S.sq = true; }
      cam.quaternion.copy(qSmooth);
    }
    if (A && S.alpha !== null) {
      vLook.set(0, 0, -1).applyQuaternion(cam.quaternion);
      autoAlign(A, camBearing(), vLook.y, t, dt);
    }
    const nocam = !S.stream;
    if (S.nocam !== nocam) { S.nocam = nocam; grid.visible = nocam; ov.classList.toggle('nocam', nocam); }
    placeRoute(A, t, (p) => W(p, A.here), 0, camBearing(), S.alpha !== null);
    if (!S.split) mirrorCard();
    const note = $('arNote');
    if (note.textContent !== S.noteText) { S.noteText = note.textContent; S.noteAt = t; note.classList.remove('fade'); }
    else if (t - S.noteAt > 7000) note.classList.add('fade');
    if (S.split) { if (t - (S.cardAt || 0) > 250) { S.cardAt = t; liveCard(); } } else { checkReliability(t); if (t - (S.gpsAt || 0) > 400) { S.gpsAt = t; startFromGps(t); } }
    S.renderer.render(scene, cam);
  }

  // ---- WebXR: world-tracked AR ----
  // What makes this one accurate:
  //  - the phone measures how far you really walk, in metres: that moves you along the route (no step counting, and no
  //    compass guessing whether you walk forwards or backwards);
  //  - the real floor height comes from the phone's floor detection (a hit-test), not from a guess, so the path lies ON the floor;
  //  - which way the route runs in the real world is learned from the way you walk, so the path lines up with the corridor
  //    even where the compass is useless (steel, wiring);
  //  - where the phone has a depth sensor, parts of the path that would be behind a wall are hidden.
  const XR = { ok: false, session: null, renderer: null, anchor: null, frames: 0, since: 0, local: false, noCompass: false,
    hits: [], floorHits: [], floorY: null, floorGuess: null, measured: false, depth: false, dInfo: null, trail: [], s0: null, recent: [], pend: 0, trust: false, bv: 0, stage: -1, route: null, faceNext: false, here: null };
  const xrPos = new T3.Vector3(), xrDir = new T3.Vector3(), xrUpV = new T3.Vector3(0, 1, 0), dv = new T3.Vector3();
  const xrUserCam = new T3.PerspectiveCamera();   // WebXR overwrites the camera it renders with; keep `cam` for compass AR
  const D2R = Math.PI / 180;
  function labelArButton() {
    const b = $('arFull'); if (b) b.title = XR.ok ? 'Full-screen AR, path pinned to the floor' : 'Full-screen AR';
  }
  if (navigator.xr && window.isSecureContext && typeof navigator.xr.isSessionSupported === 'function') {
    navigator.xr.isSessionSupported('immersive-ar').then((ok) => { XR.ok = !!ok; labelArButton(); }).catch(() => {});
  }
  function xrToWorld(p) {
    const a = XR.anchor, phi = a.phi;
    const vx = p.x - a.mx, vz = -(p.y - a.my), c = Math.cos(phi), s = Math.sin(phi);
    return { x: vx * c + vz * s + a.px, z: -vx * s + vz * c + a.pz };
  }
  // the other way round: where a point of the phone's space is on the map (metres, x east / y north)
  function xrToMap(w) {
    const a = XR.anchor, c = Math.cos(a.phi), s = Math.sin(a.phi), dx = w.x - a.px, dz = w.z - a.pz;
    return { x: a.mx + dx * c - dz * s, y: a.my - (dx * s + dz * c) };
  }
  // the bearing (degrees) of the stretch of route you are about to walk: its first straight run of 2.5 m or more
  function lineDir(A) {
    let a = A.here, b = A.line[1] || A.here;
    for (let i = 1; i < A.line.length; i++) { a = A.line[i - 1]; b = A.line[i]; if (Math.hypot(b.x - a.x, b.y - a.y) >= 2.5) break; }
    return Math.atan2(b.x - a.x, b.y - a.y) * 180 / Math.PI;
  }
  // the point of the route (on this floor) closest to p: { x, y, d (metres along the route), off (metres away) }
  function nearestOnRoute(R, stage, p) {
    let best = null;
    for (const s of R.segs) {
      if (s.stage !== stage) continue;
      const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, u = Math.max(0, Math.min(1, ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / (dx * dx + dy * dy || 1e-9)));
      const x = s.a.x + dx * u, y = s.a.y + dy * u, off = Math.hypot(p.x - x, p.y - y);
      if (!best || off < best.off) best = { x, y, off, d: s.d0 + u * s.len };
    }
    return best;
  }
  // is there a turn of the route within r metres of d? (walkers round corners; the polyline does not, so do not learn from there)
  function nearCorner(R, d, stage, r) {
    const segs = R.segs.filter((s) => s.stage === stage), brg = (s) => Math.atan2(s.b.x - s.a.x, s.b.y - s.a.y) * 180 / Math.PI;
    for (let i = 1; i < segs.length; i++) if (Math.abs(segs[i].d0 - d) <= r && Math.abs(wrap180(brg(segs[i]) - brg(segs[i - 1]))) > 35) return true;
    return false;
  }
  // turn the route about the spot you stand on (that spot stays where it is)
  function xrSetPhi(phi, here) {
    const a = XR.anchor, w = xrToWorld(here); a.phi = phi; const w2 = xrToWorld(here);
    a.px += w.x - w2.x; a.pz += w.z - w2.z;
  }
  // the way the person faces, in XR space (radians): where the phone points, or, with the phone aimed steeply at the floor
  // or ceiling (where that is meaningless), where the top of the phone points
  function xrFacing() {
    if (Math.hypot(xrDir.x, xrDir.z) > 0.5) return Math.atan2(xrDir.x, -xrDir.z);
    const sg = xrDir.y < 0 ? 1 : -1;
    return Math.atan2(xrUpV.x * sg, -xrUpV.z * sg);
  }
  function xrAnchor(A, st) {
    const xrBearing = xrFacing();
    const outdoors = A.here.floor === 'G' && !A.here.zone;
    const lined = XR.faceNext;                         // "Line up": you say you are facing along the corridor
    let heading = !lined && outdoors ? compassBearing() : null;   // a compass is only trusted outdoors
    XR.noCompass = heading === null;
    if (XR.noCompass) heading = lineDir(A);            // otherwise assume you face the way the route starts; walking then corrects it
    XR.faceNext = false; S.yawFix = 0;
    XR.anchor = { mx: A.here.x, my: A.here.y, px: xrPos.x, pz: xrPos.z, phi: heading * D2R - xrBearing };
    XR.trail = []; XR.s0 = null; XR.recent = []; XR.pend = 0; XR.trust = lined; XR.bv = 0; XR.offSince = 0; XR.stage = st.stage; XR.route = TR().route();
    $('arNote').textContent = lined ? 'Lined up with the corridor. Keep walking: the arrows keep adjusting. Not right? Face along the corridor and tap Line up again.'
      : XR.noCompass ? 'Face along the corridor and tap Line up, or just walk straight ahead a few steps: the arrows then line up and show the whole route.'
      : 'Walk a few steps and the arrows line up with where you really go. Not along it? Drag left/right, or tap Line up while facing along the corridor.';
  }
  // the real floor: where the phone's floor detection meets the ground below and ahead of you
  function xrFloor(frame, ref) {
    if (XR.floorGuess === null) XR.floorGuess = xrPos.y - 1.3;   // until the floor is found: phones are held about 1.3 m up
    for (const src of XR.hits) {
      let res; try { res = frame.getHitTestResults(src); } catch (e) { continue; }
      for (const r of res) {
        const pose = r.getPose(ref); if (!pose) continue;
        const q = pose.transform.orientation, y = pose.transform.position.y, drop = xrPos.y - y;
        if (1 - 2 * (q.x * q.x + q.z * q.z) > 0.9 && drop > 0.7 && drop < 2.2) XR.floorHits.push(y);   // a surface facing up, 0.7-2.2 m below the phone
        break;
      }
    }
    if (XR.floorHits.length > 30) XR.floorHits.splice(0, XR.floorHits.length - 30);
    let target = XR.floorGuess;
    if (XR.floorHits.length >= 3) { const s = XR.floorHits.slice().sort((x, y) => x - y); target = s[s.length >> 1]; XR.measured = true; }
    XR.floorY = XR.floorY === null ? target : XR.floorY + (target - XR.floorY) * 0.08;
  }
  function xrDepth(frame, ref) {
    XR.dInfo = null; if (!XR.depth) return;
    try { const pose = frame.getViewerPose(ref), view = pose && pose.views[0]; XR.dInfo = view ? frame.getDepthInformation(view) : null; } catch (e) { XR.dInfo = null; }
  }
  // 1 = that spot on the floor is in view, 0 = something real (a wall) is in front of it
  function xrSeen(x, y, z, cam) {
    const di = XR.dInfo; if (!di) return 1;
    dv.set(x, y, z).applyMatrix4(cam.matrixWorldInverse);
    const depth = -dv.z; if (depth < 0.4) return 1;
    dv.applyMatrix4(cam.projectionMatrix);
    const u = dv.x * 0.5 + 0.5, v = 0.5 - dv.y * 0.5;
    if (u < 0.02 || u > 0.98 || v < 0.02 || v > 0.98) return 1;
    let m; try { m = di.getDepthInMeters(u, v); } catch (e) { return 1; }
    if (!(m > 0.1) || !isFinite(m)) return 1;
    return m < depth - (0.45 + 0.1 * depth) ? 0 : 1;
  }
  // Walking: the phone's own measured movement moves you along the route; the way you walk teaches the path's direction.
  function xrWalk(A, tr, t, dt) {
    const a = XR.anchor, st = tr.state;
    // Keep the route's "you are here" spot with you. Along the route this follows quickly (the distance walked is only as
    // exact as the footsteps), sideways very slowly: if you really are to one side of the corridor, the arrows show it.
    const w = xrToWorld(A.here), k1 = 1 - Math.exp(-dt / 1.5), k2 = 1 - Math.exp(-dt / 8), ex = xrPos.x - w.x, ez = xrPos.z - w.z, q1 = A.line[1];
    if (q1) {
      const wq = xrToWorld(q1); let tx = wq.x - w.x, tz = wq.z - w.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const al = ex * tx + ez * tz;
      a.px += al * tx * k1 + (ex - al * tx) * k2; a.pz += al * tz * k1 + (ez - al * tz) * k2;
    } else { a.px += ex * k1; a.pz += ez * k1; }
    if (!XR.s0) { XR.s0 = { x: xrPos.x, z: xrPos.z, t }; return; }
    const mx = xrPos.x - XR.s0.x, mz = xrPos.z - XR.s0.z, mv = Math.hypot(mx, mz);
    if (mv > 2.5) { XR.s0 = { x: xrPos.x, z: xrPos.z, t }; return; }   // tracking jumped: start measuring again
    if (mv < 0.3) { if (t - XR.s0.t > 1500) { XR.s0 = { x: xrPos.x, z: xrPos.z, t }; XR.recent = []; XR.pend = 0; } return; }   // standing still: slow drift never adds up
    const speed = mv / Math.max(0.05, (t - XR.s0.t) / 1000);
    XR.s0 = { x: xrPos.x, z: xrPos.z, t };
    if (speed < 0.45 || speed > 3) return;                       // lifting or waving the phone, or a shuffle: not walking
    if (tr.walking && !tr.walking(1500)) return;                 // the phone's step sensor felt no footstep
    if (A.atStop || st.arrived) return;
    // Walking keeps going one way; waving the phone about or leaning goes back and forth. Count the distance only when the
    // last few moves agree on a direction (distance from the first to the last, against the distance travelled).
    XR.recent.push({ mx, mz, mv }); if (XR.recent.length > 4) XR.recent.shift();
    let sx = 0, sz = 0, sl = 0; for (const r of XR.recent) { sx += r.mx; sz += r.mz; sl += r.mv; }
    if (XR.recent.length >= 3 && Math.hypot(sx, sz) / sl < 0.75) { XR.pend = 0; return; }
    if (XR.recent.length < 3) { XR.pend += mv; return; }   // too early to tell: hold the distance until it is clear
    const credit = mv + XR.pend; XR.pend = 0;
    let dir = 1;   // forwards or backwards along the route (only asked once the direction is confirmed by walking)
    if (XR.trust && A.line[1]) {
      const move = (Math.atan2(sx, -sz) + a.phi) / D2R, route = Math.atan2(A.line[1].x - A.here.x, A.line[1].y - A.here.y) / D2R;
      if (Math.abs(wrap180(move - route)) > 120) { if (++XR.bv >= 2) dir = -1; else return; } else XR.bv = 0;
    }
    const d0 = st.d; tr.addDistance(dir * credit);
    if (dir < 0) { XR.trail = []; XR.recent = []; return; }
    if (st.d - d0 < credit * 0.5) return;   // held at a stop: nothing to learn from this
    const here = tr.positionAt(st.d, st.stage); if (!here) return;
    XR.trail.push({ wx: xrPos.x, wz: xrPos.z, vx: here.x, vz: -here.y });
    if (XR.trail.length > 60) XR.trail.shift();   // the last ~18 m of walking
    xrFit(here, t);
  }
  // turn the route to best match the way you actually walked (rotation that lines your trail up with the route's shape)
  function xrFit(here, t) {
    const n = XR.trail.length; if (n < 6 || t - (S.dragT || 0) < 8000) return;
    const f = XR.trail[0], l = XR.trail[n - 1];
    const net = Math.hypot(l.wx - f.wx, l.wz - f.wz);
    if (net < 1.5) return;   // too short a walk to tell the direction
    let cwx = 0, cwz = 0, cvx = 0, cvz = 0;
    for (const s of XR.trail) { cwx += s.wx; cwz += s.wz; cvx += s.vx; cvz += s.vz; }
    cwx /= n; cwz /= n; cvx /= n; cvz /= n;
    let dot = 0, cross = 0;
    for (const s of XR.trail) { const wx = s.wx - cwx, wz = s.wz - cwz, vx = s.vx - cvx, vz = s.vz - cvz; dot += wx * vx + wz * vz; cross += wx * vz - wz * vx; }
    const tr = TR(), R = tr && tr.route && tr.route();
    if (XR.trust && R && nearCorner(R, tr.state.d, tr.state.stage, 2.5)) return;   // people cut corners; the route does not
    const diff = wrap180((Math.atan2(cross, dot) - XR.anchor.phi) / D2R);
    const lim = (XR.trust ? 1.5 : 20) * D2R;   // once lined up the path only ever eases round: it never swings
    xrSetPhi(XR.anchor.phi + Math.max(-lim, Math.min(lim, diff * D2R * Math.min(0.5, net / 6) * (XR.trust ? 0.4 : 1))), here);   // the longer the walk, the more it is trusted
    if (Math.abs(diff) < 4 && !XR.trust) { XR.trust = true; $('arNote').textContent = 'Arrows lined up with where you walk. Not along the corridor? Face along it and tap Line up.'; }
  }
  // Your real position (not just "somewhere on the planned route"): shown on the map, and if you really leave the route
  // for a few seconds the route is planned again from where you are.
  function xrWhere(A, tr, t) {
    if (!XR.trust || t - (XR.whereT || 0) < 250) return;
    XR.whereT = t;
    const st = tr.state, R = tr.route(), me = xrToMap(xrPos), q = nearestOnRoute(R, st.stage, me); if (!q) return;
    tr.setFreePos(q.off <= 2.5 ? { x: q.x, y: q.y } : me);
    if (q.off > 8) {
      if (!XR.offSince) XR.offSince = t;
      if (t - XR.offSince > 4000 && t - (XR.rerouteT || -1e9) > 15000 && !A.atStop && NAV.setPosition({ floor: A.here.floor, x: me.x, y: me.y, maxDistance: 12 })) {
        XR.rerouteT = t; XR.offSince = 0; $('arNote').textContent = 'You left the route: here is a new route from where you are.';
      }
    } else XR.offSince = 0;
  }
  // a new route (re-planned) or another floor: the way the map lies in the real world has not changed, so keep it
  function xrRouteChanged(tr) {
    const st = tr.state, R = tr.route();
    if (!XR.trust) { XR.anchor = null; return; }   // not lined up yet: line up again
    const newFloor = XR.stage !== st.stage; XR.route = R; XR.stage = st.stage;
    XR.trail = []; XR.recent = []; XR.pend = 0; XR.s0 = null; XR.bv = 0; XR.offSince = 0;
    if (newFloor) { XR.floorHits = []; XR.floorY = null; XR.floorGuess = xrPos.y - 1.3; XR.measured = false; return; }
    const q = nearestOnRoute(R, st.stage, xrToMap(xrPos));   // the new route starts at a corridor point: join it where you are
    if (q && q.d > 0.3 && q.off < 15) tr.addDistance(q.d);
  }
  function xrFrame(t, frame) {
    if (!S.on || !XR.session) return;
    const xrCam = XR.renderer.xr.getCamera(), ref = XR.renderer.xr.getReferenceSpace();
    xrPos.setFromMatrixPosition(xrCam.matrixWorld);
    xrDir.set(0, 0, -1).transformDirection(xrCam.matrixWorld); xrUpV.set(0, 1, 0).transformDirection(xrCam.matrixWorld);
    const dt = S.lastT ? Math.min(0.1, (t - S.lastT) / 1000) : 0.016; S.lastT = t;
    if (frame && ref) { xrFloor(frame, ref); xrDepth(frame, ref); }
    else if (XR.floorY === null) { XR.floorGuess = xrPos.y - 1.3; XR.floorY = XR.floorGuess; }
    const tr = TR(), A = aheadPoints(t);
    XR.frames++;
    XR.here = A ? A.here : null;
    if (XR.anchor && tr && (XR.route !== tr.route() || XR.stage !== tr.state.stage)) xrRouteChanged(tr);
    // anchor once tracking has started (and, outdoors, the compass has had a moment to report)
    if (!XR.anchor && A && XR.frames > 8 && (compassBearing() !== null || performance.now() - XR.since > 1500)) xrAnchor(A, tr.state);
    if (XR.anchor && A) { xrWalk(A, tr, t, dt); xrWhere(A, tr, t); }
    if (XR.anchor) {
      const look = ((xrFacing() + XR.anchor.phi) * 180 / Math.PI + 360) % 360;
      const cam = (xrCam.cameras && xrCam.cameras[0]) || xrCam;
      grid.visible = false;
      // until the walk has shown which way the route runs, show only a short row of arrows straight ahead: no corners we cannot be sure of
      let shown = A;
      if (A && !XR.trust) { const q = A.line[1] || A.here, ux = q.x - A.here.x, uy = q.y - A.here.y, l = Math.hypot(ux, uy) || 1; shown = { ...A, rib: [A.here, { x: A.here.x + ux / l * 7, y: A.here.y + uy / l * 7 }] }; }
      placeRoute(shown, t, xrToWorld, XR.floorY, look, XR.trust, XR.dInfo ? (x, y, z) => xrSeen(x, y, z, cam) : null);
    } else placeRoute(null, t);
    if (t - (S.cardAt || 0) > 250) { S.cardAt = t; mirrorCard(); startFromGps(t); }
    XR.renderer.render(scene, xrUserCam);
  }
  // floor detection and the depth sensor, where the phone has them
  async function xrSensing(session) {
    XR.hits = []; XR.depth = !!session.depthUsage;
    if (typeof XRRay === 'undefined' || typeof session.requestHitTestSource !== 'function') return;
    try {
      const viewer = await session.requestReferenceSpace('viewer');
      for (const d of [{ x: 0, y: -0.72, z: -0.69 }, { x: 0, y: -0.94, z: -0.34 }])   // two rays down at the floor ahead of you
        XR.hits.push(await session.requestHitTestSource({ space: viewer, offsetRay: new XRRay({ x: 0, y: 0, z: 0 }, d), entityTypes: ['plane'] }));
    } catch (e) { /* no floor detection: the floor is taken as 1.3 m below the phone */ }
  }
  // Returns true when a WebXR session started. requestSession is the first await, so the tap that opened AR
  // still counts as the user gesture the browser requires.
  async function openXR() {
    let session;
    const inits = [
      { requiredFeatures: ['local'], optionalFeatures: ['local-floor', 'dom-overlay', 'hit-test', 'depth-sensing'], domOverlay: { root: ov },
        depthSensing: { usagePreference: ['cpu-optimized'], dataFormatPreference: ['luminance-alpha', 'float32'] } },
      { requiredFeatures: ['local'], optionalFeatures: ['local-floor', 'dom-overlay', 'hit-test'], domOverlay: { root: ov } },
      { requiredFeatures: ['local'], optionalFeatures: ['local-floor', 'dom-overlay'], domOverlay: { root: ov } },
    ];
    for (const init of inits) { try { session = await navigator.xr.requestSession('immersive-ar', init); break; } catch (e) { /* try the simpler request */ } }
    if (!session) return false;
    XR.session = session; XR.anchor = null; XR.frames = 0; XR.since = performance.now(); S.yawFix = 0; S.lastT = 0; S.vt = 0; S.vd = undefined;
    XR.floorHits = []; XR.floorY = null; XR.floorGuess = null; XR.measured = false; XR.dInfo = null; XR.trail = []; XR.s0 = null; XR.recent = []; XR.pend = 0;
    ribVis.fill(1);
    S.on = true; ov.hidden = false; ov.classList.add('xr'); R.badSince = 0; $('arFallback').hidden = true;
    $('arMode').textContent = 'AR · tracked'; $('arRecenter').hidden = false;
    $('arNote').textContent = 'Hold the phone up and look at the floor ahead for a moment…';
    window.addEventListener('deviceorientationabsolute', onOrient);
    window.addEventListener('deviceorientation', onOrient);
    try {
      if (!XR.renderer) {
        XR.renderer = new T3.WebGLRenderer({ alpha: true, antialias: true });
        XR.renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
        XR.renderer.xr.enabled = true;
      }
      let floor = true;
      try { await session.requestReferenceSpace('local-floor'); } catch (e) { floor = false; }
      XR.local = !floor;
      XR.renderer.xr.setReferenceSpaceType(floor ? 'local-floor' : 'local');
      session.addEventListener('end', onXrEnd);
      await XR.renderer.xr.setSession(session);
      await xrSensing(session);
      const tr = TR(); if (tr && tr.setExternal) tr.setExternal(true);   // from now on the walked distance comes from the phone's motion tracking
      XR.renderer.setAnimationLoop(xrFrame);
      if (!session.domOverlayState) $('arNote').textContent = 'Press Back to leave AR.';
      return true;
    } catch (e) {
      try { await session.end(); } catch (e2) { /* ignore */ }
      ov.classList.remove('xr'); XR.session = null;
      return false;
    }
  }
  function onXrEnd() {
    if (XR.renderer) XR.renderer.setAnimationLoop(null);
    XR.hits.forEach((h) => { try { h.cancel(); } catch (e) { /* ignore */ } }); XR.hits = [];
    const tr = TR(); if (tr && tr.setExternal) tr.setExternal(false);
    XR.session = null; ov.classList.remove('xr');
    if (!S.on) return;
    if (S.fromSplit) { S.on = false; startCompass(true); } else close();   // back to Live View
  }

  // ---- start from where you really are ----
  // A route starts at the place you chose, but you are rarely standing exactly there. Like the map, AR takes the phone's GPS
  // position (filtered by the tracker) and plans the route from it. Indoors GPS is too weak to use, and then the chosen start stays.
  function startFromGps(t) {
    const tr = TR(), R = tr && tr.route && tr.route(); if (!R || S.split || !tr.state.on || !tr.fix) return;
    if (S.gpsFor !== R) {   // a new route; the one we plan ourselves from the GPS spot does not count
      S.gpsFor = R; S.gpsSince = t; S.gpsNoteShown = false;
      if (S.gpsSkip) { S.gpsSkip = 0; S.gpsDone = true; } else S.gpsDone = false;
    }
    if (S.gpsDone) return;
    const start = R.P[0];
    if (!start || start.floor !== 'G' || tr.state.stage !== 0) { S.gpsDone = true; return; }   // GPS says nothing about upper floors
    const f = tr.fix();
    if (f) {
      S.gpsDone = true;
      const reach = Math.max(30, 3 * f.radius), q = nearestOnRoute(R, 0, f), near = Math.max(6, 2 * f.radius);
      if (q && q.off <= near) {   // you are on (or beside) the planned route: join it where you really are
        if (Math.abs(q.d - tr.state.d) > 1) { tr.addDistance(q.d - tr.state.d); S.vd = undefined; }
        $('arNote').textContent = `Starting from your GPS position (±${Math.round(f.radius)} m). Face along the route and tap Line up.`;
      } else if (NAV.setPosition({ floor: 'G', x: f.x, y: f.y, maxDistance: reach })) { S.gpsSkip = 1; $('arNote').textContent = `Starting from your GPS position (±${Math.round(f.radius)} m). Face along the route and tap Line up.`; }
      else $('arNote').textContent = `GPS puts you ${Math.round(reach)}+ m from any mapped path, so the route starts at the place you chose.`;
    } else if (t - S.gpsSince > 12000) {
      S.gpsDone = true;
      const g = tr.gps && tr.gps(), r = g && g.status && g.status.radius;
      $('arNote').textContent = r ? `GPS is only about ±${r} m here, too weak to use: the route starts at the place you chose.` : 'No GPS fix yet: the route starts at the place you chose.';
    } else if (!S.gpsNoteShown) { S.gpsNoteShown = true; $('arNote').textContent = 'Finding your position from GPS…'; }
  }

  // AR is only as good as the position and the compass. When either is unreliable for a few seconds,
  // offer the standard map guidance (which keeps working on steps and the directions list).
  const R = { badSince: 0, dismissedUntil: 0, reason: '' };
  function arProblem() {
    const tr = TR(); if (!tr) return '';
    const st = tr.state, here = tr.positionAt && tr.positionAt(st.d, st.stage);
    const outdoors = here && here.floor === 'G' && !here.zone;
    if (S.alpha === null) return 'This device has no compass reading, so AR arrows cannot be lined up with the real world.';
    if (!S.abs && outdoors) return 'The compass is not giving a true-north reading, so AR arrows may point the wrong way.';
    if (typeof S.compassAcc === 'number' && S.compassAcc > 30) return `The compass is unreliable right now (±${Math.round(S.compassAcc)}°). AR arrows may point the wrong way.`;
    const g = tr.gps && tr.gps();
    if (outdoors && g && g.status) {
      const stale = g.ageMs !== null && g.ageMs > 15000;
      if (g.error) return `${g.error} AR arrows may be in the wrong place.`;
      if (stale || g.status.level === 'none') return 'No recent GPS fix, so AR arrows may be in the wrong place.';
      if (g.status.level === 'poor' || g.status.level === 'low') return `GPS accuracy is only about ±${g.status.radius} m here, so AR arrows may be in the wrong place.`;
    }
    return '';
  }
  function checkReliability(t) {
    const fb = $('arFallback');
    if (performance.now() < R.dismissedUntil) { fb.hidden = true; return; }
    const why = arProblem();
    if (!why) { R.badSince = 0; fb.hidden = true; return; }
    if (!R.badSince) R.badSince = performance.now();
    if (performance.now() - R.badSince < 4000) return;
    $('arFallbackText').textContent = `${why} The map guidance is more reliable here.`;
    fb.hidden = false;
  }

  // Live View sits in the app's grid above the map; full-screen AR covers everything
  function setSplit(on) {
    S.split = on; ov.classList.toggle('split', on);
    const app = $('app');
    if (on && app) { if (ov.parentNode !== app) app.appendChild(ov); }
    else if (ov.parentNode !== document.body) document.body.appendChild(ov);
    if (app) app.classList.toggle('live-on', on);
    ['wkAR', 'wcLive'].forEach((id) => { const b = $(id); if (b) b.classList.toggle('on', on); });
    $('arExit').textContent = S.fromSplit && !on ? 'Back to Live View' : 'Exit AR';
    if (!XR.session) $('arRecenter').hidden = on;   // the strip has no room for it; full-screen AR does
    liveKey = ''; fovKey = ''; S.fit = true;
    const v = $('arVideo'); if (v.srcObject) v.play().catch(() => {});   // moving a video element can pause it
  }
  function stopStream() { if (S.stream) { S.stream.getTracks().forEach((t) => t.stop()); S.stream = null; $('arVideo').srcObject = null; } }
  function needsNav() {
    const tr = TR(); if (tr && tr.state.on) return false;
    const n = $('wkSensor'); if (n) n.textContent = 'Start navigation first; Live View shows the route through your camera.';
    return true;
  }
  // open({ split: true }) = Live View; open() = full-screen AR (world-tracked where the phone supports it)
  async function open(opts = {}) {
    if (needsNav()) return;
    if (S.on) { if (opts.split && !S.split && !XR.session) { S.fromSplit = false; setSplit(true); } return; }
    S.fromSplit = false;
    if (!opts.split && XR.ok && await openXR()) return;
    return startCompass(!!opts.split);
  }
  // ⤢ in Live View: full-screen AR, then "Back to Live View"
  async function goFull() {
    S.fromSplit = true;
    if (XR.ok) {
      S.on = false; cancelAnimationFrame(S.raf); stopStream(); setSplit(false); ov.hidden = true;
      if (await openXR()) { $('arExit').textContent = 'Back to Live View'; return; }
      return startCompass(false);
    }
    setSplit(false);
    $('arMode').textContent = 'AR · compass';
    $('arNote').textContent = 'Hold the phone up in front of you. Arrows not along the corridor? Drag left or right to line them up.';
  }
  function exitFull() {
    if (!S.fromSplit) return close();
    if (XR.session) { XR.session.end().catch(() => {}); return; }   // onXrEnd brings Live View back
    S.fromSplit = false; setSplit(true);
    $('arNote').textContent = 'Tilt the phone down a little to see the arrows. Drag sideways to line them up.';
  }
  async function startCompass(split) {
    setSplit(split);
    ov.hidden = false; S.on = true; R.badSince = 0; R.dismissedUntil = 0; $('arFallback').hidden = true;
    $('arMode').textContent = 'AR · compass'; $('arRecenter').hidden = !!split; S.autoYaw = null; S.sq = false; S.lastT = 0; S.vt = 0; S.vd = undefined; S.walkT = 0; S.fit = true;
    $('arNote').textContent = split ? 'Tilt the phone down a little to see the arrows. Drag sideways to line them up.'
      : 'Hold the phone up in front of you. Arrows not along the corridor? Drag left or right to line them up.';
    if (!S.renderer) { S.renderer = new T3.WebGLRenderer({ canvas: $('arCanvas'), alpha: true, antialias: true, powerPreference: 'high-performance' }); S.renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1)); S.renderer.setClearColor(0x000000, 0); }
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') await DeviceOrientationEvent.requestPermission();
    } catch (e) { /* ignore */ }
    window.addEventListener('deviceorientationabsolute', onOrient);
    window.addEventListener('deviceorientation', onOrient);
    if (!S.stream) try {
      S.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      const v = $('arVideo'); v.srcObject = S.stream; await v.play().catch(() => {});
    } catch (e) {
      $('arNote').textContent = window.isSecureContext
        ? 'Camera not available on this device (or permission denied). Arrows are still shown.'
        : 'The camera needs the https site. On a phone, open the https link (npm run dev:phone, or the published site).';
    }
    if (!S.on) { stopStream(); return; }        // closed while the camera was starting
    setTimeout(() => {
      if (!S.on || S.alpha !== null || XR.session) return;
      $('arNote').textContent = S.stream ? 'No compass reading: the view follows the route ahead. Drag sideways to adjust.'
        : 'Preview: no camera or compass here. On a phone the camera picture shows behind the arrows.';
    }, 2500);
    cancelAnimationFrame(S.raf); S.raf = requestAnimationFrame(frame);
  }
  function close() {
    S.on = false; ov.hidden = true; cancelAnimationFrame(S.raf); S.gpsFor = null; S.gpsNoteShown = false;
    { const tr = TR(); if (tr && tr.setExternal) tr.setExternal(false); }
    ov.classList.remove('xr');
    if (XR.session) { const s = XR.session; XR.session = null; if (XR.renderer) XR.renderer.setAnimationLoop(null); s.end().catch(() => {}); }
    window.removeEventListener('deviceorientationabsolute', onOrient);
    window.removeEventListener('deviceorientation', onOrient);
    stopStream();
    S.fromSplit = false; setSplit(false);
  }
  // drag to correct the compass
  ov.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; S.dragX = e.clientX; });
  ov.addEventListener('pointermove', (e) => {
    if (S.dragX === null) return;
    const dx = e.clientX - S.dragX; S.dragX = e.clientX; S.dragT = performance.now();
    if (XR.session && XR.anchor) { if (XR.here) xrSetPhi(XR.anchor.phi - dx * 0.15 * D2R, XR.here); } else S.yawFix += dx * 0.15;
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => ov.addEventListener(n, () => { S.dragX = null; }));
  $('arExit').onclick = exitFull;
  $('arFull').onclick = goFull;
  $('arLiveClose').onclick = close;
  $('arToMap').onclick = close;   // back to the standard map guidance, which never stopped
  $('arKeep').onclick = () => { R.dismissedUntil = performance.now() + 60000; R.badSince = 0; $('arFallback').hidden = true; };
  // "Line up": you face along the corridor you are about to walk and tap; the arrows take that as the way it runs
  $('arRecenter').onclick = () => {
    if (XR.session) { XR.faceNext = true; XR.anchor = null; XR.frames = 0; XR.since = performance.now(); return; }
    const A = aheadPoints(performance.now()); if (!A) return;
    S.yawFix -= wrap180(lineDir(A) - camBearing()); S.dragT = performance.now();
    $('arNote').textContent = 'Lined up with the corridor. Not right? Face along the corridor and tap Line up again.';
  };
  NAV.ar = { open, close };
  const live = () => (S.on && S.split ? close() : open({ split: true }));   // the Live View buttons toggle it
  ['wkAR', 'wcLive'].forEach((id) => { const b = $(id); if (b) b.onclick = live; });
})();
