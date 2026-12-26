/**
 * Voice interface (speech-to-text + text-to-speech).
 *
 * The native voice modules (@react-native-voice/voice for listening,
 * react-native-tts for read-aloud) are NOT bundled in this build:
 * their current releases use very old Android build files that can
 * break this React Native version's build, so they were not added.
 * This file checks for the native modules at runtime. If a future
 * build links them, voice works through them. If they are missing,
 * the app shows a simple message and typing keeps working. No crash.
 */
import { NativeEventEmitter, NativeModules } from 'react-native';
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
        ? 'Voice input is not available yet. Please type your message.'
        : 'Read-aloud is not available yet.',
    );
    this.name = 'VoiceUnavailableError';
    this.capability = capability;
  }
}

export const isVoiceUnavailableError = (e: unknown): e is VoiceUnavailableError =>
  e instanceof VoiceUnavailableError
  || (e instanceof Error && e.name === 'VoiceUnavailableError');

const NOT_INSTALLED_NOTE =
  'Voice is not available yet in this app build. Please type your message.';

/** Native modules, only present if a future build links them. */
function speechModule(): any {
  return (NativeModules as any)?.RCTVoice ?? null;
}
function ttsModule(): any {
  return (NativeModules as any)?.TextToSpeech ?? null;
}

/**
 * Probe voice capability honestly. Reports 'available' only when the
 * native module is really linked in this build.
 */
export async function getVoiceAvailability(): Promise<VoiceAvailabilityReport> {
  const stt = speechModule() ? 'available' : 'not-installed';
  const tts = ttsModule() ? 'available' : 'not-installed';
  return {
    speechToText: stt,
    textToSpeech: tts,
    note: stt === 'available' && tts === 'available' ? '' : NOT_INSTALLED_NOTE,
  };
}

/**
 * Listen once and resolve with the recognised text.
 * Throws VoiceUnavailableError when the native module is not linked,
 * so the UI can show a simple message and typing still works.
 */
export async function startListening(
  language: VoiceLanguage | DiscussLanguage = 'en',
): Promise<string> {
  const voice = speechModule();
  if (!voice?.startSpeech) throw new VoiceUnavailableError('speech-to-text');
  const locale = voiceLocaleFor(language);
  return new Promise<string>((resolve, reject) => {
    const emitter = new NativeEventEmitter(voice);
    const subs: { remove: () => void }[] = [];
    const done = (fn: () => void) => {
      subs.forEach(sub => sub.remove());
      clearTimeout(timer);
      fn();
    };
    const timer = setTimeout(
      () => done(() => reject(new VoiceUnavailableError('speech-to-text'))),
      30000,
    );
    subs.push(
      emitter.addListener('onSpeechResults', (event: any) => {
        const text = event?.value?.[0] ?? '';
        done(() => resolve(String(text)));
      }),
      emitter.addListener('onSpeechError', () =>
        done(() => reject(new VoiceUnavailableError('speech-to-text'))),
      ),
    );
    voice.startSpeech(locale, { REQUEST_PERMISSIONS_AUTO: true }, (error: unknown) => {
      if (error) done(() => reject(new VoiceUnavailableError('speech-to-text')));
    });
  });
}

/**
 * Speak text aloud in the given language.
 * Throws VoiceUnavailableError when the native module is not linked.
 */
export async function speak(
  text: string,
  language: VoiceLanguage | DiscussLanguage = 'en',
): Promise<void> {
  const tts = ttsModule();
  if (!text.trim() || !tts?.speak) throw new VoiceUnavailableError('text-to-speech');
  try {
    await tts.setDefaultLanguage?.(voiceLocaleFor(language));
  } catch {
    // Language not on this device; speak with the default voice.
  }
  await tts.speak(text, {});
}

/** Stop any in-progress speech. Safe no-op when TTS is not linked. */
export async function stopSpeaking(): Promise<void> {
  try {
    await ttsModule()?.stop?.();
  } catch {
    // Nothing to stop.
  }
}
