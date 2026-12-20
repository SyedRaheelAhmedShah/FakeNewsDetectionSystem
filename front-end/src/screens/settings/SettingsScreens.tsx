import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  AppState,
  Linking,
  Platform,
  Pressable,
  SectionList,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { SectionListData } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type {
  PermissionStatus,
} from 'react-native-permissions';
import { appConfig } from '../../config/app';
import { brandColors, space } from '../../theme/tokens';
import { useTheme } from '../../theme';
import {
  DEFAULT_API_BASE_URL,
  getApiBaseUrl,
  loadPersistedApiBaseUrl,
  setApiBaseUrl,
  validateApiBaseUrl,
} from '../../config';
import { clearHistory } from '../../store/slices/historySlice';
import { getHealth } from '../../services/backend';
import { saveSession } from '../../services/sessionStorage';
import { useResponsive } from '../../utils/responsive';
import type { RootParamList } from '../../navigation/types';
import {
  Body,
  Btn,
  Card,
  H1,
  Pill,
  PillRow,
  Row,
  Screen,
} from '../../components/common/ui';
import { store } from '../../store';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import {
  setLanguage,
  setTheme,
  setNotifications,
  setNotificationPref,
  setBackendUrl,
  setChatLanguage,
  setDefaultRadiusKm,
  setTranslationMode,
} from '../../store/slices/settingsSlice';
import { DISCUSS_LANGUAGES, RADIUS_OPTIONS_KM } from '../../types/discuss';
import type { NotificationKey } from '../../store/slices/settingsSlice';
import { logout, updateUserName } from '../../store/slices/authSlice';
import { clearSession } from '../../services/sessionStorage';
import {
  clearStoredHistory,
} from '../../services/localPersistence';
import { setAuthToken } from '../../services/api';
import { baseApi } from '../../store/api/baseApi';
import { useT } from '../../hooks/useT';
type Translate = ReturnType<typeof useT>;

type SectionKind =
  | 'account'
  | 'backend'
  | 'notifications'
  | 'language'
  | 'discuss'
  | 'data'
  | 'permissions'
  | 'about';

type ProfileItem = { id: SectionKind };
type SectionMeta = { key: SectionKind; title: string };
type ProfileSection = SectionListData<ProfileItem, SectionMeta>;

const SECTIONS: readonly ProfileSection[] = [
  { key: 'account', title: 'Local profile', data: [{ id: 'account' }] },
  { key: 'backend', title: 'Backend server', data: [{ id: 'backend' }] },
  {
    key: 'notifications',
    title: 'Notifications',
    data: [{ id: 'notifications' }],
  },
  { key: 'language', title: 'Language & appearance', data: [{ id: 'language' }] },
  { key: 'discuss', title: 'Discuss & nearby', data: [{ id: 'discuss' }] },
  { key: 'data', title: 'Your data', data: [{ id: 'data' }] },
  { key: 'permissions', title: 'Permissions', data: [{ id: 'permissions' }] },
  { key: 'about', title: 'About', data: [{ id: 'about' }] },
];

type NotificationItem = { key: NotificationKey; label: string };

const NOTIFICATION_ITEMS: readonly NotificationItem[] = [
  { key: 'verificationCompleted', label: 'Verification completed' },
  { key: 'savedReportUpdates', label: 'Saved report updates' },
  { key: 'factCheckAlerts', label: 'Fact-check alerts' },
  { key: 'accountSecurity', label: 'Account & security alerts' },
  { key: 'productUpdates', label: 'Product & release updates' },
];

type PermissionId = 'notifications' | 'photos' | 'storage' | 'camera';
type PermissionState = PermissionStatus | 'checking' | 'unknown';

type PermissionItem = { id: PermissionId; label: string };

const PERMISSION_ITEMS: readonly PermissionItem[] = [
  { id: 'notifications', label: 'Notifications' },
  { id: 'photos', label: 'Photos and media' },
  { id: 'storage', label: 'Storage' },
  { id: 'camera', label: 'Camera' },
];

const BADGE_LABELS: Record<PermissionState, string> = {
  checking: 'Checking',
  granted: 'Allowed',
  limited: 'Limited',
  denied: 'Not allowed',
  blocked: 'Blocked',
  unavailable: 'Not available',
  unknown: 'Could not check',
};

const INITIAL_PERMISSIONS: Record<PermissionId, PermissionState> = {
  notifications: 'checking',
  photos: 'checking',
  storage: 'checking',
  camera: 'checking',
};

const AVATAR_SIZE = 56;
const MIN_NAME_LENGTH = 2;
const MAX_NAME_LENGTH = 50;

function getInitials(name?: string | null, email?: string | null): string {
  const source = name?.trim() || email?.trim() || '';
  if (!source) return '?';
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  const first = parts[0]?.charAt(0) ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
  return (first + last).toUpperCase() || '?';
}

