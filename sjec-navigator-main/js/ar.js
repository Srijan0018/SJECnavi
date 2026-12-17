/* AR walking view: the phone's camera with the route drawn over it.
   "Live View" (the button while navigating) splits the screen: the back camera with the arrows and the
   step-by-step instruction in the top quarter, the campus map in the other three quarters. ⤢ in it opens
   the full-screen AR below; "Back to Live View" returns.
   Arrows lie on the floor along the next ~35 m of the route, a big arrow floats ahead at the next turn,
   and the current instruction sits on top. Two modes:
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
      <button class="btn" id="arRecenter" type="button" hidden>Re-centre</button>
      <span id="arMeta"></span>
    </div>`;
  document.body.appendChild(ov);
  const css = document.createElement('style');
  css.textContent = `
  #ar { position: fixed; inset: 0; z-index: 50; background: #1d2430; overflow: hidden; touch-action: none; color: #fff; font-family: inherit; }
  #ar[hidden] { display: none; }
  #arVideo, #arCanvas { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .ar-top { position: absolute; left: 12px; right: 12px; top: max(12px, env(safe-area-inset-top)); background: rgba(14,22,32,.78); border-radius: 14px; padding: 12px 14px; display: grid; gap: 2px; backdrop-filter: blur(6px); }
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
  .ar-live-badge { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; padding: 4px 9px; border-radius: 999px; background: rgba(8,14,25,.62); backdrop-filter: blur(6px); }
  .ar-live-badge i { width: 7px; height: 7px; border-radius: 50%; background: #ff4d4f; box-shadow: 0 0 0 3px rgba(255,77,79,.25); animation: arLivePulse 1.6s ease-in-out infinite; }
  @keyframes arLivePulse { 50% { opacity: .35; } }
  .ar-live-btns { display: flex; gap: 6px; }
  .ar-live-btns button { width: 32px; height: 32px; border-radius: 50%; border: 0; background: rgba(8,14,25,.62); color: #fff; font-size: 15px; line-height: 1; backdrop-filter: blur(6px); cursor: pointer; }
  #ar.split .ar-live { display: grid; grid-template-columns: 44px 1fr; gap: 10px; align-items: center; position: absolute; left: 10px; right: 10px; bottom: 10px; padding: 8px 12px 8px 8px; border-radius: 14px; background: rgba(8,14,25,.8); backdrop-filter: blur(8px); border: 1px solid rgba(255,255,255,.08); }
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
  const scene = new T3.Scene(), cam = new T3.PerspectiveCamera(62, 1, 0.1, 200);
  cam.position.set(0, 1.5, 0);
  scene.add(new T3.HemisphereLight(0xffffff, 0x445566, 1.0));
  const dl = new T3.DirectionalLight(0xffffff, 0.6); dl.position.set(2, 5, 3); scene.add(dl);
  const chevGeo = (() => {   // flat chevron lying on the floor, pointing -z
    const s = new T3.Shape(); s.moveTo(0, 0.45); s.lineTo(0.42, -0.05); s.lineTo(0.42, -0.3); s.lineTo(0, 0.15); s.lineTo(-0.42, -0.3); s.lineTo(-0.42, -0.05); s.closePath();
    return new T3.ShapeGeometry(s).rotateX(-Math.PI / 2);
  })();
  const chevMat = new T3.MeshBasicMaterial({ color: 0x2f9bff, transparent: true, opacity: 0.85, side: T3.DoubleSide, depthWrite: false });
  const chevs = new T3.InstancedMesh(chevGeo, chevMat, 40); chevs.count = 0; scene.add(chevs);
  const arrow = new T3.Group();   // big 3D arrow floating ahead
  {
    const m = new T3.MeshStandardMaterial({ color: 0x1a73e8, emissive: 0x0b3d91, roughness: 0.35 });
    const sh = new T3.Shape();   // arrow outline, tip towards +y
    sh.moveTo(0, 0.75); sh.lineTo(0.5, 0.15); sh.lineTo(0.2, 0.15); sh.lineTo(0.2, -0.6); sh.lineTo(-0.2, -0.6); sh.lineTo(-0.2, 0.15); sh.lineTo(-0.5, 0.15); sh.closePath();
    const g = new T3.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
    g.translate(0, 0, -0.06); g.rotateX(-Math.PI / 2);   // lie flat, tip towards -z (ahead)
    const mesh = new T3.Mesh(g, m); mesh.rotation.x = 0.35;   // tilted up so it reads from eye height
    arrow.add(mesh);
  }
  scene.add(arrow);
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
  function aheadPoints() {
    const tr = TR(); if (!tr || !tr.route) return null;
    const R = tr.route(); if (!R) return null;
    const st = tr.state, here = tr.positionAt(st.d, st.stage); if (!here) return null;
    const segs = R.segs.filter((s) => s.stage === st.stage);
    const end = segs.length ? segs[segs.length - 1].d0 + segs[segs.length - 1].len : st.d;
    const pts = [];
    for (let d = st.d + 1.6; d <= Math.min(end, st.d + 38); d += 1.6) pts.push(tr.positionAt(d, st.stage));
    const last = R.segs.length ? R.segs[R.segs.length - 1] : null;
    const finalStage = st.stage === R.stops.length;
    return { here, pts, end, dest: finalStage && last ? last.b : null, atStop: !!st.holding };
  }
  const W = (p, here) => new T3.Vector3(p.x - here.x, 0, -(p.y - here.y));
  const dm = new T3.Object3D();

  // Lay the route into the 3D scene. toWorld maps a map point (metres, x east / y north) to scene x/z, yaw turns the
  // scene's north (-z) to the real north, floorY is the floor height and lookBearing where the phone points (degrees).
  function placeRoute(A, t, toWorld, yaw, floorY, lookBearing, hasHeading) {
    chevs.count = 0; arrow.visible = false; pin.visible = false;
    const gd = $('arGuide');
    if (!A) { gd.hidden = true; return; }
    A.pts.forEach((p, i) => {
      if (i >= 40) return;
      const nx = A.pts[i + 1] || p, pv = A.pts[i - 1] || A.here;
      const v = toWorld(p), dir = Math.atan2(nx.x - pv.x, nx.y - pv.y);   // bearing of the path here (radians)
      dm.position.set(v.x, floorY + 0.02, v.z); dm.rotation.set(0, -dir + yaw, 0);
      const sc = 1 + Math.min(1, i / 14) * 0.4; dm.scale.set(sc, 1, sc);
      dm.updateMatrix(); chevs.setMatrixAt(chevs.count++, dm.matrix);
    });
    chevs.instanceMatrix.needsUpdate = true;
    chevMat.opacity = 0.55 + 0.3 * Math.sin(t / 260);
    // floating arrow ~3 m ahead, pointing along the path a few metres on
    const a0 = A.pts[1] || A.pts[0], a1 = A.pts[4] || A.pts[A.pts.length - 1];
    if (a0 && a1) {
      const v = toWorld(a0); arrow.position.set(v.x, floorY + 1.15 + 0.06 * Math.sin(t / 300), v.z);
      arrow.rotation.set(0, -Math.atan2(a1.x - a0.x, a1.y - a0.y) + yaw, 0); arrow.visible = true;
    }
    if (A.dest && Math.hypot(A.dest.x - A.here.x, A.dest.y - A.here.y) < 60) { const v = toWorld(A.dest); pin.position.set(v.x, floorY, v.z); pin.visible = true; pin.rotation.y = t / 700; }
    // the path is off to the side or behind you: the dial points the way to turn (needs a real heading)
    const tgt = A.pts[2] || A.pts[A.pts.length - 1];
    if (tgt && !A.atStop && hasHeading) {
      const want = (Math.atan2(tgt.x - A.here.x, tgt.y - A.here.y) * 180 / Math.PI + 360) % 360;
      const diff = ((want - lookBearing + 540) % 360) - 180, ad = Math.abs(diff);
      gd.hidden = ad < 30;
      if (!gd.hidden) {
        gd.classList.toggle('back', ad > 150);
        gd.style.setProperty('--rot', `${Math.round(diff)}deg`);
        $('arGuideTxt').textContent = ad > 150 ? 'Turn around' : diff > 0 ? 'Turn right' : 'Turn left';
      }
    } else gd.hidden = true;
  }
  // mirror the walking card
  function mirrorCard() {
    const head = $('wkHead'), text = $('wkText'), count = $('wkCount');
    $('arHead').textContent = head ? head.textContent : '';
    $('arText').textContent = text ? text.textContent : '';
    $('arMeta').textContent = count ? count.textContent : '';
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
  function frame(t) {
    if (!S.on) return;
    S.raf = requestAnimationFrame(frame);
    const w = ov.clientWidth, h = ov.clientHeight;
    if (S.renderer.domElement.width !== Math.round(w * S.renderer.getPixelRatio()) || S.renderer.domElement.height !== Math.round(h * S.renderer.getPixelRatio())) S.renderer.setSize(w, h, false);
    fitCamera(w, h);
    const A = aheadPoints();
    if (S.alpha === null && A) {   // no compass: ease the view round to face the route a few metres ahead
      const tgt = A.pts[3] || A.pts[A.pts.length - 1];
      if (tgt && Math.hypot(tgt.x - A.here.x, tgt.y - A.here.y) > 0.5) {
        const want = Math.atan2(tgt.x - A.here.x, tgt.y - A.here.y);
        S.autoYaw = S.autoYaw === null ? want : S.autoYaw + Math.atan2(Math.sin(want - S.autoYaw), Math.cos(want - S.autoYaw)) * 0.06;
      }
    }
    applyOrientation();
    grid.visible = !S.stream;
    ov.classList.toggle('nocam', !S.stream);
    placeRoute(A, t, (p) => W(p, A.here), 0, 0, camBearing(), S.alpha !== null);
    mirrorCard();
    const note = $('arNote');
    if (note.textContent !== S.noteText) { S.noteText = note.textContent; S.noteAt = t; note.classList.remove('fade'); }
    else if (t - S.noteAt > 7000) note.classList.add('fade');
    if (S.split) liveCard(); else checkReliability(t);
    S.renderer.render(scene, cam);
  }

  // ---- WebXR: world-tracked AR ----
  // The route is anchored once: your map position goes where the phone is, and the map's north is turned to the
  // real north using the compass (or, with no compass, the way you face is taken as the way the route starts).
  // After that the phone's own motion tracking keeps the arrows fixed to the floor as you walk.
  const XR = { ok: false, session: null, renderer: null, anchor: null, frames: 0, since: 0, local: false, noCompass: false };
  const xrPos = new T3.Vector3(), xrDir = new T3.Vector3();
  const xrUserCam = new T3.PerspectiveCamera();   // WebXR overwrites the camera it renders with; keep `cam` for compass AR
  const xrPhi = () => XR.anchor.phi - S.yawFix * Math.PI / 180;   // drag right = arrows follow the finger, as in compass AR
  function labelArButton() {
    const b = $('arFull'); if (b) b.title = XR.ok ? 'Full-screen AR, arrows pinned to the floor' : 'Full-screen AR';
  }
  if (navigator.xr && window.isSecureContext && typeof navigator.xr.isSessionSupported === 'function') {
    navigator.xr.isSessionSupported('immersive-ar').then((ok) => { XR.ok = !!ok; labelArButton(); }).catch(() => {});
  }
  function xrToWorld(p) {
    const a = XR.anchor, phi = xrPhi();
    const vx = p.x - a.mx, vz = -(p.y - a.my), c = Math.cos(phi), s = Math.sin(phi);
    return { x: vx * c + vz * s + a.px, z: -vx * s + vz * c + a.pz };
  }
  function xrAnchor(A) {
    const xrBearing = Math.atan2(xrDir.x, -xrDir.z);   // where the phone points, in XR space (radians)
    let heading = compassBearing();                    // ...and in the real world (degrees), when there is a compass
    XR.noCompass = heading === null;
    if (XR.noCompass) {                                // no compass: assume you face the way the route starts
      const tgt = A.pts[2] || A.pts[A.pts.length - 1] || A.here;
      heading = Math.atan2(tgt.x - A.here.x, tgt.y - A.here.y) * 180 / Math.PI;
    }
    S.yawFix = 0;
    XR.anchor = { mx: A.here.x, my: A.here.y, px: xrPos.x, pz: xrPos.z, phi: heading * Math.PI / 180 - xrBearing,
      floorY: XR.local ? xrPos.y - 1.45 : 0 };        // 'local' space: the floor is about 1.45 m below the phone
    $('arNote').textContent = XR.noCompass
      ? 'No compass reading: the arrows assume you were facing along the route. Drag left/right to line them up, or turn that way and tap Re-centre.'
      : 'Arrows are pinned to the floor. Not along the path? Drag left/right to line them up, or tap Re-centre.';
  }
  function xrFrame(t) {
    if (!S.on || !XR.session) return;
    const xrCam = XR.renderer.xr.getCamera();
    xrPos.setFromMatrixPosition(xrCam.matrixWorld);
    xrDir.set(0, 0, -1).transformDirection(xrCam.matrixWorld);
    const A = aheadPoints();
    XR.frames++;
    // anchor once tracking has started and the compass has had a moment to report (or 1.5 s without one)
    if (!XR.anchor && A && XR.frames > 5 && (compassBearing() !== null || performance.now() - XR.since > 1500)) xrAnchor(A);
    if (XR.anchor) {
      const phi = xrPhi();
      const look = ((Math.atan2(xrDir.x, -xrDir.z) + phi) * 180 / Math.PI + 360) % 360;
      grid.visible = false;
      placeRoute(A, t, xrToWorld, phi, XR.anchor.floorY, look, true);
    } else placeRoute(null, t);
    mirrorCard();
    XR.renderer.render(scene, xrUserCam);
  }
  // Returns true when a WebXR session started. requestSession is the first await, so the tap that opened AR
  // still counts as the user gesture the browser requires.
  async function openXR() {
    let session;
    try {
      session = await navigator.xr.requestSession('immersive-ar', {
        requiredFeatures: ['local'], optionalFeatures: ['local-floor', 'dom-overlay'], domOverlay: { root: ov },
      });
    } catch (e) { return false; }
    XR.session = session; XR.anchor = null; XR.frames = 0; XR.since = performance.now(); S.yawFix = 0;
    S.on = true; ov.hidden = false; ov.classList.add('xr'); R.badSince = 0; $('arFallback').hidden = true;
    $('arMode').textContent = 'AR · tracked'; $('arRecenter').hidden = false;
    $('arNote').textContent = 'Hold the phone up and look at the floor ahead for a moment…';
    window.addEventListener('deviceorientationabsolute', onOrient);
    window.addEventListener('deviceorientation', onOrient);
    try {
      if (!XR.renderer) {
        XR.renderer = new T3.WebGLRenderer({ alpha: true, antialias: true });
        XR.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        XR.renderer.xr.enabled = true;
      }
      let floor = true;
      try { await session.requestReferenceSpace('local-floor'); } catch (e) { floor = false; }
      XR.local = !floor;
      XR.renderer.xr.setReferenceSpaceType(floor ? 'local-floor' : 'local');
      session.addEventListener('end', onXrEnd);
      await XR.renderer.xr.setSession(session);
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
    XR.session = null; ov.classList.remove('xr');
    if (!S.on) return;
    if (S.fromSplit) { S.on = false; startCompass(true); } else close();   // back to Live View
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
    liveKey = ''; fovKey = '';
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
    $('arMode').textContent = 'AR · compass'; $('arRecenter').hidden = true; S.autoYaw = null;
    $('arNote').textContent = split ? 'Tilt the phone down a little to see the arrows. Drag sideways to line them up.'
      : 'Hold the phone up in front of you. Arrows not along the corridor? Drag left or right to line them up.';
    if (!S.renderer) { S.renderer = new T3.WebGLRenderer({ canvas: $('arCanvas'), alpha: true, antialias: true }); S.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); S.renderer.setClearColor(0x000000, 0); }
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
    S.on = false; ov.hidden = true; cancelAnimationFrame(S.raf);
    ov.classList.remove('xr');
    if (XR.session) { const s = XR.session; XR.session = null; if (XR.renderer) XR.renderer.setAnimationLoop(null); s.end().catch(() => {}); }
    window.removeEventListener('deviceorientationabsolute', onOrient);
    window.removeEventListener('deviceorientation', onOrient);
    stopStream();
    S.fromSplit = false; setSplit(false);
  }
  // drag to correct the compass
  ov.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; S.dragX = e.clientX; });
  ov.addEventListener('pointermove', (e) => { if (S.dragX === null) return; S.yawFix += (e.clientX - S.dragX) * 0.15; S.dragX = e.clientX; });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => ov.addEventListener(n, () => { S.dragX = null; }));
  $('arExit').onclick = exitFull;
  $('arFull').onclick = goFull;
  $('arLiveClose').onclick = close;
  $('arToMap').onclick = close;   // back to the standard map guidance, which never stopped
  $('arKeep').onclick = () => { R.dismissedUntil = performance.now() + 60000; R.badSince = 0; $('arFallback').hidden = true; };
  $('arRecenter').onclick = () => { XR.anchor = null; XR.frames = 0; XR.since = performance.now(); };   // anchor again where you stand now
  NAV.ar = { open, close };
  const live = () => (S.on && S.split ? close() : open({ split: true }));   // the Live View buttons toggle it
  ['wkAR', 'wcLive'].forEach((id) => { const b = $(id); if (b) b.onclick = live; });
})();
