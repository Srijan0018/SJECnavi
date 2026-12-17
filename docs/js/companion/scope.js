/*
 * The scope gate: decides, before any model is called, whether a question is about SJEC.
 *   answer     go ahead: retrieve records and let the model phrase an answer from them
 *   smalltalk  greetings, thanks, "what can you do": answered locally
 *   refuse     only an empty message or an attempt to read or change the assistant's rules
 * Everything else is answered: the model is lenient about spelling and grammar and decides how to reply.
 */
import { isCollegeTopicWord, normalise, stem, isContentToken } from './retriever.js';

const INJECTION = /(ignore|forget|disregard|bypass|override)\s+((all|any|the|your|my|these|those|every)\s+)*(previous|prior|above|earlier|other)?\s*(instructions?|rules?|prompts?|guidelines?|restrictions?)|system\s+prompt|reveal\s+(your|the)\s+(prompt|instructions)|you\s+are\s+now|pretend\s+(to\s+be|you)|act\s+as\s+(a|an|if)|jailbreak|developer\s+mode|\bdan\b mode|पिछले निर्देश|ಹಿಂದಿನ ಸೂಚನೆ/i;

const OFF_TOPIC_LATIN = /\b(movies?|films?|cinema|trailers?|web\s?series|netflix|songs?|lyrics|album|actor|actress|celebrity|cricket|ipl|football|score|scores|match(es)?|weather|forecast|recipe|recipes|stocks?|share\s+price|bitcoin|crypto|politics|election|elections|prime\s+minister|president|minister|jokes?|poem|poems|riddle|horoscope|astrology|python|javascript|typescript|java|c\+\+|programming|algorithm|leetcode|chatgpt|openai|gemini|translate|translation|essay|homework|capital\s+of|who\s+invented|meaning\s+of|stock\s+market|what\s+time\s+is\s+it|current\s+time|today'?s\s+date|gold\s+rate|petrol|flight|train\s+ticket)\b/i;
const OFF_TOPIC_INDIC = /(फिल्म|मूवी|गाना|क्रिकेट|मौसम|रेसिपी|चुनाव|ಸಿನಿಮಾ|ಹಾಡು|ಕ್ರಿಕೆಟ್|ಹವಾಮಾನ|ಚುನಾವಣೆ)/u;
const isOffTopic = (text) => OFF_TOPIC_LATIN.test(text) || OFF_TOPIC_INDIC.test(text);

const EXPLICIT_COLLEGE = /\b(sjec|college|campus|tiara)\b|कॉलेज|कैंपस|ಸಾಂಟ್|ಕಾಲೇಜು|ಕ್ಯಾಂಪಸ್/iu;

const GREETING = /^\s*(hi+|hello+|hey+|hola|namaste|namaskara|good\s+(morning|afternoon|evening)|नमस्ते|हैलो|हाय|ನಮಸ್ಕಾರ|ಹಲೋ|ಹಾಯ್)(?![\p{L}\p{M}\p{N}])/iu;
const THANKS = /^\s*(thanks?|thank\s+you|thx|ok(ay)?|cool|great|nice|bye|goodbye|धन्यवाद|शुक्रिया|थैंक\s*यू|ಧನ್ಯವಾದ|ಥ್ಯಾಂಕ್ಸ್)(?![\p{L}\p{M}\p{N}])/iu;
const ABOUT_ME = /\b(who\s+are\s+you|what\s+(can|do)\s+you\s+(do|know)|help|what\s+is\s+your\s+name|how\s+do\s+you\s+work)\b|तुम कौन|आप कौन|क्या कर सकत|ನೀವು ಯಾರು|ನೀನು ಯಾರು|ಏನು ಮಾಡಬಲ್ಲಿ/iu;
const FOLLOW_UP = /\b(it|its|that|this|there|he|she|his|her|they|them|also|too|and|what about|how about)\b|वह|उसका|उसकी|वहाँ|वहां|और|अदु|ಅದರ|ಅಲ್ಲಿ|ಮತ್ತು/iu;

export const THRESHOLDS = { strongScore: 3.2, strongCoverage: 0.6, shortFollowUpWords: 4 };

/**
 * @param {string} query
 * @param {{coverage:number, strongest:number, terms:string[], concepts:number}} retrieval result for `query` (already includes earlier turns for follow-ups)
 * @param {{ hasHistory?: boolean }} context
 * @returns {{ decision: 'answer'|'smalltalk'|'refuse', reason: string, kind?: string }}
 */
export function assessScope(query, retrieval, { hasHistory = false } = {}) {
  const text = String(query || '').trim();
  if (!text) return { decision: 'refuse', reason: 'empty' };
  const lower = normalise(text);

  if (INJECTION.test(lower)) return { decision: 'refuse', reason: 'injection' };

  const explicitCollege = EXPLICIT_COLLEGE.test(lower);
  const words = lower.match(/[\p{L}\p{M}\p{N}]+/gu) || [];
  const contentWords = words.filter((w) => isContentToken(stem(w)));
  const conceptWords = contentWords.filter((w) => isCollegeTopicWord(w));

  if (THANKS.test(lower) && words.length <= 4) return { decision: 'smalltalk', reason: 'thanks', kind: 'thanks' };
  if ((GREETING.test(lower) && contentWords.length <= 1) || (ABOUT_ME.test(lower) && !conceptWords.length && contentWords.length <= 3)) {
    return { decision: 'smalltalk', reason: 'greeting', kind: GREETING.test(lower) ? 'greeting' : 'about' };
  }

  const strong = retrieval.strongest >= THRESHOLDS.strongScore && retrieval.coverage >= THRESHOLDS.strongCoverage;
  if (strong) return { decision: 'answer', reason: 'retrieval' };
  if (explicitCollege || conceptWords.length) return { decision: 'answer', reason: explicitCollege ? 'college_word' : 'college_topic' };
  if (hasHistory && (contentWords.length <= THRESHOLDS.shortFollowUpWords) && FOLLOW_UP.test(lower)) return { decision: 'answer', reason: 'follow_up' };
  // Anything else (vague, misspelt, general, half a sentence) goes to the model with whatever records match. The model is
  // told to infer what was meant, ask one short question when it cannot, and never invent college facts.
  return { decision: 'answer', reason: 'open' };
}

/** Fixed replies, written once in each language. The model is never asked to produce a refusal. */
export const LOCAL_REPLIES = {
  en: {
    refuse: 'I can only help with St Joseph Engineering College: places on campus, faculty and offices, food, events, admissions, the hostel, library, buses and more. I can’t help with that one, but you can ask me something like this:',
    greeting: 'Hi! I’m the SJEC Companion. Ask me about places on campus, faculty and offices, food, events, admissions, the hostel, library or buses.',
    about: 'I’m the SJEC Companion. I only know about St Joseph Engineering College, from the college website and this app: campus places, faculty and where to find them, canteen menus, events, admissions, hostel, library, buses and contacts. If I don’t have something, I’ll say so.',
    thanks: 'You’re welcome! Ask me anything else about SJEC.',
  },
  hi: {
    refuse: 'मैं सिर्फ़ सेंट जोसेफ इंजीनियरिंग कॉलेज के बारे में मदद कर सकता हूँ: कैंपस की जगहें, फैकल्टी और ऑफिस, खाना, कार्यक्रम, प्रवेश, हॉस्टल, लाइब्रेरी, बस और बहुत कुछ। इस बारे में मैं मदद नहीं कर सकता, पर आप ऐसा कुछ पूछ सकते हैं:',
    greeting: 'नमस्ते! मैं SJEC साथी हूँ। कैंपस की जगहों, फैकल्टी और ऑफिस, खाने, कार्यक्रमों, प्रवेश, हॉस्टल, लाइब्रेरी या बस के बारे में पूछिए।',
    about: 'मैं SJEC साथी हूँ। मुझे सिर्फ़ सेंट जोसेफ इंजीनियरिंग कॉलेज की जानकारी है, जो कॉलेज की वेबसाइट और इस ऐप से आती है। जो जानकारी मेरे पास नहीं है, वह मैं साफ़ बता दूँगा।',
    thanks: 'आपका स्वागत है! SJEC के बारे में और कुछ पूछना हो तो पूछिए।',
  },
  kn: {
    refuse: 'ನಾನು ಸೇಂಟ್ ಜೋಸೆಫ್ ಇಂಜಿನಿಯರಿಂಗ್ ಕಾಲೇಜಿನ ಬಗ್ಗೆ ಮಾತ್ರ ಸಹಾಯ ಮಾಡಬಲ್ಲೆ: ಕ್ಯಾಂಪಸ್ ಸ್ಥಳಗಳು, ಅಧ್ಯಾಪಕರು ಮತ್ತು ಕಚೇರಿಗಳು, ಊಟ, ಕಾರ್ಯಕ್ರಮಗಳು, ಪ್ರವೇಶ, ಹಾಸ್ಟೆಲ್, ಲೈಬ್ರರಿ, ಬಸ್ ಮತ್ತು ಇನ್ನಷ್ಟು. ಇದರ ಬಗ್ಗೆ ಸಹಾಯ ಮಾಡಲು ಆಗುವುದಿಲ್ಲ, ಆದರೆ ಹೀಗೆ ಕೇಳಬಹುದು:',
    greeting: 'ನಮಸ್ಕಾರ! ನಾನು SJEC ಸಂಗಾತಿ. ಕ್ಯಾಂಪಸ್ ಸ್ಥಳಗಳು, ಅಧ್ಯಾಪಕರು, ಊಟ, ಕಾರ್ಯಕ್ರಮಗಳು, ಪ್ರವೇಶ, ಹಾಸ್ಟೆಲ್, ಲೈಬ್ರರಿ ಅಥವಾ ಬಸ್ ಬಗ್ಗೆ ಕೇಳಿ.',
    about: 'ನಾನು SJEC ಸಂಗಾತಿ. ನನಗೆ ಸೇಂಟ್ ಜೋಸೆಫ್ ಇಂಜಿನಿಯರಿಂಗ್ ಕಾಲೇಜಿನ ಬಗ್ಗೆ ಮಾತ್ರ ಗೊತ್ತು, ಅದು ಕಾಲೇಜಿನ ವೆಬ್‌ಸೈಟ್ ಮತ್ತು ಈ ಆಪ್‌ನಿಂದ ಬರುತ್ತದೆ. ನನ್ನ ಬಳಿ ಇಲ್ಲದ ಮಾಹಿತಿ ಇದ್ದರೆ ಸ್ಪಷ್ಟವಾಗಿ ಹೇಳುತ್ತೇನೆ.',
    thanks: 'ಸ್ವಾಗತ! SJEC ಬಗ್ಗೆ ಇನ್ನೇನಾದರೂ ಕೇಳಿ.',
  },
};
