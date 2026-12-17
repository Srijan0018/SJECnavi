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
  // Phone: the map gets the top two thirds and this sheet the bottom third. Four tabs keep every feature one tap away
  // (Route, Ask AI, Places, More), and a button tucks the sheet down to just the tab bar so the map is all you see.
  // snap: min (tab bar only) | third (default) | full
  let snap = 'third', tab = 'route', internal = false, holdUntil = 0;
  const grip = document.createElement('div');
  grip.className = 'sheet-grip'; grip.setAttribute('role', 'button'); grip.setAttribute('aria-label', 'Resize the panel'); grip.tabIndex = 0;
  panel.insertBefore(grip, panel.firstChild);

  const ICON = {
    route: '<circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8.2 18H14a3.5 3.5 0 0 0 0-7h-4a3.5 3.5 0 0 1 0-7h5.8"/>',
    ai: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
    places: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    more: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>',
  };
  const TABS = [['route', 'Route'], ['ai', 'Ask AI'], ['places', 'Places'], ['more', 'More']];
  const tabbar = document.createElement('div');
  tabbar.className = 'sheet-tabs'; tabbar.setAttribute('role', 'tablist'); tabbar.setAttribute('aria-label', 'Map tools');
  tabbar.innerHTML = TABS.map(([id, label]) => `<button type="button" role="tab" class="st" data-tab="${id}" aria-selected="false"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[id]}</svg><span>${label}</span><i class="st-dot" hidden></i></button>`).join('')
    + '<button type="button" class="sheet-min" aria-label="Minimise the panel"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>';
  panel.insertBefore(tabbar, grip.nextSibling);
  const minBtn = tabbar.querySelector('.sheet-min');

  function setTab(id) {
    if (!TABS.some((t) => t[0] === id)) return;
    tab = id; panel.dataset.tab = id;
    tabbar.querySelectorAll('.st').forEach((b) => {
      const on = b.dataset.tab === id;
      b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
      if (on) b.querySelector('.st-dot').hidden = true;
    });
    panel.scrollTop = 0;
  }
  const badge = (id) => { const dot = tabbar.querySelector(`.st[data-tab="${id}"] .st-dot`); if (dot && id !== tab) dot.hidden = false; };
  tabbar.querySelectorAll('.st').forEach((b) => b.addEventListener('click', () => { setTab(b.dataset.tab); if (snap === 'min') setSnap('third'); }));
  minBtn.addEventListener('click', () => setSnap(snap === 'min' ? 'third' : 'min'));

  function setSnap(next) {
    if (!['min', 'third', 'full'].includes(next)) return;
    snap = next; panel.dataset.snap = next;
    internal = true;
    panel.classList.toggle('open', next !== 'min');
    const dbtn = $('drawerBtn'); if (dbtn) dbtn.setAttribute('aria-expanded', next !== 'min' ? 'true' : 'false');
    internal = false;
    minBtn.setAttribute('aria-label', next === 'min' ? 'Show the panel' : 'Minimise the panel');
    if (next === 'min') panel.scrollTop = 0;
    measure();
  }
  panel.dataset.snap = 'third'; panel.dataset.tab = 'route';
  // app.js opens / closes the drawer by toggling .open: translate that into snap heights
  new MutationObserver(() => {
    if (internal) return;
    const open = panel.classList.contains('open');
    if (open && snap === 'min') setSnap('third');
    else if (!open && snap === 'full') setSnap('third');
  }).observe(panel, { attributes: true, attributeFilter: ['class'] });

  function snapHeights() {
    const H = app.clientHeight, safe = parseFloat(getComputedStyle(panel).paddingBottom) || 0;
    const walking = panel.classList.contains('walking');
    return { min: (walking ? 108 : 66) + safe, third: walking ? Math.round(H * 0.58) : Math.max(Math.round(H * 0.334), 262), full: H - 12 };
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
    panel.style.height = Math.max(hs.min - 10, Math.min(hs.full, drag.h - dy)) + 'px';
    panel.style.overflow = 'hidden';
    measure();
  });
  const endDrag = () => {
    if (!drag) return;
    const d = drag; drag = null;
    panel.classList.remove('dragging');
    const hs = snapHeights(), cur = panel.getBoundingClientRect().height;
    panel.style.height = ''; panel.style.overflow = '';
    if (!d.moved) { setSnap(snap === 'min' ? 'third' : snap === 'third' ? 'full' : 'third'); return; }
    const target = cur + (-d.v) * 220;   // fling: carry the finger's speed a little further
    let best = 'min', bd = Infinity;
    ['min', 'third', 'full'].forEach((k) => { const dd = Math.abs(hs[k] - target); if (dd < bd) { bd = dd; best = k; } });
    setSnap(best);
  };
  grip.addEventListener('pointerup', endDrag);
  grip.addEventListener('pointercancel', endDrag);
  grip.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp') setSnap(snap === 'min' ? 'third' : 'full');
    else if (e.key === 'ArrowDown') setSnap(snap === 'full' ? 'third' : 'min');
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSnap(snap === 'min' ? 'third' : 'min'); }
  });

  // keep map buttons above the sheet
  function measure() {
    if (!phone()) { if (app.style.getPropertyValue('--sheet-h') !== '0px') { app.style.setProperty('--sheet-h', '0px'); window.dispatchEvent(new Event('sheetchange')); } return; }
    const h = Math.round(panel.getBoundingClientRect().height) + 'px';
    if (app.style.getPropertyValue('--sheet-h') === h) return;
    app.style.setProperty('--sheet-h', h);
    window.dispatchEvent(new Event('sheetchange'));
  }
  if (window.ResizeObserver) new ResizeObserver(measure).observe(panel);
  window.addEventListener('resize', () => { measure(); if (!phone()) { panel.style.height = ''; } });
  // while the sheet animates, follow it
  panel.addEventListener('transitionend', measure);

  // the floor rail scrolls on a short sheet-free area: keep the selected floor in view
  const railEl = $('rail');
  if (railEl) {
    let railSeen = '';
    const keepFloor = () => {
      const on = railEl.querySelector('.on'); if (!on) return;
      const key = on.textContent + railEl.children.length; if (key === railSeen) return; railSeen = key;
      const t = on.offsetTop - railEl.clientHeight / 2 + on.offsetHeight / 2; railEl.scrollTop = Math.max(0, t);
    };
    new MutationObserver(keepFloor).observe(railEl, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }

  // first visit: one dismissible line that says what is where
  try {
    if (localStorage.getItem('sjecSheetTip') !== '1') {
      const tip = document.createElement('div');
      tip.className = 'sheet-tip';
      tip.innerHTML = '<p>Search below or tap a building. <b>Ask AI</b>, <b>Places</b> and <b>More</b> are up here.</p><button type="button" aria-label="Dismiss">Got it</button>';
      tip.querySelector('button').onclick = () => { tip.remove(); try { localStorage.setItem('sjecSheetTip', '1'); } catch (e) { /* ignore */ } };
      panel.insertBefore(tip, panel.querySelector('.route-form'));
    }
  } catch (e) { /* storage blocked: no tip */ }

  // other scripts (voice assistant) can switch tabs without stealing the view
  window.SJECSheet = { setTab, setSnap, badge, holdTab: (ms = 2500) => { holdUntil = Date.now() + ms; }, get tab() { return tab; }, get snap() { return snap; } };
  if (phone()) { setTab('route'); setSnap('third'); }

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
  const guideSwitch = document.querySelector('.voice-guide');   // the "Voice guidance" switch (js/voice.js) sits under the Start button
  if (guideSwitch) actions.appendChild(guideSwitch);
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
    if (phone() && !panel.classList.contains('walking')) {
      if (has && !hadRoute) {
        // a route that the assistant just set must not pull the chat away: flag the Route tab instead
        if (tab === 'ai' && Date.now() < holdUntil) badge('route'); else setTab('route');
        if (snap !== 'third') setSnap('third');   // typing a destination opens the sheet fully: show the map with the route again
      } else if (!has && hadRoute && snap === 'full') setSnap('third');
    }
    hadRoute = has;
    measure();
  });
  panel.dataset.route = NAV.getRoute().res ? '1' : '0'; hadRoute = panel.dataset.route === '1';

  // typing a start / destination: give the suggestion list room
  ['from', 'to'].forEach((id) => {
    const el = $(id);
    el.addEventListener('focus', () => { if (phone()) { setTab('route'); if (snap !== 'full') setSnap('full'); } });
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
      if (phone()) { setSnap(walking ? 'min' : 'third'); if (!walking) setTab('route'); }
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
