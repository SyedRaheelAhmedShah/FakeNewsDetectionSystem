/**
 * Discuss v2 — AI Chat | Nearby, per verified news report.
 *
 * Frontend-first: the backend endpoints are defined in
 * docs/discuss_backend_contract.md and implemented next phase. Until then:
 * - AI Chat falls back to clearly labelled on-device report summaries
 *   (composed only from the saved report — never presented as live AI).
 * - Nearby shows an explicit "backend update pending" state, with an
 *   opt-in, clearly labelled DEMO preview of the layout. No fake users or
 *   comments are ever presented as real.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert, Animated, FlatList, KeyboardAvoidingView, Linking, Platform,
  Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text,
  TextInput, View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  Award, Bell, BellRing, Bookmark, ChevronDown, ChevronUp, Copy,
  CornerDownRight, Flag, Globe, Heart, Languages, MapPin, MessageCircle,
  Mic, Send, Share2, ShieldCheck, Sparkles, ThumbsDown, ThumbsUp, Trash2,
  Users, Volume2, X,
} from 'lucide-react-native';
import Slider from '../../components/common/Slider';
import { Notice, relativeTime } from '../../components/common/sections';
import {
  Banner, Body, Btn, Card, Chip, EmptyState, Eyebrow, H2, IconButton,
  Pill, PillRow, SegmentedControl, VerdictBadge,
} from '../../components/common/ui';
import type { RootParamList } from '../../navigation/types';
import {
  CHAT_MAX_CHARS, COMMENT_MAX_CHARS, SUGGESTED_QUESTIONS, countComments,
  formatDistance, isBackendPendingError, localReportAnswer, radiusFromSlider,
  sliderFromRadius, sortComments, validateCommentText,
} from '../../services/discuss';
import {
  deleteComment, discussChat, getNearbyComments, getNearbySummary,
  likeComment, postComment, postReply, reportComment, sendChatFeedback,
  translateText,
} from '../../services/discussApi';
import type { ReportReason } from '../../services/discussApi';
import { isRtlText, languageLabel, resolveLanguage } from '../../services/language';
import {
  AREA_PRESETS, locationFromPreset, requestLocationPermission,
} from '../../services/location';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import {
  castVote, getCommunityVote, getMyReputation, reputationLevel, votePercentages,
} from '../../services/featuresApi';
import type { CommunityVote, Reputation } from '../../types/features';
import { speak, startListening } from '../../services/voice';
import { toggleBookmark } from '../../store/slices/historySlice';
import {
  setChatLanguage, setDefaultRadiusKm, toggleFollowReport,
} from '../../store/slices/settingsSlice';
import { space, tokens, typeScale, useTheme, verdictSoft } from '../../theme';
import { dimension } from '../../theme/tokens';
import type { Analysis } from '../../types';
import { DISCUSS_LANGUAGES, RADIUS_OPTIONS_KM } from '../../types/discuss';
import type {
  CoarseLocation, CommentSort, DiscussChatMessage, DiscussComment,
  DiscussLanguage, NearbySummary, RadiusKm,
} from '../../types/discuss';

type DiscussTab = 'ai' | 'nearby';
let sequence = 0;
const nextId = () => `${Date.now()}-${++sequence}`;

/* ------------------------------- entry / hub ------------------------------- */

export default function DiscussScreen({ resultId }: { resultId?: string }) {
  const results = useAppSelector(s => s.history.items);
  const analysis = resultId ? results.find(r => r.id === resultId) : undefined;
  if (!resultId) return <DiscussHub results={results} />;
  if (!analysis) {
    return (
      <View style={styles.root}>
        <EmptyState
          title="Report not found on this device"
          message="Open the report from History first, then tap Discuss. Discussions are attached to a verified report so the verdict and evidence stay pinned above the conversation."
        />
      </View>
    );
  }
  return <Discussion analysis={analysis} />;
}

function DiscussHub({ results }: { results: Analysis[] }) {
  const nav = useNavigation<NativeStackNavigationProp<RootParamList>>();
  const { c } = useTheme();
  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <Eyebrow>Discuss</Eyebrow>
      <H2>Talk about a checked claim</H2>
      <Body muted>
        Pick a verified report to open its discussion: ask the AI about the
        verdict and evidence in your language, or see what people near you
        are saying within a radius you choose.
      </Body>
      <FlatList
        data={results.slice(0, 30)}
        keyExtractor={r => r.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <EmptyState
            title="No reports yet"
            message="Verify a claim first — its discussion, evidence and nearby comments will live here."
          />
        }
        renderItem={({ item }) => (
          <Card
            onPress={() => nav.navigate('ResultChat', { resultId: item.id })}
            accessibilityLabel={`Discuss: ${item.text.slice(0, 80)}`}
            style={styles.hubCard}>
            <VerdictBadge verdict={item.verdict} />
            <Body numberOfLines={2}>{item.text}</Body>
            <Body muted>
              {`${item.sources.length} source${item.sources.length === 1 ? '' : 's'} · ${relativeTime(item.ts)}`}
            </Body>
          </Card>
        )}
      />
    </View>
  );
}

/* --------------------------------- header ---------------------------------- */