function validateName(value: string, current: string): string | null {
  if (value.length < MIN_NAME_LENGTH) {
    return 'Name must be at least 2 characters.';
  }
  if (value.length > MAX_NAME_LENGTH) {
    return 'Name must be 50 characters or fewer.';
  }
  if (value === current) {
    return 'Enter a different name to save.';
  }
  return null;
}

async function readPermission(id: PermissionId): Promise<PermissionState> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return 'unavailable';
  // Android 13+ uses granular media permissions, not legacy storage access.
  if (id === 'storage' && (Platform.OS !== 'android' || Number(Platform.Version) >= 33)) {
    return 'unavailable';
  }
  try {
    // Optional native modules may throw during import if not linked.
    const { check, checkNotifications, PERMISSIONS } = await import('react-native-permissions');
    if (id === 'notifications') return (await checkNotifications()).status;
    if (id === 'camera') {
      return await check(Platform.OS === 'ios' ? PERMISSIONS.IOS.CAMERA : PERMISSIONS.ANDROID.CAMERA);
    }
    if (id === 'photos' && Platform.OS === 'ios') return await check(PERMISSIONS.IOS.PHOTO_LIBRARY);
    return await check(Number(Platform.Version) >= 33
      ? PERMISSIONS.ANDROID.READ_MEDIA_IMAGES
      : PERMISSIONS.ANDROID.READ_EXTERNAL_STORAGE);
  } catch {
    return 'unknown';
  }
}

function usePermissionStates(): Record<PermissionId, PermissionState> {
  const [states, setStates] =
    useState<Record<PermissionId, PermissionState>>(INITIAL_PERMISSIONS);

  useEffect(() => {
    let active = true;
    let revision = 0;
    const refresh = async () => {
      const current = ++revision;
      const entries = await Promise.all(
        PERMISSION_ITEMS.map(async item => [item.id, await readPermission(item.id)] as const),
      );
      if (active && current === revision) {
        setStates(Object.fromEntries(entries) as Record<PermissionId, PermissionState>);
      }
    };
    void refresh();
    const sub = AppState.addEventListener('change', next => {
      if (next === 'active') void refresh();
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  return states;
}

type SignOut = {
  busy: boolean;
  confirmSignOut: () => void;
};

function useSignOut(): SignOut {
  const t = useT();
  const dispatch = useAppDispatch();
  const email = useAppSelector(s => s.auth.user?.email);
  const [busy, setBusy] = useState(false);

  const execute = useCallback(async () => {
    setBusy(true);
    try {
      await clearSession();
      setAuthToken();
      dispatch(logout());
      dispatch(baseApi.util.resetApiState());
      if (email) {
        try { await clearStoredHistory(email); }
        catch { Alert.alert(t('Signed out'), t('Some local data could not be removed.')); }
      }
    } catch {
      Alert.alert(t('Logout failed'), t('Please try again.'));
    } finally {
      setBusy(false);
    }
  }, [dispatch, email, t]);

  const confirmSignOut = useCallback(() => {
    if (busy) return;
    Alert.alert(
      t('Log out?'),
      t(
        'Logging out removes local reports, bookmarks, chat, drafts and feedback. Your remembered email and app preferences are kept.',
      ),
      [
        { text: t('Cancel'), style: 'cancel' },
        { text: t('Logout'), style: 'destructive', onPress: execute },
      ],
    );
  }, [busy, execute, t]);

  return { busy, confirmSignOut };
}

type DividerProps = { vertical?: boolean };

function Divider({ vertical = false }: DividerProps) {
  const { c } = useTheme();
  return <View style={[vertical ? styles.dividerV : styles.dividerH, { backgroundColor: c.line }]} />;
}

type NavRowProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
};

function NavRow({ label, onPress, disabled = false }: NavRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.navRow,
        (pressed || disabled) && styles.dimmed,
      ]}
    >
      <Row>
        <Body style={styles.rowLabel}>{label}</Body>
        <Body muted>›</Body>
      </Row>
    </Pressable>
  );
}

type FieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  error?: string;
  secure?: boolean;
  editable: boolean;
  autoComplete?: 'name' | 'password' | 'new-password' | 'current-password';
};

