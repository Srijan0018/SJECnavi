/*
 * Voice layer for the AI Companion: speech in and out, English / Hindi / Kannada only.
 * Uses the browser's own speech recognition and speech synthesis (no extra service or key).
 * This is separate from the campus-map voice search in js/voice.js.
 *
 * Honest limits: speech recognition needs Chrome, Edge or Safari (and sends audio to the browser vendor's
 * service); a spoken reply needs a voice for the language to be installed on the device, which for Kannada
 * is common on Android and often missing on desktops. The UI says so when that is the case.
 */
import { LANGUAGES } from '../../supabase/functions/_shared/companion-rules.js';

const ERRORS = {
  'not-allowed': 'micDenied', 'service-not-allowed': 'micDenied', 'audio-capture': 'micDenied',
  'no-speech': 'noSpeech', 'network': 'network', 'language-not-supported': 'noMicSupport',
};

export function createVoice({ getLanguage, onListening = () => {}, onSpeaking = () => {}, onInterim = () => {}, onFinal = () => {}, onError = () => {} }) {
  const win = typeof window !== 'undefined' ? window : {};
  const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition || null;
  const synth = win.speechSynthesis || null;

  let recognition = null;
  let heard = '';
  let queue = [];
  let speaking = false;
  let generation = 0;
  let voices = [];

  const loadVoices = () => { voices = synth ? synth.getVoices() : []; };
  if (synth) { loadVoices(); if (synth.addEventListener) synth.addEventListener('voiceschanged', loadVoices); }

  const pickVoice = (language) => {
    const code = LANGUAGES[language].speech.toLowerCase();
    const prefix = language;
    const norm = (v) => String(v.lang || '').toLowerCase().replace('_', '-');
    return voices.find((v) => norm(v) === code)
      || voices.find((v) => norm(v).startsWith(`${prefix}-`) || norm(v) === prefix)
      || null;
  };

  const next = () => {
    if (!synth || speaking || !queue.length) return;
    const item = queue.shift();
    const utterance = new win.SpeechSynthesisUtterance(item.text);
    utterance.lang = LANGUAGES[item.language].speech;
    const voice = pickVoice(item.language);
    if (voice) utterance.voice = voice;
    utterance.rate = 1;
    const mine = generation;
    const done = () => {
      if (mine !== generation) return;
      speaking = false;
      if (queue.length) next(); else onSpeaking(false);
    };
    utterance.onend = done;
    utterance.onerror = done;
    speaking = true;
    onSpeaking(true);
    synth.speak(utterance);
  };

  return {
    inputSupported: Boolean(Recognition),
    outputSupported: Boolean(synth && win.SpeechSynthesisUtterance),

    /** true / false once the device's voices are known, null while they are still loading. */
    canSpeak(language) {
      if (!synth || !win.SpeechSynthesisUtterance) return false;
      if (!voices.length) loadVoices();
      if (!voices.length) return null;
      return Boolean(pickVoice(language));
    },

    startListening() {
      if (!Recognition) { onError('noMicSupport'); return false; }
      this.stopListening();
      recognition = new Recognition();
      recognition.lang = LANGUAGES[getLanguage()].speech;
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;
      heard = '';
      let failed = false;
      recognition.onstart = () => onListening(true);
      recognition.onresult = (event) => {
        let text = '';
        for (let i = 0; i < event.results.length; i += 1) text += event.results[i][0].transcript;
        heard = text.trim();
        onInterim(heard);
      };
      recognition.onerror = (event) => {
        failed = true;
        if (event.error !== 'aborted') onError(ERRORS[event.error] || 'network');
      };
      recognition.onend = () => {
        onListening(false);
        recognition = null;
        if (!failed && heard) onFinal(heard);
        else if (!failed) onError('noSpeech');
        heard = '';
      };
      try { recognition.start(); } catch { onListening(false); onError('micDenied'); return false; }
      return true;
    },

    stopListening() {
      if (recognition) { try { recognition.stop(); } catch { /* already stopped */ } }
    },

    cancelListening() {
      if (recognition) { const r = recognition; recognition = null; heard = ''; r.onend = null; try { r.abort(); } catch { /* ignore */ } onListening(false); }
    },

    speak(text, language) {
      const clean = String(text || '').trim();
      if (!clean || !synth || !win.SpeechSynthesisUtterance) return;
      queue.push({ text: clean, language: language || getLanguage() });
      next();
    },

    cancelSpeech() {
      generation += 1;
      queue = [];
      if (synth && (speaking || synth.speaking)) synth.cancel();
      if (speaking) { speaking = false; onSpeaking(false); }
    },

    get isSpeaking() { return speaking; },
  };
}
