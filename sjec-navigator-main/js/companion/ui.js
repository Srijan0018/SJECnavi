/*
 * AI Companion screen. Call mountCompanion(view, options) after clearing the portal view.
 *
 * options: {
 *   onBack()                 go back to the portal home
 *   endpoint, headers        companion-chat function URL and public (anon) headers; no endpoint = "not connected"
 *   brain                    from createBrain() (scope gate + college knowledge base)
 *   resolvePlace(id)         -> { name } for a place on the map, or null (used to validate [[map:ID]] tags)
 *   showOnMap(id)            open the campus map and route to that place
 * }
 */
import { LANGUAGES, LANGUAGE_CODES, DEFAULT_LANGUAGE } from '../../supabase/functions/_shared/companion-rules.js';
import { STRINGS, t } from './strings.js';
import { renderMarkdown } from './markdown.js';
import { createSession, speakable, stripMapTags, takeSentences } from './core.js';
import { createVoice } from './voice.js';

const ICONS = {
  mic: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  send: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12 20 4l-5 16-3-6.5L4 12Zm8 1.5L20 4"/></svg>',
  speaker: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7"/></svg>',
  pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>',
  stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.5"/></svg>',
};

const make = (tag, className, text) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
};
const withIcon = (button, name) => { button.insertAdjacentHTML('afterbegin', ICONS[name]); return button; };
const orb = (className = '') => { const o = make('span', `cmp-orb ${className}`.trim()); o.setAttribute('aria-hidden', 'true'); o.append(make('i'), make('i'), make('i')); return o; };
const store = {
  get(key, fallback) { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* private mode */ } },
};

