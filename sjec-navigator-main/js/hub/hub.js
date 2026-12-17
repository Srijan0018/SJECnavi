/*
 * Campus Hub screen: what is coming up, what happened recently, the fest archive with videos, and official notices.
 * Content comes from data/campus-hub.js (every item links to its public source).
 */
import { make, icon, screenBar, pills } from '../screens/ui.js';
import { hubMeta, upcoming, pastEvents, fests, videos, channels, news, services } from '../../data/campus-hub.js';

const longDate = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

function externalLink(className, label, url) {
  const link = make('a', className);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  if (label) link.append(make('span', '', label));
  link.append(icon('external', 'scr-i sm'));
  return link;
}

function cover(url, fallbackIcon, className = 'hb-cover') {
  const box = make('div', className);
  box.append(icon(fallbackIcon, 'scr-i hb-cover-i'));
  if (url) {
    const img = new Image();
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('load', () => box.classList.add('is-loaded'));
    img.addEventListener('error', () => img.remove());
    img.src = url;
    box.append(img);
  }
  return box;
}

function eventCard(event, { featured = false, status = 'Completed' } = {}) {
  const card = make('article', `hb-card${featured ? ' is-featured' : ''}`);
  card.append(cover(event.image, 'calendar'));
  const body = make('div', 'hb-card-body');
  const meta = make('div', 'hb-meta');
  if (event.tag) meta.append(make('span', 'hb-tag', event.tag));
  meta.append(make('span', 'hb-date', event.dateLabel), make('span', `hb-status ${status === 'Completed' ? 'done' : 'soon'}`, status));
  body.append(meta, make('h3', '', event.title));
  if (event.description) body.append(make('p', '', event.description));
  if (event.url) body.append(externalLink('hb-link', 'Read the full report', event.url));
  card.append(body);
  return card;
}

