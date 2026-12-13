import { swapScreen, armReveals, skeletonCards } from './motion.js';
import { foodMenu } from '../data/food-menu.js';
import { foodPhotoCredits } from '../data/food-photo-credits.js';
import { campusHubSections } from '../data/campus-hub.js';

const FOOD_PHOTOS = {
  chai: new URL('../assets/food/thumbs/chai.jpg', import.meta.url).href,
  dosa: new URL('../assets/food/thumbs/dosa.jpg', import.meta.url).href,
  chapati_curry: new URL('../assets/food/thumbs/chapati_curry.jpg', import.meta.url).href,
  rice_plate: new URL('../assets/food/thumbs/rice_plate.jpg', import.meta.url).href,
  thali: new URL('../assets/food/thumbs/thali.jpg', import.meta.url).href,
  veg_biryani: new URL('../assets/food/thumbs/veg_biryani.jpg', import.meta.url).href,
  egg_curry: new URL('../assets/food/thumbs/egg_curry.jpg', import.meta.url).href,
  egg_biryani: new URL('../assets/food/thumbs/egg_biryani.jpg', import.meta.url).href,
  chicken_curry_rice: new URL('../assets/food/thumbs/chicken_curry_rice.jpg', import.meta.url).href,
  biryani: new URL('../assets/food/thumbs/biryani.jpg', import.meta.url).href,
  cucumber_salad: new URL('../assets/food/thumbs/cucumber_salad.jpg', import.meta.url).href,
  fried_rice: new URL('../assets/food/thumbs/fried_rice.jpg', import.meta.url).href,
  gobi_manchurian: new URL('../assets/food/thumbs/gobi_manchurian.jpg', import.meta.url).href,
  chilli_chicken: new URL('../assets/food/thumbs/chilli_chicken.jpg', import.meta.url).href,
  chicken_kebab: new URL('../assets/food/thumbs/chicken_kebab.jpg', import.meta.url).href,
  mango_lassi: new URL('../assets/food/thumbs/mango_lassi.jpg', import.meta.url).href,
  sweet_lassi: new URL('../assets/food/thumbs/sweet_lassi.jpg', import.meta.url).href,
  roohafza_lassi: new URL('../assets/food/thumbs/roohafza_lassi.jpg', import.meta.url).href,
  lassi_variety: new URL('../assets/food/thumbs/lassi_variety.jpg', import.meta.url).href,
  strawberry_lassi: new URL('../assets/food/thumbs/strawberry_lassi.jpg', import.meta.url).href,
  dry_fruit_lassi: new URL('../assets/food/thumbs/dry_fruit_lassi.jpg', import.meta.url).href,
  lassi_icecream: new URL('../assets/food/thumbs/lassi_icecream.jpg', import.meta.url).href,
  banana_milkshake: new URL('../assets/food/thumbs/banana_milkshake.jpg', import.meta.url).href,
  chocolate_milkshake: new URL('../assets/food/thumbs/chocolate_milkshake.jpg', import.meta.url).href,
  iced_coffee: new URL('../assets/food/thumbs/iced_coffee.jpg', import.meta.url).href,
  mojito: new URL('../assets/food/thumbs/mojito.jpg', import.meta.url).href,
  fries: new URL('../assets/food/thumbs/fries.jpg', import.meta.url).href,
  burger_fries: new URL('../assets/food/thumbs/burger_fries.jpg', import.meta.url).href,
  nuggets: new URL('../assets/food/thumbs/nuggets.jpg', import.meta.url).href,
  maggi: new URL('../assets/food/thumbs/maggi.jpg', import.meta.url).href,
  grilled_sandwich: new URL('../assets/food/thumbs/grilled_sandwich.jpg', import.meta.url).href,
  wrap: new URL('../assets/food/thumbs/wrap.jpg', import.meta.url).href,
  pasta: new URL('../assets/food/thumbs/pasta.jpg', import.meta.url).href,
  french_toast: new URL('../assets/food/thumbs/french_toast.jpg', import.meta.url).href,
  samosa: new URL('../assets/food/thumbs/samosa.jpg', import.meta.url).href,
};
const INCLUDED_FOOD_PHOTOS = new Map(
  foodMenu.flatMap((outlet) => outlet.sections.flatMap((section) =>
    section.items.map((item) => [item.name, { photo: item.photo, photoAlt: item.photoAlt }])
  ))
);

