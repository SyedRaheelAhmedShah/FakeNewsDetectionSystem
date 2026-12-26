import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, TextInput, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  ChevronDown,
  Eraser,
  FileUp,
  Link2,
  ScanSearch,
  Sparkles,
  Type,
  X,
} from 'lucide-react-native';
import { store } from '../../store';
import type { MainTabParamList, RootParamList } from '../../navigation/types';
import {
  Banner,
  Body,
  Btn,
  Chip,
  Eyebrow,
  Pill,
  PillRow,
  ProgressSteps,
  Row,
  Screen,
  SegmentedControl,
} from '../../components/common/ui';
import AttachmentPicker from '../../components/common/AttachmentPicker';
import { SectionCard, errorMessage } from '../../components/common/sections';
import { appConfig } from '../../config/app';
import { space, tokens, typeScale, useTheme } from '../../theme';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { addScan, setCategory, setDraft } from '../../store/slices/historySlice';
import { isUrlInput, submitClaim } from '../../services/submissionService';
import { isGuestLimitError } from '../../services/guest';
import { OFFLINE_MESSAGE, isOfflineError } from '../../services/serverStatus';
import type { VerifyStage } from '../../services/submissionService';
import type { PickedFile } from '../../types';

type Mode = 'text' | 'url' | 'file';

/**
 * Progress stages shown while verifying. The backend does not stream internal
 * progress: `onStage` only reports extracting → verifying → done around the
 * single request, so the middle stages advance on a timer and are labelled as
 * an indication, not live telemetry.
 */
const STAGES = [
  'Extracting claims',
  'Model analysis (writing-style signal)',
  'Searching evidence',
  'Checking sources',
  'Verdict',
] as const;
const STAGE_INTERVAL_MS = 6000;

/** Example claims for trying the flow. They are samples to test with, not
 *  statements VeriCheck asserts are true or false. */
const SAMPLE_CLAIMS = [
  'The city council has announced free bus travel for all students starting next month.',
  'Drinking hot lemon water every morning cures diabetes within two weeks.',
  'The national cricket team has won the series after the final match was washed out.',
];

