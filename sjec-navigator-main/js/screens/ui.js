/* Small shared building blocks so every portal screen (Faculty, Hub, Food, Companion) looks and behaves alike. */

export const make = (tag, className, text) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined && text !== null && text !== '') element.textContent = text;
  return element;
};

const PATHS = {
  back: '<path d="M15 5 8 12l7 7"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  pin: '<path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/>',
  navigate: '<path d="M4 11.5 20 4l-7.5 16-2.2-6.3L4 11.5Z"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m4 7.5 8 6 8-6"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  building: '<path d="M5 21V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16M15 10h3a1 1 0 0 1 1 1v10M3 21h18M9 8h2M9 12h2M9 16h2"/>',
  play: '<path d="M8 5.5v13l11-6.5-11-6.5Z"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v4.5A1.5 1.5 0 0 1 16.5 20h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
  star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9L12 3.5Z"/>',
  user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c.8-3.8 3.8-5.6 7.5-5.6s6.7 1.8 7.5 5.6"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8v.01"/>',
};
export function icon(name, className = 'scr-i') {
  const wrap = document.createElement('span');
  wrap.className = className;
  wrap.setAttribute('aria-hidden', 'true');
  wrap.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${PATHS[name] || ''}</svg>`;
  return wrap;
}

/** Sticky top bar used by every portal screen: round back button, title, optional subtitle and right-hand slot. */
export function screenBar({ title, sub, onBack, right }) {
  const bar = make('header', 'scr-bar');
  const back = make('button', 'scr-back');
  back.type = 'button';
  back.setAttribute('aria-label', 'Back to SJECnav home');
  back.append(icon('back'));
  back.addEventListener('click', onBack);
  const text = make('div', 'scr-bar-text');
  text.append(make('h2', 'scr-title', title));
  if (sub) text.append(make('p', 'scr-sub', sub));
  bar.append(back, text);
  if (right) bar.append(right);
  return bar;
}

/** Row of pill buttons where one is selected (used as tabs and filters). */
export function pills(items, { value, onChange, label, className = '' }) {
  const row = make('div', `scr-pills ${className}`.trim());
  row.setAttribute('role', 'tablist');
  if (label) row.setAttribute('aria-label', label);
  const buttons = items.map((item) => {
    const button = make('button', 'scr-pill');
    button.type = 'button';
    button.setAttribute('role', 'tab');
    button.dataset.value = item.value;
    button.append(make('span', '', item.label));
    if (item.count !== undefined) button.append(make('em', '', String(item.count)));
    button.addEventListener('click', () => { set(item.value); onChange(item.value); });
    row.append(button);
    return button;
  });
  function set(next) {
    value = next;
    buttons.forEach((button) => {
      const on = button.dataset.value === String(value);
      button.setAttribute('aria-selected', on ? 'true' : 'false');
      button.classList.toggle('is-on', on);
    });
  }
  set(value);
  return { element: row, set };
}

const TINTS = [['#e0e7ff', '#3730a3'], ['#fce7f3', '#9d174d'], ['#dcfce7', '#166534'], ['#fef3c7', '#92400e'], ['#cffafe', '#155e75'], ['#ede9fe', '#5b21b6'], ['#ffe4e6', '#9f1239'], ['#e0f2fe', '#075985']];
export function tintFor(text) {
  let hash = 0;
  for (const char of String(text)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TINTS[hash % TINTS.length];
}

export function avatar(text, label, className = 'scr-avatar') {
  const [bg, fg] = tintFor(label || text);
  const element = make('span', className, text);
  element.style.background = bg;
  element.style.color = fg;
  element.setAttribute('aria-hidden', 'true');
  return element;
}

/** Full-height detail panel (bottom sheet on phones, centred panel on desktop). Closes with Back, Escape or a tap outside. */
export function openSheet({ key, build, onClose }) {
  const layer = make('div', 'scr-sheet-layer');
  const panel = make('section', 'scr-sheet');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  const close = make('button', 'scr-sheet-close');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close');
  close.append(icon('x'));
  const body = make('div', 'scr-sheet-body');
  panel.append(close, body);
  layer.append(panel);
  let closed = false;
  const finish = () => {
    if (closed) return;
    closed = true;
    window.removeEventListener('popstate', onPop);
    document.removeEventListener('keydown', onKey);
    layer.classList.add('is-out');
    setTimeout(() => { layer.remove(); document.documentElement.classList.remove('scr-locked'); if (onClose) onClose(); }, 220);
  };
  const requestClose = () => { if (history.state && history.state.sheet === key) history.back(); else finish(); };
  const onPop = (event) => { if (!(event.state && event.state.sheet === key)) finish(); };
  const onKey = (event) => { if (event.key === 'Escape') requestClose(); };
  close.addEventListener('click', requestClose);
  layer.addEventListener('pointerdown', (event) => { if (event.target === layer) requestClose(); });
  window.addEventListener('popstate', onPop);
  document.addEventListener('keydown', onKey);
  try { history.pushState({ ...(history.state || {}), sheet: key }, ''); } catch { /* ignore */ }
  build(body, requestClose);
  document.documentElement.classList.add('scr-locked');
  document.body.append(layer);
  requestAnimationFrame(() => { layer.classList.add('is-in'); close.focus({ preventScroll: true }); });
  return { close: requestClose };
}