function Discussion({ analysis }: { analysis: Analysis }) {
  const { c } = useTheme();
  const dispatch = useAppDispatch();
  const [tab, setTab] = useState<DiscussTab>('ai');
  const [expanded, setExpanded] = useState(true);
  const saved = useAppSelector(s => s.history.bookmarkIds.includes(analysis.id));
  const following = useAppSelector(s => s.settings.followedReportIds.includes(analysis.id));
  const report = analysis.report;
  const sourceCount = report?.evidence.length ?? analysis.sources.length;
  const title = report?.claims[0]?.text ?? analysis.text;

  const share = useCallback(() => {
    Share.share({
      title: 'VeriCheck report',
      message: `${analysis.verdict}: ${analysis.text}\n\n${analysis.explanation}`,
    }).catch(() => undefined);
  }, [analysis]);

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: c.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Card
        animate={false}
        style={[styles.pinned, { backgroundColor: verdictSoft(c, analysis.verdict) }]}>
        <View style={styles.pinnedTop}>
          <VerdictBadge verdict={analysis.verdict} />
          <View style={styles.pinnedActions}>
            <IconButton
              label={saved ? 'Remove bookmark' : 'Bookmark discussion'}
              variant="ghost"
              onPress={() => dispatch(toggleBookmark(analysis.id))}>
              <Bookmark color={saved ? c.pri : c.muted} size={20} fill={saved ? c.pri : 'transparent'} />
            </IconButton>
            <IconButton
              label={following ? 'Stop following this discussion' : 'Follow discussion alerts'}
              variant="ghost"
              onPress={() => dispatch(toggleFollowReport(analysis.id))}>
              {following
                ? <BellRing color={c.pri} size={20} />
                : <Bell color={c.muted} size={20} />}
            </IconButton>
            <IconButton label="Share report" variant="ghost" onPress={share}>
              <Share2 color={c.muted} size={20} />
            </IconButton>
            <IconButton
              label={expanded ? 'Collapse evidence summary' : 'Expand evidence summary'}
              variant="ghost"
              onPress={() => setExpanded(v => !v)}>
              {expanded
                ? <ChevronUp color={c.muted} size={20} />
                : <ChevronDown color={c.muted} size={20} />}
            </IconButton>
          </View>
        </View>
        <Body style={typeScale.bodyStrong} numberOfLines={expanded ? 3 : 1}>{title}</Body>
        {expanded ? (
          <>
            <Body muted numberOfLines={3}>{analysis.explanation}</Body>
            <View style={styles.metaRow}>
              <Chip
                label={`${sourceCount} evidence source${sourceCount === 1 ? '' : 's'}`}
                color={c.pri}
                iconNode={<ShieldCheck color={c.pri} size={14} />}
              />
              {following ? <Chip label="Following" color={c.ok} /> : null}
              {analysis.status === 'demo' ? <Chip label="DEMO report" color={c.warn} /> : null}
            </View>
          </>
        ) : null}
      </Card>

      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          {
            value: 'ai',
            label: 'AI Chat',
            iconNode: <Sparkles color={tab === 'ai' ? c.pri : c.muted} size={16} />,
          },
          {
            value: 'nearby',
            label: 'Nearby',
            iconNode: <Users color={tab === 'nearby' ? c.pri : c.muted} size={16} />,
          },
        ]}
      />

      {tab === 'ai'
        ? <AiChatTab analysis={analysis} />
        : <NearbyTab analysis={analysis} />}
    </KeyboardAvoidingView>
  );
}

/* --------------------------------- AI chat --------------------------------- */

function TypingIndicator() {
  const { c } = useTheme();
  const dots = useRef([0, 1, 2].map(() => new Animated.Value(0.3))).current;
  useEffect(() => {
    const animations = dots.map((dot, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 160),
          Animated.timing(dot, { toValue: 1, duration: 320, useNativeDriver: true }),
          Animated.timing(dot, { toValue: 0.3, duration: 320, useNativeDriver: true }),
        ]),
      ),
    );
    animations.forEach(a => a.start());
    return () => animations.forEach(a => a.stop());
  }, [dots]);
  return (
    <View
      accessible
      accessibilityLabel="Assistant is typing"
      style={[styles.bubble, styles.assistantBubble, { backgroundColor: c.surf, borderColor: c.line }]}>
      <View style={styles.typingRow}>
        {dots.map((dot, i) => (
          <Animated.View
            key={i}
            style={[styles.typingDot, { backgroundColor: c.muted, opacity: dot }]}
          />
        ))}
      </View>
    </View>
  );
}