function Field({
  label,
  value,
  onChangeText,
  error,
  secure = false,
  editable,
  autoComplete,
}: FieldProps) {
  const { c } = useTheme();
  return (
    <View style={styles.field}>
      <Body muted>{label}</Body>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={secure}
        editable={editable}
        autoCapitalize={secure ? 'none' : 'words'}
        autoCorrect={false}
        autoComplete={autoComplete}
        placeholderTextColor={c.muted}
        style={[
          styles.input,
          { color: c.text, backgroundColor: c.soft, borderColor: error ? c.bad : c.line },
          !editable && styles.dimmed,
        ]}
      />
      {error ? (
        <Text style={[styles.error, { color: c.bad }]} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

type FeedbackState = { kind: 'error' | 'success'; message: string } | null;

type FeedbackProps = { feedback: FeedbackState };

function Feedback({ feedback }: FeedbackProps) {
  const { c } = useTheme();
  if (!feedback) return null;
  return (
    <Text
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.feedback, { color: feedback.kind === 'error' ? c.bad : c.ok }]}
    >
      {feedback.message}
    </Text>
  );
}

type StatProps = { value: number; label: string };

function Stat({ value, label }: StatProps) {
  return (
    <View
      style={styles.stat}
      accessible
      accessibilityLabel={`${label}: ${value}`}
    >
      <H1>{String(value)}</H1>
      <Body muted>{label}</Body>
    </View>
  );
}

function ProfileHeader() {
  const t = useT();
  const user = useAppSelector(s => s.auth.user);
  const reportCount = useAppSelector(s => s.history.items.length);
  const savedCount = useAppSelector(s => s.history.bookmarkIds.length);

  return (
    <Card>
      <Row style={styles.identity}>
        <View style={styles.avatar} accessibilityElementsHidden>
          <Text style={styles.initials}>
            {getInitials(user?.name, user?.email)}
          </Text>
        </View>
        <View style={styles.details}>
          <Body>{user?.name?.trim() || t('Guest')}</Body>
          <Body muted>{user?.email?.trim() || t('No email on file')}</Body>
          <Body muted>{t('Local profile — stored on this device only')}</Body>
        </View>
      </Row>
      <Divider />
      <View style={styles.stats}>
        <Stat value={reportCount} label={t('Reports')} />
        <Divider vertical />
        <Stat value={savedCount} label={t('Saved')} />
      </View>
    </Card>
  );
}

type DisabledProps = { disabled: boolean };

function ChangeNameForm({ disabled }: DisabledProps) {
  const t = useT();
  const dispatch = useAppDispatch();
  const user = useAppSelector(s => s.auth.user);
  const currentName = user?.name ?? '';
  const [name, setName] = useState(currentName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [feedback, setFeedback] = useState<FeedbackState>(null);

  const onChange = (value: string) => {
    setName(value);
    setError(undefined);
    setFeedback(null);
  };

  const submit = async () => {
    if (saving || disabled || !user) return;
    const trimmed = name.trim();
    const problem = validateName(trimmed, currentName);
    if (problem) {
      setError(t(problem));
      return;
    }
    const generation = store.getState().auth.sessionGeneration;
    setSaving(true);
    try {
      // Local profile only: the name is saved on this device, never sent
      // to the verification backend (which has no accounts).
      const saved = await saveSession({ ...user, name: trimmed });
      if (!saved) {
        Alert.alert(
          t('Name updated for this session'),
          t('Secure device storage is unavailable, so the name may not survive a restart.'),
        );
      }
      if (store.getState().auth.sessionGeneration !== generation) return;
      dispatch(updateUserName(trimmed));
      setName(trimmed);
      setFeedback({ kind: 'success', message: t('Name updated.') });
    } catch {
      setFeedback({
        kind: 'error',
        message: t('Could not update your name. Try again.'),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.group}>
      <Body>{t('Change name')}</Body>
      <Field
        label={t('Full name')}
        value={name}
        onChangeText={onChange}
        error={error}
        editable={!disabled && !saving}
        autoComplete="name"
      />
      <Feedback feedback={feedback} />
      <Btn
        title={t('Save name')}
        variant="secondary"
        disabled={disabled}
        loading={saving}
        onPress={submit}
      />
    </View>
  );
}

function AccountSection({ disabled }: DisabledProps) {
  const t = useT();
  const email = useAppSelector(s => s.auth.user?.email);

  return (
    <Card>
      <View style={styles.group}>
        <Body muted>{t('Email')}</Body>
        <Body>{email || t('No email on file')}</Body>
        <Body muted>
          {t('Local profile mode: this account is stored on this device only — the backend has no auth yet. Your email cannot be changed here.')}
        </Body>
      </View>
      <Divider />
      <ChangeNameForm disabled={disabled} />
      <Divider />
      <Body muted>
        {t('Password changes are not available: there is no server account or server password. If you cannot access this local profile, create a new one from the sign-in screen.')}
      </Body>
    </Card>
  );
}

function NotificationsSection({ disabled }: DisabledProps) {
  const t = useT();
  const dispatch = useAppDispatch();
  const enabled = useAppSelector(s => s.settings.notifications);
  const prefs = useAppSelector(s => s.settings.notificationPrefs);
  const paused = !enabled;

  return (
    <Card>
      <View style={styles.group}>
        <Row>
          <Body style={styles.rowLabel}>{t('Pause all push notifications')}</Body>
          <Switch
            accessibilityLabel={t('Pause all push notifications')}
            disabled={disabled}
            value={paused}
            onValueChange={v => { dispatch(setNotifications(!v)); }}
          />
        </Row>
        <Body muted>{t('These are local preferences; push delivery requires a connected notification service.')}</Body>
        {paused ? (
          <Body muted>
            {t('Everything is paused. Your individual choices are kept.')}
          </Body>
        ) : null}
      </View>
      <Divider />
      <View style={[styles.group, paused && styles.dimmed]}>
        {NOTIFICATION_ITEMS.map((item, index) => (
          <React.Fragment key={item.key}>
            {index > 0 ? <Divider /> : null}
            <Row>
              <Body style={styles.rowLabel}>{t(item.label)}</Body>
              <Switch
                accessibilityLabel={t(item.label)}
                disabled={disabled || paused}
                value={prefs[item.key]}
                onValueChange={value => {
                  dispatch(setNotificationPref({ key: item.key, value }));
                }}
              />
            </Row>
          </React.Fragment>
        ))}
      </View>
    </Card>
  );
}


function DiscussSection({ disabled }: DisabledProps) {
  const t = useT();
  const dispatch = useAppDispatch();
  const chatLanguage = useAppSelector(s => s.settings.chatLanguage);
  const defaultRadiusKm = useAppSelector(s => s.settings.defaultRadiusKm);
  const translationMode = useAppSelector(s => s.settings.translationMode);

  return (
    <Card>
      <View style={styles.group} pointerEvents={disabled ? 'none' : 'auto'}>
        <Body muted>{t('AI chat language')}</Body>
        <PillRow>
          {DISCUSS_LANGUAGES.map(option => (
            <Pill
              key={option.code}
              label={option.code === 'auto' ? 'Auto-detect' : option.nativeLabel}
              selected={chatLanguage === option.code}
              onPress={() => dispatch(setChatLanguage(option.code))}
            />
          ))}
        </PillRow>
        <Body muted>
          {t('Auto-detect replies in the language you write in — English, Urdu, Roman Urdu, Spanish and more.')}
        </Body>
        <Body muted>{t('Default nearby radius')}</Body>
        <PillRow>
          {RADIUS_OPTIONS_KM.map(option => (
            <Pill
              key={option}
              label={`${option} km`}
              selected={defaultRadiusKm === option}
              onPress={() => dispatch(setDefaultRadiusKm(option))}
            />
          ))}
        </PillRow>
        <Body muted>{t('Comment translation')}</Body>
        <PillRow>
          <Pill
            label="On tap"
            selected={translationMode === 'manual'}
            onPress={() => dispatch(setTranslationMode('manual'))}
          />
          <Pill
            label="Automatic"
            selected={translationMode === 'auto'}
            onPress={() => dispatch(setTranslationMode('auto'))}
          />
        </PillRow>
        <Body muted>
          {t('Location privacy: Nearby uses only an approximate area, rounded to about 1 km. Other people see an approximate distance like "~3 km away" — never your exact location. Location is requested only when you open the Nearby tab.')}
        </Body>
      </View>
    </Card>
  );
}

function LanguageSection({ disabled }: DisabledProps) {
  const t = useT();
  const dispatch = useAppDispatch();
  const language = useAppSelector(s => s.settings.language);
  const theme = useAppSelector(s => s.settings.theme);

  return (
    <Card>
      <View
        style={styles.group}
        pointerEvents={disabled ? 'none' : 'auto'}
      >
        <Body muted>{t('App language')}</Body>
        <PillRow>
          {appConfig.languages.map(v => (
            <Pill
              key={v.code}
              label={v.label}
              selected={language === v.code}
              onPress={() => dispatch(setLanguage(v.code))}
            />
          ))}
        </PillRow>
        <Body muted>{t('Appearance')}</Body>
        <PillRow>
          {appConfig.themes.map(value => <Pill key={value} label={t(value)} selected={theme === value} onPress={() => dispatch(setTheme(value))} />)}
        </PillRow>
        {language === 'ur' ? (
          <Body muted>
            {t('Urdu translation is partial; full RTL is pending.')}
          </Body>
        ) : null}
      </View>
    </Card>
  );
}

type StatusBadgeProps = { state: PermissionState };

function StatusBadge({ state }: StatusBadgeProps) {
  const t = useT();
  const { c } = useTheme();
  const on = state === 'granted' || state === 'limited';

  return (
    <View style={[styles.badge, { borderColor: on ? c.pri : c.line }]}>
      <Body muted={!on}>{t(BADGE_LABELS[state])}</Body>
    </View>
  );
}

function openSettings(t: Translate) {
  Linking.openSettings().catch(() =>
    Alert.alert(t('Could not open settings'), t('Please try again.')),
  );
}

function PermissionsSection({ disabled }: DisabledProps) {
  const t = useT();
  const states = usePermissionStates();

  return (
    <Card>
      {PERMISSION_ITEMS.map((item, index) => {
        const state = states[item.id];
        return (
          <React.Fragment key={item.id}>
            {index > 0 ? <Divider /> : null}
            <View style={styles.group}>
              <Row>
                <Body style={styles.rowLabel}>{t(item.label)}</Body>
                <StatusBadge state={state} />
              </Row>
              {state === 'unavailable' ? null : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${t('Open settings')}: ${t(item.label)}`}
                  disabled={disabled}
                  onPress={() => openSettings(t)}
                  style={({ pressed }) => [
                    styles.linkButton,
                    (pressed || disabled) && styles.dimmed,
                  ]}
                >
                  <Body>{t('Open settings')}</Body>
                </Pressable>
              )}
            </View>
          </React.Fragment>
        );
      })}
    </Card>
  );
}

function AboutSection({ disabled }: DisabledProps) {
  const t = useT();
  const nav = useNavigation<NativeStackNavigationProp<RootParamList>>();
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void import('react-native-device-info')
      .then(({ getVersion, getBuildNumber }) => {
        if (active) setVersion(`${getVersion()} (${getBuildNumber()})`);
      })
      .catch(() => {}); // Version metadata is optional.
    return () => { active = false; };
  }, []);

  return (
    <Card>
      <View style={styles.group}>
        <Row>
          <Body>VeriCheck</Body>
          <Body muted>{version ?? t('Version unavailable')}</Body>
        </Row>
        <Body muted>
          {t(
            'Evidence-first verification: reliable retrieved evidence outweighs ML writing-style scores, and weak evidence means Unverified. Check important information against the linked sources.',
          )}
        </Body>
      </View>
      <Divider />
      <NavRow
        label={t('Learn')}
        disabled={disabled}
        onPress={() => nav.navigate('Learn')}
      />
      <Divider />
      <NavRow
        label={t('Trusted sources')}
        disabled={disabled}
        onPress={() => nav.navigate('Sources')}
      />
      <Divider />
      <NavRow
        label={t('About VeriCheck')}
        disabled={disabled}
        onPress={() => nav.navigate('About')}
      />
    </Card>
  );
}

type ListFooterProps = {
  busy: boolean;
  onLogout: () => void;
};

function ListFooter({ busy, onLogout }: ListFooterProps) {
  const t = useT();

  return (
    <View style={styles.footer}>
      <Body muted>
        {t(
          'Your local profile, reports, drafts and preferences are stored on this device. Verification requests go to the backend server configured above; provider API keys live only on that server, never in this app.',
        )}
      </Body>
      <Btn
        title={t('Logout')}
        variant="danger"
        loading={busy}
        onPress={onLogout}
      />
    </View>
  );
}

/**
 * Backend server configuration.
 *
 * The FastAPI backend is reached at a configurable origin (default
 * http://10.0.2.2:8000 for the Android emulator). Validation/persistence come
 * from config/index.ts (validateApiBaseUrl / setApiBaseUrl / getApiBaseUrl);
 * if the settings slice also exposes setBackendUrl it is kept in sync.
 * "Test connection" calls the real GET /health endpoint — it never invents a
 * status. No API key is ever entered or stored in the app.
 */

type BackendPreset = { label: string; url: string; hint: string };

const BACKEND_PRESETS: readonly BackendPreset[] = [
  {
    label: 'Android emulator',
    url: 'http://10.0.2.2:8000',
    hint: '10.0.2.2 is the emulator alias for your computer.',
  },
  {
    label: 'iOS simulator',
    url: 'http://localhost:8000',
    hint: 'The simulator shares your Mac network.',
  },
  {
    label: 'Physical device (LAN)',
    url: 'http://192.168.1.10:8000',
    hint: 'Replace 192.168.1.10 with your computer LAN IP (ipconfig), keep the phone on the same Wi-Fi, and run the backend with --host 0.0.0.0.',
  },
  {
    label: 'Production (HTTPS)',
    url: 'https://',
    hint: 'Replace with your deployed HTTPS backend address. Plain HTTP is blocked in release builds.',
  },
];

interface HealthSummary {
  status: string;
  modelAvailable: boolean | null;
  searchConfigured: boolean | null;
  providers: Record<string, boolean>;
}

// services/backend.getHealth() always targets the *saved* base URL, so
// testing an unsaved candidate address needs this direct /health call.
async function fetchHealth(baseUrl: string): Promise<HealthSummary> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(`${baseUrl}/health`, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Server answered HTTP ${response.status}. Is this the VeriCheck backend?`);
    }
    const data = (await response.json()) as Record<string, unknown>;
    const providers: Record<string, boolean> = {};
    if (data.providers && typeof data.providers === 'object') {
      for (const [key, value] of Object.entries(data.providers as Record<string, unknown>)) {
        providers[key] = value === true;
      }
    }
    return {
      status: typeof data.status === 'string' ? data.status : 'unknown',
      modelAvailable:
        typeof data.model_available === 'boolean' ? data.model_available : null,
      searchConfigured:
        typeof data.search_configured === 'boolean' ? data.search_configured : null,
      providers,
    };
  } finally {
    clearTimeout(timer);
  }
}

function describeHealth(health: HealthSummary): string {
  const configured = Object.values(health.providers).filter(Boolean).length;
  const total = Object.keys(health.providers).length;
  const parts = [`Connected — backend status: ${health.status}.`];
  if (health.modelAvailable !== null) {
    parts.push(health.modelAvailable ? 'ML model loaded.' : 'ML model not loaded on the server yet.');
  }
  if (health.searchConfigured !== null) {
    parts.push(
      health.searchConfigured
        ? `Evidence search configured (${configured}/${total} providers).`
        : 'Evidence search is not configured on the server; verdicts may be Unverified.',
    );
  }
  return parts.join(' ');
}

function BackendSection({ disabled }: DisabledProps) {
  const t = useT();
  const dispatch = useAppDispatch();
  const { c } = useTheme();
  const storedUrl = useAppSelector(s => s.settings.backendUrl);
  const [input, setInput] = useState(() => storedUrl || getApiBaseUrl());
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);

  // Pick up the persisted override once, in case startup loading has not run.
  useEffect(() => {
    let active = true;
    loadPersistedApiBaseUrl()
      .then(url => {
        if (active) setInput(prev => (prev === DEFAULT_API_BASE_URL ? url : prev));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const validation = validateApiBaseUrl(input);
  const isHttp = input.trim().toLowerCase().startsWith('http://');

  const apply = async (value: string | null) => {
    setSaving(true);
    setFeedback(null);
    try {
      const applied = await setApiBaseUrl(value);
      dispatch(setBackendUrl(applied));
      setInput(applied);
      setFeedback({ kind: 'success', message: `Backend address saved: ${applied}` });
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Could not save the backend address.',
      });
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    if (!validation.ok) {
      setFeedback({ kind: 'error', message: validation.error });
      return;
    }
    setTesting(true);
    setFeedback(null);
    try {
      const health = await fetchHealth(validation.url);
      setFeedback({ kind: 'success', message: describeHealth(health) });
    } catch (error) {
      const aborted = error instanceof Error && error.name === 'AbortError';
      setFeedback({
        kind: 'error',
        message: aborted
          ? 'Connection timed out. Check the backend is running (uvicorn --host 0.0.0.0 --port 8000) and the address is right for this device.'
          : `Could not reach ${validation.url}. Check the backend is running and, on a physical device, that phone and computer share the same Wi-Fi.`,
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <Card>
      <View style={styles.group}>
        <Body muted>
          {t('Where the app sends verification requests. Default (Android emulator):')}{' '}
          {DEFAULT_API_BASE_URL}
        </Body>
        <PillRow>
          {BACKEND_PRESETS.map(preset => (
            <Pill
              key={preset.label}
              label={preset.label}
              selected={input.trim() === preset.url}
              onPress={() => {
                setInput(preset.url);
                setFeedback({ kind: 'success', message: preset.hint });
              }}
            />
          ))}
        </PillRow>
        <Field
          label={t('Backend URL')}
          value={input}
          onChangeText={value => {
            setInput(value);
            setFeedback(null);
          }}
          error={input.trim() && !validation.ok ? validation.error : undefined}
          editable={!disabled && !saving && !testing}
        />
        {isHttp ? (
          <Body muted>
            {t('Plain HTTP works only for local development (emulator, simulator or LAN). Production must use HTTPS; Android release builds block cleartext traffic.')}
          </Body>
        ) : null}
        <Feedback feedback={feedback} />
        <Btn
          title={t('Save backend address')}
          variant="secondary"
          disabled={disabled || !validation.ok}
          loading={saving}
          onPress={() => void apply(input)}
        />
        <Btn
          title={t('Test connection')}
          disabled={disabled || !validation.ok}
          loading={testing}
          onPress={() => void test()}
        />
        <Btn
          title={t('Reset to default')}
          variant="ghost"
          disabled={disabled}
          onPress={() => void apply(null)}
        />
        <Body muted style={{ color: c.muted }}>
          {t('No API key is entered here. Evidence-provider keys live only in the backend .env file.')}
        </Body>
      </View>
    </Card>
  );
}

function DataSection({ disabled }: DisabledProps) {
  const t = useT();
  const dispatch = useAppDispatch();
  const email = useAppSelector(s => s.auth.user?.email);
  const reportCount = useAppSelector(s => s.history.items.length);
  const savedCount = useAppSelector(s => s.history.bookmarkIds.length);
  const [clearing, setClearing] = useState(false);

  const clear = useCallback(async () => {
    setClearing(true);
    try {
      dispatch(clearHistory());
      if (email) await clearStoredHistory(email);
      Alert.alert(t('History cleared'), t('Saved reports, bookmarks, chat and drafts were removed from this device.'));
    } catch {
      Alert.alert(t('Could not clear history'), t('Please try again.'));
    } finally {
      setClearing(false);
    }
  }, [dispatch, email, t]);

  const confirmClear = () => {
    Alert.alert(
      t('Clear all history?'),
      t('This permanently removes saved reports, bookmarks, chat and drafts from this device. It cannot be undone.'),
      [
        { text: t('Cancel'), style: 'cancel' },
        { text: t('Clear all'), style: 'destructive', onPress: () => void clear() },
      ],
    );
  };

  return (
    <Card>
      <View style={styles.group}>
        <Body muted>
          {reportCount} {t('reports')} · {savedCount} {t('saved')} —{' '}
          {t('stored on this device only.')}
        </Body>
        <Btn
          title={t('Clear history')}
          variant="danger"
          disabled={disabled || reportCount === 0}
          loading={clearing}
          onPress={confirmClear}
        />
        <Body muted>
          {t('Legacy signal weights from earlier versions may still be stored locally, but they are not used: the backend decides verdicts from retrieved evidence and model analysis, not from client-side weights.')}
        </Body>
      </View>
    </Card>
  );
}

/** Real evidence providers implemented in the backend (config.py). */
const EVIDENCE_PROVIDERS: readonly { id: string; name: string; note: string }[] = [
  { id: 'google_fact_check', name: 'Google Fact Check Tools', note: 'Published fact-checks. The only fact-checking API used; key in backend .env.' },
  { id: 'tavily', name: 'Tavily', note: 'Web search for evidence; key in backend .env.' },
  { id: 'serper', name: 'Serper', note: 'Google search results; key in backend .env.' },
  { id: 'gdelt_cloud', name: 'GDELT Cloud', note: 'Global news monitoring; key in backend .env.' },
  { id: 'gdelt_doc', name: 'GDELT DOC API', note: 'Keyless official GDELT article search.' },
  { id: 'newsapi', name: 'NewsAPI.org', note: 'News headlines and articles; key in backend .env.' },
  { id: 'gnews', name: 'GNews', note: 'News search; key in backend .env.' },
  { id: 'newsdata', name: 'NewsData.io', note: 'News search; key in backend .env.' },
  { id: 'currents', name: 'Currents API', note: 'News search; key in backend .env.' },
  { id: 'world_news', name: 'World News API', note: 'News search; key in backend .env.' },
  { id: 'google_news_rss', name: 'Google News RSS', note: 'Keyless headlines (default locale en-PK / PK). Headline, link, source and time only.' },
  { id: 'google_alerts_rss', name: 'Google Alerts RSS', note: 'Optional private feed configured only via backend environment; never shown in the app.' },
];

export function SourcesScreen() {
  const t = useT();
  const [providers, setProviders] = useState<Record<string, boolean> | null>(null);
  const [reachable, setReachable] = useState<boolean | null>(null);

  // Live configured/not-configured status comes from the real /health
  // endpoint; if the backend is unreachable we say so instead of guessing.
  useEffect(() => {
    let active = true;
    getHealth()
      .then(health => {
        if (!active) return;
        setProviders(health.providers);
        setReachable(true);
      })
      .catch(() => {
        if (active) setReachable(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <Screen>
      <Card>
        <View style={styles.group}>
          <Body>
            {t('Evidence is retrieved by the backend from the providers below. Which ones actually run depends on the keys configured in the backend .env — keys are never stored in this app.')}
          </Body>
          <Body muted>
            {reachable === null
              ? t('Checking backend provider status…')
              : reachable
                ? t('Live status from your backend is shown next to each provider.')
                : t('Backend unreachable, so live provider status is unavailable. Check Profile → Backend server.')}
          </Body>
        </View>
      </Card>
      {EVIDENCE_PROVIDERS.map(provider => (
        <Card key={provider.id}>
          <View style={styles.group}>
            <Row>
              <Body style={styles.rowLabel}>{provider.name}</Body>
              {providers ? (
                <Body muted>{providers[provider.id] ? t('Configured') : t('Not configured')}</Body>
              ) : null}
            </Row>
            <Body muted>{t(provider.note)}</Body>
          </View>
        </Card>
      ))}
      <Card>
        <Body muted>
          {t('A provider being configured does not make every result reliable: check the publisher, date and original evidence linked in each report.')}
        </Body>
      </Card>
    </Screen>
  );
}

export function AboutScreen() {
  const t = useT();
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void import('react-native-device-info')
      .then(({ getVersion, getBuildNumber }) => {
        if (active) setVersion(`${getVersion()} (${getBuildNumber()})`);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <Screen>
      <H1>VeriCheck</H1>
      <Body muted>
        {version ? `${t('Version')} ${version}` : t('Version unavailable')}
      </Body>
      <Card>
        <View style={styles.group}>
          <Body style={{ fontWeight: '700' }}>{t('How it works')}</Body>
          <Body>
            {t('Claims are extracted from your text, ML models score the writing style, and the backend retrieves evidence from news and fact-check sources. Reliable evidence outweighs the model score; weak or conflicting evidence produces Unverified rather than a forced Real/Fake verdict.')}
          </Body>
        </View>
      </Card>
      <Card>
        <View style={styles.group}>
          <Body style={{ fontWeight: '700' }}>{t('Models and data — honest limits')}</Body>
          <Body>
            {t('Traditional and transformer models are trained on ISOT + WELFake and independently tested on LIAR for generalisation. Writing-style models can be wrong, especially on short, new or non-English claims, and a model probability is not factual certainty. Only models actually loaded on your backend are used; the app never substitutes a pretend result.')}
          </Body>
        </View>
      </Card>
      <Card>
        <View style={styles.group}>
          <Body style={{ fontWeight: '700' }}>{t('Local profile, demo content and chat')}</Body>
          <Body>
            {t('Accounts are local profiles stored on this device only — the backend has no auth yet and no email is sent. Sample claims and the Learn quiz are clearly labelled hypothetical/demo content, not live news. The chat assistant answers only from reports saved on this device; it is not live AI and does not run new fact-checks.')}
          </Body>
        </View>
      </Card>
      <Card>
        <Body muted>
          {t('AI verification is not a final determination of truth. Check important information against the linked reliable sources before sharing.')}
        </Body>
      </Card>
    </Screen>
  );
}

/**
 * Standalone settings screen (backend, appearance, notifications, data).
 * Profile embeds the same sections; this export exists so a Settings route
 * can be registered without duplicating UI.
 */
export function SettingsScreen() {
  return (
    <Screen>
      <BackendSection disabled={false} />
      <LanguageSection disabled={false} />
      <DiscussSection disabled={false} />
      <NotificationsSection disabled={false} />
      <DataSection disabled={false} />
    </Screen>
  );
}

export function ProfileScreen() {
  const t = useT();
  const { busy, confirmSignOut } = useSignOut();
  const { c } = useTheme();
  const { contentMaxWidth } = useResponsive();

  const renderItem = useCallback(
    ({ item }: { item: ProfileItem }) => {
      switch (item.id) {
        case 'account':
          return <AccountSection disabled={busy} />;
        case 'backend':
          return <BackendSection disabled={busy} />;
        case 'notifications':
          return <NotificationsSection disabled={busy} />;
        case 'language':
          return <LanguageSection disabled={busy} />;
        case 'discuss':
          return <DiscussSection disabled={busy} />;
        case 'data':
          return <DataSection disabled={busy} />;
        case 'permissions':
          return <PermissionsSection disabled={busy} />;
        case 'about':
          return <AboutSection disabled={busy} />;
        default:
          return null;
      }
    },
    [busy],
  );

  const renderSectionHeader = useCallback(
    ({ section }: { section: ProfileSection }) => (
      <View style={styles.sectionHeader} accessibilityRole="header">
        <Body>{t(section.title)}</Body>
      </View>
    ),
    [t],
  );

  return (
    <View style={[styles.flex, { backgroundColor: c.bg }]} pointerEvents={busy ? 'none' : 'auto'}>
      <SectionList<ProfileItem, SectionMeta>
        sections={SECTIONS}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        renderSectionHeader={renderSectionHeader}
        extraData={busy}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.content, { maxWidth: contentMaxWidth, width: '100%', alignSelf: 'center' }]}
        ListHeaderComponent={<ProfileHeader />}
        ListFooterComponent={
          <ListFooter busy={busy} onLogout={confirmSignOut} />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: space(16),
    paddingTop: space(16),
    paddingBottom: space(32),
  },
  sectionHeader: {
    paddingTop: space(20),
    paddingBottom: space(8),
  },
  footer: {
    paddingTop: space(24),
    gap: space(12),
  },
  dividerH: {
    height: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    marginVertical: space(10),
  },
  dividerV: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
  },
  navRow: {
    paddingVertical: space(6),
  },
  dimmed: {
    opacity: 0.5,
  },
  identity: {
    justifyContent: 'flex-start',
    gap: space(12),
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: brandColors.primary,
  },
  initials: {
    fontSize: 20,
    fontWeight: '700',
    color: brandColors.onPrimary,
  },
  details: {
    flex: 1,
    gap: space(2),
  },
  stats: {
    flexDirection: 'row',
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: space(2),
  },
  group: {
    gap: space(8),
  },
  field: {
    gap: space(4),
  },
  input: {
    minHeight: 44,
    paddingHorizontal: space(12),
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: space(8),
  },
  error: {
    color: brandColors.danger,
    fontSize: 13,
  },
  feedback: { fontSize: 13 },
  rowLabel: { flex: 1, flexShrink: 1 },
  badge: {
    paddingHorizontal: space(10),
    paddingVertical: space(2),
    borderRadius: space(12),
    borderWidth: StyleSheet.hairlineWidth,
  },
  linkButton: {
    alignSelf: 'flex-start',
    paddingVertical: space(4),
  },
});
