/*
 * SJECnav footstep counter: turns the phone's accelerometer stream into a count of real steps.
 * No DOM or 3D code here, so it can be unit-tested in Node (tests/step-counter.test.js).
 *
 * Why it is built this way
 *  1. Adaptive threshold. People carry the phone in very different ways (in the hand while reading,
 *     in a pocket, in a bag), so a step can be a bump of 0.3 m/s² or of 4 m/s². A fixed threshold either
 *     misses the gentle walkers completely or double counts the hard ones. The threshold is a small noise
 *     floor, raised to 45 % of the recent step size once steps are being seen.
 *  2. Walking check. A bump is only counted as a step once it is part of a regular rhythm (five steps,
 *     each 0.3 to 1.0 s apart, nearly equal gaps, and bumps of a similar size). Fidgeting, typing, waving
 *     the phone or putting it in a pocket does not make that, so it adds no steps. The first five steps are counted as soon as the
 *     rhythm is confirmed, so none of them is lost; walking stops counting after 2 s without a step.
 *  3. Step length follows walking speed. Longer strides come with a faster cadence, so one fixed
 *     length is wrong for slow or brisk walking; stepLength() scales the length you set.
 */
window.SJSTEPS = (function () {
  const FLOOR = { low: 0.45, normal: 0.22, high: 0.14 };   // m/s²: the smallest bump that may be a step
  const NEED = 5;               // steps in a regular rhythm before walking is confirmed
  const REF_CADENCE = 1.9;      // steps per second at which the step length you set is exact
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const fresh = () => ({ base: null, lp: 0, armed: true, last: 0, lastT: 0, n: 0, t0: 0, hz: 0, peak: 0, src: '', env: 0, pk: 0, iv: 0, walking: false, cand: [], var: null });

  function createCounter(opts) {
    opts = opts || {};
    let sens = FLOOR[opts.sens] ? opts.sens : 'normal';
    const onSteps = opts.onSteps || function () {}, onTick = opts.onTick || function () {};
    const det = fresh();

    function reset() { Object.assign(det, fresh()); }
    function setSens(s) { if (FLOOR[s]) sens = s; }

    // a bump was seen: decide whether it is a step
    function noteStep(now) {
      const c = det.cand;
      if (c.length && now - c[c.length - 1].t > 2000) { c.length = 0; det.walking = false; }   // stood still: start again
      c.push({ t: now, pk: 0 });
      if (c.length > 6) c.shift();
      if (det.walking) {
        const gap = now - c[c.length - 2].t;
        if (gap > 0.5 * det.iv && gap < 1.7 * det.iv) {            // still the same pace: one more step
          det.iv += (gap - det.iv) * 0.25;
          onSteps(1, now);
          return;
        }
        det.walking = false; c.splice(0, c.length - 1);             // the pace broke: prove the rhythm again
        return;
      }
      if (c.length < NEED) return;
      const g = [];
      for (let i = c.length - NEED + 1; i < c.length; i++) g.push(c[i].t - c[i - 1].t);
      const mean = g.reduce((s, x) => s + x, 0) / g.length;
      if (mean < 300 || mean > 1000) return;                               // not a walking pace
      if (!g.every((x) => x > 0.75 * mean && x < 1.33 * mean)) return;      // not a steady rhythm
      const pk = c.slice(-NEED, -1).map((x) => x.pk);                      // sizes of the bumps already finished
      if (Math.min.apply(null, pk) <= 0 || Math.max.apply(null, pk) > 2.2 * Math.min.apply(null, pk)) return;   // bumps too uneven for steps
      det.walking = true; det.iv = mean;
      onSteps(NEED, now);                                                  // the steps that proved the rhythm
    }

    // one devicemotion reading: a = accelerationIncludingGravity, lin = acceleration (either may be null); now in ms.
    // Returns false when the reading carries no usable acceleration.
    function push(a, lin, now) {
      let mag, src;
      if (a && a.x !== null && a.x !== undefined) { mag = Math.hypot(a.x, a.y || 0, a.z || 0); src = 'g'; }
      else if (lin && lin.x !== null && lin.x !== undefined) {
        // no gravity reading: follow the axis that moves the most (roughly the up-down one)
        const v = [lin.x || 0, lin.y || 0, lin.z || 0];
        det.var = det.var || [0, 0, 0];
        for (let i = 0; i < 3; i++) det.var[i] += (v[i] * v[i] - det.var[i]) * 0.02;
        const k = det.var.indexOf(Math.max(det.var[0], det.var[1], det.var[2]));
        mag = 9.81 + v[k]; src = 'l' + k;
      } else return false;
      if (!isFinite(mag) || (mag === 0 && src === 'g')) return false;
      const dt = Math.min(0.25, Math.max(0.004, det.lastT ? (now - det.lastT) / 1000 : 0.016)); det.lastT = now;
      if (det.base === null || det.src !== src) { det.base = mag; det.lp = 0; det.src = src; }
      det.base += (mag - det.base) * (1 - Math.exp(-dt / 1.0));   // slow average (gravity / posture)
      const bounce = mag - det.base;                               // signed: + at heel strike, - in between
      det.lp += (bounce - det.lp) * (1 - Math.exp(-dt / 0.05));   // remove jitter
      // sensor rate, so the screen can show the sensor is alive
      det.n++; if (!det.t0) det.t0 = now;
      let tick = false;
      if (now - det.t0 > 1000) { det.hz = Math.round(det.n * 1000 / (now - det.t0)); det.n = 0; det.t0 = now; tick = true; }
      if (Math.abs(det.lp) > 15) { if (tick) onTick(); return true; }     // a shake or a drop, not a step
      if (det.env && now - det.last > 2500) det.env = 0;                 // no steps for a while: learn the size again
      const thr = Math.max(FLOOR[sens], det.env * 0.45);
      const minGap = clamp(det.iv ? det.iv * 0.55 : 300, 220, 400);
      if (det.armed) {
        if (det.lp > thr && now - det.last > minGap) { det.armed = false; det.last = now; det.pk = det.lp; det.peak = det.lp; noteStep(now); }
      } else {
        if (det.lp > det.pk) { det.pk = det.lp; det.peak = det.lp; }
        if (det.lp < thr * 0.15 || now - det.last > 1500) {
          det.armed = true;                                          // dipped back down: ready for the next step
          if (det.cand.length) det.cand[det.cand.length - 1].pk = det.pk;   // remember how big this bump was
          det.env = det.env ? det.env + (det.pk - det.env) * 0.35 : det.pk;
        }
      }
      if (tick) onTick();
      return true;
    }

    // metres per step at the current walking speed; `base` is the length set for a normal pace
    function stepLength(base) {
      if (!det.walking || !det.iv) return base;
      return base * clamp(Math.pow(1000 / det.iv / REF_CADENCE, 0.8), 0.8, 1.25);
    }

    return { push, reset, setSens, stepLength, det };
  }

  // Step length when walking at `speed` m/s (for estimating the steps of a route before it is walked):
  // the length that is consistent with stepLength(), i.e. len = base * (cadence / REF)^0.8 with cadence = speed / len.
  function lengthAtSpeed(base, speed) {
    const len = Math.pow(base * Math.pow(speed / REF_CADENCE, 0.8), 1 / 1.8);
    return clamp(len, base * 0.8, base * 1.25);
  }

  return { createCounter, lengthAtSpeed, FLOOR };
})();