function AiChatTab({ analysis }: { analysis: Analysis }) {
  const { c } = useTheme();
  const dispatch = useAppDispatch();
  const identity = useAppSelector(s => ({
    displayName: s.auth.user?.name ?? 'VeriCheck user',
  }));
  const selectedLanguage = useAppSelector(s => s.settings.chatLanguage);
  const [messages, setMessages] = useState<DiscussChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [backendPending, setBackendPending] = useState(false);
  const listRef = useRef<FlatList<DiscussChatMessage>>(null);
  const sending = useRef(false);

  const appendLocalSummary = useCallback(
    (question: string, language: DiscussLanguage) => {
      const local = localReportAnswer(analysis, question);
      if (!local) return;
      setMessages(prev => [
        ...prev,
        {
          id: nextId(),
          role: 'assistant',
          text: local.text,
          ts: Date.now(),
          language,
          citations: local.citations,
          source: 'report-summary',
        },
      ]);
    },
    [analysis],
  );

  const send = useCallback(
    async (rawQuestion?: string) => {
      const question = (rawQuestion ?? draft).trim();
      if (!question || sending.current) return;
      sending.current = true;
      setBusy(true);
      setError('');
      const language = resolveLanguage(selectedLanguage, question);
      const userMessage: DiscussChatMessage = {
        id: nextId(),
        role: 'user',
        text: question,
        ts: Date.now(),
        language,
        citations: [],
        source: 'backend',
      };
      setMessages(prev => [...prev, userMessage]);
      setDraft('');
      try {
        const reply = await discussChat(analysis.id, question, language, identity, {
          history: messages.slice(-10).map(m => ({ role: m.role, content: m.text })),
        });
        setBackendPending(false);
        setMessages(prev => [
          ...prev,
          {
            id: reply.messageId ?? nextId(),
            role: 'assistant',
            text: reply.answer,
            ts: Date.now(),
            language: reply.language,
            citations: reply.citations,
            source: 'backend',
          },
        ]);
      } catch (e) {
        if (isBackendPendingError(e)) {
          // Endpoint not implemented yet: answer from the saved report only,
          // clearly labelled — never pretend this is live AI.
          setBackendPending(true);
          appendLocalSummary(question, language);
        } else {
          setError(
            'Could not reach the chat service. You can still read a summary composed from this report.',
          );
          appendLocalSummary(question, language);
        }
      } finally {
        sending.current = false;
        setBusy(false);
      }
    },
    [analysis.id, appendLocalSummary, draft, identity, messages, selectedLanguage],
  );

  const rate = useCallback(
    (message: DiscussChatMessage, helpful: boolean) => {
      setMessages(prev =>
        prev.map(m => (m.id === message.id ? { ...m, helpful } : m)),
      );
      if (message.source === 'backend') {
        sendChatFeedback(analysis.id, message.id, helpful, identity).catch(() => undefined);
      }
    },
    [analysis.id, identity],
  );

  return (
    <View style={styles.tabRoot}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.languageRow}
        accessibilityLabel="Chat language">
        {DISCUSS_LANGUAGES.map(option => (
          <Pill
            key={option.code}
            label={option.code === 'auto' ? 'Auto' : option.nativeLabel}
            selected={selectedLanguage === option.code}
            onPress={() => dispatch(setChatLanguage(option.code))}
          />
        ))}
      </ScrollView>
      <Body muted>
        {selectedLanguage === 'auto'
          ? 'Auto-detect: write in English, Urdu, Roman Urdu, Spanish or another language and the reply follows your language.'
          : `Replies will be in ${languageLabel(selectedLanguage)}. Verification itself runs in English; translation never changes the verdict.`}
      </Body>
      {backendPending ? (
        <Banner
          tone="info"
          title="Live AI chat: backend update pending"
          message="Answers below are report summaries composed on this device from the saved evidence — not live AI. The multilingual chat endpoint is defined and will be connected next phase."
        />
      ) : null}
      {error ? <Notice tone="error" message={error} /> : null}

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={m => m.id}
        style={styles.flex}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={
          <View style={styles.emptyBlock}>
            <Body muted>
              Ask why this verdict was given, which sources support or
              contradict it, or what is still unverified.
            </Body>
            <PillRow>
              {SUGGESTED_QUESTIONS.map(q => (
                <Pill key={q} label={q} onPress={() => void send(q)} />
              ))}
            </PillRow>
          </View>
        }
        ListFooterComponent={busy ? <TypingIndicator /> : undefined}
        renderItem={({ item }) => (
          <ChatBubble message={item} onRate={rate} />
        )}
      />

      {messages.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.languageRow}>
          {SUGGESTED_QUESTIONS.map(q => (
            <Pill key={q} label={q} onPress={() => void send(q)} />
          ))}
        </ScrollView>
      ) : null}

      <View style={styles.composerRow}>
        <TextInput
          accessibilityLabel="Ask about this news"
          value={draft}
          onChangeText={setDraft}
          editable={!busy}
          multiline
          maxLength={CHAT_MAX_CHARS}
          placeholder="Ask in any language…"
          placeholderTextColor={c.muted}
          style={[
            styles.composerInput,
            {
              color: c.text,
              borderColor: c.line,
              backgroundColor: c.surf,
              textAlign: isRtlText(draft) ? 'right' : 'left',
            },
          ]}
        />
        <IconButton
          label="Voice input"
          variant="soft"
          disabled={busy}
          onPress={() => {
            startListening(resolveLanguage(selectedLanguage, draft || 'hello'))
              .then(text => setDraft(text))
              .catch(() =>
                Alert.alert(
                  'Voice input not available on this build',
                  'Speech recognition needs a native module (@react-native-voice/voice) added in your project build — steps are in the README. Typing works in every language meanwhile.',
                ),
              );
          }}>
          <Mic color={c.pri} size={20} />
        </IconButton>
        <IconButton
          label="Send question"
          variant="primary"
          disabled={!draft.trim() || busy}
          onPress={() => void send()}>
          <Send color={c.onPrimary} size={20} />
        </IconButton>
      </View>
      <Body muted>{`${draft.length}/${CHAT_MAX_CHARS}`}</Body>
    </View>
  );
}

