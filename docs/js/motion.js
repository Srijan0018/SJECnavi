/*
 * Motion layer for the SJEC portal: scroll reveals, cursor spotlight + tilt, image fade-in,
 * and screen transitions. Pure enhancement — if this file fails, the portal works unchanged.
 */
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
const calm = () => reduceMotion.matches;

/* ---------- screen transitions (used by portal.js) ---------- */
export function swapScreen(update, target) {
  const finish = () => {
    if (!target || calm()) return;
    target.classList.remove('sj-enter');
    void target.offsetWidth; // restart the entry animation
    target.classList.add('sj-enter');
  };
  if (calm()) { update(); return; }
  if (document.startViewTransition) {
    document.startViewTransition(() => { update(); }).finished.catch(() => {});
    return;
  }
  update();
  finish();
}

/* ---------- scroll reveals ---------- */
const REVEAL = [
  '.portal-view-head', '.portal-outlets', '.portal-tabs', '.portal-staff-controls',
  '.portal-menu-section', '.portal-menu-item', '.portal-cart', '.hub-card',
  '.food-outlets', '.food-summary', '.food-section-head', '.food-card', '.food-cart', '.portal-food-credits', '.portal-form', '.portal-screen-actions', '.portal-suggestions',
].join(',');
const QUICK = '.portal-staff-card';

const observer = 'IntersectionObserver' in window
  ? new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('sj-in');
      observer.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0.08 })
  : null;

let armedUntil = 0; // reveals only right after a screen opens, not on every cart re-render
export function armReveals(ms = 900) { armedUntil = performance.now() + ms; }

function prepare(root) {
  if (calm() || !observer) return;
  const armed = performance.now() < armedUntil;
  if (armed) {
    const nodes = root.matches?.(REVEAL) ? [root] : [...root.querySelectorAll?.(REVEAL) || []];
    // stagger siblings in the same parent so grids cascade
    const counters = new Map();
    nodes.forEach((node) => {
      if (node.classList.contains('sj-reveal')) return;
      const index = counters.get(node.parentNode) || 0;
      counters.set(node.parentNode, index + 1);
      node.style.setProperty('--sj-delay', `${Math.min(index, 8) * 60}ms`);
      node.classList.add('sj-reveal');
      observer.observe(node);
    });
  }
  const quick = root.matches?.(QUICK) ? [root] : [...root.querySelectorAll?.(QUICK) || []];
  quick.forEach((node, index) => {
    if (index > 10) return;
    node.style.setProperty('--sj-delay', `${index * 28}ms`);
    node.classList.add('sj-fade');
  });
}

/* ---------- image fade-in ---------- */
function watchImages(root) {
  const images = root.matches?.('img.portal-product-image') ? [root] : [...root.querySelectorAll?.('img.portal-product-image') || []];
  images.forEach((img) => {
    const done = () => img.classList.add('is-loaded');
    if (img.complete && img.naturalWidth) done();
    else { img.addEventListener('load', done, { once: true }); img.addEventListener('error', done, { once: true }); }
  });
}

/* ---------- cursor spotlight + tilt ---------- */
const SURFACES = '.portal-feature, .portal-menu-item, .hub-card, .portal-staff-card';
const TILT = '.portal-feature';
let frame = 0;
document.addEventListener('pointermove', (event) => {
  if (!finePointer.matches || calm()) return;
  const card = event.target.closest?.(SURFACES);
  if (!card) return;
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    const rect = card.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width, y = (event.clientY - rect.top) / rect.height;
    card.style.setProperty('--mx', `${x * 100}%`);
    card.style.setProperty('--my', `${y * 100}%`);
    if (card.matches(TILT)) {
      card.style.setProperty('--rx', `${(0.5 - y) * 6}deg`);
      card.style.setProperty('--ry', `${(x - 0.5) * 8}deg`);
    }
  });
}, { passive: true });
document.addEventListener('pointerout', (event) => {
  const card = event.target.closest?.(TILT);
  if (card && !card.contains(event.relatedTarget)) {
    card.style.setProperty('--rx', '0deg');
    card.style.setProperty('--ry', '0deg');
  }
}, { passive: true });