(function () {
  const home = document.getElementById('portalHome');
  const view = document.getElementById('portalView');
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
  const hasSupabase = Boolean(supabaseUrl && supabaseAnonKey);
  const publicHeaders = {
    apikey: supabaseAnonKey,
    Authorization: `Bearer ${supabaseAnonKey}`,
  };
  const make = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  };

  function header(title, description) {
    const result = make('header', 'portal-view-head');
    const back = make('button', 'btn portal-back', '← Back to SJECnav');
    back.type = 'button';
    back.addEventListener('click', showHome);
    result.append(back, make('h2', '', title), make('p', '', description));
    return result;
  }

  function openMap() {
    document.getElementById('openCampusMap').click();
  }

  function actionButton(label, action) {
    const button = make('button', 'btn', label);
    button.type = 'button';
    button.addEventListener('click', action);
    return button;
  }

  async function supabaseGet(path) {
    if (!hasSupabase) throw new Error('Supabase is not configured.');
    const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, { headers: publicHeaders });
    if (!response.ok) throw new Error(`Supabase request failed (${response.status}).`);
    return response.json();
  }

  async function loadStaffDirectory() {
    if (!hasSupabase) {
      const response = await fetch(`${import.meta.env.BASE_URL}data/staff-directory.json`);
      if (!response.ok) throw new Error(`Could not load the staff snapshot (${response.status}).`);
      const snapshot = await response.json();
      return {
        data: snapshot.records,
        retrievedAt: snapshot.retrieved_at,
        source: 'snapshot',
        error: 'Supabase is not configured.',
      };
    }
    try {
      const data = await supabaseGet(
        'staff_directory?select=name,designation,department,category,source_url,profile_url&active=eq.true&order=name.asc&limit=1000'
      );
      return { data, source: 'database', error: '' };
    } catch (error) {
      const response = await fetch(`${import.meta.env.BASE_URL}data/staff-directory.json`);
      if (!response.ok) throw new Error(`${error.message} The local staff snapshot could not be loaded.`);
      const snapshot = await response.json();
      return {
        data: snapshot.records,
        retrievedAt: snapshot.retrieved_at,
        source: 'snapshot',
        error: `${error.message} Showing the dated official-site snapshot instead.`,
      };
    }
  }

  async function facultyView() {
    view.replaceChildren();
    view.append(header(
      'Faculty Finder',
      'Search the SJEC directory, open official profiles, or look up additional public details on Google.'
    ));
    const controls = make('div', 'portal-staff-controls');
    const search = make('input');
    search.type = 'search';
    search.placeholder = 'Search by name, role or department';
    search.setAttribute('aria-label', 'Search by name, role or department');
    const type = make('select', 'portal-filter');
    type.setAttribute('aria-label', 'Filter by staff category');
    [['all', 'Teaching & support'], ['teaching', 'Teaching'], ['support', 'Support']].forEach(([value, label]) => {
      const option = make('option', '', label);
      option.value = value;
      type.append(option);
    });
    const department = make('select', 'portal-filter');
    department.setAttribute('aria-label', 'Filter by department');
    const status = make('p', 'portal-empty', 'Loading the official directory…');
    const resultCount = make('p', 'portal-result-count');
    const results = make('div', 'portal-staff-results');
    controls.append(search, type, department);
    view.append(controls, status, resultCount, results);
    results.append(...skeletonCards(6, 'portal-staff-card'));

    try {
      const directory = await loadStaffDirectory();
      const records = directory.data;
      const departments = [...new Set(records.map((record) => record.department))].sort((a, b) => a.localeCompare(b));
      const allOption = make('option', '', 'All departments');
      allOption.value = '';
      department.append(allOption);
      departments.forEach((name) => {
        const option = make('option', '', name);
        option.value = name;
        department.append(option);
      });

      const renderResults = () => {
        const query = search.value.trim().toLocaleLowerCase();
        const matches = records.filter((record) => {
          const matchesType = type.value === 'all' || record.category === type.value;
          const matchesDepartment = !department.value || record.department === department.value;
          const text = `${record.name} ${record.designation} ${record.department}`.toLocaleLowerCase();
          return matchesType && matchesDepartment && (!query || text.includes(query));
        });
        matches.sort((a, b) => {
          const categoryOrder = (a.category === 'teaching' ? 0 : 1) - (b.category === 'teaching' ? 0 : 1);
          return categoryOrder || a.department.localeCompare(b.department) || a.name.localeCompare(b.name);
        });
        const visible = matches.slice(0, 60);
        resultCount.textContent = matches.length > visible.length
          ? `Showing ${visible.length} of ${matches.length} matching records. Refine your search to see others.`
          : `${matches.length} matching records`;
        results.replaceChildren();
        visible.forEach((record) => {
          const card = make('article', 'portal-staff-card');
          const details = make('div', 'portal-staff-details');
          details.append(
            make('b', '', record.name),
            make('span', '', record.designation),
            make('span', 'portal-staff-department', record.department)
          );
          const links = make('div', 'portal-staff-links');
          const source = record.profile_url || record.source_url;
          if (source) {
            const link = make('a', '', record.profile_url ? 'Official profile' : 'Official source');
            link.href = source;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            links.append(link);
          }
          const google = new URL('https://www.google.com/search');
          google.searchParams.set(
            'q',
            `${record.name} ${record.department} St Joseph Engineering College`
          );
          const googleLink = make('a', '', 'Google Search');
          googleLink.href = google.href;
          googleLink.target = '_blank';
          googleLink.rel = 'noopener noreferrer';
          googleLink.setAttribute('aria-label', `Search Google for ${record.name} at SJEC`);
          links.append(googleLink);
          card.append(details, links);
          results.append(card);
        });
        if (matches.length === 0) results.append(make('p', 'portal-empty', 'No staff records match these filters.'));
      };
      search.addEventListener('input', renderResults);
      type.addEventListener('change', renderResults);
      department.addEventListener('change', renderResults);
      status.textContent = directory.source === 'database'
        ? `Live Supabase directory · ${records.length} records · sourced from official SJEC pages.`
        : `Official SJEC directory snapshot · retrieved ${new Date(directory.retrievedAt).toLocaleDateString()}. ${directory.error}`;
      renderResults();
    } catch (error) {
      status.textContent = `Unable to load the staff directory: ${error.message}`;
      resultCount.textContent = '';
      results.replaceChildren();
    }
  }

  const cart = new Map();
  let selectedOutlet = 'outlet-1';
  let menuData = foodMenu.map((outlet, outletIndex) => ({
    id: `outlet-${outletIndex + 1}`,
    name: outlet.outlet,
    sections: outlet.sections.map((section, sectionIndex) => ({
      id: `section-${outletIndex + 1}-${sectionIndex + 1}`,
      name: section.title,
      items: section.items.map((item, itemIndex) => ({
        ...item,
        id: `menu-${outletIndex + 1}-${sectionIndex + 1}-${itemIndex + 1}`,
        estimated: true,
        price_paise: null,
      })),
    })),
  }));
  let checkoutEnabled = false;
  let foodDataStatus = hasSupabase
    ? 'Loading the live menu and price status…'
    : 'Supabase is not configured. This is a local menu/cart preview; orders cannot be submitted.';
  let foodLoadPromise;
  let foodCartNotice = '';

  async function loadFoodDatabase() {
    if (!hasSupabase) return;
    try {
      const [outlets, sections, items, settings] = await Promise.all([
        supabaseGet('food_outlets?select=id,name&active=eq.true&order=id.asc'),
        supabaseGet('menu_sections?select=id,outlet_id,name,sort_order&order=sort_order.asc'),
        supabaseGet('menu_items?select=id,outlet_id,section_id,name,price_label,price_paise,price_estimated,checkout_eligible,active,sort_order&active=eq.true&order=sort_order.asc'),
        supabaseGet('checkout_settings?select=checkout_enabled&singleton=eq.true'),
      ]);
      if (!outlets.length || !sections.length || !items.length || settings.length !== 1) {
        throw new Error('The live menu is missing required setup data.');
      }
      menuData = outlets.map((outlet) => ({
        id: outlet.id,
        name: outlet.name,
        sections: sections.filter((section) => section.outlet_id === outlet.id).map((section) => ({
          id: section.id,
          name: section.name,
          items: items.filter((item) => item.section_id === section.id).map((item) => ({
            ...item,
            ...(INCLUDED_FOOD_PHOTOS.get(item.name) || {}),
            price: item.price_estimated || item.price_paise == null
              ? item.price_label
              : `₹${(item.price_paise / 100).toFixed(item.price_paise % 100 ? 2 : 0)}`,
            estimated: item.price_estimated || item.price_paise == null,
          })),
        })),
      }));
      checkoutEnabled = settings[0].checkout_enabled === true;
      foodDataStatus = 'Live menu loaded from Supabase. Prices marked “est.” are not payable.';
    } catch (error) {
      foodDataStatus = `Unable to load the live menu: ${error.message} Showing the included estimated-price preview; checkout stays off.`;
      throw error;
    }
  }

  /* ---------- food menu helpers ---------- */
  let foodSpy = null;
  let foodCartWatch = null;
  let lastTouched = null;
  let barBump = false;
  let barShown = false;
  let foodQuery = '';
  let foodVegOnly = false;
  const loadedFoodImages = new Set();
  const prefersCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const OUTLET_LOOK = {
    'College Canteen': { acc: '#e8500f', hero: 'thali' },
    'Lassi Corner': { acc: '#6d32e8', hero: 'lassi_variety' },
  };
  const outletLook = (name) => OUTLET_LOOK[name] || { acc: '#2563eb', hero: 'thali' };

  function foodImage(key, alt) {
    const src = FOOD_PHOTOS[key];
    if (!src) return null;
    const image = make('img', 'food-img');
    image.src = src;
    image.alt = alt;
    image.decoding = 'async';
    if (alt) image.loading = 'lazy';
    if (loadedFoodImages.has(src)) image.classList.add('is-in');
    else {
      const done = () => { loadedFoodImages.add(src); image.classList.add('is-in'); };
      image.addEventListener('load', done, { once: true });
      image.addEventListener('error', () => image.remove(), { once: true });
    }
    return image;
  }

  // Marker is derived from the dish name only. Names that do not say what is in them
  // (pasta, French toast, club sandwiches, "of the day" items, combos) get no marker.
  function dietOf(name) {
    const text = name.toLowerCase();
    if (/rice item of the day|extra rice|extra chapati|value combos|french toast|pasta|club/.test(text)) return null;
    const non = /chicken|egg|fish|mutton|prawn|kabab|kebab/.test(text);
    const veg = /\bveg\b|paneer|aloo|mushroom|corn|gobi|cucumber|lassi|shake|coffee|tea\b|fries|maggi|mojito|crusher|cooler|soda|juice|dosa|kurma|salad|quesadilla/.test(text);
    if (non && /\bveg\b|paneer|aloo|mushroom/.test(text) && /[(/]/.test(text)) return 'mixed';
    if (non) return 'non';
    return veg ? 'veg' : null;
  }

  function flyToCart(rect, src) {
    if (prefersCalm() || !rect || !src) return;
    const target = document.querySelector('.food-cartbar-count');
    if (!target) return;
    const to = target.getBoundingClientRect();
    const ghost = document.createElement('img');
    ghost.src = src;
    ghost.alt = '';
    ghost.setAttribute('aria-hidden', 'true');
    Object.assign(ghost.style, {
      position: 'fixed', left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`,
      objectFit: 'cover', borderRadius: '18px', zIndex: '9999', pointerEvents: 'none', boxShadow: '0 12px 30px rgba(16,17,20,.35)',
    });
    document.body.append(ghost);
    const dx = to.left + to.width / 2 - (rect.left + rect.width / 2);
    const dy = to.top + to.height / 2 - (rect.top + rect.height / 2);
    const scale = Math.max(0.08, to.width / rect.width);
    const flight = ghost.animate([
      { transform: 'translate(0,0) scale(1)', borderRadius: '18px', opacity: 1, offset: 0 },
      { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 70}px) scale(.62) rotate(-6deg)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, borderRadius: '50%', opacity: 0.25, offset: 1 },
    ], { duration: 720, easing: 'cubic-bezier(.45,.05,.25,1)' });
    flight.onfinish = flight.oncancel = () => ghost.remove();
  }

  function changeQty(item, outlet, delta, source) {
    if (delta > 0 && [...cart.values()].some((cartItem) => cartItem.outletId !== outlet.id)) {
      foodCartNotice = 'A single order can only contain items from one outlet. Remove the other outlet’s items first.';
      foodView();
      return;
    }
    const picture = source?.closest?.('.food-card')?.querySelector('.food-img');
    const rect = delta > 0 && picture ? picture.getBoundingClientRect() : null;
    const src = picture?.currentSrc || picture?.src;
    const existing = cart.get(item.id);
    const next = (existing?.quantity || 0) + delta;
    if (next <= 0) cart.delete(item.id);
    else if (next <= 25) cart.set(item.id, { ...item, outletId: outlet.id, outletName: outlet.name, quantity: next });
    if (delta > 0) foodCartNotice = '';
    lastTouched = item.id;
    barBump = delta > 0 && Boolean(rect);
    foodView();
    if (rect) requestAnimationFrame(() => flyToCart(rect, src));
  }

  function applyFoodFilters(root) {
    const query = foodQuery.trim().toLowerCase();
    let visible = 0;
    root.querySelectorAll('.food-section').forEach((section) => {
      let shown = 0;
      section.querySelectorAll('.food-card').forEach((card) => {
        const match = (!query || card.dataset.name.includes(query)) && (!foodVegOnly || card.dataset.diet === 'veg');
        card.hidden = !match;
        if (match) shown += 1;
      });
      section.hidden = shown === 0;
      const chip = root.querySelector(`.food-chip[data-target="${section.id}"]`);
      if (chip) chip.hidden = shown === 0;
      visible += shown;
    });
    const empty = root.querySelector('.food-empty');
    if (empty) empty.hidden = visible !== 0;
  }

  function foodView(options) {
    const opts = options && typeof options === 'object' && !(options instanceof Event) ? options : {};
    const keepTop = opts.keepScroll === false || view.dataset.portalScreen !== 'food' ? 0 : view.scrollTop;
    foodSpy?.disconnect();
    foodCartWatch?.disconnect();
    view.replaceChildren();
    view.dataset.portalScreen = 'food';
    view.append(header(
      'Food Ordering',
      'Pick from the College Canteen or Lassi Corner. Prices are estimates and cannot be paid online yet.'
    ));
    const outlet = menuData.find((item) => item.id === selectedOutlet) || menuData[0];
    selectedOutlet = outlet.id;
    const look = outletLook(outlet.name);
    const countItems = (o) => o.sections.reduce((sum, section) => sum + section.items.length, 0);

    const outletButtons = make('div', 'food-outlets');
    outletButtons.setAttribute('role', 'group');
    outletButtons.setAttribute('aria-label', 'Choose an outlet');
    menuData.forEach((o) => {
      const l = outletLook(o.name);
      const tile = make('button', 'food-outlet');
      tile.type = 'button';
      tile.style.setProperty('--acc', l.acc);
      tile.setAttribute('aria-pressed', o.id === selectedOutlet ? 'true' : 'false');
      const art = foodImage(l.hero, '');
      art.className = 'food-outlet-art';
      tile.append(art, make('b', '', o.name), make('span', '', `${countItems(o)} dishes`));
      tile.addEventListener('click', () => {
        if (o.id === selectedOutlet) return;
        selectedOutlet = o.id;
        foodView({ keepScroll: false, swap: true });
      });
      outletButtons.append(tile);
    });

    const prices = outlet.sections.flatMap((section) => section.items.flatMap((item) =>
      [...String(item.price).matchAll(/₹\s*(\d+)/g)].map((m) => Number(m[1]))));
    const summary = make('p', 'food-summary');
    summary.style.setProperty('--acc', look.acc);
    summary.append(make('b', '', `${countItems(outlet)} dishes`));
    if (prices.length) summary.append(make('span', '', `₹${Math.min(...prices)} – ₹${Math.max(...prices)}`));
    if (outlet.sections.some((section) => section.items.some((item) => item.estimated))) {
      summary.append(make('em', '', 'Estimated prices'));
    }

    const tools = make('div', 'food-tools');
    tools.style.setProperty('--acc', look.acc);
    const search = make('input', 'food-search');
    search.type = 'search';
    search.placeholder = 'Search dishes';
    search.setAttribute('aria-label', `Search ${outlet.name}`);
    search.autocomplete = 'off';
    search.value = foodQuery;
    const vegToggle = make('button', 'food-veg', 'Veg');
    vegToggle.type = 'button';
    vegToggle.setAttribute('aria-pressed', foodVegOnly ? 'true' : 'false');
    vegToggle.setAttribute('aria-label', 'Show vegetarian dishes only');
    tools.append(search, vegToggle);

    const nav = make('nav', 'food-nav');
    nav.setAttribute('aria-label', 'Menu sections');
    nav.style.setProperty('--acc', look.acc);
    const menuList = make('div', 'food-menu' + (opts.swap ? ' food-swap' : ''));
    menuList.style.setProperty('--acc', look.acc);
    const chips = [];
    const sectionNodes = [];
    outlet.sections.forEach((section) => {
      const [title, ...note] = String(section.name).split(' · ');
      const group = make('section', 'food-section');
      group.id = `food-${section.id}`;
      const head = make('div', 'food-section-head');
      head.append(make('h3', '', title));
      if (note.length) head.append(make('span', 'food-section-note', note.join(' · ')));
      head.append(make('small', '', `${section.items.length}`));
      group.append(head);

      const chip = make('button', 'food-chip', title);
      chip.type = 'button';
      chip.dataset.target = group.id;
      chip.addEventListener('click', () => {
        group.scrollIntoView({ behavior: prefersCalm() ? 'auto' : 'smooth', block: 'start' });
      });
      nav.append(chip);
      chips.push(chip);
      sectionNodes.push(group);

      const productGrid = make('div', 'food-grid');
      section.items.forEach((item, itemIndex) => {
        const card = make('article', 'food-card');
        card.dataset.name = item.name.toLowerCase();
        card.dataset.diet = dietOf(item.name) || '';
        card.style.setProperty('--i', String(Math.min(itemIndex, 10)));
        if (lastTouched === item.id) card.classList.add('is-touched');
        const qty = cart.get(item.id)?.quantity || 0;
        if (qty) card.classList.add('in-cart');

        const media = make('div', 'food-media');
        const photo = foodImage(item.photo, item.photoAlt || `${item.name}, representative photo`);
        if (photo) media.append(photo);
        const diet = dietOf(item.name);
        if (diet) {
          const mark = make('span', `food-diet food-diet-${diet}`);
          mark.setAttribute('role', 'img');
          mark.setAttribute('aria-label', diet === 'veg' ? 'Vegetarian' : diet === 'non' ? 'Non-vegetarian' : 'Veg and non-veg options');
          media.append(mark);
        }

        const body = make('div', 'food-body');
        body.append(make('h4', 'food-name', item.name));
        const foot = make('div', 'food-foot');
        const price = make('div', 'food-price');
        price.append(make('b', '', item.price));
        if (item.estimated) {
          const est = make('small', '', 'est.');
          est.title = 'Estimated price';
          price.append(est);
        }
        foot.append(price);

        if (qty === 0) {
          const add = make('button', 'food-add', 'Add');
          add.type = 'button';
          add.setAttribute('aria-label', `Add ${item.name} to cart`);
          add.addEventListener('click', (event) => changeQty(item, outlet, 1, event.currentTarget));
          foot.append(add);
        } else {
          const step = make('div', 'food-step');
          const less = make('button', '', '−');
          less.type = 'button';
          less.setAttribute('aria-label', `Remove one ${item.name}`);
          less.addEventListener('click', () => changeQty(item, outlet, -1));
          const more = make('button', '', '+');
          more.type = 'button';
          more.setAttribute('aria-label', `Add one more ${item.name}`);
          more.addEventListener('click', (event) => changeQty(item, outlet, 1, event.currentTarget));
          const count = make('span', '', String(qty));
          count.setAttribute('aria-label', `${qty} in cart`);
          step.append(less, count, more);
          foot.append(step);
        }
        body.append(foot);
        card.append(media, body);
        productGrid.append(card);
      });
      group.append(productGrid);
      menuList.append(group);
    });
    lastTouched = null;
    const empty = make('div', 'food-empty');
    empty.hidden = true;
    const emptyText = make('p', '', 'No dishes match your search.');
    const clear = make('button', 'food-clear', 'Clear filters');
    clear.type = 'button';
    empty.append(emptyText, clear);
    const refilter = () => { applyFoodFilters(view); };
    search.addEventListener('input', () => { foodQuery = search.value; refilter(); });
    vegToggle.addEventListener('click', () => {
      foodVegOnly = !foodVegOnly;
      vegToggle.setAttribute('aria-pressed', foodVegOnly ? 'true' : 'false');
      refilter();
    });
    clear.addEventListener('click', () => {
      foodQuery = '';
      foodVegOnly = false;
      search.value = '';
      vegToggle.setAttribute('aria-pressed', 'false');
      refilter();
    });

    const credits = make('details', 'portal-food-credits');
    credits.append(make('summary', '', 'Photo credits and licenses'));
    const creditList = make('ul', 'portal-food-credit-list');
    foodPhotoCredits.forEach((credit) => {
      const entry = make('li');
      entry.append(document.createTextNode(`${credit.artist} · ${credit.title} · `));
      const source = make('a', '', 'Source');
      source.href = credit.source;
      source.target = '_blank';
      source.rel = 'noopener noreferrer';
      const license = make('a', '', credit.license);
      license.href = credit.licenseUrl;
      license.target = '_blank';
      license.rel = 'noopener noreferrer';
      entry.append(source, document.createTextNode(' · '), license);
      creditList.append(entry);
    });
    credits.append(creditList);

    const cartSection = make('section', 'portal-cart');
    const cartItems = [...cart.entries()];
    const cartCount = cartItems.reduce((sum, [, item]) => sum + item.quantity, 0);
    cartSection.append(make('h3', '', `Your cart · ${cartCount} ${cartCount === 1 ? 'item' : 'items'}`));
    if (cartItems.length === 0) {
      cartSection.append(make('p', 'portal-empty', 'Your cart is empty.'));
    } else {
      const list = make('div', 'portal-cart-items');
      cartItems.forEach(([id, item]) => {
        const row = make('div', 'portal-cart-item');
        const label = make('div', 'food-cart-line');
        const thumb = foodImage(item.photo, '');
        if (thumb) { thumb.className = 'food-cart-thumb food-img is-in'; label.append(thumb); }
        const info = make('div', 'food-cart-info');
        info.append(make('b', '', item.name), make('small', '', `${item.outletName} · ${item.price}${item.estimated ? ' est.' : ''} each`));
        label.append(info);
        const quantity = make('div', 'portal-cart-quantity');
        const decrement = actionButton('−', () => {
          if (item.quantity <= 1) cart.delete(id);
          else cart.set(id, { ...item, quantity: item.quantity - 1 });
          foodView();
        });
        decrement.setAttribute('aria-label', `Decrease ${item.name} quantity`);
        const increment = actionButton('+', () => {
          if (item.quantity >= 25) return;
          cart.set(id, { ...item, quantity: item.quantity + 1 });
          foodView();
        });
        increment.setAttribute('aria-label', `Increase ${item.name} quantity`);
        const remove = actionButton('Remove', () => {
          cart.delete(id);
          foodView();
        });
        remove.setAttribute('aria-label', `Remove ${item.name} from cart`);
        quantity.append(decrement, make('span', '', String(item.quantity)), increment, remove);
        row.append(label, quantity);
        list.append(row);
      });
      cartSection.append(list);
      const canCheckout = hasSupabase && checkoutEnabled
        && cartItems.every(([, item]) => item.checkout_eligible === true
          && !item.estimated && Number.isInteger(item.price_paise) && item.price_paise > 0)
        && cartItems.every(([, item]) => item.outletId === cartItems[0][1].outletId);
      if (canCheckout) {
        const customerForm = make('form', 'portal-form');
        const customerName = make('input');
        customerName.name = 'customerName';
        customerName.required = true;
        customerName.minLength = 2;
        customerName.maxLength = 100;
        customerName.autocomplete = 'name';
        customerName.placeholder = 'Name for pickup';
        customerName.setAttribute('aria-label', 'Name for pickup');
        const customerPhone = make('input');
        customerPhone.name = 'customerPhone';
        customerPhone.type = 'tel';
        customerPhone.required = true;
        customerPhone.autocomplete = 'tel';
        customerPhone.placeholder = 'Contact number';
        customerPhone.setAttribute('aria-label', 'Contact number');
        const checkout = make('button', 'btn primary', 'Pay securely with Razorpay');
        checkout.type = 'submit';
        const checkoutStatus = make('p', 'portal-empty', '');
        checkoutStatus.setAttribute('role', 'status');
        customerForm.append(customerName, customerPhone, checkout, checkoutStatus);
        customerForm.addEventListener('submit', async (event) => {
          event.preventDefault();
          checkout.disabled = true;
          checkoutStatus.textContent = 'Starting secure checkout…';
          try {
            await startRazorpayCheckout({
              outletId: cartItems[0][1].outletId,
              customerName: customerName.value,
              customerPhone: customerPhone.value,
              items: cartItems.map(([menuItemId, item]) => ({ menuItemId, quantity: item.quantity })),
              onVerified: (orderId) => {
                cart.clear();
                foodCartNotice = `Payment verified. Your order number is ${orderId}.`;
                foodView();
              },
            });
          } catch (error) {
            checkoutStatus.textContent = error instanceof Error ? error.message : 'Unable to verify payment. Contact the outlet before paying again.';
            checkout.disabled = Boolean(error && error.doNotRetry === true);
          }
        });
        cartSection.append(customerForm);
      }
    }
    const availability = make('p', 'portal-empty', foodCartNotice || (
      checkoutEnabled
        ? 'Checkout needs an exact price and outlet approval for each orderable menu item. Bundled variants must be split or confirmed at one price.'
        : 'Online checkout is disabled until exact prices and individual orderable menu items are confirmed and checkout is enabled in Supabase. No order or payment is sent.'
    ));
    availability.id = 'foodOrderAvailability';
    if (/^Payment verified/.test(foodCartNotice)) availability.classList.add('food-success');
    cartSection.append(availability);
    const status = make('p', 'portal-empty', foodDataStatus);
    status.setAttribute('role', 'status');
    status.classList.add('food-status');
    const totalQty = cartItems.reduce((sum, [, item]) => sum + item.quantity, 0);
    cartSection.id = 'foodCart';
    cartSection.classList.add('food-cart');
    view.append(outletButtons, summary, tools, nav, menuList, empty, credits, cartSection, status);
    if (totalQty === 0) barShown = false;
    cartSection.style.setProperty('--acc', outletLook(cartItems[0]?.[1].outletName || outlet.name).acc);
    if (totalQty > 0) {
      const bar = make('button', 'food-cartbar');
      bar.type = 'button';
      const badge = make('span', 'food-cartbar-count', String(totalQty));
      if (barBump) bar.classList.add('bump');
      if (!barShown) bar.classList.add('enter');
      barShown = true;
      bar.style.setProperty('--acc', outletLook(cartItems[0][1].outletName).acc);
      bar.append(badge, make('b', '', totalQty === 1 ? '1 item in cart' : `${totalQty} items in cart`), make('span', '', 'View cart'));
      bar.addEventListener('click', () => cartSection.scrollIntoView({ behavior: prefersCalm() ? 'auto' : 'smooth', block: 'start' }));
      view.append(bar);
      if ('IntersectionObserver' in window) {
        foodCartWatch = new IntersectionObserver(([entry]) => bar.classList.toggle('is-away', entry.isIntersecting), { root: view, threshold: 0.2 });
        foodCartWatch.observe(cartSection);
      }
    }
    applyFoodFilters(view);
    if (keepTop) view.scrollTop = keepTop;
    if (chips.length) chips[0].setAttribute('aria-current', 'true');
    if ('IntersectionObserver' in window && chips.length) {
      foodSpy = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const index = sectionNodes.indexOf(entry.target);
          chips.forEach((chip, i) => i === index ? chip.setAttribute('aria-current', 'true') : chip.removeAttribute('aria-current'));
          const chip = chips[index];
          if (chip) nav.scrollTo({ left: chip.offsetLeft - 16, behavior: prefersCalm() ? 'auto' : 'smooth' });
        });
      }, { root: view, rootMargin: '-72px 0px -50% 0px', threshold: 0 });
      sectionNodes.forEach((node) => foodSpy.observe(node));
    }

    if (hasSupabase && !foodLoadPromise) {
      foodLoadPromise = loadFoodDatabase()
        .then(() => { if (view.dataset.portalScreen === 'food') foodView(); })
        .catch(() => { if (view.dataset.portalScreen === 'food') foodView(); });
    }
  }

  async function loadRazorpayCheckout() {
    if (window.Razorpay) return;
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = resolve;
      script.onerror = () => reject(new Error('Could not load Razorpay Checkout.'));
      document.head.append(script);
    });
  }

  async function startRazorpayCheckout({ outletId, customerName, customerPhone, items, onVerified }) {
    await loadRazorpayCheckout();
    const response = await fetch(`${supabaseUrl}/functions/v1/create-razorpay-order`, {
      method: 'POST',
      headers: { ...publicHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ outletId, customerName, customerPhone, items }),
    });
    const paymentOrder = await response.json();
    if (!response.ok) throw new Error(paymentOrder.error || 'Unable to start payment.');

    return new Promise((resolve, reject) => {
      const checkout = new window.Razorpay({
        key: paymentOrder.keyId,
        order_id: paymentOrder.razorpayOrderId,
        amount: paymentOrder.amount,
        currency: paymentOrder.currency,
        name: 'SJEC Campus Food Order',
        description: 'Campus pickup order',
        prefill: { name: customerName, contact: customerPhone },
        handler: async (result) => {
          try {
            const verification = await fetch(`${supabaseUrl}/functions/v1/verify-razorpay-payment`, {
              method: 'POST',
              headers: { ...publicHeaders, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                orderId: paymentOrder.orderId,
                razorpayOrderId: result.razorpay_order_id,
                razorpayPaymentId: result.razorpay_payment_id,
                razorpaySignature: result.razorpay_signature,
              }),
            });
            const verified = await verification.json();
            if (!verification.ok || verified.status !== 'paid') {
              const error = new Error(verified.error || 'Payment verification is pending. Contact the outlet before paying again.');
              error.doNotRetry = true;
              throw error;
            }
            onVerified(paymentOrder.orderId);
            resolve();
          } catch (error) {
            const failure = error instanceof Error ? error : new Error(String(error));
            failure.doNotRetry = true;
            reject(failure);
          }
        },
        modal: {
          ondismiss: () => {
            foodCartNotice = 'Checkout closed. Verify payment status with the outlet before retrying.';
            reject(new Error(foodCartNotice));
          },
        },
        theme: { color: '#3187e8' },
      });
      checkout.on('payment.failed', (event) => {
        reject(new Error(event.error?.description || 'Payment failed. You can try again.'));
      });
      checkout.open();
    });
  }
  function assistantView() {
    view.append(header(
      'AI Companion',
      'Ask questions about campus services. Verified answers require a connected campus knowledge source.'
    ));
    const form = make('form', 'portal-form');
    const prompt = make('textarea');
    prompt.placeholder = 'Ask a campus question…';
    prompt.setAttribute('aria-label', 'Ask a campus question');
    const submit = make('button', 'btn primary', 'Ask');
    submit.type = 'submit';
    const status = make('p', 'portal-empty', 'The AI service is not configured. Questions will not receive generated answers yet.');
    const suggestions = make('div', 'portal-suggestions');
    ['Where is the library?', 'Find a faculty cabin', 'What is happening on campus?'].forEach((question) => {
      const button = actionButton(question, () => { prompt.value = question; prompt.focus(); });
      suggestions.append(button);
    });
    form.append(prompt, submit);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      status.textContent = prompt.value.trim()
        ? 'No AI response was generated because a verified campus assistant is not connected.'
        : 'Enter a question or choose a suggestion.';
    });
    const actions = make('div', 'portal-screen-actions');
    actions.append(actionButton('Use campus map voice search', openMap));
    view.append(form, suggestions, status, actions);
  }

  function hubView() {
    view.append(header(
      'Campus Hub',
      'A sample campus feed for SJEC Mangaluru, with links to official college updates.'
    ));
    const tabs = make('div', 'portal-tabs');
    const content = make('section', 'hub-content');
    content.setAttribute('aria-live', 'polite');
    const select = (key) => {
      const section = campusHubSections.find((item) => item.key === key);
      if (!section) return;
      content.replaceChildren();
      const note = make(
        'p',
        'portal-empty hub-disclaimer',
        section.demoOnly
          ? 'Demo content only — these are not real listings or official schedules.'
          : 'Sample feed based on SJEC public pages. Check the linked official source for current details.'
      );
      const cards = make('div', 'hub-cards');
      section.items.forEach((item) => {
        const card = make('article', 'hub-card');
        const metadata = make('div', 'hub-card-meta');
        if (item.date) metadata.append(make('span', 'hub-card-date', item.date));
        if (section.demoOnly) metadata.append(make('span', 'hub-demo-badge', 'Demo'));
        const title = make('h3', '', item.title);
        const description = make('p', '', item.description);
        card.append(metadata, title, description);
        if (item.sourceUrl) {
          const link = make('a', 'hub-source', 'View official SJEC source ↗');
          link.href = item.sourceUrl;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          card.append(link);
        }
        cards.append(card);
      });
      content.append(note, cards);
      tabs.querySelectorAll('button').forEach((button) => {
        button.setAttribute('aria-pressed', button.dataset.section === key ? 'true' : 'false');
      });
    };
    campusHubSections.forEach(({ key, title }) => {
      const button = actionButton(title, () => select(key));
      button.dataset.section = key;
      button.setAttribute('aria-pressed', 'false');
      tabs.append(button);
    });
    select(campusHubSections[0].key);
    view.append(tabs, content);
  }

  const screens = {
    faculty: facultyView,
    food: foodView,
    assistant: assistantView,
    hub: hubView,
  };

  function showHome() {
    swapScreen(() => {
      view.hidden = true;
      home.hidden = false;
    }, home);
  }

  document.querySelectorAll('[data-portal-view]').forEach((button) => {
    button.addEventListener('click', () => {
      const render = screens[button.dataset.portalView];
      if (!render) return;
      swapScreen(() => {
        armReveals();
        home.hidden = true;
        view.replaceChildren();
        view.dataset.portalScreen = button.dataset.portalView;
        render();
        view.hidden = false;
        view.scrollTop = 0;
      }, view);
    });
  });
})();