export function mountCompanion(view, options) {
  const { onBack, endpoint, headers, brain, resolvePlace = () => null, showOnMap = () => {} } = options;

  let language = LANGUAGE_CODES.includes(store.get('sjec.companion.lang')) ? store.get('sjec.companion.lang') : DEFAULT_LANGUAGE;
  const speakReplies = false;   // answers are never read aloud by themselves: each one has a Listen button
  let activeListen = null;      // the Listen button whose answer is being read now
  let status = 'idle';          // idle | listening | thinking | speaking
  let busy = false;
  let lastQuestion = '';
  let noVoiceShown = false;
  const s = (key) => t(language, key);

  if (brain) brain.ready().catch(() => {});   // build the search index now, so the first question is not slow

  const session = createSession({
    endpoint,
    headers,
    plan: brain ? (input) => brain.plan(input) : null,
    offlineAnswer: brain ? (planned) => brain.offlineAnswer(planned) : null,
  });

  const root = make('div', 'cmp');
  root.dataset.state = 'idle';
  view.append(root);

  /* ---------- header ---------- */
  const head = make('header', 'cmp-head');
  const back = withIcon(make('button', 'cmp-iconbtn cmp-back'), 'back');
  back.type = 'button';
  back.addEventListener('click', () => { stopEverything(); onBack(); });
  const title = make('h2', 'cmp-title');
  const titleText = make('span');
  title.append(orb('cmp-orb-xs'), titleText);
  const tools = make('div', 'cmp-tools');
  const langGroup = make('div', 'cmp-lang');
  langGroup.setAttribute('role', 'radiogroup');
  const langButtons = LANGUAGE_CODES.map((code) => {
    const button = make('button', 'cmp-langbtn', LANGUAGES[code].native);
    button.type = 'button';
    button.lang = code;
    button.setAttribute('role', 'radio');
    button.title = LANGUAGES[code].native;
    button.addEventListener('click', () => setLanguage(code));
    langGroup.append(button);
    return button;
  });
  const speakBtn = withIcon(make('button', 'cmp-iconbtn cmp-speak'), 'speaker');
  speakBtn.type = 'button';
  const newBtn = withIcon(make('button', 'cmp-iconbtn cmp-new'), 'plus');
  newBtn.type = 'button';
  newBtn.addEventListener('click', resetChat);
  tools.append(newBtn);   // (no read-aloud switch: reading is opt-in per answer)
  head.append(back, title, tools, langGroup);

  /* ---------- hero (empty state) ---------- */
  const hero = make('section', 'cmp-hero');
  const heroOrb = make('button', 'cmp-heroorb');
  heroOrb.type = 'button';
  heroOrb.append(orb('cmp-orb-xl'));
  const heroHint = make('span', 'cmp-herohint');
  heroOrb.append(heroHint);
  heroOrb.addEventListener('click', toggleMic);
  const greeting = make('h3', 'cmp-greeting');
  const intro = make('p', 'cmp-intro');
  const chips = make('div', 'cmp-chips');
  hero.append(heroOrb, greeting, intro, chips);

  /* ---------- conversation ---------- */
  const log = make('div', 'cmp-log');
  log.setAttribute('role', 'log');
  log.setAttribute('aria-live', 'polite');

  const statusBar = make('div', 'cmp-status');
  statusBar.hidden = true;
  const statusText = make('span');
  const statusStop = withIcon(make('button', 'cmp-statusstop'), 'stop');
  statusStop.type = 'button';
  const statusStopLabel = make('span');
  statusStop.append(statusStopLabel);
  statusStop.addEventListener('click', stopEverything);
  statusBar.append(orb('cmp-orb-xs'), statusText, statusStop);

  /* ---------- composer ---------- */
  const composer = make('form', 'cmp-composer');
  const input = make('input', 'cmp-input');
  input.type = 'text';
  input.autocomplete = 'off';
  input.enterKeyHint = 'send';
  input.maxLength = 1000;
  const mic = make('button', 'cmp-mic');
  mic.type = 'button';
  mic.append(orb('cmp-orb-sm'), (() => { const i = make('span', 'cmp-micicon'); i.innerHTML = ICONS.mic; return i; })());
  mic.addEventListener('click', toggleMic);
  const send = withIcon(make('button', 'cmp-send'), 'send');
  send.type = 'submit';
  const sendLabel = make('span', 'cmp-sr');
  send.append(sendLabel);
  composer.append(input, mic, send);
  composer.addEventListener('submit', (event) => { event.preventDefault(); ask(input.value, false); });

  const foot = make('p', 'cmp-foot');
  const dock = make('div', 'cmp-dock');
  dock.append(statusBar, composer);
  root.append(head, hero, log, dock, foot);

  /* ---------- voice ---------- */
  const voice = createVoice({
    getLanguage: () => language,
    onListening: (on) => { if (on) setStatus('listening'); else if (status === 'listening') setStatus('idle'); },
    onSpeaking: (on) => { if (on) setStatus('speaking'); else { if (status === 'speaking') setStatus('idle'); resetListen(); } },
    onInterim: (text) => { input.value = text; input.classList.add('is-interim'); },
    onFinal: (text) => { input.classList.remove('is-interim'); ask(text, true); },
    onError: (code) => { input.classList.remove('is-interim'); input.value = ''; systemNote(s(code)); },
  });

  /* ---------- helpers ---------- */
  function setStatus(next) {
    status = next;
    root.dataset.state = next;
    paint();
  }

  function paint() {
    titleText.textContent = s('title');
    back.setAttribute('aria-label', s('back'));
    back.title = s('back');
    greeting.textContent = s('greeting');
    intro.textContent = s('intro');
    heroHint.textContent = voice.inputSupported ? s('tapToTalk') : '';
    heroOrb.setAttribute('aria-label', s('micStart'));
    heroOrb.disabled = !voice.inputSupported;
    input.placeholder = s('placeholder');
    input.setAttribute('aria-label', s('placeholder'));
    input.lang = language;
    sendLabel.textContent = s('send');
    send.setAttribute('aria-label', s('send'));
    mic.setAttribute('aria-label', status === 'listening' ? s('micStop') : s('micStart'));
    mic.setAttribute('aria-pressed', status === 'listening' ? 'true' : 'false');
    mic.disabled = !voice.inputSupported || status === 'thinking';
    mic.title = voice.inputSupported ? '' : s('noMicSupport');
    speakBtn.setAttribute('aria-pressed', speakReplies ? 'true' : 'false');
    speakBtn.setAttribute('aria-label', s('speakReplies'));
    speakBtn.title = s('speakReplies');
    speakBtn.disabled = !voice.outputSupported;
    newBtn.setAttribute('aria-label', s('newChat'));
    newBtn.title = s('newChat');
    langGroup.setAttribute('aria-label', s('language'));
    langButtons.forEach((button) => button.setAttribute('aria-checked', button.lang === language ? 'true' : 'false'));
    langGroup.style.setProperty('--i', String(LANGUAGE_CODES.indexOf(language)));
    langButtons.forEach((button) => { button.disabled = busy; });
    foot.textContent = `${s('disclaimer')} ${s('powered')}.`;
    statusStopLabel.textContent = s('stop');
    statusBar.hidden = status === 'idle';
    statusText.textContent = status === 'listening' ? s('listening') : status === 'thinking' ? s('thinking') : status === 'speaking' ? s('speaking') : '';
    root.classList.toggle('has-chat', log.childElementCount > 0);
    hero.hidden = log.childElementCount > 0;
    chips.replaceChildren(...STRINGS[language].suggestions.map((question) => {
      const chip = make('button', 'cmp-chip', question);
      chip.type = 'button';
      chip.lang = language;
      chip.addEventListener('click', () => ask(question, false));
      return chip;
    }));
  }

  function nearBottom() { return view.scrollHeight - view.scrollTop - view.clientHeight < 140; }
  function scrollDown(force) {
    if (force || nearBottom()) requestAnimationFrame(() => view.scrollTo({ top: view.scrollHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  }

  function systemNote(text) {
    const note = make('div', 'cmp-note', text);
    note.setAttribute('role', 'status');
    log.append(note);
    paint();
    scrollDown(true);
  }

  function setLanguage(code) {
    if (busy || code === language) return;
    voice.cancelSpeech(); voice.cancelListening();
    language = code;
    store.set('sjec.companion.lang', code);
    noVoiceShown = false;
    setStatus('idle');
  }

  function stopEverything() {
    session.abort();
    voice.cancelSpeech();
    voice.cancelListening();
    input.classList.remove('is-interim');
    setStatus('idle');
  }

  function resetChat() {
    stopEverything();
    session.reset();
    log.replaceChildren();
    input.value = '';
    busy = false;
    setStatus('idle');
  }

  function toggleMic() {
    if (!voice.inputSupported) { systemNote(s('noMicSupport')); return; }
    if (status === 'listening') { voice.stopListening(); return; }
    if (busy) return;
    voice.cancelSpeech();
    input.value = '';
    voice.startListening();
  }

  function renderBotActions(bubble, text, ids) {
    const actions = make('div', 'cmp-actions');
    ids.map((id) => ({ id, place: resolvePlace(id) })).filter((entry) => entry.place).slice(0, 2).forEach(({ id, place }) => {
      const button = withIcon(make('button', 'cmp-mapbtn'), 'pin');
      button.type = 'button';
      button.append(make('span', '', `${s('showOnMap')}: ${place.name}`));
      button.addEventListener('click', () => showOnMap(id));
      actions.append(button);
    });
    if (voice.outputSupported) {
      const replay = withIcon(make('button', 'cmp-listenbtn'), 'speaker');
      replay.type = 'button';
      const label = make('span', '', s('listen'));
      replay.append(label);
      replay.setAttribute('aria-label', s('listen'));
      replay.addEventListener('click', () => {
        const same = activeListen === replay;
        voice.cancelSpeech(); resetListen();
        if (same) return;   // second tap stops it
        activeListen = replay; replay.classList.add('is-playing'); label.textContent = s('stopListen');
        speakText(text, true);
      });
      actions.append(replay);
    }
    if (navigator.clipboard) {
      const copy = withIcon(make('button', 'cmp-smallbtn'), 'copy');
      copy.type = 'button';
      copy.setAttribute('aria-label', s('copy'));
      copy.title = s('copy');
      copy.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(text); copy.classList.add('is-done'); copy.title = s('copied'); setTimeout(() => copy.classList.remove('is-done'), 1400); } catch { /* clipboard blocked */ }
      });
      actions.append(copy);
    }
    if (actions.childElementCount) bubble.append(actions);
  }

  /** What sits under an answer: where it came from, a note when it was answered without the AI, or ideas after a refusal. */
  function renderReplyExtras(bubble, reply) {
    bubble.classList.toggle('is-local', Boolean(reply.local));
    bubble.classList.toggle('is-unknown', Boolean(reply.unknown));
    if (reply.offline) bubble.append(make('p', 'cmp-note', s(reply.offline === 'not_configured' ? 'offlineNotSet' : reply.offline === 'network' ? 'offlineNet' : 'offlineNote')));
    if (reply.unknown) bubble.append(make('p', 'cmp-note', s('unknownNote')));
    if (reply.sources && reply.sources.length) {
      const row = make('div', 'cmp-sources');
      row.append(make('span', 'cmp-sources-label', s('sources')));
      for (const source of reply.sources) {
        const chip = source.url ? make('a', 'cmp-source') : make('span', 'cmp-source');
        chip.textContent = source.label || source.title;
        chip.title = source.title;
        if (source.url) { chip.href = source.url; chip.target = '_blank'; chip.rel = 'noopener noreferrer'; }
        row.append(chip);
      }
      bubble.append(row);
    }
    if (reply.suggestions) {
      const row = make('div', 'cmp-inline-chips');
      for (const question of STRINGS[language].suggestions) {
        const chip = make('button', 'cmp-chip cmp-chip-sm', question);
        chip.type = 'button';
        chip.lang = language;
        chip.addEventListener('click', () => ask(question, false));
        row.append(chip);
      }
      bubble.append(row);
    }
  }

  function resetListen() {
    if (!activeListen) return;
    activeListen.classList.remove('is-playing');
    const l = activeListen.querySelector('span'); if (l) l.textContent = s('listen');
    activeListen = null;
  }

  function speakText(text, force) {
    if (!(force || speakReplies)) return;
    const can = voice.canSpeak(language);
    if (can === false) { if (!noVoiceShown) { noVoiceShown = true; systemNote(s('noVoice')); } return; }
    voice.speak(speakable(text), language);
  }

  /* ---------- asking ---------- */
  async function ask(question, viaVoice) {
    const text = String(question || '').trim();
    if (!text || busy) return;
    lastQuestion = text;
    input.value = '';
    voice.cancelSpeech();
    busy = true;

    const userMsg = make('div', 'cmp-msg cmp-user');
    userMsg.append(make('p', '', text));
    userMsg.lang = language;
    log.append(userMsg);

    const bot = make('div', 'cmp-msg cmp-bot is-waiting');
    bot.lang = language;
    const avatar = orb('cmp-orb-xs');
    const body = make('div', 'cmp-bodytext');
    const dots = make('span', 'cmp-dots');
    dots.append(make('i'), make('i'), make('i'));
    bot.append(avatar, body, dots);
    log.append(bot);
    setStatus('thinking');
    scrollDown(true);

    const wantsVoice = false;   // never read aloud on its own, even when the question was spoken
    let spoken = 0;
    try {
      const reply = await session.send(text, {
        language,
        onText: (partial) => {
          const clean = stripMapTags(partial).text;
          renderMarkdown(body, clean);
          bot.classList.remove('is-waiting');
          bot.classList.add('is-streaming');
          if (wantsVoice) {
            const { sentences, rest } = takeSentences(clean.slice(spoken), false);
            if (sentences.length) { spoken = clean.length - rest.length; speakText(sentences.join(' '), true); }
          }
          scrollDown(false);
        },
      });
      renderMarkdown(body, reply.text);
      bot.classList.remove('is-waiting', 'is-streaming');
      if (wantsVoice) { const tail = reply.text.slice(spoken).trim(); if (tail) speakText(tail, true); }
      renderBotActions(bot, reply.text, reply.ids);
      renderReplyExtras(bot, reply);
      busy = false;
      setStatus(voice.isSpeaking ? 'speaking' : 'idle');
    } catch (error) {
      busy = false;
      const code = error && error.code;
      if (code === 'aborted') { bot.remove(); setStatus('idle'); return; }
      bot.className = 'cmp-msg cmp-error';
      bot.replaceChildren();
      const keyFor = { not_configured: 'notConfigured', network: 'network', rate_limited: 'busy', busy: 'busy', blocked: 'blocked', too_long: 'tooLong' };
      bot.append(make('p', '', s(keyFor[code] || 'upstream')));
      if (code !== 'not_configured' && code !== 'blocked' && code !== 'too_long') {
        const retry = make('button', 'cmp-retry', s('retry'));
        retry.type = 'button';
        retry.addEventListener('click', () => { bot.previousSibling?.remove(); bot.remove(); ask(lastQuestion, viaVoice); });
        bot.append(retry);
      }
      setStatus('idle');
    }
    scrollDown(false);
  }

  paint();
  return { destroy: stopEverything };
}