function validateUrl(raw: string): string | null {
  const url = raw.trim();
  if (!url) return 'Enter a URL to verify.';
  if (/\s/.test(url)) return 'The URL contains spaces. Paste the full link without spaces.';
  if (!/^https?:\/\//i.test(url)) return 'The URL must start with http:// or https://.';
  const host = url.replace(/^https?:\/\//i, '').split(/[/?#]/)[0];
  if (!host || (!host.includes('.') && host !== 'localhost')) {
    return 'That does not look like a complete web address (missing domain).';
  }
  return null;
}

export default function ScannerScreen() {
  const { c } = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootParamList>>();
  const route = useRoute<RouteProp<MainTabParamList, 'Scanner'>>();
  const dispatch = useAppDispatch();
  const { weights, autoVerify } = useAppSelector(s => s.settings);
  const { draft, category } = useAppSelector(s => s.history);
  // Admin keeps the old Verify screen. Guest/User get the simple one.
  const isAdmin = useAppSelector(s => s.auth.user?.role === 'admin');
  const [categoryOpen, setCategoryOpen] = useState(false);

  const [mode, setMode] = useState<Mode>('text');
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<PickedFile>();
  const [error, setError] = useState('');
  const [urlError, setUrlError] = useState('');
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState(0);
  const [cancelled, setCancelled] = useState(false);

  const lock = useRef(false);
  const consumed = useRef<number | string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const stageTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastAttempt = useRef<{ text: string; file?: PickedFile } | null>(null);

  const stopStageTimer = useCallback(() => {
    if (stageTimer.current) {
      clearInterval(stageTimer.current);
      stageTimer.current = null;
    }
  }, []);

  useEffect(() => stopStageTimer, [stopStageTimer]);
  // Cancel any in-flight verification if the screen unmounts.
  useEffect(() => () => abortRef.current?.abort(), []);

  const run = useCallback(
    async (text: string, attachment?: PickedFile) => {
      if (lock.current) return;
      lock.current = true;
      lastAttempt.current = { text, file: attachment };
      const generation = store.getState().auth.sessionGeneration;
      const controller = new AbortController();
      abortRef.current = controller;
      setBusy(true);
      setError('');
      setCancelled(false);
      setStage(0);
      stopStageTimer();
      // Timed advancement through the middle stages (indication only).
      stageTimer.current = setInterval(() => {
        setStage(s => Math.min(s + 1, STAGES.length - 2));
      }, STAGE_INTERVAL_MS);
      try {
        const result = await submitClaim(text, weights, category, attachment, {
          signal: controller.signal,
          onStage: (s: VerifyStage) => {
            if (s === 'extracting') setStage(0);
            if (s === 'verifying') setStage(prev => Math.max(prev, 1));
            if (s === 'done') setStage(STAGES.length - 1);
          },
        });
        if (store.getState().auth.sessionGeneration !== generation) return;
        dispatch(addScan(result));
        dispatch(setDraft(''));
        setUrl('');
        setFile(undefined);
        nav.navigate('ScanResult', { resultId: result.id });
      } catch (e) {
        if (store.getState().auth.sessionGeneration !== generation) return;
        const kind = (e as { kind?: string })?.kind;
        if (isOfflineError(e)) {
          setError(OFFLINE_MESSAGE);
          Alert.alert('No internet', OFFLINE_MESSAGE);
        } else if (isGuestLimitError(e)) {
          Alert.alert('Sign up to continue',
            'You used your 3 guest searches. Sign up or log in to keep searching.',
            [
              { text: 'Later', style: 'cancel' },
              { text: 'Log in', onPress: () => nav.navigate('Login') },
              { text: 'Sign up', onPress: () => nav.navigate('Signup') },
            ]);
        } else if (kind === 'cancelled' || controller.signal.aborted) {
          setCancelled(true);
        } else if (kind === 'timeout') {
          setError(
            `${errorMessage(e)} Verification can take a while when several evidence providers are searched — retry, or shorten the text.`,
          );
        } else if (kind === 'network' || kind === 'config') {
          setError(
            `${errorMessage(e)} No verdict was produced; your text is kept so you can retry.`,
          );
        } else {
          setError(errorMessage(e, 'Unable to verify. Please retry.'));
        }
      } finally {
        stopStageTimer();
        abortRef.current = null;
        lock.current = false;
        setBusy(false);
      }
    },
    [weights, category, dispatch, nav, stopStageTimer],
  );

  // Prefill (and optionally auto-verify) from Home / Trending headline taps.
  useEffect(() => {
    const claim = route.params?.claim;
    if (!claim) return;
    const key = route.params?.requestId ?? claim;
    if (consumed.current === key) return;
    consumed.current = key;
    setError('');
    setCancelled(false);
    if (isUrlInput(claim)) {
      setMode('url');
      setUrl(claim);
    } else {
      setMode('text');
      dispatch(setDraft(claim));
    }
    if (autoVerify) void run(claim);
  }, [route.params, autoVerify, run, dispatch]);

  const submit = useCallback(() => {
    if (mode === 'file') {
      if (!file) {
        setError('Choose a file to verify first.');
        return;
      }
      void run('', file);
      return;
    }
    if (mode === 'url') {
      const problem = validateUrl(url);
      setUrlError(problem ?? '');
      if (problem) return;
      void run(url.trim());
      return;
    }
    if (!draft.trim()) {
      setError('Enter a claim to verify first.');
      return;
    }
    void run(draft.trim());
  }, [mode, file, url, draft, run]);

  const retry = useCallback(() => {
    const last = lastAttempt.current;
    if (last) void run(last.text, last.file);
    else submit();
  }, [run, submit]);

  const clearAll = useCallback(() => {
    dispatch(setDraft(''));
    setUrl('');
    setFile(undefined);
    setError('');
    setUrlError('');
    setCancelled(false);
  }, [dispatch]);

  const charCount = draft.length;
  const nearLimit = charCount > appConfig.limits.claim * 0.9;
  const canSubmit =
    !busy &&
    (mode === 'file' ? !!file : mode === 'url' ? !!url.trim() : !!draft.trim());

  const inputStyle = {
    borderWidth: tokens.border.thin,
    borderColor: c.line,
    borderRadius: tokens.radius.md,
    padding: tokens.spacing.regular,
    fontSize: tokens.type.body,
    lineHeight: tokens.lineHeight.body,
    color: c.text,
    backgroundColor: c.surfaceMuted,
  } as const;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={{ gap: space(4) }}>
          <Body style={{ ...typeScale.h1 }}>Verify a claim</Body>
        </View>

        <SegmentedControl<Mode>
          value={mode}
          onChange={m => {
            setMode(m);
            setError('');
            setCancelled(false);
          }}
          disabled={busy}
          options={[
            { value: 'text', label: 'Text', iconNode: <Type color={mode === 'text' ? c.pri : c.muted} size={tokens.size.iconSmall} /> },
            { value: 'url', label: 'URL', iconNode: <Link2 color={mode === 'url' ? c.pri : c.muted} size={tokens.size.iconSmall} /> },
            { value: 'file', label: 'File', iconNode: <FileUp color={mode === 'file' ? c.pri : c.muted} size={tokens.size.iconSmall} /> },
          ]}
        />

        <SectionCard
          title={mode === 'text' ? 'Claim text' : mode === 'url' ? 'Article URL' : 'Document or media file'}
          action={
            isAdmin ? null : (
              <Row style={{ gap: space(8), alignItems: 'center' }}>
                <Pressable
                  onPress={() => setCategoryOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel={`Category: ${category}. Tap to change`}
                  hitSlop={6}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: space(4),
                    minHeight: 36,
                    paddingHorizontal: space(10),
                    borderWidth: tokens.border.thin,
                    borderColor: c.line,
                    borderRadius: tokens.radius.md,
                    opacity: pressed ? tokens.opacity.pressed : 1,
                  })}>
                  <Body style={{ ...typeScale.buttonSmall, color: c.pri }}>{category}</Body>
                  <ChevronDown color={c.pri} size={tokens.size.iconSmall} />
                </Pressable>
                <Pressable
                  onPress={clearAll}
                  accessibilityRole="button"
                  accessibilityLabel="Clear"
                  hitSlop={6}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: space(4),
                    minHeight: 36,
                    paddingHorizontal: space(8),
                    opacity: pressed ? tokens.opacity.pressed : 1,
                  })}>
                  <Eraser color={c.muted} size={tokens.size.iconSmall} />
                  <Body style={{ ...typeScale.buttonSmall, color: c.muted }}>Clear</Body>
                </Pressable>
              </Row>
            )
          }>
          {mode === 'text' ? (
            <>
              <TextInput
                multiline
                editable={!busy}
                value={draft}
                onChangeText={text => dispatch(setDraft(text))}
                maxLength={appConfig.limits.claim}
                placeholder="Enter or paste a claim…"
                placeholderTextColor={c.muted}
                accessibilityLabel="Claim text to verify"
                contextMenuHidden={false}
                style={[inputStyle, { minHeight: tokens.touch * (isAdmin ? 3.4 : 4.8), textAlignVertical: 'top' }]}
              />
              <Row style={{ justifyContent: 'space-between' }}>
                <Body
                  style={{
                    ...typeScale.caption,
                    fontWeight: nearLimit ? '800' : '400',
                    color: nearLimit ? c.warn : c.muted,
                  }}>
                  {charCount.toLocaleString()} / {appConfig.limits.claim.toLocaleString()}
                </Body>
              </Row>
              {draft.trim().length > 0 && draft.trim().length < 25 ? (
                <Banner
                  tone="info"
                  message="Very short claim. Add who, where and when."
                />
              ) : null}
              {isAdmin ? (
              <View style={{ gap: space(8) }}>
                <Row style={{ gap: space(6) }}>
                  <Sparkles color={c.muted} size={tokens.size.iconSmall} />
                  <Eyebrow>Demo samples</Eyebrow>
                </Row>
                {SAMPLE_CLAIMS.map(sample => (
                  <Chip
                    key={sample}
                    label={sample}
                    color={c.pri}
                    onPress={() => {
                      if (!busy) dispatch(setDraft(sample));
                    }}
                  />
                ))}
              </View>
              ) : null}
            </>
          ) : null}

          {mode === 'url' ? (
            <>
              <TextInput
                editable={!busy}
                value={url}
                onChangeText={text => {
                  setUrl(text);
                  if (urlError) setUrlError('');
                }}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                placeholder="https://example.com/news-article"
                placeholderTextColor={c.muted}
                accessibilityLabel="Article URL to verify"
                contextMenuHidden={false}
                style={[
                  inputStyle,
                  { minHeight: tokens.touch, borderColor: urlError ? c.bad : c.line },
                ]}
              />
              {urlError ? (
                <Body style={{ ...typeScale.caption, color: c.bad }}>
                  {urlError}
                </Body>
) : null}
            </>
          ) : null}

          {mode === 'file' ? (
            <AttachmentPicker
              file={file}
              onChange={setFile}
              disabled={busy}
              note="PDF, DOCX, TXT, image, audio or video."
            />
          ) : null}

          {isAdmin ? (
          <View style={{ gap: space(8) }}>
            <Eyebrow>Category</Eyebrow>
            <PillRow>
              {appConfig.categories.map(v => (
                <Pill
                  key={v}
                  label={v}
                  selected={category === v}
                  onPress={() => {
                    if (!busy) dispatch(setCategory(v));
                  }}
                />
              ))}
            </PillRow>
          </View>
          ) : null}
        </SectionCard>

        {busy ? (
          <SectionCard title="Verifying…">
            <ProgressSteps
              steps={[...STAGES]}
              current={stage}
              caption="Please wait. Checking can take some time."
            />
            <Btn
              title="Cancel verification"
              variant="danger"
              iconNode={<X color={c.bad} size={tokens.size.icon} />}
              onPress={() => abortRef.current?.abort()}
            />
          </SectionCard>
        ) : null}

        {cancelled && !busy ? (
          <Banner
            tone="warning"
            title="Verification cancelled"
            message="The request was cancelled and no verdict was produced. Your input is kept."
            actionTitle="Try again"
            onAction={retry}
            onDismiss={() => setCancelled(false)}
          />
        ) : null}

        {error && !busy ? (
          <Banner
            tone="error"
            title="Verification failed"
            message={error}
            actionTitle="Retry"
            onAction={retry}
            onDismiss={() => setError('')}
          />
        ) : null}

        {!busy ? (
          <>
            <Btn
              title="Verify Now"
              iconNode={<ScanSearch color={c.onPrimary} size={tokens.size.icon} />}
              disabled={!canSubmit}
              onPress={submit}
            />
            {isAdmin ? (
              <Btn
                title="Clear"
                variant="ghost"
                iconNode={<Eraser color={c.muted} size={tokens.size.icon} />}
                onPress={clearAll}
              />
            ) : null}
          </>
        ) : null}

        <Modal
          visible={categoryOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setCategoryOpen(false)}>
          <Pressable
            accessibilityLabel="Close category list"
            onPress={() => setCategoryOpen(false)}
            style={{
              flex: 1,
              justifyContent: 'center',
              padding: space(24),
              backgroundColor: 'rgba(0,0,0,0.45)',
            }}>
            <View
              style={{
                gap: space(4),
                padding: tokens.spacing.regular,
                borderRadius: tokens.radius.md,
                backgroundColor: c.surf,
              }}>
              <Body style={{ ...typeScale.h3, fontSize: tokens.type.subtitle }}>Category</Body>
              {appConfig.categories.map(v => (
                <Pressable
                  key={v}
                  accessibilityRole="button"
                  accessibilityLabel={`Select category ${v}`}
                  onPress={() => {
                    dispatch(setCategory(v));
                    setCategoryOpen(false);
                  }}
                  style={({ pressed }) => ({
                    minHeight: tokens.touch,
                    justifyContent: 'center',
                    paddingHorizontal: space(10),
                    borderRadius: tokens.radius.md,
                    backgroundColor: category === v ? c.primarySoft : 'transparent',
                    opacity: pressed ? tokens.opacity.pressed : 1,
                  })}>
                  <Body
                    style={{
                      ...typeScale.bodySmall,
                      fontWeight: category === v ? '800' : '400',
                      color: category === v ? c.pri : c.text,
                    }}>
                    {category === v ? `${v}  ✓` : v}
                  </Body>
                </Pressable>
              ))}
            </View>
          </Pressable>
        </Modal>
      </Screen>
    </KeyboardAvoidingView>
  );
}