function ChatBubble({
  message,
  onRate,
}: {
  message: DiscussChatMessage;
  onRate: (message: DiscussChatMessage, helpful: boolean) => void;
}) {
  const { c } = useTheme();
  const mine = message.role === 'user';
  const rtl = isRtlText(message.text);
  const share = () =>
    Share.share({ message: message.text }).catch(() => undefined);
  return (
    <View
      style={[
        styles.bubble,
        mine ? styles.userBubble : styles.assistantBubble,
        {
          backgroundColor: mine ? c.pri : c.surf,
          borderColor: mine ? c.pri : c.line,
        },
      ]}>
      {!mine ? (
        <Eyebrow>
          {message.source === 'backend' ? 'VeriCheck AI' : 'Report summary · not live AI'}
        </Eyebrow>
      ) : null}
      <Text
        selectable
        style={{
          ...typeScale.body,
          color: mine ? c.onPrimary : c.text,
          textAlign: rtl ? 'right' : 'left',
          writingDirection: rtl ? 'rtl' : 'ltr',
        }}>
        {message.text}
      </Text>
      {message.citations.length ? (
        <View style={styles.citationWrap}>
          {message.citations.map(citation => (
            <Chip
              key={citation.url}
              label={citation.publisher ?? citation.title}
              color={c.pri}
              iconNode={<Globe color={c.pri} size={13} />}
              onPress={() => Linking.openURL(citation.url).catch(() => undefined)}
            />
          ))}
        </View>
      ) : null}
      {!mine ? (
        <View style={styles.bubbleActions}>
          <IconButton label="Copy or share answer" variant="ghost" onPress={share}>
            <Copy color={c.muted} size={17} />
          </IconButton>
          <IconButton
            label="Listen to answer"
            variant="ghost"
            onPress={() => {
              speak(message.text, message.language).catch(() =>
                Alert.alert(
                  'Listen not available on this build',
                  'Text-to-speech needs a native module (react-native-tts) added in your project build — steps are in the README.',
                ),
              );
            }}>
            <Volume2 color={c.muted} size={17} />
          </IconButton>
          <IconButton
            label="Helpful answer"
            variant="ghost"
            onPress={() => onRate(message, true)}>
            <ThumbsUp color={message.helpful === true ? c.ok : c.muted} size={17} />
          </IconButton>
          <IconButton
            label="Not helpful answer"
            variant="ghost"
            onPress={() => onRate(message, false)}>
            <ThumbsDown color={message.helpful === false ? c.bad : c.muted} size={17} />
          </IconButton>
        </View>
      ) : null}
    </View>
  );
}

/* --------------------------------- Nearby ---------------------------------- */

/**
 * Opt-in DEMO preview data. Shown only after the user taps "Preview DEMO
 * layout", under a persistent DEMO banner, with all write actions disabled.
 * These are not real people or real comments.
 */
const DEMO_COMMENTS: DiscussComment[] = [
  {
    id: 'demo-1', reportId: 'demo', parentId: null, authorName: 'DEMO · Ayesha',
    isOwn: false, text: 'Hamare area mein bhi yehi khabar chal rahi hai, lekin koi official source nahi mila.',
    language: 'ur-Latn', createdAt: new Date(Date.now() - 42 * 60000).toISOString(),
    distanceKm: 3, areaLabel: 'Rawalpindi', likeCount: 12, likedByMe: false,
    replyCount: 1, citesSource: false, status: 'visible',
    replies: [{
      id: 'demo-1-r', reportId: 'demo', parentId: 'demo-1', authorName: 'DEMO · Bilal',
      isOwn: false, text: 'Evidence tab mein jo source diya hai woh is se mukhtalif baat kehta hai.',
      language: 'ur-Latn', createdAt: new Date(Date.now() - 25 * 60000).toISOString(),
      distanceKm: 5, areaLabel: 'Rawalpindi', likeCount: 4, likedByMe: false,
      replyCount: 0, replies: [], citesSource: true, status: 'visible',
    }],
  },
  {
    id: 'demo-2', reportId: 'demo', parentId: null, authorName: 'DEMO · Carmen',
    isOwn: false, text: '¿Alguien tiene una fuente oficial sobre esto?',
    language: 'es', createdAt: new Date(Date.now() - 3 * 3600000).toISOString(),
    distanceKm: 8, areaLabel: 'Islamabad', likeCount: 2, likedByMe: false,
    replyCount: 0, replies: [], citesSource: false, status: 'visible',
  },
];

type NearbyState = 'idle' | 'loading' | 'ready' | 'pending' | 'error';

