const base = import.meta.env.BASE_URL;
const classicScripts = [
  'vendor/three.min.js',
  'vendor/OrbitControls.js',
  'vendor/qrcode.min.js',
  'data/sjec_outdoor.js?v=34',
  'data/sjec_voice.js?v=34',
  'data/sjec_campus.js?v=35',
  'js/graph.js?v=37',
  'js/outdoor.js?v=35',
  'js/interior-floor.js?v=2',
  'js/app.js?v=53',
  'js/tracking.js?v=35',
  'js/ar.js?v=33',
  'js/voice.js?v=34',
];

function loadClassicScript(path) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${base}${path}`;
    script.async = false;
    script.onload = resolve;
    script.onerror = () => reject(new Error(`Unable to load ${path}`));
    document.head.appendChild(script);
  });
}

async function loadApplication() {
  for (const path of classicScripts) await loadClassicScript(path);
}

let loading = false;
document.getElementById('openCampusMap').addEventListener('click', async (event) => {
  if (loading) return;
  loading = true;
  const button = event.currentTarget;
  const entry = document.getElementById('mapEntry');
  const app = document.getElementById('app');
  const status = document.getElementById('mapEntryStatus');
  button.disabled = true;
  button.textContent = 'Opening campus map…';
  status.textContent = '';
  app.hidden = false;

  try {
    await loadApplication();
    entry.hidden = true;
    if (matchMedia('(max-width: 760px)').matches) document.getElementById('drawerBtn').click();
  } catch (error) {
    console.error(error);
    app.hidden = true;
    status.textContent = `Unable to open the campus map: ${error.message}. Reload the page to try again.`;
  }
});
