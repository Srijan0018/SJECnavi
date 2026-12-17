/*
 * Voice search in 4 languages for the SJEC campus navigator (English, ಕನ್ನಡ, हिन्दी, മലയാളം).
 * Same engine as HospiNavi's: say a place ("where is the library?", "ಕ್ಯಾಂಟೀನ್ ಎಲ್ಲಿದೆ") or a room number
 * ("room 3702") and the route appears, with a spoken answer. While walking, directions can be read out.
 *
 * Works with NO server: the browser's speech recognition (Chrome / Edge / Android / iPhone Safari)
 * turns speech into text, and the matcher below finds the department in any of the 5 languages.
 *
 * Optional: point it at the SraVaani voice server (voice-server/ folder) for better Indic
 * recognition:   index.html?api=https://your-server     (remembered on this device)
 *
 * When the AI assistant is available (window.SJECAssistant, Gemini through the Supabase function) the mic starts a
 * hands-free voice call and typing becomes a chat: the assistant remembers the conversation and answers briefly.
 * If it is unreachable, the keyword matcher below answers as before.
 *
 * Campus words live in data/sjec_voice.js (names + keywords per language, and which places they mean).
 */
(function () {
  'use strict';
  const NAV = window.BlockNav, B = NAV && NAV.data;
  const box = document.getElementById('voice');
  const SV = window.SJEC_VOICE || {};
  if (B && !B.departments && SV.departments) B.departments = SV.departments;
  if (B && !B.messages && SV.messages) B.messages = SV.messages;
  if (!B || !B.departments || !box) return;

  // which places on the map belong to each entry (by id, type or name)
  NAV.places.forEach((p) => {
    Object.entries(B.departments).forEach(([id, d]) => {
      const m = d.match; if (!m) return;
      const hit = (m.ids && m.ids.indexOf(p.id) >= 0) || (m.type && p.type === m.type && (m.type !== 'lift' && m.type !== 'stairs' || p.id.includes('@')))
        || (m.name && m.name.test(p.name || ''));
      if (hit) { p.dept = (p.dept || []).slice(); if (p.dept.indexOf(id) < 0) p.dept.push(id); }
    });
  });

  // ------------------------------------------------------------------ config
  const LANGS = [
    { code: 'en', label: 'EN', speech: 'en-IN' },
    { code: 'kn', label: 'ಕನ್ನಡ', speech: 'kn-IN' },
    { code: 'hi', label: 'हिन्दी', speech: 'hi-IN' },
    { code: 'ml', label: 'മലയാളം', speech: 'ml-IN' },
  ];
  // The SraVaani server is only used when this page is opened with ?api=<server> (or window.HOSPINAVI_VOICE_API is
  // set). It used to be remembered on the device, so one old ?api= link left the mic pointing at a dead server
  // forever ("not supported" in every language). The saved value is now cleared and ignored.
  let API = '';
  try {
    localStorage.removeItem('hospinaviVoiceApi');
    API = new URLSearchParams(location.search).get('api') || window.HOSPINAVI_VOICE_API || '';
  } catch (e) { API = window.HOSPINAVI_VOICE_API || ''; }
  API = API.replace(/\/+$/, '');
  let serverDown = false;   // set when the server fails once; the browser's own recogniser takes over

  const UI = {
    en: { ask: 'Ask by voice', listening: 'Listening… speak now', thinking: 'Finding it…', said: 'You said', nosupport: 'Voice is not supported in this browser. Type in "Where to?" instead (any language works).', denied: 'Microphone blocked. Allow it in the browser, or type in "Where to?".', hint: 'e.g. "Where is the library?" or "Room 3702"', type: 'Or type in any language…', mean: 'Did you mean', reply: '{name} is {floor}. Follow the green line on the map.' },
    kn: { ask: 'ಧ್ವನಿಯಲ್ಲಿ ಕೇಳಿ', listening: 'ಕೇಳುತ್ತಿದೆ… ಮಾತನಾಡಿ', thinking: 'ಹುಡುಕುತ್ತಿದೆ…', said: 'ನೀವು ಹೇಳಿದ್ದು', nosupport: 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ಲಭ್ಯವಿಲ್ಲ. ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.', denied: 'ಮೈಕ್ ಅನುಮತಿ ಇಲ್ಲ. ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಅನುಮತಿಸಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.', hint: 'ಉದಾ: "ಲೈಬ್ರರಿ ಎಲ್ಲಿದೆ?" ಅಥವಾ "ರೂಮ್ 3702"', type: 'ಅಥವಾ ಇಲ್ಲಿ ಟೈಪ್ ಮಾಡಿ…', mean: 'ನೀವು ಇದನ್ನು ಹೇಳಿದಿರಾ', reply: '{name} {floor}ಯಲ್ಲಿದೆ. ನಕ್ಷೆಯಲ್ಲಿನ ಹಸಿರು ಗೆರೆಯನ್ನು ಅನುಸರಿಸಿ.' },
    hi: { ask: 'बोलकर पूछें', listening: 'सुन रहा है… बोलिए', thinking: 'ढूंढ रहा है…', said: 'आपने कहा', nosupport: 'इस ब्राउज़र में आवाज़ उपलब्ध नहीं है। नीचे लिखें।', denied: 'माइक की अनुमति नहीं है। ब्राउज़र में अनुमति दें या लिखें।', hint: 'जैसे: "लाइब्रेरी कहाँ है?" या "रूम 3702"', type: 'या यहाँ लिखें…', mean: 'क्या आपका मतलब था', reply: '{name} {floor} पर है। नक्शे पर हरी लाइन का पालन करें।' },
    ml: { ask: 'ശബ്ദത്തിൽ ചോദിക്കുക', listening: 'കേൾക്കുന്നു… സംസാരിക്കുക', thinking: 'കണ്ടെത്തുന്നു…', said: 'നിങ്ങൾ പറഞ്ഞത്', nosupport: 'ഈ ബ്രൗസറിൽ ശബ്ദം ലഭ്യമല്ല. താഴെ ടൈപ്പ് ചെയ്യുക.', denied: 'മൈക്ക് അനുമതിയില്ല. ബ്രൗസറിൽ അനുവദിക്കുക അല്ലെങ്കിൽ ടൈപ്പ് ചെയ്യുക.', hint: 'ഉദാ: "ലൈബ്രറി എവിടെയാണ്?" അല്ലെങ്കിൽ "റൂം 3702"', type: 'അല്ലെങ്കിൽ ഇവിടെ ടൈപ്പ് ചെയ്യുക…', mean: 'ഇതാണോ ഉദ്ദേശിച്ചത്', reply: '{name} {floor}യിലാണ്. മാപ്പിലെ പച്ച വര പിന്തുടരുക.' },
  };

  // strings for the AI conversation
  const XS = {
    en: { routeReady: 'Route is on the map. Open the Route tab to start.', newChat: 'New chat', endCall: 'End call', offline: 'I couldn’t reach the AI. Please try again.', callEnded: 'Call ended. Tap the mic to talk again.', tapMic: 'Tap the mic to continue.', tooLong: 'That is too long. Please keep it short.', busy: 'The AI is busy. Please try again in a moment.' },
    kn: { routeReady: 'ಮಾರ್ಗ ನಕ್ಷೆಯಲ್ಲಿದೆ. ಪ್ರಾರಂಭಿಸಲು Route ಟ್ಯಾಬ್ ತೆರೆಯಿರಿ.', newChat: 'ಹೊಸ ಚಾಟ್', endCall: 'ಕರೆ ಮುಗಿಸಿ', offline: 'AI ಸಂಪರ್ಕ ಸಿಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.', callEnded: 'ಕರೆ ಮುಗಿಯಿತು. ಮತ್ತೆ ಮಾತನಾಡಲು ಮೈಕ್ ಒತ್ತಿ.', tapMic: 'ಮುಂದುವರಿಸಲು ಮೈಕ್ ಒತ್ತಿ.', tooLong: 'ತುಂಬಾ ಉದ್ದವಾಗಿದೆ. ಚಿಕ್ಕದಾಗಿ ಹೇಳಿ.', busy: 'AI ಬ್ಯುಸಿ ಇದೆ. ಸ್ವಲ್ಪ ನಂತರ ಪ್ರಯತ್ನಿಸಿ.' },
    hi: { routeReady: 'रूट नक्शे पर है। शुरू करने के लिए Route टैब खोलें।', newChat: 'नई चैट', endCall: 'कॉल खत्म करें', offline: 'AI से संपर्क नहीं हो पाया। फिर से कोशिश करें।', callEnded: 'कॉल खत्म। फिर बात करने के लिए माइक दबाएँ।', tapMic: 'जारी रखने के लिए माइक दबाएँ।', tooLong: 'यह बहुत लंबा है। छोटा बोलें।', busy: 'AI व्यस्त है। थोड़ी देर में फिर कोशिश करें।' },
    ml: { routeReady: 'റൂട്ട് മാപ്പിലുണ്ട്. തുടങ്ങാൻ Route ടാബ് തുറക്കുക.', newChat: 'പുതിയ ചാറ്റ്', endCall: 'കോൾ അവസാനിപ്പിക്കുക', offline: 'AI-യുമായി ബന്ധപ്പെടാനായില്ല. വീണ്ടും ശ്രമിക്കുക.', callEnded: 'കോൾ അവസാനിച്ചു. വീണ്ടും സംസാരിക്കാൻ മൈക്ക് അമർത്തുക.', tapMic: 'തുടരാൻ മൈക്ക് അമർത്തുക.', tooLong: 'ഇത് വളരെ നീളമുള്ളതാണ്. ചുരുക്കി പറയുക.', busy: 'AI തിരക്കിലാണ്. അൽപ്പം കഴിഞ്ഞ് ശ്രമിക്കുക.' },
  };

  // why the microphone did not work, in each language (one clear next step each)
  const ERR = {
    en: { noSpeech: 'I did not hear anything. Tap the mic and speak close to the phone.', network: 'Speech recognition needs the internet. Check your connection and try again, or type below.', langNo: 'This browser cannot recognise English speech. Type below instead.', noMic: 'No microphone found. Type below instead.', inApp: 'Voice does not work inside this app. Open the page in Chrome or Safari, or type below.', noVoice: 'Spoken replies are not installed for this language on this device. The answer is shown as text.' },
    kn: { noSpeech: 'ಏನೂ ಕೇಳಿಸಲಿಲ್ಲ. ಮೈಕ್ ಒತ್ತಿ ಫೋನ್ ಹತ್ತಿರ ಮಾತನಾಡಿ.', network: 'ಧ್ವನಿ ಗುರುತಿಸಲು ಇಂಟರ್ನೆಟ್ ಬೇಕು. ಸಂಪರ್ಕ ಪರಿಶೀಲಿಸಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.', langNo: 'ಈ ಬ್ರೌಸರ್ ಕನ್ನಡ ಮಾತನ್ನು ಗುರುತಿಸುವುದಿಲ್ಲ. ಬೇರೆ ಭಾಷೆ ಆಯ್ಕೆಮಾಡಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.', noMic: 'ಮೈಕ್ರೊಫೋನ್ ಸಿಗಲಿಲ್ಲ. ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.', inApp: 'ಈ ಆ್ಯಪ್‌ನೊಳಗೆ ಧ್ವನಿ ಕೆಲಸ ಮಾಡುವುದಿಲ್ಲ. Chrome ಅಥವಾ Safari ನಲ್ಲಿ ತೆರೆಯಿರಿ.', noVoice: 'ಈ ಸಾಧನದಲ್ಲಿ ಕನ್ನಡ ಧ್ವನಿ ಉತ್ತರ ಲಭ್ಯವಿಲ್ಲ. ಉತ್ತರ ಪಠ್ಯದಲ್ಲಿ ತೋರಿಸಲಾಗಿದೆ.' },
    hi: { noSpeech: 'कुछ सुनाई नहीं दिया। माइक दबाएँ और फ़ोन के पास बोलें।', network: 'आवाज़ पहचानने के लिए इंटरनेट चाहिए। कनेक्शन जाँचें या नीचे टाइप करें।', langNo: 'यह ब्राउज़र हिन्दी बोली नहीं पहचानता। नीचे टाइप करें।', noMic: 'माइक्रोफ़ोन नहीं मिला। नीचे टाइप करें।', inApp: 'इस ऐप के अंदर आवाज़ काम नहीं करती। पेज को Chrome या Safari में खोलें।', noVoice: 'इस डिवाइस पर हिन्दी बोली हुई आवाज़ उपलब्ध नहीं है। जवाब टेक्स्ट में दिखाया गया है।' },
    ml: { noSpeech: 'ഒന്നും കേട്ടില്ല. മൈക്ക് അമർത്തി ഫോണിനടുത്ത് സംസാരിക്കുക.', network: 'ശബ്ദം തിരിച്ചറിയാൻ ഇന്റർനെറ്റ് വേണം. കണക്ഷൻ പരിശോധിക്കുക അല്ലെങ്കിൽ താഴെ ടൈപ്പ് ചെയ്യുക.', langNo: 'ഈ ബ്രൗസർ മലയാളം സംസാരം തിരിച്ചറിയില്ല. താഴെ ടൈപ്പ് ചെയ്യുക.', noMic: 'മൈക്രോഫോൺ കണ്ടെത്തിയില്ല. താഴെ ടൈപ്പ് ചെയ്യുക.', inApp: 'ഈ ആപ്പിനുള്ളിൽ ശബ്ദം പ്രവർത്തിക്കില്ല. Chrome അല്ലെങ്കിൽ Safari-യിൽ തുറക്കുക.', noVoice: 'ഈ ഉപകരണത്തിൽ മലയാളം ശബ്ദ മറുപടി ലഭ്യമല്ല. ഉത്തരം ടെക്സ്റ്റായി കാണിച്ചിരിക്കുന്നു.' },
  };
  const IN_APP = /FBAN|FBAV|Instagram|MicroMessenger|WhatsApp|Snapchat|Telegram|Line\/|; wv\)|GSA\//i.test(navigator.userAgent || '');

  // campus replies name the block too
  const BLOCK_REPLY = {
    en: '{name} is in the {block}, {floor}. Follow the green line on the map.',
    hi: '{name} {block} में, {floor} पर है। नक्शे पर हरी लाइन का पालन करें।',
    kn: '{name} {block}ದ {floor}ಯಲ್ಲಿದೆ. ನಕ್ಷೆಯಲ್ಲಿನ ಹಸಿರು ಗೆರೆಯನ್ನು ಅನುಸರಿಸಿ.',
    ml: '{name}: {block}, {floor}യിൽ. മാപ്പിലെ പച്ച വര പിന്തുടരുക.',
  };

  // outdoor places and buildings without floors
  const OUT_REPLY = {
    en: '{name}: follow the green line on the map.',
    hi: '{name}: नक्शे पर हरी लाइन का पालन करें।',
    kn: '{name}: ನಕ್ಷೆಯಲ್ಲಿನ ಹಸಿರು ಗೆರೆಯನ್ನು ಅನುಸರಿಸಿ.',
    ml: '{name}: മാപ്പിലെ പച്ച വര പിന്തുടരുക.',
  };
  const NUMBERED = { 'Ground Floor': 0, 'First Floor': 1, 'Second Floor': 2, 'Third Floor': 3, 'Fourth Floor': 4, 'Fifth Floor': 5 };
  function floorPhrase(room, lang) {
    const fl = (B.messages && B.messages.floor && (B.messages.floor[lang] || B.messages.floor.en)) || {};
    const blk = room.block && B.blocks ? B.blocks.find((b) => b.id === room.block) : null;
    const label = blk && blk.floorNames && blk.floorNames[room.floor];
    let lv;
    if (label) { if (!(label in NUMBERED)) return lang === 'en' ? 'on the ' + label.toLowerCase() : label; lv = NUMBERED[label]; }
    else lv = room.floor === 'G' ? 0 : parseInt(room.floor, 10);
    return fl[String(lv)] || (fl.n || 'floor {n}').replace('{n}', lv);
  }
  const isNo = (s) => /^\d[0-9UM]\d{2}$/.test(s || '');
  const roomName = (p) => isNo(p.name) ? `Room ${p.name}` : p.no && isNo(p.no) ? `${p.name} (${p.no})` : p.name.replace(/ entrance$/, '');

  // spoken numbers -> digits ("three seven zero two", "thirty seven oh two" -> 3702)
  const UNITS = { zero: 0, oh: 0, o: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
  const TENS = { ten: 10, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  function digitsOf(text) {
    const t = String(text).toLowerCase().replace(/[-,.]/g, ' ').split(/\s+/).filter(Boolean), out = [];
    for (let i = 0; i < t.length; i++) {
      if (t[i] in TENS) { const u = UNITS[t[i + 1]]; if (u && u > 0) { out.push(String(TENS[t[i]] + u)); i++; } else out.push(String(TENS[t[i]])); }
      else if (t[i] in UNITS && (t[i] !== 'o' || out.length && /\d$/.test(out[out.length - 1]))) out.push(String(UNITS[t[i]]));
      else out.push(' ' + t[i] + ' ');
    }
    return out.join('').replace(/(\d)\s+(?=\d)/g, '$1');
  }
  // a room number ("3702", "1U02") or a room's own name ("physics lab", "seminar hall west")
  function findRoom(text) {
    const t = digitsOf(text).toUpperCase();
    const m = t.match(/\b(\d[0-9UM]\d{2})\b/) || t.replace(/\s+/g, '').match(/(\d[0-9UM]\d{2})/);
    if (m) { const p = NAV.places.find((x) => x.name === m[1] || x.no === m[1]); if (p) return p; }
    const STOP = new Set(['where', 'is', 'the', 'a', 'an', 'to', 'of', 'in', 'room', 'take', 'me', 'go', 'how', 'do', 'i', 'get', 'please', 'find', 'show', 'way', 'block']);
    const toks = norm(text).split(' ').filter((w) => w.length > 1 && !STOP.has(w));
    if (!toks.length) return null;
    let best = null;
    NAV.places.forEach((p) => {
      if (p.id.includes('~')) return;
      const hay = norm(`${p.name} ${p.alt || ''} ${p.no || ''}`);
      const hit = toks.filter((w) => hay.split(' ').some((h) => h === w || (w.length >= 4 && h.startsWith(w)))).length;
      if (!hit) return;
      const sc = hit / toks.length - hay.length * 0.0005;
      if (!best || sc > best.sc) best = { sc, p, hit };
    });
    if (best && best.hit / toks.length >= 0.6) { best.p._hits = best.hit; return best.p; }
    return null;
  }

  // ------------------------------------------------------------------ matcher (same rules as voice-server/matcher.py)
  const MIN_SCORE = 82, SHORT = 4;
  const SPLIT = /[\s,.;:!?"'()\[\]{}।॥/\\|_-]+/;
  const norm = (s) => String(s || '').normalize('NFC').replace(/[​‌‍﻿]/g, '').toLowerCase().split(SPLIT).filter(Boolean).join(' ');
  function lcs(a, b) {
    if (!a.length || !b.length) return 0;
    let prev = new Array(b.length + 1).fill(0);
    for (let i = 1; i <= a.length; i++) {
      const cur = [0];
      for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
      prev = cur;
    }
    return prev[b.length];
  }
  const ratio = (a, b) => (a.length + b.length ? 200 * lcs(a, b) / (a.length + b.length) : 0);

  const INDEX = [];
  Object.entries(B.departments).forEach(([id, d]) => {
    const seen = new Set();
    Object.entries(d.keywords).forEach(([lang, words]) => {
      words.concat([d.names[lang] || '']).forEach((w) => {
        const k = norm(w);
        if (k && !seen.has(k + '|' + lang)) { seen.add(k + '|' + lang); INDEX.push({ kw: k, toks: k.split(' '), id, lang }); }
      });
    });
  });

  function score(kw, kt, toks) {
    const n = kt.length; let best = 0;
    for (let i = 0; i + n <= toks.length; i++) {
      const g = toks.slice(i, i + n), gram = g.join(' ');
      if (gram === kw) return 100;
      const head = g.slice(0, -1).join(' ') === kt.slice(0, -1).join(' ');
      if (head && kt[n - 1].length >= 3 && g[n - 1].startsWith(kt[n - 1])) { best = Math.max(best, 95); continue; }
      if (kw.length < SHORT) continue;
      if (n > 1 && kt.some((t, j) => ratio(t, g[j]) < 70)) continue;
      best = Math.max(best, ratio(kw, gram), ratio(kw, gram.slice(0, kw.length)) * 0.97, ratio(kw.replace(/ /g, ''), gram.replace(/ /g, '')));
    }
    if (n > 1 && kw.length >= 6) { const j = kw.replace(/ /g, ''); toks.forEach((t) => { if (t === j || t.startsWith(j)) best = Math.max(best, 95); }); }
    return best;
  }

  function match(text, lang) {
    const toks = norm(text).split(' ').filter(Boolean);
    if (!toks.length) return { best: null, alternatives: [] };
    const per = new Map();
    INDEX.forEach(({ kw, toks: kt, id, lang: kl }) => {
      let s = score(kw, kt, toks);
      if (s < MIN_SCORE - 10) return;
      if (kl === lang) s += 3;
      const cur = per.get(id);
      if (!cur || s > cur.score || (s === cur.score && kw.length > cur.kw.length)) per.set(id, { id, score: s, kw });
    });
    const ranked = [...per.values()].sort((a, b) => b.score - a.score || b.kw.length - a.kw.length);
    const best = ranked[0] && ranked[0].score >= MIN_SCORE ? ranked[0] : null;
    const alternatives = best && best.score >= 100 ? [] : ranked.filter((m) => m.score >= MIN_SCORE - 6 && (!best || m.id !== best.id)).slice(0, 3).map((m) => m.id);
    return { best, alternatives };
  }

  // ------------------------------------------------------------------ department -> room on the map
  const levelOf = (code) => (code === 'B' ? -1 : code === 'G' ? 0 : parseInt(code, 10));
  function roomsFor(dept) {
    if (dept === 'lift') return NAV.places.filter((p) => p.type === 'lift' && p.id.includes('@'));
    return NAV.places.filter((p) => p.dept && p.dept.indexOf(dept) >= 0);
  }
  function nearestRoom(dept) {
    const cands = roomsFor(dept);
    if (!cands.length) return null;
    const st = NAV.getState();
    const from = st.from || NAV.byId.get((B.defaults || {}).from);
    if (!from || cands.length === 1) return cands[0];
    let best = null;
    cands.forEach((p) => {
      const r = window.NavGraph.route(NAV.graph, from.id, p.id, {});
      if (r && (!best || r.cost < best.cost)) best = { cost: r.cost, p };
    });
    return best ? best.p : cands[0];
  }
  function deptName(dept, lang) { const d = B.departments[dept]; return (d && (d.names[lang] || d.names.en)) || dept; }
  function replyText(dept, room, lang) {
    if (!dept) return (B.messages && B.messages.not_understood && (B.messages.not_understood[lang] || B.messages.not_understood.en)) || 'Sorry, I did not understand.';
    const fl = (B.messages && B.messages.floor && (B.messages.floor[lang] || B.messages.floor.en)) || {};
    const floor = floorPhrase(room, lang);
    const name = (room.names && room.names[lang]) || (dept === '*' ? roomName(room) : deptName(dept, lang));
    const blk = room.block && B.blocks ? B.blocks.find((b) => b.id === room.block) : null;
    if (blk && blk.indoor) return BLOCK_REPLY[lang].replace('{name}', name).replace('{block}', (blk.names && blk.names[lang]) || blk.name).replace('{floor}', floor);
    if (blk || !room.block) return OUT_REPLY[lang].replace('{name}', name);
    return UI[lang].reply.replace('{name}', name).replace('{floor}', floor);
  }

  // ------------------------------------------------------------------ speech out
  const player = new Audio();
  try { if (window.speechSynthesis) speechSynthesis.getVoices(); } catch (e) { /* voices load lazily */ }
  function speak(text, lang, audioPath, onEnd) {
    voiceSeq += 1;
    try { player.pause(); window.speechSynthesis && speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    if (audioPath && API) { player.src = API + audioPath; player.onended = onEnd || null; player.play().catch(() => { if (onEnd) onEnd(); }); return true; }
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined' || !text) return false;
    const language = LANGS.find((l) => l.code === lang);
    if (!language) return false;
    const code = language.speech;
    const u = new SpeechSynthesisUtterance(String(text).replace(/\b(\d)([0-9UM])(\d)(\d)\b/g, '$1 $2 $3 $4')); u.lang = code;
    const voices = speechSynthesis.getVoices();
    const v = voices.find((x) => (x.lang || '').replace('_', '-').toLowerCase() === code.toLowerCase())
      || voices.find((x) => (x.lang || '').replace('_', '-').toLowerCase().startsWith(code.slice(0, 2)));
    // voices are listed once they have loaded: a loaded list with nothing for this language means the device cannot say it
    if (!v && voices.length && lang !== 'en') { speak.missing = true; return false; }
    speak.missing = false;
    if (v) u.voice = v;
    u.rate = 1;
    if (onEnd) { u.onend = onEnd; u.onerror = onEnd; }
    speechSynthesis.speak(u);
    return true;
  }

  // English names for the place a question in another language is about, so the AI can find the college records
  function englishHints(text, language) {
    const words = [];
    try {
      const m = match(text, language);
      [m.best && m.best.id].concat(m.alternatives || []).filter(Boolean).slice(0, 2).forEach((id) => {
        const d = B.departments[id]; if (!d) return;
        words.push(d.names.en); (d.keywords.en || []).slice(0, 3).forEach((w) => words.push(w));
      });
      const room = findRoom(text); if (room) words.push(room.name);
    } catch (e) { /* hints are optional */ }
    return words.filter(Boolean).join(' ');
  }

  // Gemini reads the reply when the device has no voice for the language (common for Kannada and Malayalam).
  // Plays through an <audio> element; any failure just leaves the text on screen.
  let voiceSeq = 0;
  function geminiVoice(text, language, done) {
    const A = window.SJECAssistant;
    if (!A || !A.speech || !A.configured || language === 'en') return false;
    const mine = ++voiceSeq;
    A.speech(text, language).then((url) => {
      if (mine !== voiceSeq) return;
      player.onended = done; player.onerror = done; player.src = url;
      return player.play().catch(() => { if (done) done(); });
    }).catch(() => { if (mine === voiceSeq && done) done(); });
    return true;
  }

  // speak, then call done() once the voice has finished (or straight away when there is no voice to use)
  function speakThen(text, language, audioPath, done) {
    let fin = false, timer = 0;
    const once = () => { if (fin) return; fin = true; clearTimeout(timer); if (done) done(); };
    const ok = speak(text, language, audioPath, done ? once : null);
    if (!ok && speak.missing && geminiVoice(text, language, once)) return true;   // this device has no voice for the language
    if (!ok) { if (done) setTimeout(once, 0); return false; }
    if (done) timer = setTimeout(once, 3000 + String(text).length * 110);   // some browsers never fire onend
    return true;
  }

  // ------------------------------------------------------------------ UI
  let lang = 'en';
  try {
    lang = localStorage.getItem('sjecLang') || 'en';
  } catch (e) { /* ignore */ }
  if (!UI[lang]) { lang = 'en'; try { localStorage.setItem('sjecLang', lang); } catch (e) { /* ignore */ } }
  const $ = (sel) => box.querySelector(sel);
  const chat = [];                 // the conversation shown on screen: { who: 'me' | 'ai' | 'note', text }
  let callOn = false, silent = 0, curRec = null, toastTimer = 0;
  function render() {
    const t = UI[lang], X = XS[lang];
    box.innerHTML =
      '<div class="v-langs">' + LANGS.map((l) => `<button type="button" data-l="${l.code}" class="${l.code === lang ? 'on' : ''}">${l.label}</button>`).join('') + '</div>' +
      `<div class="v-row"><button type="button" class="v-mic" aria-label="${t.ask}"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg><span>${callOn ? X.endCall : t.ask}</span></button>` +
      `<span class="v-hint">${t.hint}</span></div>` +
      `<form class="v-type"><input type="text" placeholder="${t.type}" aria-label="${t.type}"><button type="submit" class="btn small" aria-label="Go">→</button></form>` +
      '<div class="v-chat" aria-live="polite"></div>' +
      `<button type="button" class="v-new" hidden>${X.newChat}</button>` +
      '<div class="v-out" aria-live="polite"></div>';
    box.querySelectorAll('.v-langs button').forEach((b) => b.onclick = () => { lang = b.dataset.l; try { localStorage.setItem('sjecLang', lang); } catch (e) { /* ignore */ } render(); });
    $('.v-mic').onclick = toggle;
    $('.v-mic').classList.toggle('call', callOn);
    $('.v-new').onclick = newChat;
    $('.v-type').onsubmit = (e) => { e.preventDefault(); const inp = $('.v-type input'), v = inp.value; if (v.trim()) { inp.value = ''; handleText(v, null); } };
    paintChat(false);
  }
  function paintChat(pending) {
    const c = $('.v-chat'); if (!c) return;
    c.innerHTML = chat.slice(-8).map((m) => `<div class="v-b ${m.who}">${esc(m.text)}</div>`).join('') + (pending ? '<div class="v-b ai typing" aria-label="…"><i></i><i></i><i></i></div>' : '');
    c.scrollTop = c.scrollHeight;
    const last = c.lastElementChild; if (last && last.scrollIntoView) last.scrollIntoView({ block: 'nearest' });
    const n = $('.v-new'); if (n) n.hidden = !chat.length;
  }
  function newChat() {
    chat.length = 0; paintChat(false); out('');
    try { window.SJECAssistant && window.SJECAssistant.reset(); } catch (e) { /* ignore */ }
  }
  const useAI = () => !API && !!(window.SJECAssistant && window.SJECAssistant.configured);   // the AI alone answers here: no keyword fallback
  const BYE = /^\s*(ok(ay)?[, ]+)?(bye|good ?bye|stop|end (the )?call|hang up|that'?s all|that is all|no thanks?|nothing else)\s*[.!]?\s*$/i;
  function showToast(msg, kind, hideAfter) {
    toast(msg, kind); clearTimeout(toastTimer);
    if (hideAfter) toastTimer = setTimeout(() => toast('', 'done'), hideAfter);
  }
  function continueCall() { if (callOn) setTimeout(() => { if (callOn && !busy) listen(); }, 350); }
  function endCall(note) {
    const was = callOn; callOn = false; silent = 0; voiceSeq += 1;
    try { if (curRec) curRec.abort(); } catch (e) { /* ignore */ }
    try { player.pause(); window.speechSynthesis && speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    busy = false;
    const m = $('.v-mic'); if (m) { m.classList.remove('call', 'rec'); const sp = m.querySelector('span'); if (sp) sp.textContent = UI[lang].ask; }
    if (was) { if (note) { status(XS[lang].callEnded, 'ok'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toast('', 'done'), 6000); } else toast('', 'done'); }
  }
  function toggle() { if (callOn) endCall(); else listen(); }
  // When the assistant does not catch what was said it apologises once and the call ends: no repeated prompts, no follow-up.
  const SORRY = { en: 'Sorry, I didn’t catch you.', hi: 'माफ़ कीजिए, मैं आपकी बात समझ नहीं पाया।', kn: 'ಕ್ಷಮಿಸಿ, ನನಗೆ ಕೇಳಿಸಲಿಲ್ಲ.', ml: 'ക്ഷമിക്കണം, എനിക്ക് മനസ്സിലായില്ല.' };
  function sorryAndStop() {
    const message = SORRY[lang] || SORRY.en;
    endCall();
    chat.push({ who: 'note', text: message }); paintChat(false);
    status(message, 'warn', true);
    speakThen(message, lang, null, null);
  }

  // one turn with the AI assistant: it remembers the conversation and replies briefly
  async function converse(text) {
    const A = window.SJECAssistant, X = XS[lang];
    chat.push({ who: 'me', text }); paintChat(true); out('');
    showToast(UI[lang].thinking, 'thinking');
    try {
      const r = await A.ask(text, { language: lang });
      if (r.unclear) { showToast('', 'done'); sorryAndStop(); return true; }
      const shown = r.spoken || r.text;
      chat.push({ who: 'ai', text: shown }); paintChat(false);
      const id = (r.ids || []).find((i) => NAV.byId.has(i));
      if (id) {
        if (window.SJECSheet) window.SJECSheet.holdTab(3000);   // stay on the chat; the Route tab gets a dot instead
        NAV.setDestination(id);
        chat.push({ who: 'note', text: X.routeReady }); paintChat(false);
      }
      showToast(shown, 'reply', callOn ? 0 : 12000);
      const spoken = speakThen(r.spoken || shown, lang, null, continueCall);
      if (!spoken && speak.missing) { chat.push({ who: 'note', text: ERR[lang].noVoice }); paintChat(false); }
      return true;
    } catch (err) {
      paintChat(false);
      const code = err && err.code;
      if (code === 'aborted') return true;
      if (code === 'too_long') { chat.pop(); paintChat(false); status(X.tooLong, 'warn'); continueCall(); return true; }
      chat.pop(); chat.push({ who: 'note', text: code === 'busy' || code === 'rate_limited' ? X.busy : X.offline }); paintChat(false);
      status(code === 'busy' || code === 'rate_limited' ? X.busy : X.offline, 'warn');
      if (callOn) endCall();
      return true;   // only the AI answers on this screen
    }
  }

  function out(html, cls) { const o = $('.v-out'); o.className = 'v-out ' + (cls || ''); o.innerHTML = html; }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function go(dept, heard, alternatives, serverReply, direct) {
    const t = UI[lang];
    const room = direct || (dept ? nearestRoom(dept) : null);
    if (direct) dept = '*';
    if (room) NAV.setDestination(room.id);
    const text = serverReply && dept ? serverReply.text : replyText(room ? dept : null, room, lang);
    let html = heard ? `<div class="v-heard">${t.said}: “${esc(heard)}”</div>` : '';
    html += `<div class="v-reply">${esc(text)}</div>`;
    if (alternatives && alternatives.length) {
      html += `<div class="v-alts">${t.mean}: ` + alternatives.map((a) => `<button type="button" data-d="${a}">${esc(deptName(a, lang))}</button>`).join('') + '</div>';
    }
    const spoken = speakThen(text, lang, serverReply && serverReply.audio, continueCall);
    if (!spoken && speak.missing) html += `<div class="v-hint">${esc(ERR[lang].noVoice)}</div>`;
    out(html, room ? 'ok' : 'warn');
    box.querySelectorAll('.v-alts button').forEach((b) => b.onclick = () => go(b.dataset.d, '', [], null));
    if (room) NAV.closeDrawer && NAV.closeDrawer();
  }

  async function askServer(form) {
    const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 10000);
    try {
      const r = await fetch(API + '/ask', { method: 'POST', body: form, signal: ctrl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally { clearTimeout(timer); }
  }

  async function handleText(text, fromServer) {
    if (!fromServer && useAI() && String(text).trim() && await converse(String(text).trim())) return;
    if (fromServer) {
      const d = fromServer.destination;
      return go(d ? d.id : null, fromServer.heard, (fromServer.alternatives || []).map((a) => a.id), d ? { text: fromServer.reply_text, audio: fromServer.reply_audio } : null);
    }
    if (API) {
      try {
        const f = new FormData(); f.append('lang', lang); f.append('text', text);
        return handleText(text, await askServer(f));
      } catch (e) { /* server down: match in the browser */ }
    }
    // a room number or a room's own name wins over the general words ("physics lab" -> that lab, not any lab)
    const num = digitsOf(text).toUpperCase().match(/(\d[0-9UM]\d{2})/);
    const m = match(text, lang);
    let direct = findRoom(text);
    if (direct && !num && m.best && m.best.score >= 100 && !((direct._hits || 0) > m.best.kw.split(' ').length)) direct = null;   // "library" -> nearest library; "physics lab" -> that lab
    if (direct) return go(null, text, [], null, direct);
    go(m.best ? m.best.id : null, text, m.alternatives, null);
  }

  // speech in: server (SraVaani) if configured and answering, else the browser's recogniser
  let busy = false;
  const toast = (msg, kind, retry) => { if (window.HospiVoice && window.HospiVoice.onStatus) window.HospiVoice.onStatus(msg, kind, retry); };
  function status(msg, cls, retry) { out(esc(msg), cls); toast(msg, cls, retry); }
  async function listen() {
    if (busy) return;
    const t = UI[lang], e = ERR[lang];
    if (IN_APP) { status(e.inApp, 'warn'); return; }
    try { player.pause(); window.speechSynthesis && speechSynthesis.cancel(); } catch (err) { /* ignore */ }
    if (useAI() && !callOn) { callOn = true; silent = 0; const m0 = $('.v-mic'); if (m0) m0.classList.add('call'); }
    if (API && !serverDown && navigator.mediaDevices && window.MediaRecorder) return recordForServer();
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { status(t.nosupport, 'warn'); return; }
    let rec;
    try { rec = new SR(); } catch (err) { status(t.nosupport, 'warn'); return; }
    rec.lang = LANGS.find((l) => l.code === lang).speech;
    rec.continuous = false; rec.interimResults = false; rec.maxAlternatives = 3;
    curRec = rec;
    busy = true; const mic = $('.v-mic'); if (mic) { mic.classList.add('rec'); const sp = mic.querySelector('span'); if (sp && callOn) sp.textContent = XS[lang].endCall; } status(t.listening, 'listening');
    const quiet = () => {   // nobody spoke: on a call, say sorry once and hang up
      if (callOn) sorryAndStop();
      else status(e.noSpeech, 'warn', true);
    };
    let got = false, started = false, failed = false;
    // some browsers accept start() and then never start; do not leave the person waiting on a silent mic
    const watchdog = setTimeout(() => { if (!started) { failed = true; try { rec.abort(); } catch (err) { /* ignore */ } busy = false; status(e.network, 'warn', true); } }, 5000);
    rec.onstart = () => { started = true; clearTimeout(watchdog); };
    rec.onaudiostart = () => { started = true; clearTimeout(watchdog); };
    rec.onresult = (ev) => {
      got = true;
      const alts = [...ev.results[0]].map((a) => a.transcript);
      // pick the first alternative that matches a department
      const ai = useAI();
      const hit = ai ? alts[0] : (alts.find((a) => match(a, lang).best || findRoom(a)) || alts[0]);
      silent = 0;
      if (callOn && BYE.test(hit)) { endCall(true); return; }
      out(''); handleText(hit, null);
    };
    rec.onerror = (ev) => {
      failed = true; clearTimeout(watchdog);
      const code = ev.error;
      if (code === 'aborted') return;
      if (code === 'not-allowed' || code === 'service-not-allowed') { endCall(); status(t.denied, 'warn'); }
      else if (code === 'no-speech') quiet();
      else if (code === 'network') { endCall(); status(e.network, 'warn', true); }
      else if (code === 'language-not-supported') status(e.langNo, 'warn');
      else if (code === 'audio-capture') { endCall(); status(e.noMic, 'warn'); }
      else status(t.nosupport, 'warn');
    };
    rec.onend = () => {
      clearTimeout(watchdog); busy = false;
      const m = $('.v-mic'); if (m) m.classList.remove('rec');
      if (!got && !failed) quiet();   // ended without a word and without an error
    };
    try { rec.start(); } catch (err) { clearTimeout(watchdog); busy = false; status(t.nosupport, 'warn'); }
  }

  async function recordForServer() {
    const t = UI[lang];
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }); }
    catch (e) { status(t.denied, 'warn'); return; }
    const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported(m));
    const rec = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream);
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = async () => {
      stream.getTracks().forEach((tr) => tr.stop());
      busy = false; $('.v-mic').classList.remove('rec'); out(esc(t.thinking));
      const mime = rec.mimeType || 'audio/webm';
      const f = new FormData(); f.append('lang', lang);
      f.append('audio', new Blob(chunks, { type: mime }), 'q.' + (mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm'));
      try { handleText('', await askServer(f)); }
      catch (e) { serverDown = true; status(ERR[lang].network, 'warn', true); }
    };
    busy = true; $('.v-mic').classList.add('rec'); out(esc(t.listening) + ' <button type="button" class="btn small v-stop">■</button>');
    $('.v-stop').onclick = () => rec.state === 'recording' && rec.stop();
    rec.start();
    setTimeout(() => rec.state === 'recording' && rec.stop(), 6000);
  }

  // ------------------------------------------------------------------ read the directions out while walking
  let talk = false;
  // spoken directions are OFF until the person switches "Voice guidance" on (next to Start Navigation, or the 🔊 button while walking); remembered
  try { talk = localStorage.getItem('sjecTalk') === '1'; } catch (e) { talk = false; }
  const wk = document.getElementById('wkText'), walkTop = document.querySelector('#walk .walk-btns');
  if (wk && walkTop) {
    const tb = document.createElement('button'); tb.type = 'button'; tb.className = 'btn'; tb.id = 'wkTalk';
    const paint = () => { tb.textContent = talk ? '🔊' : '🔈'; tb.title = talk ? 'Voice directions on' : 'Voice directions off'; tb.setAttribute('aria-pressed', talk ? 'true' : 'false'); };
    paint(); walkTop.prepend(tb);
    let last = '';
    // the choice is offered before navigation starts: a labelled switch beside the Start Navigation button
    const startBtn = document.getElementById('walkBtn');
    let guide = null;
    if (startBtn) {
      const label = document.createElement('label'); label.className = 'voice-guide';
      guide = document.createElement('input'); guide.type = 'checkbox'; guide.id = 'voiceGuide'; guide.checked = talk;
      const text = document.createElement('span'); text.textContent = 'Voice guidance (speak the turns)';
      label.append(guide, text);
      startBtn.before(label);
      const follow = () => { label.hidden = startBtn.hidden; };
      follow(); new MutationObserver(follow).observe(startBtn, { attributes: true, attributeFilter: ['hidden'] });
    }
    const setTalk = (on) => {
      talk = on; try { localStorage.setItem('sjecTalk', talk ? '1' : '0'); } catch (e) { /* ignore */ }
      paint(); if (guide) guide.checked = talk; last = '';
      if (talk) say(); else { try { speechSynthesis.cancel(); player.pause(); } catch (e) { /* ignore */ } }
    };
    if (guide) guide.addEventListener('change', () => setTalk(guide.checked));
    tb.onclick = () => setTalk(!talk);
    const say = () => { const s = (wk.textContent || '').trim(); if (!talk || !s || s === last) return; last = s; speak(s, 'en'); };
    new MutationObserver(say).observe(wk, { childList: true, characterData: true, subtree: true });
  }

  render();
  window.HospiVoice = { englishHints, listen, toggle, endCall, inCall: () => callOn, endLabel: () => XS[lang].endCall, newChat, langs: LANGS, getLang: () => lang, onStatus: null, match, nearestRoom, replyText, setLang: (l) => { lang = l; try { localStorage.setItem('sjecLang', l); } catch (e) { /* ignore */ } render(); }, ask: (text) => handleText(text, null), api: () => API };
})();
