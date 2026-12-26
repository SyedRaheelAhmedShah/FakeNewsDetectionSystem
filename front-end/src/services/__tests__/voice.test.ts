/**
 * Voice fallback tests: native voice modules are not linked in this
 * build, so voice must report honestly, show a simple message and
 * never crash. Typing keeps working.
 */
import {
  VoiceUnavailableError,
  getVoiceAvailability,
  speak,
  startListening,
  stopSpeaking,
} from '../voice';

describe('voice missing-module fallback', () => {
  it('reports not-installed with a simple note', async () => {
    const availability = await getVoiceAvailability();
    expect(availability.speechToText).toBe('not-installed');
    expect(availability.textToSpeech).toBe('not-installed');
    expect(availability.note).toContain('Voice is not available yet');
    expect(availability.note).not.toMatch(/native module|@react-native-voice|react-native-tts/i);
  });

  it('startListening rejects with a simple message, no crash', async () => {
    await expect(startListening('en')).rejects.toBeInstanceOf(VoiceUnavailableError);
    await expect(startListening('en')).rejects.toThrow(
      'Voice input is not available yet. Please type your message.',
    );
  });

  it('speak rejects with a simple message, stopSpeaking is safe', async () => {
    await expect(speak('Hello', 'en')).rejects.toThrow('Read-aloud is not available yet.');
    await expect(stopSpeaking()).resolves.toBeUndefined();
  });
});
