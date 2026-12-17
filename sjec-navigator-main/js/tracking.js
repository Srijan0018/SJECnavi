/*
 * Live tracking by counting footsteps (pedestrian dead reckoning, snapped to the route).
 *
 * How it works
 *  1. The phone's accelerometer gives ~60 readings a second.
 *  2. Every step makes a bump in the total acceleration. We detect each bump = 1 step.
 *  3. Each step moves the red "you" arrow ~0.7 m forward ALONG THE ROUTE, so it
 *     always stays in the corridors and the directions tick off as you walk.
 *  4. At a lift or staircase the arrow waits; steps on the stairs don't count.
 *     Tap "I'm on floor X" (or scan that floor's QR code) to carry on.
 *  5. If the arrow drifts, tap any direction in the list to snap it there.
 *
 * Needs: HTTPS (GitHub Pages is fine). iPhones ask for permission when you tap Start.
 */
(function () {
  const NAV = window.BlockNav;
  if (!NAV) return;
  const $ = (id) => document.getElementById(id);

  // ---------- settings ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };
  let stride = store.get('nav.stride', 0.7);            // metres per step
  const SENS = { low: 1.3, normal: 0.75, high: 0.45 };    // bump size (m/s²) that counts as a step
  let sens = store.get('nav.sens', 'normal');

  // ---------- route geometry ----------
  let route = null;   // { segs, stops, stepDist, stepStage, total }
  function buildRoute(res, steps) {
    if (!res) return null;
    const P = res.path;
    const cum = [0], segs = [], stops = [];
    let d = 0, stage = 0;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i];
      if (a.floor !== b.floor) {
        // collapse a run of floor changes (a lift ride) into one stop
        if (!stops.length || stops[stops.length - 1].endIdx !== i - 1) {
          stops.push({ d, startIdx: i - 1, endIdx: i, kind: a.kind, name: a.ref ? a.ref.name : '', stage });
          stage++;
        }
        stops[stops.length - 1].endIdx = i;
        stops[stops.length - 1].toFloor = b.floor;
        stops[stops.length - 1].toFi = b.fi;
      } else {
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len > 0.01) segs.push({ a, b, d0: d, len, stage });
        d += len;
      }
      cum[i] = d;
    }
    // where each direction applies, and which floor-stage it belongs to
    const stepDist = [], stepStage = [];
    let st = 0;
    steps.forEach((s, i) => {
      const idx = Math.max(0, P.indexOf(s.at));
      stepDist[i] = s.at ? cum[idx] : 0;
      stepStage[i] = st;
      if (s.vertical) st++;
    });
    return { P, segs, stops, stepDist, stepStage, total: d, startFi: P[0].fi };
  }

  // the block a route point belongs to (null = outdoors on the campus paths)
  const blockOfN = (n) => (n.zone && n.zone !== 'walkway' ? n.zone : (n.kind !== 'corridor' && n.ref && n.ref.block) || null);
  function positionAt(d, stage) {
    const segs = route.segs.filter((s) => s.stage === stage);
    if (!segs.length) {
      // standing at a lift/stairs with no walking on this floor
      const stop = route.stops[stage - 1] || route.stops[stage];
      const n = stop ? route.P[stage === 0 ? stop.startIdx : stop.endIdx] : route.P[0];
      return { fi: n.fi, x: n.x, y: n.y, floor: n.floor, zone: blockOfN(n) };
    }
    let s = segs[0];
    for (const sg of segs) { if (d >= sg.d0 - 1e-6) s = sg; }
    const t = Math.max(0, Math.min(1, (d - s.d0) / s.len));
    return { fi: s.a.fi, floor: s.a.floor, x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t, zone: t < 0.5 ? blockOfN(s.a) || blockOfN(s.b) : blockOfN(s.b) || blockOfN(s.a) };
  }

  // ---------- tracking state ----------
  let gpsWatch = null, lastStepT = 0;
  const T = { on: false, d: 0, stage: 0, steps: 0, holding: null, arrived: false, gotSensor: false, gps: false, wake: null };

  function reset() {
    const r = NAV.getRoute();
    route = buildRoute(r.res, r.steps);
    T.d = 0; T.stage = 0; T.steps = 0; T.holding = null; T.arrived = false; T.gps = false;
    if (typeof G !== 'undefined') { G.match = null; G.offCount = 0; }
    $('walkBtn').hidden = !route;
    if (T.on && !route) stop();
    if (!T.on) NAV.showYou(null);
    if (T.on) update(true);
  }

  // ---------- which way is the person walking? ----------
  // Footsteps alone can't tell forward from backward, so we use the phone's heading.
  // We don't need true north: on the first forward steps we learn how the phone's heading
  // lines up with the map, then compare. Turned round (heading ~180° off) = walking back.
  // The heading comes from the gyroscope where possible (not thrown off by steel indoors).
  // The ▲ Forward / ▼ Back button overrides it and re-teaches the compass in one tap.
  const C = { heading: null, src: null, offset: null, samples: [], dir: 1, backVotes: 0, fwdVotes: 0, manualUntil: 0 };
  const wrap = (a) => ((a % 360) + 540) % 360 - 180;            // -180..180
  const circMean = (arr) => { let x = 0, y = 0; arr.forEach((a) => { x += Math.cos(a * Math.PI / 180); y += Math.sin(a * Math.PI / 180); }); return Math.atan2(y, x) * 180 / Math.PI; };
  // heading of the phone's top edge / back, valid whether the phone is held flat or upright
  function headingFrom(alpha, beta, gamma) {
    const d = Math.PI / 180, a = alpha * d, b = (beta || 0) * d, g = (gamma || 0) * d;
    const cA = Math.cos(a), sA = Math.sin(a), cB = Math.cos(b), sB = Math.sin(b), cG = Math.cos(g), sG = Math.sin(g);
    if (Math.abs(beta) > 45) {
      // upright: use the direction the back of the phone faces
      const vx = -cA * sG - sA * sB * cG, vy = -sA * sG + cA * sB * cG;
      return (Math.atan2(vx, vy) / d + 360) % 360;
    }
    return (360 - alpha + 360) % 360;
  }
  function takeHeading(h, src) {
    if (h === null || isNaN(h)) return;
    if (C.src && C.src !== src) {
      if (C.src === 'rel' && src !== 'rel') return;             // keep the gyro source once we have it
      if (src === 'rel') { /* switch to gyro */ } else return;
      C.heading = null; C.offset = null; C.samples = [];
    }
    C.src = src;
    C.heading = C.heading === null ? h : (C.heading + wrap(h - C.heading) * 0.3 + 360) % 360;
  }
  function onOrient(e) {
    // true-north compass for the GPS engine (only absolute readings: the relative gyro stream has no north)
    if (gpsH) {
      let abs = null;
      if (typeof e.webkitCompassHeading === 'number' && !isNaN(e.webkitCompassHeading)) abs = e.webkitCompassHeading;
      else if (typeof e.alpha === 'number' && e.alpha !== null && (e.absolute || e.type === 'deviceorientationabsolute')) abs = headingFrom(e.alpha, e.beta, e.gamma);
      if (abs !== null) gpsH.addCompass(abs - mapRotation(), Date.now());
    }
    if (typeof e.webkitCompassHeading === 'number' && !isNaN(e.webkitCompassHeading)) return takeHeading(e.webkitCompassHeading, 'ios');
    if (typeof e.alpha !== 'number' || e.alpha === null) return;
    // the relative (gyro) stream is steadier indoors; the absolute one is a fallback
    takeHeading(headingFrom(e.alpha, e.beta, e.gamma), e.absolute || e.type === 'deviceorientationabsolute' ? 'abs' : 'rel');
  }
  const bearingOf = (sg) => Math.atan2(sg.b.x - sg.a.x, sg.b.y - sg.a.y) * 180 / Math.PI;
  function segsAround() {
    const segs = route.segs.filter((sg) => sg.stage === T.stage);
    if (!segs.length) return null;
    let k = 0;
    segs.forEach((x, i) => { if (T.d >= x.d0 - 1e-6) k = i; });
    return { prev: segs[k - 1], cur: segs[k], next: segs[k + 1] };
  }
  function setDir(d) {
    C.dir = d;
    ['wkDir', 'wcDir'].forEach((id) => { const el = $(id); if (!el) return; el.textContent = d === 1 ? '▲ Forward' : '▼ Back'; el.classList.toggle('back', d === -1); });
  }
  function stepDirection() {
    if (performance.now() < C.manualUntil) return C.dir;          // you just chose it yourself
    const S = segsAround();
    if (C.heading === null || !S || S.cur.len < 0.5) return C.dir;
    const seg = bearingOf(S.cur) + (C.dir === -1 ? 180 : 0);      // the way you face if walking C.dir
    if (C.offset === null) {                                      // learning: assume you start facing forward
      C.samples.push(wrap(C.heading - seg));
      if (C.samples.length >= 3) C.offset = circMean(C.samples);
      return C.dir;
    }
    const rel = wrap(C.heading - C.offset - seg);                 // 0 = still facing the same way
    const nearCorner = (S.next && S.cur.d0 + S.cur.len - T.d < 4) || (S.prev && T.d - S.cur.d0 < 4);
    if (Math.abs(rel) > 135) {
      C.fwdVotes = 0;
      if (++C.backVotes < 2) return 0;                          // looks turned round: wait one step to be sure
      C.backVotes = 0; setDir(-C.dir); try { navigator.vibrate && navigator.vibrate(60); } catch (e) { /* ignore */ }
    } else {
      C.backVotes = 0;
      if (Math.abs(rel) < 50 && !nearCorner) C.offset += wrap(rel) * 0.15;   // follow slow compass drift
    }
    return C.dir;
  }
  function toggleDir() {
    setDir(-C.dir);
    C.backVotes = 0;
    C.manualUntil = performance.now() + 1500;
    // re-teach: from now on, the way the phone points = the chosen direction
    const S = route && segsAround();
    if (C.heading !== null && S) C.offset = wrap(C.heading - bearingOf(S.cur) - (C.dir === -1 ? 180 : 0));
    if (T.arrived && C.dir === -1) T.arrived = false;
    render();
  }

  function stageStart() { return T.stage === 0 ? 0 : route.stops[T.stage - 1].d; }

  // Distance walked, measured in metres by the phone's own motion tracking (AR). It is far more accurate than counting
  // steps and needs no compass, so while AR is driving (T.external) steps are only counted for the display.
  function addDistance(m) {
    if (!T.on || !route || !m || !isFinite(m)) return;
    lastStepT = Date.now();
    if (m < 0) { T.arrived = false; T.holding = null; T.d = Math.max(stageStart(), T.d + m); update(false, true); return; }
    if (T.arrived || T.holding) return;
    T.d += m; update(false);
  }
  function addSteps(n) {
    if (!T.on || !route) return;
    T.steps += n;                                   // always count, even while waiting at a lift
    lastStepT = Date.now();
    try { const c = $('wkCount'); c.classList.remove('tick'); void c.offsetWidth; c.classList.add('tick'); } catch (e) { /* ignore */ }
    if (T.external) { render(); return; }
    const dir = stepDirection();
    if (dir === -1) {
      T.arrived = false; T.holding = null;
      T.d = Math.max(stageStart(), T.d - n * stride);
      update(false, true); return;
    }
    if (dir === 0 || T.arrived || T.holding) { render(); return; }
    T.d = T.d + n * stride;
    if (gpsT && G.active) {
      const h = gpsH.value(Date.now());
      if (h) gpsT.addStep(n * stride, h.deg, Date.now());
    }
    update(false);
  }

  function update(force, back) {
    const stop = route.stops[T.stage];
    if (!back && stop && T.d >= stop.d) {
      T.d = stop.d;
      if (stop.kind === 'bridge') T.stage++;   // level passage into the next block: nothing to wait for
      else T.holding = stop;
    }
    if (!back && !stop && T.d >= route.total - 0.8) {
      T.d = route.total;
      if (!T.arrived) { T.arrived = true; try { navigator.vibrate && navigator.vibrate([120, 80, 120]); } catch (e) { /* ignore */ } }
    }
    const pos = positionAt(T.d, T.stage);
    const around = segsAround();
    NAV.showYou(pos, {
      active: T.on,
      walking: T.on && !T.arrived && !T.holding,
      distance: T.d,
      stage: T.stage,
      direction: C.dir,
      segmentIndex: around ? route.P.indexOf(around.cur.a) : null,
    });
    NAV.focusFloor(pos.floor, force);
    render();
  }

  function passStop() {
    if (!T.holding) return;
    T.stage++; T.holding = null;
    try { navigator.vibrate && navigator.vibrate(60); } catch (e) { /* ignore */ }
    update(true);
  }

  // ---------- UI ----------
  function currentStepIndex() {
    let cur = 0;
    route.stepDist.forEach((sd, i) => { if (route.stepStage[i] <= T.stage && sd <= T.d + 0.3) cur = i; });
    return cur;
  }

  function render() {
    if (!T.on || !route) return;
    const steps = NAV.getRoute().steps;
    const cur = currentStepIndex();
    NAV.highlightStep(cur);
    let head = '', main = '', shown = cur;   // shown: index of the step the instruction is about
    if (T.arrived) {
      head = 'Arrived'; shown = steps.length - 1; main = steps[shown].text;
    } else if (T.holding) {
      head = T.holding.kind === 'lift' ? 'In the lift' : 'On the stairs';
      main = `${steps[cur].text} Tap the button when you get there.`;
    } else {
      let next = cur + 1;
      while (next < steps.length && route.stepStage[next] > T.stage) next = steps.length; // beyond a lift/stairs
      if (next < steps.length) {
        const left = Math.max(0, route.stepDist[next] - T.d);
        head = left < 2 ? 'Now' : `In ${Math.round(left)} m`;
        main = steps[next].text; shown = next;
      } else {
        head = `In ${Math.max(1, Math.round(route.total - T.d))} m`; main = steps[cur].text;
      }
    }
    // for the camera Live View (js/ar.js): this instruction, its icon kind and the step after it
    const after = !T.arrived && steps[shown + 1];
    T.view = { head, main, icon: T.arrived ? 'end' : (steps[shown].icon || 'walk'), then: after ? after.text : '', arrived: !!T.arrived };
    $('wkHead').textContent = head;
    $('wkText').textContent = main;
    $('wkCount').textContent = `${T.steps} steps · ${Math.round(T.d)} of ${Math.round(route.total)} m`;
    if (T.gotSensor && !T.gps) $('wkSensor').textContent = `Counting your steps · motion sensor on${det.hz ? ` (${det.hz}/s)` : ''}`;
    const fb = $('wkFloor');
    fb.hidden = !T.holding;
    if (T.holding) fb.textContent = `I'm on ${(NAV.data.floorSpoken && NAV.data.floorSpoken[T.holding.toFloor]) || (T.holding.toFloor === 'G' ? 'the ground floor' : 'floor ' + T.holding.toFloor)}`;
    $('wkStride').textContent = `${stride.toFixed(2)} m`;
    // phone: small card on the map, so the directions panel can stay closed
    $('wcHead').textContent = head;
    $('wcText').textContent = main.replace(' Tap the button when you get there.', '');
    $('wcFloor').hidden = !T.holding;
    if (T.holding) $('wcFloor').textContent = fb.textContent;
    $('walk').classList.toggle('done', T.arrived);
  }

  // ---------- step detection ----------
  // Each step makes the phone bounce: the acceleration rises above its average at the
  // heel strike and dips below it in between. We count a step at every rise above the
  // threshold and re-arm only after the signal has dipped back below the average, so a
  // steady walk gives one count per step (the old version waited for the signal to go
  // almost flat, which never happens while you keep walking, so it stopped after 1 step).
  const det = { base: null, lp: 0, armed: true, last: 0, lastT: 0, n: 0, t0: 0, hz: 0, peak: 0, src: '' };
  function onMotion(e) {
    const a = e.accelerationIncludingGravity, lin = e.acceleration;
    let mag, src;
    if (a && a.x !== null && a.x !== undefined) { mag = Math.hypot(a.x, a.y || 0, a.z || 0); src = 'g'; }
    else if (lin && lin.x !== null && lin.x !== undefined) {
      // no gravity reading: follow the axis that moves the most (roughly the up-down one)
      const v = [lin.x || 0, lin.y || 0, lin.z || 0];
      det.var = det.var || [0, 0, 0];
      for (let i = 0; i < 3; i++) det.var[i] += (v[i] * v[i] - det.var[i]) * 0.02;
      const k = det.var.indexOf(Math.max(...det.var));
      mag = 9.81 + v[k]; src = 'l' + k;
    }
    else return;
    if (!isFinite(mag) || (mag === 0 && src === 'g')) return;
    const now = performance.now();
    const dt = Math.min(0.25, Math.max(0.004, det.lastT ? (now - det.lastT) / 1000 : 0.016)); det.lastT = now;
    if (det.base === null || det.src !== src) { det.base = mag; det.lp = 0; det.src = src; }
    det.base += (mag - det.base) * (1 - Math.exp(-dt / 1.0));   // slow average (gravity / posture)
    const bounce = mag - det.base;                               // signed: + at heel strike, - in between
    det.lp += (bounce - det.lp) * (1 - Math.exp(-dt / 0.05));   // remove jitter
    // sensor rate, shown so you can see the sensor is alive
    det.n++; if (!det.t0) det.t0 = now;
    if (now - det.t0 > 1000) { det.hz = Math.round(det.n * 1000 / (now - det.t0)); det.n = 0; det.t0 = now; render(); }
    if (!T.gotSensor) { T.gotSensor = true; render(); }
    if (Math.abs(det.lp) > 15) return;                           // a shake or a drop, not a step
    const thr = SENS[sens];
    if (det.armed) {
      if (det.lp > thr && now - det.last > 260) { det.armed = false; det.last = now; det.peak = det.lp; addSteps(1); }
    } else if (det.lp < thr * 0.15 || now - det.last > 1500) {
      det.armed = true;                                          // dipped back down: ready for the next step
    }
  }

  // ---------- outdoor GPS navigation (js/gps-engine.js) ----------
  // Every fix goes through the filter; a usable estimate is matched to the outdoor part of the route and
  // moves you along it. Indoors, or when GPS is weak, the footstep counter carries on and the map stays in charge.
  const SG = window.SJGPS;
  const gpsT = SG ? SG.createTracker() : null, gpsH = SG ? SG.createHeading() : null;
  const G = { active: false, match: null, offCount: 0, rerouteT: 0, status: SG ? SG.confidence(Infinity) : null, reported: null, lastFixT: 0, log: [], error: '' };
  const mapRotation = () => (NAV.data.geo && NAV.data.geo.rotation) || 0;
  const outdoorN = (n) => !blockOfN(n);
  function outdoorSegs() {
    return route ? route.segs.filter((sg) => sg.stage === T.stage && sg.a.floor === 'G' && (outdoorN(sg.a) || outdoorN(sg.b))) : [];
  }
  function gpsStatus() {
    return { status: G.status, reported: G.reported, active: G.active, error: G.error, ageMs: G.lastFixT ? Date.now() - G.lastFixT : null, heading: gpsH ? gpsH.value(Date.now()) : null, stats: gpsT ? Object.assign({}, gpsT.stats) : null };
  }
  function paintGps() {
    const el = $('wkGps');
    if (!el) return;
    el.hidden = !T.on;
    const st = G.status;
    if (!st) { el.textContent = 'GPS engine unavailable'; return; }
    const stale = G.lastFixT && Date.now() - G.lastFixT > 15000;
    el.dataset.level = G.error ? 'none' : stale ? 'poor' : st.level;
    const text = G.error
      ? G.error
      : st.level === 'none'
        ? 'Waiting for GPS…'
        : `GPS ±${st.radius} m · ${stale ? 'no recent fix' : st.label}${G.reported !== null ? ` (phone reports ±${Math.round(G.reported)} m)` : ''}`;
    const demo = NAV.demoPlacement && NAV.demoPlacement();
    $('wkGpsText').textContent = demo ? `Demo placement on (not real campus positions) · ${text}` : text;
    const s = gpsT && gpsT.stats;
    el.title = 'Estimated from your phone\'s reported accuracy and the route; it has not been measured on site.'
      + (s && s.fixes ? ` This walk: ${s.fixes} fixes, ${Math.round(100 * s.reportedWithin5 / s.fixes)}% reported within 5 m, ${s.rejected} rejected as unreliable.` : '');
    const chip = $('wcGps');
    if (chip) { chip.hidden = !T.on || !!G.error || st.level === 'none'; chip.dataset.level = el.dataset.level; chip.textContent = st.radius !== null ? `±${st.radius} m` : ''; }
  }

  function onGps(pos) {
    if (!T.on || !gpsT || !NAV.geoToLocal) return;
    const now = Date.now(), c = pos.coords;
    const L = NAV.geoToLocal(c.latitude, c.longitude);
    if (!L) return;
    G.error = ''; G.lastFixT = now; G.reported = c.accuracy;
    const out = gpsT.ingest({ x: L.x, y: L.y, acc: c.accuracy, t: now });
    if (typeof c.heading === 'number' && isFinite(c.heading)) gpsH.addCourse(c.heading - mapRotation(), c.speed, now);
    const est = out.estimate;
    G.status = SG.confidence(est ? est.radius : Infinity, c.accuracy);
    if (G.log.length < 5000) G.log.push({ t: now, lat: c.latitude, lng: c.longitude, acc: c.accuracy, speed: c.speed, heading: c.heading, x: +L.x.toFixed(2), y: +L.y.toFixed(2), accepted: out.accepted, reason: out.reason, ex: est && +est.x.toFixed(2), ey: est && +est.y.toFixed(2), radius: est && +est.radius.toFixed(2), d: null, off: null });
    paintGps();
    if (!route || !out.accepted || !est) return;
    if (!G.status.usable) {
      if (!T.gotSensor || G.active) $('wkSensor').textContent = `GPS is weak here (±${G.status.radius} m): the map follows your steps. Check the directions list.`;
      G.active = false;
      return;
    }
    const segs = outdoorSegs();
    if (!segs.length) { $('wkSensor').textContent = 'Indoors: following your steps.'; G.active = false; return; }
    gpsT.setMoving(now - lastStepT < 2500 || !T.gotSensor);
    const m = SG.matchRoute(segs, est, G.match || { d: T.d, t: now - 1000 }, now);
    if (!m) return;
    const entry = G.log[G.log.length - 1]; entry.d = +m.d.toFixed(2); entry.off = +m.off.toFixed(2);
    const offLimit = Math.max(15, 2 * est.radius);
    if (m.off > offLimit) {
      G.offCount++;
      if (!(G.offNoteUntil > now)) $('wkSensor').textContent = `You seem to be ${Math.round(m.off)} m from the route (GPS ±${G.status.radius} m).`;
      if (G.offCount >= 3 && est.radius <= 15 && now - G.rerouteT > 8000) {
        G.rerouteT = now; G.offCount = 0; G.match = null;
        const reach = Math.max(30, 3 * est.radius);
        const rerouted = NAV.setPosition({ floor: 'G', x: est.x, y: est.y, maxDistance: reach });
        G.offNote = rerouted
          ? `Off route: recalculated from your position (GPS ±${G.status.radius} m).`
          : `Off route, and no mapped path within ${Math.round(reach)} m of you. Head back to the route shown on the map.`;
        $('wkSensor').textContent = G.offNote;
        G.offNoteUntil = now + 6000;
        return;
      }
      if (G.offNoteUntil > now) $('wkSensor').textContent = G.offNote;
      return;
    }
    G.offCount = 0; G.match = { d: m.d, t: now }; G.active = true; T.gps = true;
    if (T.external) return;                         // AR is measuring the walk: GPS wobble must not move the path under you
    // standing still (the motion sensor felt no step for a few seconds): GPS wobble must not move you along the route
    if (T.gotSensor && now - lastStepT > 3000) { $('wkSensor').textContent = `Following GPS (±${G.status.radius} m) and your steps · standing still`; return; }
    // trust GPS more when it is good; blend with the footstep estimate when it is only fair
    const w = Math.max(0.35, Math.min(1, 6 / Math.max(1, est.radius)));
    let target = Math.max(stageStart(), m.d);
    // last floor of the route and GPS puts you within a few metres of the end: you have arrived
    const finalStage = T.stage === route.stops.length;
    if (finalStage && route.total - target <= Math.max(4, 0.8 * est.radius)) target = route.total;
    T.d = T.arrived && target >= T.d ? T.d : target === route.total ? target : T.d + (target - T.d) * w;
    T.holding = null;
    $('wkSensor').textContent = `Following GPS (±${G.status.radius} m)${T.gotSensor ? ' and your steps' : ''}`;
    update(false);
  }

  function onGpsError(error) {
    if (!T.on) return;
    G.active = false;
    G.error = error && error.code === 1
      ? 'Location permission denied: following your steps on the map.'
      : error && error.code === 3 ? 'GPS is taking long to respond: following your steps.' : 'GPS unavailable: following your steps.';
    $('wkSensor').textContent = G.error;
    paintGps();
  }
  function downloadGpsLog() {
    const blob = new Blob([JSON.stringify({ app: 'SJECnav', note: 'Raw phone GPS fixes with the filtered estimate and route match. Accuracy values are as reported by the phone.', geo: NAV.data.geo, fixes: G.log }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `sjecnav-gps-log-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  async function start() {
    if (!route) return;
    // iPhone: permission must be asked inside the tap
    try {
      if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
        const r = await DeviceMotionEvent.requestPermission();
        if (r !== 'granted') { $('wkSensor').textContent = 'Motion access was denied. Allow it in Settings → Safari → Motion & Orientation.'; }
      }
    } catch (e) { /* older browsers */ }
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') await DeviceOrientationEvent.requestPermission();
    } catch (e) { /* older browsers */ }
    window.addEventListener('devicemotion', onMotion);
    window.addEventListener('deviceorientationabsolute', onOrient);
    window.addEventListener('deviceorientation', onOrient);
    C.offset = null; C.samples = []; C.heading = null; C.src = null; C.backVotes = 0; C.manualUntil = 0; setDir(1);
    try { T.wake = await navigator.wakeLock.request('screen'); } catch (e) { T.wake = null; }
    T.on = true;
    document.getElementById('panel').classList.add('walking');
    $('walk').hidden = false; $('walkBtn').hidden = true; $('walkChip').hidden = false;
    if (NAV.closeDrawer) NAV.closeDrawer();
    $('wkSensor').textContent = 'Waiting for motion sensor…';
    T.gotSensor = false; T.gps = false; det.base = null; det.armed = true; det.n = 0; det.t0 = 0; det.hz = 0;
    setTimeout(() => {
      if (T.on && !T.gotSensor && !T.gps) $('wkSensor').textContent = 'No motion sensor found: open the app on your phone, the route moves as you walk.';
    }, 2500);
    NAV.setFollow(true);
    reset();
    update(true);
    if (gpsT) { gpsT.reset(); gpsH.reset(); }
    G.active = false; G.match = null; G.offCount = 0; G.error = ''; G.lastFixT = 0; G.reported = null; G.log = [];
    G.status = SG ? SG.confidence(Infinity) : null;
    if (navigator.geolocation && NAV.geoToLocal && NAV.data.geo && window.isSecureContext) {
      try { gpsWatch = navigator.geolocation.watchPosition(onGps, onGpsError, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }); }
      catch (e) { gpsWatch = null; onGpsError(e); }
    } else if (!window.isSecureContext) {
      G.error = 'GPS needs the https site: following your steps on the map.';
      $('wkSensor').textContent = G.error;
    } else {
      G.error = 'GPS is not available on this device: following your steps on the map.';
      $('wkSensor').textContent = G.error;
    }
    paintGps();
  }

  function stop() {
    const idlePosition = route ? positionAt(T.d, T.stage) : null;
    T.on = false;
    try { NAV.ar && NAV.ar.close(); } catch (e) { /* ignore */ }   // the camera view ends with the navigation
    if (gpsWatch !== null) { try { navigator.geolocation.clearWatch(gpsWatch); } catch (e) { /* ignore */ } gpsWatch = null; }
    window.removeEventListener('devicemotion', onMotion);
    window.removeEventListener('deviceorientationabsolute', onOrient);
    window.removeEventListener('deviceorientation', onOrient);
    try { T.wake && T.wake.release(); } catch (e) { /* ignore */ }
    document.getElementById('panel').classList.remove('walking');
    G.active = false; paintGps();
    $('walk').hidden = true; $('walkBtn').hidden = !route; $('walkChip').hidden = true;
    NAV.setFollow(false);
    NAV.showYou(idlePosition, idlePosition ? {
      active: false,
      walking: false,
      distance: T.d,
      stage: T.stage,
      direction: C.dir,
    } : null);
  }

  $('walkBtn').onclick = start;
  const logBtn = $('wkGpsLog');
  if (logBtn) {
    logBtn.hidden = !/[?&]gpstest=1\b/.test(location.search);
    logBtn.onclick = downloadGpsLog;
  }
  setInterval(() => { if (T.on) paintGps(); }, 5000);
  $('wkStop').onclick = NAV.cancelNavigation;
  $('wkFloor').onclick = passStop;
  $('wcFloor').onclick = passStop;
  $('wcStop').onclick = NAV.cancelNavigation;
  $('wkDir').onclick = toggleDir;
  $('wcDir').onclick = toggleDir;
  $('wkMinus').onclick = () => { stride = Math.max(0.4, +(stride - 0.05).toFixed(2)); store.set('nav.stride', stride); render(); };
  $('wkPlus').onclick = () => { stride = Math.min(1.1, +(stride + 0.05).toFixed(2)); store.set('nav.stride', stride); render(); };
  const sensSel = $('wkSens');
  sensSel.value = sens;
  sensSel.onchange = () => { sens = sensSel.value; store.set('nav.sens', sens); };

  // tap a direction while walking = "I'm here now" (fixes drift)
  $('steps').addEventListener('click', (e) => {
    if (!T.on || !route) return;
    const li = e.target.closest('li'); if (!li) return;
    const i = [...li.parentNode.children].indexOf(li);
    T.stage = route.stepStage[i]; T.d = route.stepDist[i]; T.holding = null; T.arrived = false;
    setTimeout(() => update(true), 0);
  });

  // laptop testing: Space or ↑ = one step
  window.addEventListener('keydown', (e) => {
    if (!T.on || /input|select|textarea/i.test(document.activeElement.tagName)) return;
    if (e.key === ' ' || e.key === 'ArrowUp') { e.preventDefault(); addSteps(1); }
  });

  NAV.onRoute(reset);
  reset();
  window.BlockNav.tracking = { start, stop, addSteps, addDistance, setExternal: (on) => { T.external = !!on; }, walking: (ms) => !T.gotSensor || Date.now() - lastStepT < ms, toggleDir, state: T, view: () => T.view, det, C, gps: gpsStatus, _onGps: onGps, _gpsLog: () => G.log, _seg: () => route && segsAround(), _bearing: bearingOf, route: () => route, positionAt: (d, s) => route && positionAt(d, s) };
})();
