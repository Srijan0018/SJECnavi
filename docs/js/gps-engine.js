/*
 * SJECnav outdoor positioning: turns raw phone GPS fixes into a steadier position on the campus map.
 * No 3D or DOM code here, so it can be unit-tested in Node (tests/gps-engine.test.js).
 *
 *  1. Kalman filter (constant velocity, metres): smooths GPS noise using the accuracy each fix reports.
 *  2. Outlier gate: a fix that is statistically impossible given the filter (or implies running > 7 m/s)
 *     is rejected; several rejections in a row reset the filter, so it can never lock onto a wrong place.
 *  3. Step input: detected footsteps move the estimate between GPS fixes (pedestrian dead reckoning).
 *  4. Heading fusion: compass heading, corrected by the GPS course while you walk steadily.
 *  5. Route matching: the estimate is projected onto the route, keeping progress continuous.
 *  6. Honest confidence: an estimated error radius and a level; GPS-reported accuracy is shown as reported,
 *     never as a measured result.
 */
window.SJGPS = (function () {
  const D2R = Math.PI / 180;
  const wrap180 = (a) => ((a % 360) + 540) % 360 - 180;
  const norm360 = (a) => ((a % 360) + 360) % 360;

  // ---------- 1-3. filter ----------
  function createTracker(opts = {}) {
    const cfg = Object.assign({
      accelNoise: 0.9,      // m/s² random acceleration of a walking person
      stillNoise: 0.08,     // m/s² when the step counter says you are standing still
      maxAccuracy: 60,      // ignore fixes reporting worse than this (m)
      gate: 16,             // Mahalanobis² gate (2 dof: 16 ≈ 99.97 %)
      maxSpeed: 7,          // m/s; faster implied movement = bad fix
      resetAfter: 3,        // consecutive rejections before trusting the new position
      staleAfter: 12,       // s without an accepted fix: start over
      minSigma: 1.5,        // m; never trust a single fix more than this
    }, opts);
    let s = null;           // { x, y, vx, vy, P: 4x4, t }
    let rejects = 0, lastAccepted = null, moving = true;
    const stats = { fixes: 0, accepted: 0, rejected: 0, resets: 0, reportedWithin5: 0 };

    // a phone's "accuracy" is about a 68 % radius; a 2-D Gaussian holds 68 % within 1.51 sigma
    const sigmaOf = (acc) => Math.max(cfg.minSigma, acc / 1.51);
    function init(f) {
      const r = sigmaOf(f.acc) ** 2;
      s = { x: f.x, y: f.y, vx: 0, vy: 0, t: f.t, P: [[r, 0, 0, 0], [0, r, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]] };
      rejects = 0;
    }
    function predict(t) {
      const dt = Math.max(0, Math.min(5, (t - s.t) / 1000));
      if (dt <= 0) return;
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (!moving) { const k = Math.pow(0.2, dt); s.vx *= k; s.vy *= k; }   // standing still: velocity dies away
      const P = s.P, q = (moving ? cfg.accelNoise : cfg.stillNoise) ** 2, dt2 = dt * dt, dt3 = dt2 * dt / 2, dt4 = dt2 * dt2 / 4;
      // P = F P F' + Q  (F = [[1,0,dt,0],[0,1,0,dt],[0,0,1,0],[0,0,0,1]])
      for (let ax = 0; ax < 2; ax++) {
        const p = ax, v = ax + 2;
        const Ppp = P[p][p] + 2 * dt * P[p][v] + dt2 * P[v][v], Ppv = P[p][v] + dt * P[v][v];
        P[p][p] = Ppp + q * dt4; P[p][v] = P[v][p] = Ppv + q * dt3; P[v][v] += q * dt2;
      }
      s.t = t;
    }
    function update(zx, zy, r) {
      const P = s.P;
      // H = [[1,0,0,0],[0,1,0,0]], position axes treated independently (no cross terms are created)
      const out = {};
      for (let ax = 0; ax < 2; ax++) {
        const p = ax, v = ax + 2, z = ax === 0 ? zx : zy, xp = ax === 0 ? s.x : s.y;
        const S = P[p][p] + r, Kp = P[p][p] / S, Kv = P[v][p] / S, y = z - xp;
        if (ax === 0) { s.x += Kp * y; s.vx += Kv * y; } else { s.y += Kp * y; s.vy += Kv * y; }
        const Ppp = P[p][p], Ppv = P[p][v];
        P[p][p] = (1 - Kp) * Ppp; P[p][v] = P[v][p] = (1 - Kp) * Ppv; P[v][v] -= Kv * Ppv;
        out[ax] = { y, S };
      }
      return out;
    }
    function mahalanobis(zx, zy, r) {
      const Sx = s.P[0][0] + r, Sy = s.P[1][1] + r;
      return (zx - s.x) ** 2 / Sx + (zy - s.y) ** 2 / Sy;
    }

    function ingest(f) {
      stats.fixes++;
      if (!(f.acc >= 0) || !isFinite(f.x) || !isFinite(f.y)) return result(false, 'invalid');
      if (f.acc <= 5) stats.reportedWithin5++;
      if (f.acc > cfg.maxAccuracy) { stats.rejected++; return result(false, 'accuracy'); }
      if (!s || (f.t - s.t) / 1000 > cfg.staleAfter) { init(f); lastAccepted = f; stats.accepted++; return result(true, s ? 'init' : 'init'); }
      predict(f.t);
      const r = sigmaOf(f.acc) ** 2;
      const d2 = mahalanobis(f.x, f.y, r);
      const dtLast = lastAccepted ? Math.max(0.5, (f.t - lastAccepted.t) / 1000) : 1;
      const implied = lastAccepted ? Math.hypot(f.x - lastAccepted.x, f.y - lastAccepted.y) / dtLast : 0;
      const tooFast = implied > cfg.maxSpeed && Math.hypot(f.x - lastAccepted.x, f.y - lastAccepted.y) > 2 * (f.acc + lastAccepted.acc);
      if (d2 > cfg.gate || tooFast) {
        rejects++; stats.rejected++;
        if (rejects >= cfg.resetAfter) { init(f); lastAccepted = f; stats.resets++; stats.accepted++; return result(true, 'reset'); }
        return result(false, tooFast ? 'speed' : 'outlier');
      }
      rejects = 0;
      update(f.x, f.y, r);
      lastAccepted = f; stats.accepted++;
      return result(true, 'fix');
    }
    // one detected footstep of `stride` metres towards map heading `deg` (0 = map north, 90 = east)
    function addStep(stride, deg, t) {
      if (!s || !isFinite(deg)) return null;
      if (isFinite(t)) predict(t);
      const h = deg * D2R;
      s.x += stride * Math.sin(h); s.y += stride * Math.cos(h);
      const q = 0.25 ** 2 + (stride * 12 * D2R) ** 2;   // stride ±0.25 m, heading ±12°
      s.P[0][0] += q; s.P[1][1] += q;
      return result(true, 'step');
    }
    function sigma() { return s ? Math.sqrt((s.P[0][0] + s.P[1][1]) / 2) : Infinity; }
    function result(accepted, reason) {
      return { accepted, reason, estimate: s ? { x: s.x, y: s.y, vx: s.vx, vy: s.vy, sigma: sigma(), radius: sigma() * 1.51, t: s.t } : null };
    }
    function speed() { return s ? Math.hypot(s.vx, s.vy) : 0; }
    function reset() { s = null; rejects = 0; lastAccepted = null; }
    // the step counter tells the filter whether you are walking (true) or standing still (false)
    function setMoving(on) { moving = !!on; }
    return { ingest, addStep, setMoving, estimate: () => result(true, 'read').estimate, speed, reset, stats, cfg };
  }

  // ---------- 4. heading ----------
  // compass: degrees clockwise from true north (or magnetic; the difference at Mangaluru is under 2°)
  // course: GPS direction of travel, reliable only while walking steadily
  function createHeading() {
    let compass = null, compassT = 0, bias = 0, biasN = 0, course = null, courseT = 0;
    function addCompass(deg, t) { if (isFinite(deg)) { compass = norm360(deg); compassT = t; } }
    function addCourse(deg, speed, t) {
      if (!isFinite(deg) || !(speed >= 1.0)) return;
      course = norm360(deg); courseT = t;
      if (compass !== null && t - compassT < 2000) {
        const diff = wrap180(course - compass);
        if (Math.abs(diff) < 60) {           // the phone points roughly where you walk: learn the offset
          biasN = Math.min(biasN + 1, 20);
          bias += wrap180(diff - bias) / biasN;
        }
      }
    }
    function value(t) {
      if (compass !== null && t - compassT < 3000) return { deg: norm360(compass + bias), source: biasN >= 3 ? 'compass+gps' : 'compass', corrected: biasN >= 3, bias };
      if (course !== null && t - courseT < 4000) return { deg: course, source: 'gps', corrected: false, bias: 0 };
      return null;
    }
    return { addCompass, addCourse, value, reset: () => { compass = null; course = null; bias = 0; biasN = 0; } };
  }

  // ---------- 5. route matching ----------
  // segs: [{a:{x,y}, b:{x,y}, d0, len}] for the outdoor part of the current route
  // prev: { d, t } last matched progress (seed it with the current progress along the route, so the first
  // match cannot jump to another leg of a route that doubles back); returns the best projection
  function matchRoute(segs, est, prev, now) {
    if (!segs.length || !est) return null;
    const sig = Math.max(2, est.sigma || 5);
    const dt = prev && isFinite(prev.t) ? Math.max(0.5, (now - prev.t) / 1000) : null;
    let best = null;
    segs.forEach((sg) => {
      const dx = sg.b.x - sg.a.x, dy = sg.b.y - sg.a.y;
      const t = Math.max(0, Math.min(1, ((est.x - sg.a.x) * dx + (est.y - sg.a.y) * dy) / (sg.len * sg.len)));
      const x = sg.a.x + dx * t, y = sg.a.y + dy * t, off = Math.hypot(est.x - x, est.y - y), d = sg.d0 + t * sg.len;
      let cost = (off * off) / (2 * sig * sig);
      if (prev && dt !== null) {
        const budget = 2.2 * dt + 3 * sig;           // how far you can plausibly have walked
        const jump = d - prev.d;
        if (jump > budget) cost += (jump - budget) / sig;
        if (jump < -3 * sig) cost += (-jump - 3 * sig) / sig;   // walking back is allowed, but needs evidence
      }
      if (!best || cost < best.cost) best = { cost, d, x, y, off, seg: sg };
    });
    return best;
  }

  // ---------- 6. confidence ----------
  function confidence(radius, reportedAcc) {
    const r = Math.max(radius || Infinity, 0);
    const level = !isFinite(r) ? 'none' : r <= 5 ? 'high' : r <= 10 ? 'medium' : r <= 20 ? 'low' : 'poor';
    const label = { none: 'No GPS fix', high: 'Good', medium: 'Fair', low: 'Weak', poor: 'Poor' }[level];
    return { level, label, radius: isFinite(r) ? Math.round(r) : null, reported: isFinite(reportedAcc) ? Math.round(reportedAcc) : null, usable: level === 'high' || level === 'medium' || level === 'low' };
  }

  return { createTracker, createHeading, matchRoute, confidence, wrap180 };
})();
