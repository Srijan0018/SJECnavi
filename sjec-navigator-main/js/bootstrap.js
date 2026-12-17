const base = import.meta.env.BASE_URL;
// "Add to Home screen". Linked from here because the build renames files it finds in index.html, which would break the icon paths.
document.head.append(Object.assign(document.createElement('link'), { rel: 'manifest', href: `${base}data/app/manifest.webmanifest` }));
// A scanned QR code or a shared route link (?from=... / ?to=...) goes straight to the map. Read now: the app tidies the address later.
const arrivedByLink = /[?&](?:from|to)=/.test(location.search) || /^#(?:from|to)-/.test(location.hash);
const loadedScripts = new Map();
const classicScripts = [
  'vendor/three.min.js',
  'vendor/OrbitControls.js',
  'vendor/qrcode.min.js',
  'data/sjec_outdoor.js?v=39',
  'data/sjec_voice.js?v=35',
  'data/sjec_admin_plan.js?v=1',
  'data/sjec_campus.js?v=48',
  'js/graph.js?v=44',
  'js/outdoor.js?v=53',
  'js/interior-floor.js?v=2',
  'js/room-models.js?v=6',
  'js/step-counter.js?v=1',
  'js/app.js?v=82',
  'js/gps-engine.js?v=1',
  'js/tracking.js?v=45',
  'js/ar.js?v=50',
  'js/voice.js?v=35',
  'js/navpanel.js?v=3',
];

function loadClassicScript(path) {
  if (loadedScripts.has(path)) return loadedScripts.get(path);
  const promise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${base}${path}`;
    script.async = false;
    script.onload = resolve;
    script.onerror = () => reject(new Error(`Unable to load ${path}`));
    document.head.appendChild(script);
  }).catch((error) => {
    loadedScripts.delete(path);
    throw error;
  });
  loadedScripts.set(path, promise);
  return promise;
}

async function loadApplication() {
  for (const path of classicScripts) await loadClassicScript(path);
}

const app = document.getElementById('app');
const entry = document.getElementById('mapEntry');
const preview = document.getElementById('mapPreviewViewport');
const previewStatus = document.getElementById('portalMapStatus');
const appPlaceholder = document.createComment('Campus map app position');
app.parentNode.insertBefore(appPlaceholder, app);

function mountAppPreview() {
  app.hidden = false;
  app.classList.add('map-preview-mode');
  preview.appendChild(app);
}

function restoreAppPosition() {
  app.classList.remove('map-preview-mode');
  app.removeAttribute('aria-hidden');
  app.removeAttribute('inert');
  app.hidden = true;
  appPlaceholder.parentNode.insertBefore(app, appPlaceholder);
}

let applicationPromise;
let previewRoute = { from: null, to: null };
function ensureApplication() {
  if (!applicationPromise) {
    applicationPromise = loadApplication().catch((error) => {
      applicationPromise = null;
      throw error;
    });
  }
  return applicationPromise;
}

function prepareMapPreview() {
  const route = window.BlockNav.getState();
  previewRoute = {
    from: route.from ? route.from.id : null,
    to: route.to ? route.to.id : null,
  };
  document.getElementById('homeBtn').click();
  return new Promise((resolve) => setTimeout(resolve, 700))
    .then(() => window.BlockNav.showCampusPreview())
    .then(() => new Promise((resolve) => setTimeout(resolve, 700)));
}

mountAppPreview();
previewStatus.textContent = 'Loading the interactive campus map…';
let previewPromise;
function ensurePreview() {
  if (!previewPromise) {
    previewPromise = ensureApplication()
      .then(prepareMapPreview)
      .catch((error) => {
        previewPromise = null;
        throw error;
      });
  }
  return previewPromise;
}

ensurePreview()
  .then(() => {
    previewStatus.textContent = '';
    if (arrivedByLink && !mapOpen && !loading) document.getElementById('openCampusMap').click();
  })
  .catch((error) => {
    console.error('Unable to load the campus map preview:', error);
    restoreAppPosition();
    previewStatus.textContent = 'The interactive map preview could not be loaded.';
  });

let loading = false;
let mapOpen = false;
window.SJEC_NAV = { get mapOpen() { return mapOpen; }, closeMap: () => closeMap(false) };
try { history.replaceState({ sj: 'home' }, ''); } catch { /* ignore */ }

// Back from the map lands on the SJECnav home (or on the feature screen the map was opened from).
function closeMap(fromPop) {
  if (!mapOpen) return;
  if (!fromPop && history.state && history.state.sj === 'map') { history.back(); return; }
  mapOpen = false;
  mountAppPreview();
  entry.hidden = false;
  const button = document.getElementById('openCampusMap');
  button.disabled = false;
  button.textContent = 'Open College Map';
  document.getElementById('mapEntryStatus').textContent = '';
  requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  if (window.BlockNav) prepareMapPreview().catch(() => {});
  window.dispatchEvent(new CustomEvent('sj:map-closed'));
}
window.addEventListener('popstate', (event) => {
  if (mapOpen && !(event.state && event.state.sj === 'map')) closeMap(true);
});
document.getElementById('mapBack').addEventListener('click', () => closeMap(false));
document.getElementById('openCampusMap').addEventListener('click', async (event) => {
  if (loading) return;
  loading = true;
  const button = event.currentTarget;
  const status = document.getElementById('mapEntryStatus');
  button.disabled = true;
  button.textContent = 'Opening College Map…';
  status.textContent = '';

  try {
    if (app.hidden) mountAppPreview();
    await ensurePreview();
    app.classList.remove('map-preview-mode');
    app.removeAttribute('aria-hidden');
    app.removeAttribute('inert');
    appPlaceholder.parentNode.insertBefore(app, appPlaceholder);
    entry.hidden = true;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    window.BlockNav.setCameraView('front');
    document.getElementById('homeBtn').click();
    if (previewRoute.from) window.BlockNav.setStart(previewRoute.from);
    if (previewRoute.to) window.BlockNav.setDestination(previewRoute.to);
    if (matchMedia('(max-width: 900px), (max-height: 500px)').matches) document.getElementById('drawerBtn').click();
    mapOpen = true;
    try { history.pushState({ sj: 'map' }, ''); } catch { /* ignore */ }
    window.dispatchEvent(new CustomEvent('sj:map-opened'));
  } catch (error) {
    console.error(error);
    entry.hidden = false;
    status.textContent = `Unable to open the campus map: ${error.message}. Check your connection and try again.`;
    previewStatus.textContent = 'The interactive map preview could not be loaded.';
    restoreAppPosition();
    button.disabled = false;
    button.textContent = 'Open College Map';
  } finally {
    loading = false;
  }
});
