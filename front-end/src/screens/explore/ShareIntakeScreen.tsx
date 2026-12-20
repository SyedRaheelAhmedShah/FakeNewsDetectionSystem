/**
 * Verify shared content — paste a forwarded message or link and check it.
 *
 * Works today by paste (long-press the box) or by deep link
 * (vericheck://share?sharedText=…). Direct entry from other apps' share
 * sheets needs native setup (Android share intent / iOS share extension +
 * rebuild) and the screen says so plainly instead of pretending.
 * Voice input uses services/voice: until the native speech module is
 * installed it reports unavailable honestly and typing remains the path.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  ClipboardPaste, Link2, Mic, ScanSearch, Share2, Trash2, Volume2,
} from 'lucide-react-native';
import {
  Banner, Body, Btn, Card, Chip, Eyebrow, H2, IconButton, Row, Screen,
} from '../../components/common/ui';
import { space, tokens, typeScale, useTheme } from '../../theme';
import { useAppSelector } from '../../store/hooks';
import {
  VoiceUnavailableError, getVoiceAvailability, speak, startListening,
} from '../../services/voice';
import type { VoiceAvailabilityReport, VoiceLanguage } from '../../types/features';

const URL_RE = /https?:\/\/[^\s]+/i;
const SINGLE_URL_RE = /^https?:\/\/[^\s]+$/i;
const MAX_CHARS = 5000;

function voiceLanguageFor(chatLanguage: string): VoiceLanguage {
  if (chatLanguage === 'ur' || chatLanguage === 'ur-Latn') return 'ur';
  if (chatLanguage === 'es') return 'es';
  return 'en';
}

export default function ShareIntakeScreen({
  sharedText,
}: {
  sharedText?: string;
}) {
  const { c } = useTheme();
  const nav = useNavigation<any>();
  const chatLanguage = useAppSelector(s => s.settings.chatLanguage);

  const [text, setText] = useState(sharedText ?? '');
  const [voice, setVoice] = useState<VoiceAvailabilityReport | null>(null);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // A new share/deep link while the screen is open replaces the box.
  useEffect(() => {
    if (sharedText) setText(sharedText);
  }, [sharedText]);

  useEffect(() => {
    let cancelled = false;
    getVoiceAvailability()
      .then(report => {
        if (!cancelled) setVoice(report);
      })
      .catch(() => {
        if (!cancelled) {
          setVoice({
            speechToText: 'not-installed',
            textToSpeech: 'not-installed',
            note: 'Voice availability could not be checked on this build. Typing and pasting work as usual.',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const trimmed = text.trim();
  const isSingleUrl = SINGLE_URL_RE.test(trimmed);
  const embeddedUrl = useMemo(() => {
    if (isSingleUrl) return null;
    const match = trimmed.match(URL_RE);
    return match ? match[0] : null;
  }, [trimmed, isSingleUrl]);

  const verify = useCallback(
    (claim: string) => {
      const clean = claim.trim();
      if (!clean) {
        setNotice('Paste or type the shared message or link first.');
        return;
      }
      nav.navigate('Scanner', { claim: clean, requestId: Date.now() });
    },
    [nav],
  );

  const voiceInput = useCallback(async () => {
    if (voiceBusy) return;
    if (voice && voice.speechToText !== 'available') {
      setNotice(voice.note);
      return;
    }
    setVoiceBusy(true);
    setNotice(null);
    try {
      const heard = await startListening(voiceLanguageFor(chatLanguage));
      if (!mounted.current) return;
      if (heard.trim()) {
        setText(prev => (prev.trim() ? `${prev.trim()} ${heard.trim()}` : heard.trim()));
      } else {
        setNotice('Nothing was recognised. Please try again or type the claim.');
      }
    } catch (e) {
      if (!mounted.current) return;
      setNotice(
        e instanceof VoiceUnavailableError
          ? e.message
          : 'Voice input failed on this device. Typing and pasting work as usual.',
      );
    } finally {
      if (mounted.current) setVoiceBusy(false);
    }
  }, [voice, voiceBusy, chatLanguage]);

  const readAloud = useCallback(async () => {
    if (!trimmed) {
      setNotice('Paste or type something first, then read-aloud can speak it.');
      return;
    }
    if (voice && voice.textToSpeech !== 'available') {
      setNotice(voice.note);
      return;
    }
    try {
      await speak(trimmed.slice(0, 1000), voiceLanguageFor(chatLanguage));
    } catch (e) {
      if (!mounted.current) return;
      setNotice(
        e instanceof VoiceUnavailableError
          ? e.message
          : 'Read-aloud failed on this device.',
      );
    }
  }, [trimmed, voice, chatLanguage]);

  const voiceUnavailable = voice !== null && voice.speechToText !== 'available';

  return (
    <Screen>
      <View style={{ gap: space(6) }}>
        <Eyebrow>Verify shared content</Eyebrow>
        <H2>Check a forwarded message</H2>
        <Body muted>
          Paste a WhatsApp forward, a social post, or a link. VeriCheck
          extracts the claim and checks it against retrieved evidence —
          reliable evidence outweighs writing-style signals, and weak
          evidence stays Unverified.
        </Body>
      </View>

      {notice ? (
        <Banner tone="warning" message={notice} onDismiss={() => setNotice(null)} />
      ) : null}

      <Card animate={false} style={{ gap: space(12) }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Row style={{ gap: space(8) }}>
            <ClipboardPaste color={c.pri} size={tokens.size.icon} />
            <Body style={typeScale.h3}>Shared text or link</Body>
          </Row>
          {trimmed ? (
            <IconButton label="Clear shared text" variant="ghost" onPress={() => setText('')}>
              <Trash2 color={c.bad} size={tokens.size.icon} />
            </IconButton>
          ) : null}
        </Row>

        <TextInput
          value={text}
          onChangeText={value => setText(value.slice(0, MAX_CHARS))}
          multiline
          placeholder="Long-press here to paste the forwarded message or link…"
          placeholderTextColor={c.muted}
          accessibilityLabel="Shared text or link to verify"
          textAlignVertical="top"
          style={{
            minHeight: 150,
            borderRadius: tokens.radius.md,
            borderWidth: tokens.border.thin,
            borderColor: c.line,
            backgroundColor: c.soft,
            color: c.text,
            padding: space(14),
            ...typeScale.body,
          }}
        />

        <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: space(8) }}>
          <Row style={{ gap: space(8), flexWrap: 'wrap' }}>
            {isSingleUrl ? (
              <Chip
                label="Detected: link"
                color={c.pri}
                iconNode={<Link2 color={c.pri} size={13} />}
              />
            ) : embeddedUrl ? (
              <Chip
                label="Detected: message with a link"
                color={c.pri}
                iconNode={<Link2 color={c.pri} size={13} />}
              />
            ) : trimmed ? (
              <Chip label="Detected: text claim" color={c.pri} />
            ) : (
              <Chip label="Nothing pasted yet" color={c.muted} />
            )}
          </Row>
          <Body muted style={typeScale.caption}>
            {text.length}/{MAX_CHARS}
          </Body>
        </Row>

        {embeddedUrl ? (
          <Body muted style={typeScale.caption} numberOfLines={2}>
            Link inside the message: {embeddedUrl}
          </Body>
        ) : null}

        <Btn
          title={isSingleUrl ? 'Verify this link' : 'Verify this text'}
          disabled={!trimmed}
          iconNode={<ScanSearch color={c.onPrimary} size={tokens.size.icon} />}
          accessibilityLabel={
            isSingleUrl
              ? 'Verify this link in the Scanner'
              : 'Verify this text in the Scanner'
          }
          onPress={() => verify(trimmed)}
        />
        {embeddedUrl ? (
          <Btn
            title="Verify the link only"
            variant="secondary"
            iconNode={<Link2 color={c.text} size={tokens.size.icon} />}
            accessibilityLabel="Verify only the link inside the message"
            onPress={() => verify(embeddedUrl)}
          />
        ) : null}

        <Row style={{ gap: space(10), alignItems: 'stretch' }}>
          <View style={{ flex: 1 }}>
            <Btn
              title={voiceBusy ? 'Listening…' : 'Voice input'}
              variant="secondary"
              loading={voiceBusy}
              iconNode={<Mic color={c.text} size={tokens.size.icon} />}
              accessibilityLabel={
                voiceUnavailable
                  ? 'Voice input, not available on this build'
                  : 'Voice input'
              }
              onPress={() => void voiceInput()}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Btn
              title="Read aloud"
              variant="secondary"
              iconNode={<Volume2 color={c.text} size={tokens.size.icon} />}
              accessibilityLabel="Read the pasted text aloud"
              onPress={() => void readAloud()}
            />
          </View>
        </Row>
        {voiceUnavailable ? (
          <Body muted style={typeScale.caption}>
            Voice is not installed in this build yet — it needs a native
            speech module and an app rebuild. Typing and pasting work in
            every language meanwhile.
          </Body>
        ) : null}
      </Card>

      <Card animate={false} style={{ gap: space(8) }}>
        <Row style={{ gap: space(10) }}>
          <Share2 color={c.pri} size={tokens.size.icon} />
          <Body style={typeScale.h3}>Share-sheet entry: native setup pending</Body>
        </Row>
        <Body muted style={typeScale.bodySmall}>
          Sending content straight from WhatsApp or a browser via "Share →
          VeriCheck" needs native setup in the React Native CLI project: an
          Android share intent filter and an iOS share extension, then an app
          rebuild. Until that lands, copy the message there and paste it
          here — the verification itself is identical. Deep links of the form
          vericheck://share already open this screen pre-filled.
        </Body>
        <Pressable
          onPress={() => nav.navigate('Explore')}
          accessibilityRole="button"
          accessibilityLabel="Back to Explore"
          hitSlop={6}
          style={({ pressed }) => ({
            alignSelf: 'flex-start',
            minHeight: 36,
            justifyContent: 'center',
            opacity: pressed ? tokens.opacity.pressed : 1,
          })}>
          <Body style={{ ...typeScale.caption, fontWeight: '700', color: c.pri }}>
            Explore more features
          </Body>
        </Pressable>
      </Card>
    </Screen>
  );
}
