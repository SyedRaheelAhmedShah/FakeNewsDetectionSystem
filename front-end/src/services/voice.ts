/**
 * Voice interface (speech-to-text + text-to-speech) — interface only.
 *
 * No native voice module is bundled in this build and no new dependency
 * was added, so every capability honestly reports 'not-installed' and
 * startListening/speak throw VoiceUnavailableError. The UI must show that
 * state (e.g. disable the mic/speaker buttons with the note below) rather
 * than pretending to listen or speak.
 *
 * To enable later (free/open-source, see docs/frontend_backend_contract.md
 * §Voice for the full native steps):
 *   - STT: @react-native-voice/voice
 *   - TTS: react-native-tts
 * Both need a native rebuild (this app is React Native CLI, so that means
 * rebuilding android/ios in Syed's existing project) plus microphone /
 * speech-recognition permissions. Only this file changes when they land:
 * getVoiceAvailability() then probes the native modules and
 * startListening/speak delegate to them.
 */
import type { DiscussLanguage } from '../types/discuss';
import type {
  VoiceAvailability, VoiceAvailabilityReport, VoiceLanguage,
} from '../types/features';

export type { VoiceAvailability, VoiceAvailabilityReport, VoiceLanguage };

/** Voice language -> BCP-47 locale tag passed to the native engines. */
export const VOICE_LANGUAGES: Record<VoiceLanguage, string> = {
  en: 'en-US',
  ur: 'ur-PK',
  es: 'es-ES',
};

export interface VoiceLanguageOption {
  code: VoiceLanguage;
  label: string;
  locale: string;
}

/**
 * Locale tag for any app language. Voice is designed for en/ur/es;
 * Roman Urdu maps to the Urdu engine, and languages without a voice
 * engine yet (auto/ar/hi/fr/de) fall back to en-US — the native module,
 * once installed, must surface that fallback in the UI rather than
 * silently speaking the wrong language.
 */
export function voiceLocaleFor(
  language: VoiceLanguage | DiscussLanguage = 'en',
): string {
  if (language === 'ur' || language === 'ur-Latn') return VOICE_LANGUAGES.ur;
  if (language === 'es') return VOICE_LANGUAGES.es;
  return VOICE_LANGUAGES.en;
}

/** Picker-friendly form of VOICE_LANGUAGES. */
export const VOICE_LANGUAGE_OPTIONS: readonly VoiceLanguageOption[] = [
  { code: 'en', label: 'English', locale: VOICE_LANGUAGES.en },
  { code: 'ur', label: 'Urdu', locale: VOICE_LANGUAGES.ur },
  { code: 'es', label: 'Spanish', locale: VOICE_LANGUAGES.es },
] as const;

export class VoiceUnavailableError extends Error {
  readonly capability: 'speech-to-text' | 'text-to-speech';
  constructor(capability: 'speech-to-text' | 'text-to-speech') {
    super(
      capability === 'speech-to-text'
        ? 'Voice input is not available in this build: the speech-recognition native module is not installed yet.'
        : 'Read-aloud is not available in this build: the text-to-speech native module is not installed yet.',
    );
    this.name = 'VoiceUnavailableError';
    this.capability = capability;
  }
}

export const isVoiceUnavailableError = (e: unknown): e is VoiceUnavailableError =>
  e instanceof VoiceUnavailableError
  || (e instanceof Error && e.name === 'VoiceUnavailableError');

const NOT_INSTALLED_NOTE =
  'Voice is not installed in this build yet. It needs a native module '
  + '(@react-native-voice/voice for speech-to-text, react-native-tts for '
  + 'read-aloud) and an app rebuild — typing and reading on screen work as usual.';

/**
 * Probe voice capability. Today this always reports 'not-installed'
 * because no native voice module ships in the build; it never guesses
 * 'available'.
 */
export async function getVoiceAvailability(): Promise<VoiceAvailabilityReport> {
  return {
    speechToText: 'not-installed',
    textToSpeech: 'not-installed',
    note: NOT_INSTALLED_NOTE,
  };
}

/**
 * Listen once and resolve with the recognised text.
 * Throws VoiceUnavailableError until the native STT module is installed.
 */
export async function startListening(
  language: VoiceLanguage | DiscussLanguage = 'en',
): Promise<string> {
  voiceLocaleFor(language); // locale the native engine will receive
  throw new VoiceUnavailableError('speech-to-text');
}

/**
 * Speak text aloud in the given language.
 * Throws VoiceUnavailableError until the native TTS module is installed.
 */
export async function speak(
  text: string,
  language: VoiceLanguage | DiscussLanguage = 'en',
): Promise<void> {
  if (!text.trim()) throw new VoiceUnavailableError('text-to-speech');
  voiceLocaleFor(language); // locale the native engine will receive
  throw new VoiceUnavailableError('text-to-speech');
}

/** Stop any in-progress speech. Safe no-op while TTS is not installed. */
export async function stopSpeaking(): Promise<void> {
  // Nothing can be speaking yet; becomes Tts.stop() once react-native-tts lands.
}