function NearbyTab({ analysis }: { analysis: Analysis }) {
  const { c } = useTheme();
  const dispatch = useAppDispatch();
  const identity = useAppSelector(s => ({
    displayName: s.auth.user?.name ?? 'VeriCheck user',
  }));
  const preferredLanguage = useAppSelector(s => s.settings.chatLanguage);
  const translationMode = useAppSelector(s => s.settings.translationMode);
  const defaultRadius = useAppSelector(s => s.settings.defaultRadiusKm);

  const [radius, setRadius] = useState<RadiusKm>(defaultRadius);
  const [sort, setSort] = useState<CommentSort>('newest');
  const [location, setLocation] = useState<CoarseLocation | null>(null);
  const [permissionNote, setPermissionNote] = useState('');
  const [state, setState] = useState<NearbyState>('idle');
  const [comments, setComments] = useState<DiscussComment[]>([]);
  const [summary, setSummary] = useState<NearbySummary | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<DiscussComment | null>(null);
  const [posting, setPosting] = useState(false);
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const [showOriginal, setShowOriginal] = useState<Record<string, boolean>>({});

  const load = useCallback(
    async (loc: CoarseLocation, rad: RadiusKm, sortBy: CommentSort) => {
      setState(prev => (prev === 'ready' ? prev : 'loading'));
      try {
        const [list, sum] = await Promise.all([
          getNearbyComments(analysis.id, { radiusKm: rad, location: loc, sort: sortBy }, identity),
          getNearbySummary(analysis.id, rad, loc, identity).catch(() => null),
        ]);
        setComments(sortComments(list, sortBy));
        setSummary(sum);
        setDemoMode(false);
        setState('ready');
      } catch (e) {
        setState(isBackendPendingError(e) ? 'pending' : 'error');
      } finally {
        setRefreshing(false);
      }
    },
    [analysis.id, identity],
  );

  useEffect(() => {
    if (location && !demoMode) void load(location, radius, sort);
    // Reload when the user changes area/radius/sort.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location, radius, sort]);

  const requestMyLocation = useCallback(async () => {
    const permission = await requestLocationPermission();
    setPermissionNote(
      permission === 'granted'
        ? 'Location permission granted. Precise GPS needs a native geolocation module in your project build, so for now pick your approximate area below — only the area centre (rounded to ~1 km) is ever sent.'
        : 'Location permission was not granted. No problem — pick your approximate area below instead. Your exact location is never shown to anyone.',
    );
  }, []);

  const post = useCallback(async () => {
    if (!location || demoMode) return;
    const problem = validateCommentText(draft);
    if (problem) {
      Alert.alert('Comment', problem);
      return;
    }
    setPosting(true);
    try {
      const input = {
        text: draft.trim(),
        language: resolveLanguage(preferredLanguage, draft),
        location,
      };
      const created = replyTo
        ? await postReply(replyTo.id, input, identity)
        : await postComment(analysis.id, input, identity);
      setComments(prev =>
        sortComments(
          replyTo
            ? prev.map(cm =>
                cm.id === replyTo.id
                  ? { ...cm, replies: [...cm.replies, created], replyCount: cm.replyCount + 1 }
                  : cm,
              )
            : [created, ...prev],
          sort,
        ),
      );
      setDraft('');
      setReplyTo(null);
    } catch (e) {
      Alert.alert(
        isBackendPendingError(e) ? 'Backend update pending' : 'Could not post',
        isBackendPendingError(e)
          ? 'Nearby comments need the Discuss backend endpoints, which are implemented next phase. Your comment was not posted and nothing was faked.'
          : 'Please check the backend connection and try again.',
      );
    } finally {
      setPosting(false);
    }
  }, [analysis.id, demoMode, draft, identity, location, preferredLanguage, replyTo, sort]);

  const translate = useCallback(
    async (comment: DiscussComment) => {
      if (translations[comment.id]) {
        setShowOriginal(prev => ({ ...prev, [comment.id]: !prev[comment.id] }));
        return;
      }
      const target = preferredLanguage === 'auto' ? 'en' : preferredLanguage;
      try {
        const result = await translateText(comment.text, target, identity, {
          sourceLanguage: comment.language,
        });
        setTranslations(prev => ({ ...prev, [comment.id]: result.translatedText }));
        setShowOriginal(prev => ({ ...prev, [comment.id]: false }));
      } catch (e) {
        Alert.alert(
          isBackendPendingError(e) ? 'Translation: backend update pending' : 'Translation unavailable',
          'The original comment is shown. Translation uses a self-hosted LibreTranslate service configured in the backend .env.',
        );
      }
    },
    [identity, preferredLanguage, translations],
  );

  // Auto-translate mode: translate visible comments once they load.
  useEffect(() => {
    if (translationMode !== 'auto' || demoMode || state !== 'ready') return;
    const target = preferredLanguage === 'auto' ? 'en' : preferredLanguage;
    comments
      .filter(cm => cm.language !== target && !translations[cm.id])
      .slice(0, 10)
      .forEach(cm => void translate(cm));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comments, state, translationMode]);

  const visibleComments = demoMode ? DEMO_COMMENTS : comments;
  const activityCount = summary?.commentCount ?? countComments(visibleComments);

  return (
    <View style={styles.tabRoot}>
      <View style={styles.radiusHeader}>
        <MapPin color={c.pri} size={18} />
        <Body style={typeScale.bodyStrong}>
          {location
            ? `Within ${radius} km of ${location.areaLabel}`
            : 'Choose your approximate area'}
        </Body>
        {state === 'ready' || demoMode ? (
          <Chip label={`${activityCount} nearby comment${activityCount === 1 ? '' : 's'}`} color={c.pri} />
        ) : null}
      </View>

      <CommunityVoteCard analysis={analysis} identity={identity} />

      <PillRow>
        {RADIUS_OPTIONS_KM.map(option => (
          <Pill
            key={option}
            label={`${option} km`}
            selected={radius === option}
            onPress={() => {
              setRadius(option);
              dispatch(setDefaultRadiusKm(option));
            }}
          />
        ))}
      </PillRow>
      <Slider
        label={`Discussion radius, ${radius} kilometres`}
        value={sliderFromRadius(radius)}
        onChange={value => setRadius(radiusFromSlider(value))}
      />

      {!location ? (
        <Card style={styles.areaCard}>
          <Body style={typeScale.bodyStrong}>Where are you, approximately?</Body>
          <Body muted>
            Nearby shows comments from people within your radius. Only an
            approximate area is used — other people see "~3 km away", never
            your exact location.
          </Body>
          <Btn title="Use my location" variant="secondary" onPress={() => void requestMyLocation()} />
          {permissionNote ? <Body muted>{permissionNote}</Body> : null}
          <PillRow>
            {AREA_PRESETS.map(preset => (
              <Pill
                key={preset.id}
                label={preset.label}
                onPress={() => setLocation(locationFromPreset(preset))}
              />
            ))}
          </PillRow>
        </Card>
      ) : (
        <>
          <View style={styles.metaRow}>
            <SegmentedControl
              value={sort}
              onChange={setSort}
              options={[
                { value: 'newest', label: 'Newest' },
                { value: 'most_liked', label: 'Most liked' },
              ]}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change approximate area"
            onPress={() => setLocation(null)}>
            <Body muted>{`Area: ${location.areaLabel} · Change`}</Body>
          </Pressable>
        </>
      )}

      {demoMode ? (
        <Banner
          tone="warning"
          title="DEMO preview — not real people"
          message="This is sample layout data so you can see the design. Real nearby comments appear once the Discuss backend endpoints are live."
          actionTitle="Exit demo"
          onAction={() => setDemoMode(false)}
        />
      ) : null}

      {location && state === 'pending' && !demoMode ? (
        <Card style={styles.areaCard}>
          <EmptyState
            title="Nearby discussion: backend update pending"
            message="The radius comments API is designed (docs/discuss_backend_contract.md) and will be implemented in the backend next phase. No comments are shown until then — we do not fake a community."
          />
          <Btn
            title="Preview DEMO layout"
            variant="secondary"
            onPress={() => setDemoMode(true)}
          />
          <Btn
            title="Retry"
            variant="ghost"
            onPress={() => location && void load(location, radius, sort)}
          />
        </Card>
      ) : location && state === 'error' && !demoMode ? (
        <Banner
          tone="error"
          title="Could not load nearby comments"
          message="Check that the backend is running and the backend URL in Settings is correct."
          actionTitle="Retry"
          onAction={() => location && void load(location, radius, sort)}
        />
      ) : location ? (
        <FlatList
          data={visibleComments}
          keyExtractor={cm => cm.id}
          style={styles.flex}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                if (location && !demoMode) void load(location, radius, sort);
                else setRefreshing(false);
              }}
            />
          }
          ListHeaderComponent={
            <Body muted>
              Be respectful. Comments are community opinion, not verification —
              the pinned verdict and evidence above remain the reference.
            </Body>
          }
          ListEmptyComponent={
            state === 'loading' ? (
              <Body muted>Loading nearby comments…</Body>
            ) : (
              <EmptyState
                title={`No comments within ${radius} km yet`}
                message="Be the first person nearby to discuss this news. A wider radius may show more voices."
              />
            )
          }
          renderItem={({ item }) => (
            <CommentItem
              comment={item}
              demoMode={demoMode}
              identity={identity}
              translation={translations[item.id]}
              showOriginal={showOriginal[item.id] !== false && !translations[item.id]
                ? true
                : showOriginal[item.id] === true}
              translations={translations}
              showOriginalMap={showOriginal}
              onTranslate={translate}
              onReply={cm => setReplyTo(cm)}
              onChanged={() => location && void load(location, radius, sort)}
            />
          )}
        />
      ) : null}

      {location ? (
        <View style={styles.composerBlock}>
          {replyTo ? (
            <View style={styles.replyBanner}>
              <CornerDownRight color={c.pri} size={16} />
              <Body muted>{`Replying to ${replyTo.authorName}`}</Body>
              <IconButton label="Cancel reply" variant="ghost" onPress={() => setReplyTo(null)}>
                <X color={c.muted} size={16} />
              </IconButton>
            </View>
          ) : null}
          <View style={styles.composerRow}>
            <TextInput
              accessibilityLabel={replyTo ? 'Write a reply' : 'Write a comment'}
              value={draft}
              onChangeText={setDraft}
              editable={!posting && !demoMode}
              multiline
              maxLength={COMMENT_MAX_CHARS}
              placeholder={
                demoMode
                  ? 'DEMO preview — posting is disabled'
                  : replyTo
                    ? 'Write a respectful reply…'
                    : 'Share what you know nearby…'
              }
              placeholderTextColor={c.muted}
              style={[
                styles.composerInput,
                {
                  color: c.text,
                  borderColor: c.line,
                  backgroundColor: c.surf,
                  textAlign: isRtlText(draft) ? 'right' : 'left',
                },
              ]}
            />
            <IconButton
              label={replyTo ? 'Post reply' : 'Post comment'}
              variant="primary"
              disabled={!draft.trim() || posting || demoMode}
              onPress={() => void post()}>
              <Send color={c.onPrimary} size={20} />
            </IconButton>
          </View>
          <Body muted>
            {`${draft.length}/${COMMENT_MAX_CHARS} · Only your approximate area (${location.areaLabel}) is shared.`}
          </Body>
        </View>
      ) : null}
    </View>
  );
}


