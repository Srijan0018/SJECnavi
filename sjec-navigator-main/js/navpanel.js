/*
 * Navigation panel behaviour (pairs with css/navpanel.css).
 *
 *  - phone: the panel is a bottom sheet with three heights (peek / half / full). Drag the grip or tap it.
 *  - route card: time, distance, arrival and one big Start button
 *  - while navigating: a trip bar (arrival, minutes, distance left, End) and a next-turn banner with an arrow
 *  - round "my location" button, a microphone inside the destination box, a hide/show tab on laptops
 *
 * It only rearranges and reads the existing elements (their ids are unchanged), so routing, step counting and GPS
 * code in app.js / tracking.js / gps-engine.js keep working exactly as before.
 */
(function () {
  const NAV = window.BlockNav;
  const $ = (id) => document.getElementById(id);
  const app = $('app'), panel = $('panel');
  if (!NAV || !app || !panel || panel.dataset.navpanel) return;
  panel.dataset.navpanel = '1';
  const phone = () => matchMedia('(max-width: 760px)').matches;
  const tracking = () => NAV.tracking;

  // ---------------------------------------------------------------- bottom sheet
  let snap = 'peek', internal = false;
  const grip = document.createElement('div');
  grip.className = 'sheet-grip'; grip.setAttribute('role', 'button'); grip.setAttribute('aria-label', 'Resize directions panel'); grip.tabIndex = 0;
  panel.insertBefore(grip, panel.firstChild);

  function setSnap(next) {
    if (!['peek', 'half', 'full'].includes(next)) return;
    snap = next; panel.dataset.snap = next;
    internal = true;
    panel.classList.toggle('open', next !== 'peek');
    const dbtn = $('drawerBtn'); if (dbtn) dbtn.setAttribute('aria-expanded', next !== 'peek' ? 'true' : 'false');
    internal = false;
    if (next === 'peek') panel.scrollTop = 0;
    measure();
  }
  panel.dataset.snap = 'peek';
  // app.js opens / closes the drawer by toggling .open: translate that into snap heights
  new MutationObserver(() => {
    if (internal) return;
    const open = panel.classList.contains('open');
    if (open && snap === 'peek') setSnap('half');
    else if (!open && snap !== 'peek') setSnap('peek');
  }).observe(panel, { attributes: true, attributeFilter: ['class'] });

  function snapHeights() {
    const H = app.clientHeight, safe = parseFloat(getComputedStyle(panel).paddingBottom) || 0;
    const route = panel.dataset.route === '1', walking = panel.classList.contains('walking');
    return { peek: (walking ? 108 : route ? 168 : 206) + safe, half: Math.round(H * 0.58), full: H - 12 };
  }
  let drag = null;
  grip.addEventListener('pointerdown', (e) => {
    if (!phone()) return;
    drag = { y: e.clientY, h: panel.getBoundingClientRect().height, t: performance.now(), moved: false, last: e.clientY, lastT: performance.now(), v: 0 };
    grip.setPointerCapture(e.pointerId);
    panel.classList.add('dragging');
  });
  grip.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dy = e.clientY - drag.y;
    if (Math.abs(dy) > 4) drag.moved = true;
    const now = performance.now(), dt = Math.max(1, now - drag.lastT);
    drag.v = 0.7 * drag.v + 0.3 * ((e.clientY - drag.last) / dt); drag.last = e.clientY; drag.lastT = now;
    const hs = snapHeights();
    panel.style.height = Math.max(hs.peek - 20, Math.min(hs.full, drag.h - dy)) + 'px';
    panel.style.overflow = 'hidden';
    measure();
  });
  const endDrag = (e) => {
    if (!drag) return;
    const d = drag; drag = null;
    panel.classList.remove('dragging');
    const hs = snapHeights(), cur = panel.getBoundingClientRect().height;
    panel.style.height = ''; panel.style.overflow = '';
    if (!d.moved) { setSnap(snap === 'peek' ? 'half' : snap === 'half' ? 'full' : 'peek'); return; }
    const order = ['peek', 'half', 'full'];
    let target = cur + (-d.v) * 220;   // fling: carry the finger's speed a little further
    let best = 'peek', bd = Infinity;
    order.forEach((k) => { const dd = Math.abs(hs[k] - target); if (dd < bd) { bd = dd; best = k; } });
    setSnap(best);
  };
  grip.addEventListener('pointerup', endDrag);
  grip.addEventListener('pointercancel', endDrag);
  grip.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp') setSnap(snap === 'peek' ? 'half' : 'full');
    else if (e.key === 'ArrowDown') setSnap(snap === 'full' ? 'half' : 'peek');
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSnap(snap === 'peek' ? 'half' : 'peek'); }
  });

  // keep map buttons above the sheet
  function measure() {
    if (!phone()) { app.style.setProperty('--sheet-h', '0px'); return; }
    app.style.setProperty('--sheet-h', Math.round(panel.getBoundingClientRect().height) + 'px');
  }
  if (window.ResizeObserver) new ResizeObserver(measure).observe(panel);
  window.addEventListener('resize', () => { measure(); if (!phone()) { panel.style.height = ''; } });
  // while the sheet animates, follow it
  panel.addEventListener('transitionend', measure);

  // ---------------------------------------------------------------- route card
  const card = document.createElement('div');
  card.className = 'route-card'; card.id = 'routeCard';
  card.innerHTML = '<div class="rc-main"><b class="rc-time" id="rcTime">—</b><span class="rc-dist" id="rcDist"></span></div><div class="rc-via" id="rcVia"></div><div class="rc-actions" id="rcActions"></div>';
  const summary = $('summary');
  summary.parentNode.insertBefore(card, summary.nextSibling);
  const actions = $('rcActions');
  const startBtn = $('walkBtn');
  startBtn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 3l7 17-7-4-7 4z" fill="currentColor"/></svg><span>Start navigation</span>';
  actions.appendChild(startBtn);
  actions.appendChild($('cancelRoute'));
  $('cancelRoute').textContent = 'Clear';
  // Home moves down to the footer
  const foot = panel.querySelector('.panel-foot');
  foot.insertBefore($('homeBtn'), foot.firstChild);

  const fmtDist = (m) => (m >= 950 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m');
  const clock = (mins) => new Date(Date.now() + mins * 60000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  function paintCard() {
    const meta = ($('sumMeta').textContent || '').trim(), dist = ($('sumMetres').textContent || '').trim();
    const m = /about (\d+) min/.exec(meta);
    const mins = m ? +m[1] : null;
    $('rcTime').textContent = mins === null ? '—' : mins + ' min';
    $('rcDist').textContent = dist ? `(${dist})` : '';
    const rest = meta.replace(/^about \d+ min\s*·?\s*/, '');
    $('rcVia').textContent = (mins === null ? '' : `Arrive ${clock(mins)} · `) + rest;
  }
  new MutationObserver(paintCard).observe($('sumMeta'), { childList: true, characterData: true, subtree: true });
  new MutationObserver(paintCard).observe($('sumMetres'), { childList: true, characterData: true, subtree: true });

  // route present / cleared -> sheet height
  let hadRoute = false;
  NAV.onRoute((res) => {
    const has = !!res;
    panel.dataset.route = has ? '1' : '0';
    if (phone()) {
      if (has && !hadRoute) setSnap('half');
      else if (!has && hadRoute) setSnap('peek');
    }
    hadRoute = has;
    measure();
  });
  panel.dataset.route = NAV.getRoute().res ? '1' : '0'; hadRoute = panel.dataset.route === '1';

  // typing a start / destination: give the suggestion list room
  ['from', 'to'].forEach((id) => {
    const el = $(id);
    el.addEventListener('focus', () => { if (phone() && snap !== 'full') setSnap('full'); });
    el.setAttribute('enterkeyhint', 'search');
  });

  // ---------------------------------------------------------------- navigating: trip bar + turn banner
  const bar = document.createElement('div');
  bar.className = 'nav-bar'; bar.id = 'navBar';
  bar.innerHTML = '<div class="nb-col eta"><b id="nbEta">—</b><span>arrive</span></div><div class="nb-col"><b id="nbMin">—</b><span>min</span></div><div class="nb-col"><b id="nbDist">—</b><span>left</span></div><button class="nb-end" id="nbEnd" type="button">End</button>';
  panel.insertBefore(bar, $('walk'));
  $('nbEnd').onclick = () => $('wkStop').click();

  function paintBar() {
    const t = tracking();
    if (!t || !t.state.on) return;
    const r = t.route && t.route();
    if (!r) return;
    const T = t.state;
    if (T.arrived) { $('nbEta').textContent = 'Here'; $('nbMin').textContent = '0'; $('nbDist').textContent = '0 m'; return; }
    const left = Math.max(0, r.total - T.d);
    const mins = Math.max(1, Math.ceil(left / 1.2 / 60));
    $('nbDist').textContent = fmtDist(left);
    $('nbMin').textContent = mins;
    $('nbEta').textContent = clock(mins);
  }
  setInterval(paintBar, 600);

  // advanced settings (step length, sensitivity, hints) tucked away
  {
    const metas = panel.querySelectorAll('.walk .walk-meta'), hint = panel.querySelector('.walk .walk-hint');
    const det = document.createElement('details'); det.className = 'walk-adv';
    det.innerHTML = '<summary>Step length and sensor settings</summary>';
    if (metas[1]) det.appendChild(metas[1]);
    if (hint) det.appendChild(hint);
    panel.querySelector('.walk').appendChild(det);
  }

  // top banner: arrow for the next manoeuvre
  {
    const chip = $('walkChip'), row = chip.querySelector('.wc-row');
    const turn = document.createElement('div'); turn.className = 'wc-turn'; turn.textContent = '↑'; turn.setAttribute('aria-hidden', 'true');
    const body = document.createElement('div'); body.className = 'wc-body';
    [$('wcHead'), $('wcText'), $('wcGps')].forEach((el) => el && body.appendChild(el));
    row.appendChild(turn); row.appendChild(body);
    const pick = (txt) => {
      const t = (txt || '').toLowerCase();
      if (/arriv|destination|reached|you are here/.test(t)) return '⚑';
      if (/lift|elevator/.test(t)) return '⇕';
      if (/stair/.test(t)) return '⇅';
      if (/sharp left|turn left|left/.test(t)) return '↰';
      if (/sharp right|turn right|right/.test(t)) return '↱';
      if (/u-turn|turn around|back/.test(t)) return '↶';
      return '↑';
    };
    const paintTurn = () => { turn.textContent = pick($('wcText').textContent); };
    new MutationObserver(paintTurn).observe($('wcText'), { childList: true, characterData: true, subtree: true });
    const sizeBanner = () => {
      const show = !chip.hidden && getComputedStyle(chip).display !== 'none';
      const h = show ? Math.round(chip.getBoundingClientRect().height) + 12 : 0;
      app.style.setProperty('--banner-h', h + 'px');
      app.classList.toggle('is-navigating', show);
    };
    new MutationObserver(sizeBanner).observe(chip, { attributes: true, attributeFilter: ['hidden'] });
    if (window.ResizeObserver) new ResizeObserver(sizeBanner).observe(chip);
    window.addEventListener('resize', sizeBanner);
  }

  // walking starts / stops: sheet drops to the slim trip bar, comes back when you end
  new MutationObserver(() => {
    const walking = panel.classList.contains('walking');
    if (walking !== (panel.dataset.walking === '1')) {
      panel.dataset.walking = walking ? '1' : '0';
      if (phone()) setSnap('peek');
      paintBar(); measure();
    }
  }).observe(panel, { attributes: true, attributeFilter: ['class'] });

  // ---------------------------------------------------------------- map buttons
  const map = $('map');
  const fab = document.createElement('button');
  fab.type = 'button'; fab.className = 'fab-locate'; fab.id = 'fabLocate'; fab.setAttribute('aria-label', 'Show my location');
  fab.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="3.6" fill="currentColor"/><circle cx="12" cy="12" r="7.6" stroke="currentColor" stroke-width="2" fill="none"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  map.appendChild(fab);
  fab.onclick = () => {
    const t = tracking();
    if (t && t.state.on) { NAV.setFollow(true); return; }
    const b = $('locateBtn'); if (b) b.click();
  };
  const lb = $('locateBtn');
  if (lb) new MutationObserver(() => fab.classList.toggle('busy', lb.classList.contains('busy'))).observe(lb, { attributes: true, attributeFilter: ['class'] });

  // microphone inside the destination box
  {
    const to = $('to'), field = to.parentNode;
    const mic = document.createElement('button');
    mic.type = 'button'; mic.className = 'to-mic'; mic.setAttribute('aria-label', 'Say where you want to go');
    mic.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3" fill="currentColor"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
    field.style.position = 'relative'; field.appendChild(mic);
    // Recognition must start inside the tap itself: phones refuse a microphone that is opened a moment later.
    // A status bar (with the 5 languages) shows what is happening, so the panel does not have to be scrolled to find out.
    const bar = document.createElement('div');
    bar.id = 'voiceToast'; bar.setAttribute('role', 'status'); bar.setAttribute('aria-live', 'polite'); bar.hidden = true;
    app.appendChild(bar);
    let hideTimer = 0;
    const HV = () => window.HospiVoice;
    const paintBar = (msg, kind) => {
      const hv = HV();
      bar.className = 'vt-' + (kind || 'info');
      bar.innerHTML = '<div class="vt-msg"></div><div class="vt-langs">' + hv.langs.map((l) => `<button type="button" data-l="${l.code}" class="${l.code === hv.getLang() ? 'on' : ''}">${l.label}</button>`).join('') + '</div>';
      bar.firstChild.textContent = msg;
      if (hv.inCall && hv.inCall()) {
        const end = document.createElement('button'); end.type = 'button'; end.className = 'vt-end'; end.textContent = '■ ' + (hv.endLabel ? hv.endLabel() : 'End call');
        end.onclick = () => { hv.endCall(); mic.classList.remove('rec'); bar.hidden = true; };
        bar.appendChild(end);
      }
      bar.querySelectorAll('.vt-langs button').forEach((b) => b.onclick = () => { hv.setLang(b.dataset.l); mic.classList.remove('rec'); hv.listen(); });
    };
    const attach = () => {
      const hv = HV(); if (!hv) return false;
      hv.onStatus = (msg, kind) => {
        clearTimeout(hideTimer);
        mic.classList.toggle('rec', kind === 'listening');
        if (!msg || kind === 'done') { bar.hidden = true; return; }
        paintBar(msg, kind); bar.hidden = false;
        if (kind === 'warn') hideTimer = setTimeout(() => { bar.hidden = true; }, 12000);
      };
      return true;
    };
    mic.onclick = () => {
      if (!attach()) return;
      HV().toggle();   // synchronously, inside the user's tap: starts or ends a voice call
    };
  }

  // laptop: hide / show the card
  {
    const tg = document.createElement('button');
    tg.type = 'button'; tg.className = 'panel-toggle'; tg.setAttribute('aria-label', 'Hide or show directions');
    tg.innerHTML = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M10 3 5 8l5 5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    app.insertBefore(tg, app.firstChild);
    tg.onclick = () => {
      const c = !panel.classList.contains('collapsed');
      panel.classList.toggle('collapsed', c); app.classList.toggle('panel-collapsed', c);
    };
    tg.style.display = 'none';
    const sync = () => { tg.style.display = phone() ? 'none' : ''; };
    sync(); window.addEventListener('resize', sync);
  }

  // the old "Directions" pill opens the sheet
  $('drawerBtn').addEventListener('click', () => { /* app.js toggles .open; the observer above turns that into a snap */ });

  measure();
})();
