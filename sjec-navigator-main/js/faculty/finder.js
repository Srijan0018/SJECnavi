/*
 * Faculty & Staff finder screen.
 *
 * mountFinder(view, { onBack, loadDirectory, loadProfiles, lookupPlace, navigateTo, openMap })
 *   loadDirectory() -> { data: [records], source: 'database'|'snapshot', retrievedAt }
 *   loadProfiles()  -> { [profile_url]: { email, qualification, experience, research, photo } } (optional)
 *   lookupPlace(id) -> a place from the campus map or null
 *   navigateTo(id)  -> open the map with that place as destination, starting from the user's GPS position when available
 */
import { make, icon, screenBar, pills, avatar, openSheet } from '../screens/ui.js';
import { prepare, search, departments, offices, posts, locate } from './directory.js';

const MAX_SHOWN = 40;

export function mountFinder(view, { onBack, loadDirectory, loadProfiles = async () => ({}), lookupPlace, navigateTo, openMap }) {
  const root = make('div', 'fx');
  view.append(root);
  const bar = screenBar({ title: 'Faculty & Staff', sub: 'Find who you need and where to meet them', onBack });
  root.append(bar);

  const state = { query: '', scope: 'all', department: '', office: '', post: '' };
  let people = [];
  let profiles = {};

  /* ---------- controls ---------- */
  const box = make('label', 'fx-search');
  const input = make('input');
  input.type = 'search';
  input.placeholder = 'Search a name, role or department';
  input.setAttribute('aria-label', 'Search faculty and staff');
  input.autocomplete = 'off';
  input.enterKeyHint = 'search';
  const clear = make('button', 'fx-clear');
  clear.type = 'button';
  clear.setAttribute('aria-label', 'Clear search');
  clear.append(icon('x'));
  clear.hidden = true;
  box.append(icon('search', 'scr-i fx-search-i'), input, clear);

  const scopes = pills([
    { value: 'all', label: 'Everyone' }, { value: 'leaders', label: 'Deans & HODs' },
    { value: 'teaching', label: 'Faculty' }, { value: 'support', label: 'Offices & staff' },
  ], { value: 'all', label: 'Who to show', onChange: (value) => { state.scope = value; if (value === 'support') state.department = ''; if (value !== 'support') state.office = ''; render(); } });

  // filters: by department and by post (Dean, HOD, Professor, Lab staff, ...). They combine with the search and the pills above.
  const filters = make('div', 'fx-filters');
  const picker = (label, key) => {
    const wrap = make('label', 'fx-pick');
    wrap.append(make('span', '', label));
    const select = make('select');
    select.setAttribute('aria-label', `Filter by ${label.toLowerCase()}`);
    select.addEventListener('change', () => { state[key] = select.value; render(); });
    wrap.append(select);
    filters.append(wrap);
    return select;
  };
  const deptSelect = picker('Department', 'department');
  const postSelect = picker('Post', 'post');
  const fillSelect = (select, all, items) => {
    select.replaceChildren(...[{ name: '', text: all }, ...items.map((i) => ({ name: i.name, text: `${i.name} (${i.count})` }))].map((o) => { const op = make('option', '', o.text); op.value = o.name; return op; }));
  };

  const note = make('p', 'fx-note');
  const body = make('div', 'fx-body');
  root.append(box, scopes.element, filters, note, body);

  input.addEventListener('input', () => { state.query = input.value.trim(); clear.hidden = !input.value; render(); });
  clear.addEventListener('click', () => { input.value = ''; state.query = ''; clear.hidden = true; input.focus(); render(); });

  /* ---------- rendering ---------- */
  const browsing = () => !state.query && !state.department && !state.office && !state.post && state.scope === 'all';

  function setFilter(kind, name) {
    state.department = kind === 'department' ? name : '';
    state.office = kind === 'office' ? name : '';
    state.scope = kind === 'department' ? 'teaching' : 'support';
    scopes.set(state.scope);
    render();
    root.scrollIntoView({ block: 'start' });
  }

  function whereChip(person) {
    const found = locate(person, lookupPlace);
    const chip = make('span', `fx-where ${found.spots.length ? 'has-spot' : 'no-spot'}`);
    chip.append(icon('pin'));
    if (found.spots.length) {
      const first = found.spots[0].placeInfo;
      const where = [first.block && first.block !== first.name ? blockShort(first) : '', first.floorLabel].filter(Boolean).join(' · ');
      chip.append(make('span', '', where || found.spots[0].label));
    } else chip.append(make('span', '', 'Cabin not published'));
    return chip;
  }

  const blockShort = (info) => (info.block ? ({ AB1: 'AB-I', AB2: 'AB-II', AB3: 'AB-III', AB4: 'AB-IV', ADMIN: 'Admin Block', MECHCOMPLEX: 'Mechanical Complex', CIVILSOUTH: 'Civil Labs' }[info.block] || info.block) : '');

  function personRow(person) {
    const row = make('button', 'fx-row');
    row.type = 'button';
    const text = make('span', 'fx-row-text');
    text.append(make('b', '', person.name), make('span', 'fx-role', person.designation), whereChip(person));
    row.append(avatar(person.initials, person.departmentList[0]), text, icon('chevron', 'scr-i fx-go'));
    row.addEventListener('click', () => showPerson(person));
    return row;
  }

  function tile(item, kind, tone) {
    const button = make('button', `fx-tile ${tone || ''}`);
    button.type = 'button';
    button.append(make('b', '', item.name), make('span', '', `${item.count} ${item.count === 1 ? 'person' : 'people'}`));
    button.addEventListener('click', () => setFilter(kind, item.name));
    return button;
  }

  function section(title, hint) {
    const wrap = make('section', 'fx-section');
    const head = make('div', 'fx-section-head');
    head.append(make('h3', '', title));
    if (hint) head.append(make('p', '', hint));
    wrap.append(head);
    return wrap;
  }

  function renderBrowse() {
    const leaders = search(people, { scope: 'leaders' });
    const lead = section('Deans, heads & key offices', 'The people most visitors ask for.');
    const list = make('div', 'fx-list');
    leaders.slice(0, 6).forEach((person) => list.append(personRow(person)));
    lead.append(list);
    if (leaders.length > 6) {
      const more = make('button', 'fx-more', `See all ${leaders.length} deans, HODs & officers`);
      more.type = 'button';
      more.addEventListener('click', () => { state.scope = 'leaders'; scopes.set('leaders'); render(); });
      lead.append(more);
    }

    const offs = section('Offices & non-teaching staff', 'Accounts, admissions, examination, HR and more.');
    const offGrid = make('div', 'fx-tiles');
    offices(people).forEach((item) => offGrid.append(tile(item, 'office', 'is-office')));
    offs.append(offGrid);

    const depts = section('Departments', 'Browse faculty by department.');
    const depGrid = make('div', 'fx-tiles');
    departments(people).forEach((item) => depGrid.append(tile(item, 'department', 'is-dept')));
    depts.append(depGrid);
    body.replaceChildren(lead, offs, depts);
  }

  function renderResults() {
    const found = search(people, state);
    const shown = found.slice(0, MAX_SHOWN);
    const head = make('div', 'fx-results-head');
    head.append(make('span', 'fx-count', found.length === 1 ? '1 match' : `${found.length} matches`));
    [['department', state.department], ['office', state.office], ['post', state.post]].filter(([, name]) => name).forEach(([kind, name]) => {
      const pill = make('button', 'fx-filter');
      pill.type = 'button';
      pill.append(make('span', '', name), icon('x'));
      pill.setAttribute('aria-label', `Remove filter ${name}`);
      pill.addEventListener('click', () => { state[kind] = ''; render(); });
      head.append(pill);
    });
    const list = make('div', 'fx-list');
    shown.forEach((person) => list.append(personRow(person)));
    body.replaceChildren(head, list);
    if (!found.length) {
      const empty = make('div', 'fx-empty');
      empty.append(make('b', '', 'No one matches that'), make('p', '', 'Try just a surname, a department such as "civil", or a role such as "accounts" or "dean".'));
      const reset = make('button', 'scr-btn ghost', 'Clear search and filters');
      reset.type = 'button';
      reset.addEventListener('click', () => { input.value = ''; Object.assign(state, { query: '', scope: 'all', department: '', office: '', post: '' }); clear.hidden = true; scopes.set('all'); render(); });
      empty.append(reset);
      body.append(empty);
    } else if (found.length > shown.length) {
      body.append(make('p', 'fx-trim', `Showing the first ${shown.length}. Type more of the name or pick a department to narrow it down.`));
    }
  }

  function render() {
    deptSelect.value = state.department; postSelect.value = state.post;
    if (browsing()) renderBrowse(); else renderResults();
  }

  /* ---------- person detail ---------- */
  function showPerson(person) {
    openSheet({
      key: `person-${person.id}`,
      build(sheet, close) {
        const profile = profiles[person.profile_url] || null;
        const top = make('header', 'fx-d-head');
        top.append(avatar(person.initials, person.departmentList[0], 'scr-avatar big'));
        const names = make('div', 'fx-d-names');
        names.append(make('h3', '', person.name), make('p', '', person.designation));
        const tags = make('div', 'fx-tags');
        person.departmentList.forEach((name) => tags.append(make('span', 'fx-tag', name)));
        if (person.leader) tags.append(make('span', 'fx-tag hot', 'Leadership'));
        names.append(tags);
        top.append(names);
        sheet.append(top);

        // where to find
        const where = make('section', 'fx-d-block');
        where.append(make('h4', '', 'Where to find them'));
        const found = locate(person, lookupPlace);
        if (found.spots.length) {
          const list = make('div', 'fx-spots');
          found.spots.forEach((spot, index) => {
            const item = make('div', 'fx-spot');
            const info = spot.placeInfo;
            const place = [blockShort(info), info.floorLabel].filter(Boolean).join(' · ');
            const text = make('div', 'fx-spot-text');
            text.append(make('b', '', spot.label), make('span', '', place || info.name));
            const basis = make('small', 'fx-basis');
            basis.append(icon('info', 'scr-i sm'), make('span', '', `${spot.basis}${spot.note ? `. ${spot.note}` : ''}`));
            text.append(basis);
            const go = make('button', `scr-btn ${index === 0 ? 'primary' : 'ghost'}`);
            go.type = 'button';
            go.append(icon('navigate'), make('span', '', index === 0 ? 'Navigate from my location' : 'Navigate here'));
            go.addEventListener('click', () => { close(); setTimeout(() => navigateTo(spot.place), 260); });
            item.append(text, go);
            list.append(item);
          });
          where.append(list);
          where.append(make('p', 'fx-hint', found.level === 'person'
            ? 'This location was added by the college.'
            : 'SJEC does not publish cabin numbers, so these places come from the campus building plans. They show where this team sits, not a confirmed cabin. Please check at the department or office.'));
        } else {
          const empty = make('div', 'fx-nospot');
          empty.append(make('b', '', 'Cabin not published'), make('p', '', `SJEC has not published a cabin, floor or block for ${person.name}, and our building plans do not cover ${person.teaching ? 'this department' : 'this office'} yet. Ask at the ${person.teaching ? `${person.departmentList[0]} department office` : 'main reception'}, or open the map and pick the block.`));
          const map = make('button', 'scr-btn ghost');
          map.type = 'button';
          map.append(icon('pin'), make('span', '', 'Open campus map'));
          map.addEventListener('click', () => { close(); setTimeout(openMap, 260); });
          empty.append(map);
          where.append(empty);
        }
        sheet.append(where);

        // contact + about (only what the college actually publishes)
        const about = make('section', 'fx-d-block');
        about.append(make('h4', '', 'About'));
        const rows = make('dl', 'fx-facts');
        const fact = (label, value, href) => {
          if (!value) return;
          rows.append(make('dt', '', label));
          const dd = make('dd');
          if (href) { const a = make('a', '', value); a.href = href; if (!href.startsWith('mailto:')) { a.target = '_blank'; a.rel = 'noopener noreferrer'; } dd.append(a); } else dd.textContent = value;
          rows.append(dd);
        };
        fact(person.departmentList.length > 1 ? 'Departments' : 'Department', person.departmentList.join(', '));
        fact('Role', person.designation);
        if (profile) {
          fact('Email', profile.email, profile.email ? `mailto:${profile.email}` : '');
          fact('Qualification', profile.qualification);
          fact('Experience', profile.experience);
          fact('Research areas', profile.research);
        }
        about.append(rows);
        const source = person.profile_url || person.source_url;
        if (source) {
          const link = make('a', 'fx-source', person.profile_url ? 'Full profile on sjec.ac.in' : 'Listed on sjec.ac.in');
          link.href = source; link.target = '_blank'; link.rel = 'noopener noreferrer';
          link.append(icon('external', 'scr-i sm'));
          about.append(link);
        }
        sheet.append(about);
      },
    });
  }

  /* ---------- load ---------- */
  body.append(make('div', 'fx-loading', 'Loading the staff directory…'));
  (async () => {
    try {
      const directory = await loadDirectory();
      people = prepare(directory.data);
      fillSelect(deptSelect, 'All departments', departments(people));
      fillSelect(postSelect, 'All posts', posts(people));
      loadProfiles().then((found) => { profiles = found || {}; }).catch(() => {});
      const date = directory.retrievedAt ? new Date(directory.retrievedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
      note.textContent = directory.source === 'database'
        ? `${people.length} people · live directory built from sjec.ac.in`
        : `${people.length} people · copied from sjec.ac.in${date ? ` on ${date}` : ''}`;
      render();
    } catch (error) {
      body.replaceChildren(make('div', 'fx-empty', `Could not load the staff directory (${error.message}). Check your connection and reopen this screen.`));
    }
  })();
}