/**
 * Community opinion poll + reputation. Deliberately subordinate: the copy
 * states votes never change the evidence verdict. Backend-pending shows the
 * poll UI disabled with an honest note (no invented counts).
 */
function CommunityVoteCard({
  analysis,
  identity,
}: {
  analysis: Analysis;
  identity: { displayName: string };
}) {
  const { c } = useTheme();
  const [vote, setVote] = useState<CommunityVote | null>(null);
  const [reputation, setReputation] = useState<Reputation | null>(null);
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getCommunityVote(analysis.id, identity)
      .then(v => { if (active) setVote(v); })
      .catch(e => { if (active && isBackendPendingError(e)) setPending(true); });
    getMyReputation(identity)
      .then(r => { if (active) setReputation(r); })
      .catch(() => undefined);
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analysis.id]);

  const cast = async (choice: 'real' | 'fake' | 'unsure') => {
    if (pending || busy) return;
    setBusy(true);
    try {
      setVote(await castVote(analysis.id, choice, identity));
    } catch (e) {
      if (isBackendPendingError(e)) setPending(true);
      else Alert.alert('Vote not recorded', 'Please try again when the backend is reachable.');
    } finally {
      setBusy(false);
    }
  };

  const percentages = vote ? votePercentages(vote) : null;
  const level = reputation ? reputationLevel(reputation.points) : null;

  return (
    <Card animate={false} style={styles.areaCard}>
      <View style={styles.radiusHeader}>
        <Body style={typeScale.bodyStrong}>Community opinion</Body>
        {level ? (
          <Chip
            label={`${level.title} · ${reputation?.points ?? 0} pts`}
            color={c.pri}
            iconNode={<Award color={c.pri} size={13} />}
          />
        ) : null}
      </View>
      <Body muted>
        What do people nearby think? Community opinion never changes the
        evidence verdict above — it is context, not proof.
      </Body>
      <PillRow>
        {(['real', 'fake', 'unsure'] as const).map(choice => (
          <Pill
            key={choice}
            label={
              percentages
                ? `${choice === 'real' ? 'Real' : choice === 'fake' ? 'Fake' : 'Unsure'} ${percentages[choice]}%`
                : choice === 'real' ? 'Real' : choice === 'fake' ? 'Fake' : 'Unsure'
            }
            selected={vote?.myVote === choice}
            onPress={() => void cast(choice)}
          />
        ))}
      </PillRow>
      {pending ? (
        <Body muted>
          Voting backend update pending — counts will appear here once the
          Discuss backend is live. No votes are invented meanwhile.
        </Body>
      ) : vote ? (
        <Body muted>{`${vote.total} vote${vote.total === 1 ? '' : 's'} so far`}</Body>
      ) : (
        <Body muted>Loading community opinion…</Body>
      )}
      {reputation?.badges.length ? (
        <PillRow>
          {reputation.badges.map(badge => (
            <Chip key={badge} label={badge} color={c.ok} />
          ))}
        </PillRow>
      ) : null}
    </Card>
  );
}