export function mountHub(view, { onBack }) {
  const root = make('div', 'hb');
  view.append(root);
  root.append(screenBar({ title: 'Campus Hub', sub: 'Events, fests and updates from SJEC', onBack }));

  const hero = make('section', 'hb-hero');
  const heroText = make('div', 'hb-hero-text');
  const next = upcoming[0];
  const latest = pastEvents[0];   // with nothing upcoming, lead with what happened most recently
  heroText.append(
    make('span', 'hb-hero-kicker', next ? 'Next at SJEC' : latest ? 'Latest at SJEC' : 'On campus'),
    make('h3', '', next ? next.title : latest ? latest.title : 'Nothing is scheduled right now'),
    make('p', '', next ? `${next.dateLabel}${next.venue ? ` · ${next.venue}` : ''}` : latest ? `${latest.dateLabel} · Completed. No upcoming events are published yet (checked ${longDate(hubMeta.checkedOn)}).` : `The college site lists no upcoming events (checked ${longDate(hubMeta.checkedOn)}).`),
  );
  hero.append(heroText);
  root.append(hero);

  const body = make('div', 'hb-body');
  // Upcoming events lead only when there are some; until then Recent events come first and the Upcoming tab moves back.
  const upcomingTab = { value: 'upcoming', label: 'Upcoming', count: upcoming.length || undefined };
  const recentTab = { value: 'past', label: 'Recent events' };
  const firstTab = upcoming.length ? 'upcoming' : 'past';
  const tabs = pills([
    ...(upcoming.length ? [upcomingTab, recentTab] : [recentTab, upcomingTab]),
    { value: 'fests', label: 'TIARA archive' },
    { value: 'videos', label: 'Videos' },
    { value: 'notices', label: 'Notices' },
  ], { value: firstTab, label: 'Campus Hub sections', className: 'hb-tabs', onChange: (value) => show(value) });
  root.append(tabs.element, body);

  const views = {
    upcoming() {
      const wrap = make('div', 'hb-stack');
      if (upcoming.length) { upcoming.forEach((event, index) => wrap.append(eventCard(event, { featured: index === 0, status: 'Upcoming' }))); return wrap; }
      const empty = make('div', 'hb-empty');
      empty.append(icon('calendar', 'scr-i hb-empty-i'), make('b', '', 'No upcoming events published'), make('p', '', `The official events page has nothing ahead of ${longDate(hubMeta.checkedOn)}. New events appear here once the college announces them.`));
      const actions = make('div', 'hb-actions');
      const recent = make('button', 'scr-btn primary', 'See recent events');
      recent.type = 'button';
      recent.addEventListener('click', () => { tabs.set('past'); show('past'); });
      actions.append(recent, externalLink('scr-btn ghost', 'Official events page', 'https://sjec.ac.in/events'));
      empty.append(actions);
      wrap.append(empty);
      const tiara = make('button', 'hb-teaser');
      tiara.type = 'button';
      tiara.append(make('b', '', 'Missed TIARA ’26?'), make('span', '', 'Read the highlights, results and see the fest videos.'), icon('chevron', 'scr-i'));
      tiara.addEventListener('click', () => { tabs.set('fests'); show('fests'); });
      wrap.append(tiara);
      return wrap;
    },
    past() {
      const wrap = make('div', 'hb-grid');
      pastEvents.forEach((event, index) => wrap.append(eventCard(event, { featured: index === 0 })));
      return wrap;
    },
    fests() {
      const wrap = make('ol', 'hb-timeline');
      fests.forEach((fest) => {
        const item = make('li', 'hb-fest');
        item.append(make('span', 'hb-year', String(fest.year)));
        const card = make('article', 'hb-fest-card');
        card.append(make('h3', '', fest.name));
        if (fest.theme) card.append(make('p', 'hb-theme', fest.theme));
        const facts = make('div', 'hb-meta');
        facts.append(make('span', 'hb-date', fest.dateLabel), make('span', 'hb-tag', fest.venue));
        card.append(facts);
        const list = make('ul', 'hb-points');
        fest.highlights.forEach((text) => list.append(make('li', '', text)));
        card.append(list);
        const links = make('div', 'hb-chips');
        fest.links.forEach((link) => links.append(externalLink('hb-chip', link.label, link.url)));
        card.append(links);
        item.append(card);
        wrap.append(item);
      });
      return wrap;
    },
    videos() {
      const wrap = make('div', 'hb-stack');
      const grid = make('div', 'hb-grid');
      videos.forEach((video) => {
        const card = make('a', 'hb-video');
        card.href = video.url;
        card.target = '_blank';
        card.rel = 'noopener noreferrer';
        const thumb = cover(`https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`, 'play', 'hb-cover hb-thumb');
        const play = make('span', 'hb-play');
        play.append(icon('play'));
        thumb.append(play);
        const text = make('div', 'hb-card-body');
        text.append(make('h3', '', video.title), make('p', '', video.note), make('span', 'hb-link', 'Watch on YouTube'));
        card.append(thumb, text);
        grid.append(card);
      });
      const more = make('section', 'hb-section');
      more.append(make('h4', '', 'More from SJEC'));
      const list = make('div', 'hb-links');
      channels.forEach((channel) => {
        const row = externalLink('hb-linkrow', '', channel.url);
        const text = make('span', 'hb-linktext');
        text.append(make('b', '', channel.label), make('small', '', channel.note));
        row.prepend(text);
        list.append(row);
      });
      more.append(list);
      wrap.append(grid, more);
      return wrap;
    },
    notices() {
      const wrap = make('div', 'hb-stack');
      const latest = make('section', 'hb-section');
      latest.append(make('h4', '', 'Recent announcements'));
      const list = make('div', 'hb-news');
      news.forEach((item) => {
        const row = make('a', 'hb-newsrow');
        row.href = item.url; row.target = '_blank'; row.rel = 'noopener noreferrer';
        const text = make('span', 'hb-linktext');
        text.append(make('small', 'hb-when', item.date), make('b', '', item.title), make('small', '', item.summary));
        row.append(text, icon('external', 'scr-i sm'));
        list.append(row);
      });
      latest.append(list);
      const student = make('section', 'hb-section');
      student.append(make('h4', '', 'Student services'));
      const tiles = make('div', 'hb-tiles');
      services.forEach((item) => {
        const tile = make('a', 'hb-tile');
        tile.href = item.url; tile.target = '_blank'; tile.rel = 'noopener noreferrer';
        tile.append(make('b', '', item.title), make('small', '', item.note), icon('external', 'scr-i sm'));
        tiles.append(tile);
      });
      student.append(tiles);
      wrap.append(latest, student);
      return wrap;
    },
  };

  function show(key) {
    body.replaceChildren(views[key]());
    body.classList.remove('is-in'); void body.offsetWidth; body.classList.add('is-in');
  }
  show(firstTab);
  body.after(make('p', 'hb-foot', `From ${hubMeta.source}, checked ${longDate(hubMeta.checkedOn)}. Every item links to its source.`));
}