/* ---------- watch the portal for new content ---------- */
const view = document.getElementById('portalView');
if (view) {
  new MutationObserver((records) => {
    records.forEach((record) => record.addedNodes.forEach((node) => {
      if (node.nodeType !== 1) return;
      prepare(node);
      watchImages(node);
    }));
  }).observe(view, { childList: true, subtree: true });
}

/* ---------- skeleton helper (used by portal.js) ---------- */
export function skeletonCards(count, className) {
  return Array.from({ length: count }, () => {
    const card = document.createElement('div');
    card.className = `${className} sj-skeleton`;
    card.setAttribute('aria-hidden', 'true');
    const lines = document.createElement('div');
    lines.style.flex = '1';
    [62, 88, 40].forEach((width) => {
      const bone = document.createElement('span');
      bone.className = 'sj-bone';
      bone.style.width = `${width}%`;
      lines.append(bone);
    });
    card.append(lines);
    return card;
  });
}

/* ---------- intro hand-over: the big logo flies into the brand corner ---------- */
let introDone = false;
function finishIntro() {
  if (introDone) return;
  introDone = true;
  const intro = document.getElementById('sjIntro');
  const root = document.documentElement;
  if (!intro) { root.classList.remove('sj-intro-on'); return; }
  try { sessionStorage.setItem('sjIntroSeen', '1'); } catch (e) { /* private mode */ }
  const from = document.getElementById('sjIntroLogo');
  const target = document.querySelector('.portal-brand .map-entry-logo');
  const done = () => { root.classList.remove('sj-intro-on'); intro.remove(); };
  if (!from || !target || calm() || typeof from.animate !== 'function') { intro.classList.add('sj-out'); setTimeout(done, 560); return; }
  const a = from.getBoundingClientRect(), b = target.getBoundingClientRect();
  const fly = from.cloneNode(); fly.removeAttribute('id'); fly.className = 'sj-fly';
  Object.assign(fly.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`, borderRadius: '28px' });
  fly.style.transformOrigin = '0 0';
  document.body.appendChild(fly);
  from.style.visibility = 'hidden';
  intro.classList.add('sj-out');                       // backdrop and text fade while the logo travels
  const dx = b.left - a.left, dy = b.top - a.top, s = b.width / a.width;
  const anim = fly.animate([
    { transform: 'translate(0,0) scale(1)', borderRadius: '28px', boxShadow: '0 18px 50px rgba(33,127,219,.35)' },
    { transform: `translate(${dx * 0.55}px, ${dy * 0.35}px) scale(${(1 + s) / 2}) rotate(-6deg)`, offset: 0.55 },
    { transform: `translate(${dx}px, ${dy}px) scale(${s})`, borderRadius: `${12 / s}px`, boxShadow: '0 5px 16px rgba(33,127,219,.18)' },
  ], { duration: 850, easing: 'cubic-bezier(.65,0,.25,1)', fill: 'forwards' });
  const end = () => { root.classList.remove('sj-intro-on'); fly.remove(); intro.remove(); };
  anim.finished.then(end, end);
}
(function runIntro() {
  if (!document.getElementById('sjIntro')) { document.documentElement.classList.remove('sj-intro-on'); return; }
  const shownAt = performance.now();
  const go = () => setTimeout(finishIntro, Math.max(0, 1500 - (performance.now() - shownAt)));
  // tap anywhere to skip
  document.getElementById('sjIntro').addEventListener('pointerdown', () => finishIntro(), { once: true });
  if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
  setTimeout(() => { if (document.getElementById('sjIntro')) finishIntro(); }, 6000);   // never block the app
})();