function CommentItem({
  comment,
  demoMode,
  identity,
  translation,
  showOriginal,
  translations,
  showOriginalMap,
  onTranslate,
  onReply,
  onChanged,
  depth = 0,
}: {
  comment: DiscussComment;
  demoMode: boolean;
  identity: { displayName: string };
  translation?: string;
  showOriginal: boolean;
  translations: Record<string, string>;
  showOriginalMap: Record<string, boolean>;
  onTranslate: (comment: DiscussComment) => void;
  onReply: (comment: DiscussComment) => void;
  onChanged: () => void;
  depth?: number;
}) {
  const { c } = useTheme();
  const [liked, setLiked] = useState(comment.likedByMe);
  const [likeCount, setLikeCount] = useState(comment.likeCount);
  const [repliesOpen, setRepliesOpen] = useState(depth === 0);
  const distance = formatDistance(comment.distanceKm);
  const displayText = translation && !showOriginal ? translation : comment.text;
  const rtl = isRtlText(displayText);

  const toggleLike = async () => {
    if (demoMode) return;
    const next = !liked;
    setLiked(next);
    setLikeCount(n => Math.max(0, n + (next ? 1 : -1)));
    try {
      const result = await likeComment(comment.id, next, identity);
      setLiked(result.likedByMe);
      setLikeCount(result.likeCount);
    } catch {
      setLiked(!next);
      setLikeCount(n => Math.max(0, n + (next ? -1 : 1)));
    }
  };

  const report = () => {
    if (demoMode) return;
    const reasons: { label: string; value: ReportReason }[] = [
      { label: 'Spam', value: 'spam' },
      { label: 'Abuse or harassment', value: 'abuse' },
      { label: 'Misinformation', value: 'misinformation' },
      { label: 'Other', value: 'other' },
    ];
    Alert.alert('Report comment', 'Why are you reporting this comment?', [
      ...reasons.map(r => ({
        text: r.label,
        onPress: () => {
          reportComment(comment.id, r.value, identity)
            .then(() => Alert.alert('Reported', 'Thanks — moderators will review this comment.'))
            .catch(() => Alert.alert('Could not report', 'Please try again when the backend is reachable.'));
        },
      })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  };

  const remove = () => {
    if (demoMode) return;
    Alert.alert('Delete your comment?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteComment(comment.id, identity)
            .then(onChanged)
            .catch(() => Alert.alert('Could not delete', 'Please try again.'));
        },
      },
    ]);
  };

  return (
    <View style={[styles.commentWrap, depth > 0 && styles.replyIndent]}>
      <Card animate={false} style={styles.commentCard}>
        <View style={styles.commentHeader}>
          <View style={[styles.avatar, { backgroundColor: c.primarySoft }]}>
            <Text style={{ color: c.pri, fontWeight: '800' }}>
              {comment.authorName.replace(/^DEMO · /, '').charAt(0).toUpperCase() || '?'}
            </Text>
          </View>
          <View style={styles.flex}>
            <Body style={typeScale.bodyStrong}>{comment.authorName}</Body>
            <Body muted>
              {[
                distance,
                comment.areaLabel,
                relativeTime(comment.createdAt),
                languageLabel(comment.language),
              ]
                .filter(Boolean)
                .join(' · ')}
            </Body>
          </View>
          {comment.citesSource ? (
            <Chip
              label="Cites source"
              color={c.ok}
              iconNode={<ShieldCheck color={c.ok} size={13} />}
            />
          ) : null}
        </View>

        <Text
          selectable
          style={{
            ...typeScale.body,
            color: c.text,
            textAlign: rtl ? 'right' : 'left',
            writingDirection: rtl ? 'rtl' : 'ltr',
          }}>
          {displayText}
        </Text>
        {translation && !showOriginal ? (
          <Body muted>{`Translated from ${languageLabel(comment.language)} · machine translation`}</Body>
        ) : null}

        <View style={styles.commentActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={liked ? 'Unlike comment' : 'Like comment'}
            accessibilityState={{ selected: liked, disabled: demoMode }}
            disabled={demoMode}
            onPress={() => void toggleLike()}
            style={styles.actionButton}>
            <Heart color={liked ? c.bad : c.muted} size={17} fill={liked ? c.bad : 'transparent'} />
            <Body muted>{String(likeCount)}</Body>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reply to comment"
            disabled={demoMode}
            onPress={() => onReply(comment)}
            style={styles.actionButton}>
            <MessageCircle color={c.muted} size={17} />
            <Body muted>{`Reply${comment.replyCount ? ` (${comment.replyCount})` : ''}`}</Body>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={translation && !showOriginal ? 'Show original comment' : 'See translation'}
            onPress={() => onTranslate(comment)}
            style={styles.actionButton}>
            <Languages color={c.pri} size={17} />
            <Body muted>{translation && !showOriginal ? 'Show original' : 'See translation'}</Body>
          </Pressable>
          {comment.isOwn ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Delete your comment"
              disabled={demoMode}
              onPress={remove}
              style={styles.actionButton}>
              <Trash2 color={c.bad} size={17} />
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Report comment"
              disabled={demoMode}
              onPress={report}
              style={styles.actionButton}>
              <Flag color={c.muted} size={17} />
            </Pressable>
          )}
        </View>
      </Card>

      {comment.replies.length ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={repliesOpen ? 'Hide replies' : `Show ${comment.replies.length} replies`}
            onPress={() => setRepliesOpen(v => !v)}
            style={styles.repliesToggle}>
            {repliesOpen
              ? <ChevronUp color={c.pri} size={16} />
              : <ChevronDown color={c.pri} size={16} />}
            <Body muted>
              {repliesOpen ? 'Hide replies' : `Show ${comment.replies.length} repl${comment.replies.length === 1 ? 'y' : 'ies'}`}
            </Body>
          </Pressable>
          {repliesOpen
            ? comment.replies.map(reply => (
                <CommentItem
                  key={reply.id}
                  comment={reply}
                  demoMode={demoMode}
                  identity={identity}
                  translation={translations[reply.id]}
                  showOriginal={showOriginalMap[reply.id] !== false}
                  translations={translations}
                  showOriginalMap={showOriginalMap}
                  onTranslate={onTranslate}
                  onReply={onReply}
                  onChanged={onChanged}
                  depth={depth + 1}
                />
              ))
            : null}
        </>
      ) : null}
    </View>
  );
}

