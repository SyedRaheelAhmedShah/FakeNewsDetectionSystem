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
import { USE_MOCK } from '../../config';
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
} from '../../store/slices/settingsSlice';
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

type AckResponse = { ok: boolean };
type NameRequest = { name: string };
type PasswordRequest = { currentPassword: string; newPassword: string };

const accountApi = baseApi.injectEndpoints({
  endpoints: build => ({
    updateName: build.mutation<AckResponse, NameRequest>({
      query: body => ({ url: '/account/name', method: 'PATCH', body }),
    }),
    changePassword: build.mutation<AckResponse, PasswordRequest>({
      query: body => ({ url: '/account/password', method: 'POST', body }),
    }),
  }),
});

const { useUpdateNameMutation, useChangePasswordMutation } = accountApi;

type SectionKind =
  | 'account'
  | 'notifications'
  | 'language'
  | 'permissions'
  | 'about';

type ProfileItem = { id: SectionKind };
type SectionMeta = { key: SectionKind; title: string };
type ProfileSection = SectionListData<ProfileItem, SectionMeta>;

const SECTIONS: readonly ProfileSection[] = [
  { key: 'account', title: 'Your information', data: [{ id: 'account' }] },
  {
    key: 'notifications',
    title: 'Notifications',
    data: [{ id: 'notifications' }],
  },
  { key: 'language', title: 'Language & appearance', data: [{ id: 'language' }] },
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
const MIN_PASSWORD_LENGTH = 8;

function getInitials(name?: string | null, email?: string | null): string {
  const source = name?.trim() || email?.trim() || '';
  if (!source) return '?';
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  const first = parts[0]?.charAt(0) ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
  return (first + last).toUpperCase() || '?';
}

function getErrorStatus(error: unknown): number | undefined {
  if (typeof error === 'object' && error !== null && 'status' in error) {
    const status = (error as { status: unknown }).status;
    return typeof status === 'number' ? status : undefined;
  }
  return undefined;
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

type PasswordForm = { current: string; next: string; confirm: string };
type PasswordErrors = Partial<Record<keyof PasswordForm, string>>;

function validatePassword(form: PasswordForm): PasswordErrors {
  const errors: PasswordErrors = {};
  if (!form.current) errors.current = 'Enter your current password.';
  if (form.next.length < MIN_PASSWORD_LENGTH) {
    errors.next = 'Use at least 8 characters.';
  } else if (!/[A-Za-z]/.test(form.next) || !/\d/.test(form.next)) {
    errors.next = 'Include at least one letter and one number.';
  } else if (form.next === form.current) {
    errors.next = 'New password must differ from the current one.';
  }
  if (form.confirm !== form.next) errors.confirm = 'Passwords do not match.';
  return errors;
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
  const [updateName, { isLoading }] = useUpdateNameMutation();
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
    if (saving || isLoading || disabled || !user) return;
    const trimmed = name.trim();
    const problem = validateName(trimmed, currentName);
    if (problem) {
      setError(t(problem));
      return;
    }
    const generation = store.getState().auth.sessionGeneration;
    setSaving(true);
    try {
      if (USE_MOCK) {
        await saveSession({ ...user, name: trimmed });
      } else {
        const response = await updateName({ name: trimmed }).unwrap();
        if (!response?.ok) throw new Error('Name update not confirmed.');
        if (store.getState().auth.sessionGeneration !== generation) return;
        const saved = await saveSession({ ...user, name: trimmed });
        if (!saved) Alert.alert(t('Name updated'), t('Secure session could not be refreshed. Sign in again after restarting.'));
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
        editable={!disabled && !saving && !isLoading}
        autoComplete="name"
      />
      <Feedback feedback={feedback} />
      <Btn
        title={t('Save name')}
        variant="secondary"
        disabled={disabled}
        loading={saving || isLoading}
        onPress={submit}
      />
    </View>
  );
}

const EMPTY_PASSWORD_FORM: PasswordForm = { current: '', next: '', confirm: '' };

function ChangePasswordForm({ disabled }: DisabledProps) {
  const t = useT();
  const [changePassword, { isLoading }] = useChangePasswordMutation();
  const [form, setForm] = useState<PasswordForm>(EMPTY_PASSWORD_FORM);
  const [errors, setErrors] = useState<PasswordErrors>({});
  const [feedback, setFeedback] = useState<FeedbackState>(null);

  const update = (key: keyof PasswordForm) => (value: string) => {
    setForm(prev => ({ ...prev, [key]: value }));
    setErrors(prev => ({ ...prev, [key]: undefined }));
    setFeedback(null);
  };

  const submit = async () => {
    if (isLoading || disabled || USE_MOCK) return;
    const found = validatePassword(form);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }
    try {
      const response = await changePassword({
        currentPassword: form.current,
        newPassword: form.next,
      }).unwrap();
      if (!response?.ok) throw new Error('Password change not confirmed.');
      setForm(EMPTY_PASSWORD_FORM);
      setErrors({});
      setFeedback({ kind: 'success', message: t('Password updated.') });
    } catch (e) {
      const status = getErrorStatus(e);
      const wrongCurrent = status === 400;
      setFeedback({
        kind: 'error',
        message: t(
          wrongCurrent
            ? 'Current password is incorrect.'
            : status === 401 || status === 403
              ? 'Session expired or access denied. Sign in again.'
              : 'Could not change your password. Try again.',
        ),
      });
    }
  };

  const editable = !disabled && !isLoading;

  return (
    <View style={styles.group}>
      <Body>{t('Change password')}</Body>
      <Field
        label={t('Current password')}
        value={form.current}
        onChangeText={update('current')}
        error={errors.current ? t(errors.current) : undefined}
        secure
        editable={editable}
        autoComplete="current-password"
      />
      <Field
        label={t('New password')}
        value={form.next}
        onChangeText={update('next')}
        error={errors.next ? t(errors.next) : undefined}
        secure
        editable={editable}
        autoComplete="new-password"
      />
      <Field
        label={t('Confirm new password')}
        value={form.confirm}
        onChangeText={update('confirm')}
        error={errors.confirm ? t(errors.confirm) : undefined}
        secure
        editable={editable}
        autoComplete="new-password"
      />
      <Feedback feedback={feedback} />
      <Btn
        title={t('Update password')}
        variant="secondary"
        disabled={disabled}
        loading={isLoading}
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
        <Body muted>{t('Your email cannot be changed here.')}</Body>
      </View>
      <Divider />
      <ChangeNameForm disabled={disabled} />
      <Divider />
      {USE_MOCK ? <Body muted>{t('Password changes are unavailable in development preview.')}</Body> : <ChangePasswordForm disabled={disabled} />}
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
            'Development preview. AI verification is not a final determination of truth. Check important information against reliable sources.',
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
          'Reports, drafts and preferences are stored locally. Session tokens use secure storage. Password suggestions come from your device password manager.',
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

export function SourcesScreen() {
  const t = useT();

  return (
    <Screen>
      <Card>
        <Body>
          {t(
            'The trusted source directory is unavailable until evidence services are connected.',
          )}
        </Body>
      </Card>
    </Screen>
  );
}

export function AboutScreen() {
  const t = useT();

  return (
    <Screen>
      <H1>VeriCheck</H1>
      <Body>
        {t(
          'Development preview. AI verification is not a final determination of truth. Check important information against reliable sources.',
        )}
      </Body>
    </Screen>
  );
}

export function SettingsScreen() {
  const t = useT();

  return (
    <Screen>
      <Card>
        <Body>
          {t(
            'Detection engine settings are read-only. No trained model is connected.',
          )}
        </Body>
      </Card>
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
        case 'notifications':
          return <NotificationsSection disabled={busy} />;
        case 'language':
          return <LanguageSection disabled={busy} />;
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
