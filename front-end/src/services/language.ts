/**
 * Lightweight on-device language helpers for Discuss.
 *
 * Detection here is only a UX hint (which language to ask the backend to
 * reply in, and whether to render RTL). The backend re-detects server-side
 * for chat/translation; a wrong hint never changes a verdict or evidence.
 */
import { DISCUSS_LANGUAGES } from '../types/discuss';
import type { DiscussLanguage } from '../types/discuss';

export function languageOption(code: DiscussLanguage) {
  return DISCUSS_LANGUAGES.find(l => l.code === code) ?? DISCUSS_LANGUAGES[0];
}

export function languageLabel(code: DiscussLanguage): string {
  return languageOption(code).label;
}

/** True for scripts rendered right-to-left (Urdu, Arabic, Hebrew, Persian). */
export function isRtlText(text: string): boolean {
  return /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text ?? '');
}

export function isRtlLanguage(code: DiscussLanguage): boolean {
  return languageOption(code).rtl;
}

const ROMAN_URDU_WORDS = new Set([
  'hai', 'hain', 'kya', 'kyun', 'kyu', 'nahi', 'nhi', 'yeh', 'ye', 'woh', 'wo',
  'mera', 'meri', 'aap', 'tum', 'bhai', 'sach', 'jhoot', 'khabar', 'batao',
  'bataein', 'samjhao', 'matlab', 'kaise', 'kahan', 'kab', 'aur', 'lekin',
  'magar', 'bohat', 'bahut', 'theek', 'acha', 'accha', 'zaroor', 'shukriya',
  'mujhe', 'mujhy', 'humein', 'logon', 'logo', 'area', 'mein', 'par', 'se',
  'ka', 'ki', 'ke', 'ko', 'bhi', 'tha', 'thi', 'gaya', 'raha', 'rahi',
]);

const SPANISH_WORDS = new Set([
  'qué', 'que', 'por', 'para', 'esta', 'este', 'noticia', 'verdad', 'falso',
  'gracias', 'hola', 'cómo', 'como', 'cuándo', 'cuando', 'dónde', 'donde',
  'fuente', 'fuentes', 'evidencia', 'explica', 'explicame', 'explícame',
  'porque', 'también', 'tambien', 'muy', 'más', 'mas', 'los', 'las', 'una',
  'del', 'con', 'sin', 'sobre', 'según', 'segun',
]);

function wordScore(words: string[], set: Set<string>): number {
  return words.reduce((n, w) => n + (set.has(w) ? 1 : 0), 0);
}

/**
 * Best-effort language detection for chat input.
 * Script checks first (unambiguous), then stopword scoring for
 * Roman Urdu vs Spanish vs English. Short/ambiguous text returns 'en'
 * only as a display hint — the user can always override in the selector.
 */
export function detectLanguage(text: string): Exclude<DiscussLanguage, 'auto'> {
  const clean = (text ?? '').trim();
  if (!clean) return 'en';
  // Urdu-specific letters (ٹ ڈ ڑ ے ھ) vs generic Arabic script.
  if (/[\u0679\u0688\u0691\u06D2\u06BE\u06C1]/.test(clean)) return 'ur';
  if (/[\u0600-\u06FF]/.test(clean)) return 'ar';
  if (/[\u0900-\u097F]/.test(clean)) return 'hi';
  if (/[ñ¡¿]/.test(clean)) return 'es';

  const words = clean
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const romanUrdu = wordScore(words, ROMAN_URDU_WORDS);
  const spanish = wordScore(words, SPANISH_WORDS);
  // Require at least two marker words (or one in a very short message) so a
  // single borrowed word does not flip the reply language.
  const threshold = words.length <= 4 ? 1 : 2;
  if (romanUrdu >= threshold && romanUrdu > spanish) return 'ur-Latn';
  if (spanish >= threshold && spanish > romanUrdu) return 'es';
  return 'en';
}

/** Resolve the language to request: explicit choice wins, else detect. */
export function resolveLanguage(
  selected: DiscussLanguage,
  text: string,
): Exclude<DiscussLanguage, 'auto'> {
  return selected === 'auto' ? detectLanguage(text) : selected;
}