/* ---------------------------------- styles --------------------------------- */

const styles = StyleSheet.create({
  root: {
    flex: 1,
    padding: tokens.spacing.md,
    gap: tokens.spacing.sm,
  },
  flex: { flex: 1 },
  listContent: { gap: tokens.spacing.sm, paddingVertical: tokens.spacing.sm },
  hubCard: { gap: space(6) },
  pinned: { gap: space(6) },
  pinnedTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space(8),
  },
  pinnedActions: { flexDirection: 'row', alignItems: 'center' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space(6), alignItems: 'center' },
  tabRoot: { flex: 1, gap: tokens.spacing.sm },
  languageRow: { gap: space(8), paddingVertical: space(2) },
  emptyBlock: { gap: tokens.spacing.sm, paddingVertical: tokens.spacing.md },
  bubble: {
    maxWidth: '88%',
    borderWidth: tokens.border.thin,
    borderRadius: tokens.radius.lg,
    padding: tokens.spacing.md,
    gap: space(6),
    marginBottom: tokens.spacing.sm,
  },
  userBubble: { alignSelf: 'flex-end', borderBottomRightRadius: tokens.radius.sm },
  assistantBubble: { alignSelf: 'flex-start', borderBottomLeftRadius: tokens.radius.sm },
  citationWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space(6) },
  bubbleActions: { flexDirection: 'row', alignItems: 'center' },
  typingRow: { flexDirection: 'row', gap: space(5), paddingVertical: space(4) },
  typingDot: { width: 8, height: 8, borderRadius: 4 },
  composerBlock: { gap: space(4) },
  composerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space(8) },
  composerInput: {
    flex: 1,
    borderWidth: tokens.border.thin,
    borderRadius: tokens.radius.md,
    paddingHorizontal: tokens.spacing.md,
    paddingVertical: space(10),
    minHeight: dimension(48),
    maxHeight: dimension(120),
    ...typeScale.body,
  },
  radiusHeader: { flexDirection: 'row', alignItems: 'center', gap: space(8), flexWrap: 'wrap' },
  areaCard: { gap: tokens.spacing.sm },
  commentWrap: { gap: space(4) },
  replyIndent: { marginLeft: space(20) },
  commentCard: { gap: space(8) },
  commentHeader: { flexDirection: 'row', alignItems: 'center', gap: space(10) },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: space(14),
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(5),
    minHeight: 40,
    paddingVertical: space(4),
  },
  repliesToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(4),
    minHeight: 40,
    marginLeft: space(20),
  },
  replyBanner: { flexDirection: 'row', alignItems: 'center', gap: space(6) },
});
