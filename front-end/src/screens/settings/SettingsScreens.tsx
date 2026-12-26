import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  AppState,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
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
import {
  changePassword,
  deleteAccount,
  fetchAdminOverview,
  updateCredentials,
  updateProfileName,
} from '../../services/authService';
import { getErrorMessage } from '../../utils/errors';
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
import { baseApi } from '../../store/api/baseApi';
import { useT } from '../../hooks/useT';
type Translate = ReturnType<typeof useT>;

type SectionKind =
  | 'admin'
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
  { key: 'admin', title: 'Admin', data: [{ id: 'admin' }] },
  { key: 'account', title: 'Account', data: [{ id: 'account' }] },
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

/** Admin and Backend server sections are for Admin only. */
export function profileSectionsForRole(role: string | undefined) {
  return role === 'admin'
    ? SECTIONS
    : SECTIONS.filter(section => section.key !== 'admin' && section.key !== 'backend');
}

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

/** Avatar letter: G for Guest, else first letter of name or email. */
function getAvatarLetter(name?: string | null, email?: string | null): string {
  const source = name?.trim() || email?.trim() || '';
  return source ? source.charAt(0).toUpperCase() : 'G';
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
      // Revokes the refresh token on the server, then clears keychain.
      await clearSession();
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
      t('Local reports and drafts will be removed.'),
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

/** Top profile card: avatar letter and name only. Nothing else. */
function ProfileHeader() {
  const t = useT();
  const user = useAppSelector(s => s.auth.user);
  const name = user?.name?.trim() || (user ? user.email : t('Guest'));

  return (
    <Card>
      <Row style={styles.identity}>
        <View style={styles.avatar} accessibilityElementsHidden>
          <Text style={styles.initials}>
            {getAvatarLetter(user?.name, user?.email)}
          </Text>
        </View>
        <Body style={styles.profileName}>{name}</Body>
      </Row>
    </Card>
  );
}

type SettingRowProps = {
  label: string;
  value?: string;
  danger?: boolean;
  showArrow?: boolean;
  onPress?: () => void;
};

/** One clean tappable row: label left, value and > arrow right. */
function SettingRow({ label, value, danger = false, showArrow = true, onPress }: SettingRowProps) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.settingRow, pressed && styles.dimmed]}
    >
      <Text style={[styles.settingLabel, { color: danger ? c.bad : c.text }]}>{label}</Text>
      {value ? <Body muted>{value}</Body> : null}
      {showArrow ? <Body muted>{'>'}</Body> : null}
    </Pressable>
  );
}

function GroupCard({ title, children }: { title: string; children: React.ReactNode }) {
  const t = useT();
  const rows = React.Children.toArray(children);
  return (
    <View>
      <View style={styles.sectionHeader} accessibilityRole="header">
        <Body muted>{t(title)}</Body>
      </View>
      <Card>
        {rows.map((row, index) => (
          <React.Fragment key={index}>
            {index > 0 ? <Divider /> : null}
            {row}
          </React.Fragment>
        ))}
      </Card>
    </View>
  );
}

type SheetProps = {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
};

/** Simple bottom sheet used by the profile rows. */
function ProfileSheet({ visible, title, onClose, children }: SheetProps) {
  const t = useT();
  const { c } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.sheetBackdrop} onPress={onClose} accessibilityLabel={t('Close')} />
      <View style={[styles.sheet, { backgroundColor: c.bg }]}>
        <Row>
          <Body style={styles.sheetTitle}>{t(title)}</Body>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Close')}
            onPress={onClose}
            style={styles.sheetClose}
          >
            <Body muted>{'✕'}</Body>
          </Pressable>
        </Row>
        <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
      </View>
    </Modal>
  );
}

function OptionRow({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.settingRow, pressed && styles.dimmed]}
    >
      <Body style={styles.rowLabel}>{label}</Body>
      {selected ? <Body>{'✓'}</Body> : null}
    </Pressable>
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
      // Real server account: PATCH /auth/me updates the display name.
      const updated = await updateProfileName(trimmed);
      if (store.getState().auth.sessionGeneration !== generation) return;
      dispatch(updateUserName(updated.name));
      setName(updated.name);
      setFeedback({ kind: 'success', message: t('Name updated on your account.') });
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(err, t('Could not update your name. Try again.')),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.group}>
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

/** Change password for the logged-in User or Admin.
 *  Old password first, then new password, then confirm new password.
 *  The backend checks the old password; wrong old password = error,
 *  no change. Forgot the old password? Log out and use
 *  "Forgot password" on the Login screen (email code flow). */
function ChangePasswordForm({ onDone }: { onDone: () => void }) {
  const t = useT();
  const dispatch = useAppDispatch();
  const email = useAppSelector(s => s.auth.user?.email) ?? '';
  const [oldPassword, setOldPassword] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState>(null);

  const submit = async () => {
    if (busy) return;
    if (!oldPassword || !next || !confirm) {
      setFeedback({ kind: 'error', message: t('Fill all three fields.') });
      return;
    }
    if (next.length < appConfig.limits.passwordMin) {
      setFeedback({
        kind: 'error',
        message: t(`New password must be at least ${appConfig.limits.passwordMin} characters.`),
      });
      return;
    }
    if (next === oldPassword) {
      setFeedback({
        kind: 'error',
        message: t('New password must be different from the old password.'),
      });
      return;
    }
    if (next !== confirm) {
      setFeedback({ kind: 'error', message: t('Passwords do not match.') });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      // Backend verifies the old password first. It also revokes all
      // refresh tokens, so this device signs out and logs in again
      // with the new password.
      await changePassword(oldPassword, next);
      await clearSession();
      dispatch(logout());
      dispatch(baseApi.util.resetApiState());
      try { await clearStoredHistory(email); } catch { /* signed out anyway */ }
      onDone();
      Alert.alert(
        t('Password changed'),
        t('Sign in again with your new password.'),
      );
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(err, t('Old password is incorrect.')),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.group}>
      <Field label={t('Old password')} value={oldPassword} onChangeText={setOldPassword} secure editable={!busy} autoComplete="current-password" />
      <Field label={t('New password')} value={next} onChangeText={setNext} secure editable={!busy} autoComplete="new-password" />
      <Field label={t('Confirm new password')} value={confirm} onChangeText={setConfirm} secure editable={!busy} autoComplete="new-password" />
      <Body muted>{t('Forgot old password? Use Forgot password on Login.')}</Body>
      <Feedback feedback={feedback} />
      <Btn title={t('Change password')} loading={busy} onPress={() => void submit()} />
    </View>
  );
}


/** Delete account for the logged-in normal User. Password confirms.
 *  Admin has no Delete Account row, and the backend also blocks it. */
function DeleteAccountForm({ onDone }: { onDone: () => void }) {
  const t = useT();
  const dispatch = useAppDispatch();
  const email = useAppSelector(s => s.auth.user?.email) ?? '';
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState>(null);

  const submit = async () => {
    if (busy) return;
    if (!password) {
      setFeedback({ kind: 'error', message: t('Enter your password.') });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await deleteAccount(password);
      await clearSession();
      dispatch(logout());
      dispatch(baseApi.util.resetApiState());
      try { await clearStoredHistory(email); } catch { /* deleted anyway */ }
      onDone();
      Alert.alert(t('Account deleted'));
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(err, t('Password is incorrect.')),
      });
    } finally {
      setBusy(false);
    }
  };

  const confirm = () => {
    if (!password) {
      setFeedback({ kind: 'error', message: t('Enter your password.') });
      return;
    }
    Alert.alert(
      t('Delete account?'),
      t('This permanently deletes your account. This cannot be undone.'),
      [
        { text: t('Cancel'), style: 'cancel' },
        { text: t('Delete'), style: 'destructive', onPress: () => void submit() },
      ],
    );
  };

  return (
    <View style={styles.group}>
      <Body muted>{t('This permanently deletes your account. This cannot be undone.')}</Body>
      <Field label={t('Password')} value={password} onChangeText={setPassword} secure editable={!busy} autoComplete="current-password" />
      <Feedback feedback={feedback} />
      <Btn title={t('Delete Account')} variant="danger" loading={busy} onPress={confirm} />
    </View>
  );
}

/** Full-screen Profile section. Replaces Profile content, like a real
 *  app screen. Back returns to Profile. Used for Change Name,
 *  Change Password and Delete Account — not a bottom card. */
function ProfileSubScreen({
  title,
  onBack,
  children,
}: {
  title: string;
  onBack: () => void;
  children: React.ReactNode;
}) {
  const t = useT();
  const { c } = useTheme();
  const { contentMaxWidth } = useResponsive();
  return (
    <View style={[styles.flex, { backgroundColor: c.bg }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { maxWidth: contentMaxWidth, width: '100%', alignSelf: 'center' },
        ]}>
        <Row style={{ gap: space(8), paddingBottom: space(16) }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Back')}
            onPress={onBack}
            style={styles.sheetClose}>
            <Body style={{ fontSize: 20 }}>{'‹'}</Body>
          </Pressable>
          <Body style={styles.sheetTitle}>{t(title)}</Body>
        </Row>
        {children}
      </ScrollView>
    </View>
  );
}

/** Clean permission rows. Tapping a row opens the system settings. */
function PermissionsList() {
  const t = useT();
  const states = usePermissionStates();
  return (
    <View>
      {PERMISSION_ITEMS.map((item, index) => {
        const state = states[item.id];
        const unavailable = state === 'unavailable';
        return (
          <React.Fragment key={item.id}>
            {index > 0 ? <Divider /> : null}
            <SettingRow
              label={t(item.label)}
              value={t(BADGE_LABELS[state])}
              showArrow={!unavailable}
              onPress={unavailable ? undefined : () => openSettings(t)}
            />
          </React.Fragment>
        );
      })}
    </View>
  );
}

function AdminSection({ disabled }: DisabledProps) {
  const t = useT();
  const [counts, setCounts] = useState<string>('');
  const [current, setCurrent] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchAdminOverview()
      .then(o => { if (alive) setCounts(`${o.users} users · ${o.admins} admin · ${o.reports} reports`); })
      .catch(() => { if (alive) setCounts(''); });
    return () => { alive = false; };
  }, []);

  const save = async () => {
    if (saving || disabled) return;
    if (!current) { setFeedback({ kind: 'error', message: t('Enter your current password.') }); return; }
    if (!email.trim() && !password) {
      setFeedback({ kind: 'error', message: t('Enter a new email or a new password.') });
      return;
    }
    setSaving(true);
    try {
      await updateCredentials(current, email.trim() || undefined, password || undefined);
      setFeedback({ kind: 'success', message: t('Admin credentials updated. Log in again if asked.') });
      setCurrent(''); setEmail(''); setPassword('');
    } catch (err) {
      setFeedback({ kind: 'error', message: getErrorMessage(err, t('Could not update. Try again.')) });
    } finally { setSaving(false); }
  };

  return (
    <Card>
      <View style={styles.group}>
        <Body>{t('Admin only')}</Body>
        {counts ? <Body muted>{counts}</Body> : null}
        <Field label={t('Current password')} value={current} onChangeText={setCurrent}
          secure editable={!disabled && !saving} autoComplete="current-password" />
        <Field label={t('New email (optional)')} value={email} onChangeText={setEmail}
          editable={!disabled && !saving} />
        <Field label={t('New password (optional)')} value={password} onChangeText={setPassword}
          secure editable={!disabled && !saving} autoComplete="new-password" />
        <Feedback feedback={feedback} />
        <Btn title={t('Update admin credentials')} variant="secondary"
          disabled={disabled} loading={saving} onPress={save} />
      </View>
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
        <Body muted>{t('Nearby uses approximate area only, never exact location.')}</Body>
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
            {t('Urdu translation is partial.')}
          </Body>
        ) : null}
      </View>
    </Card>
  );
}

function openSettings(t: Translate) {
  Linking.openSettings().catch(() =>
    Alert.alert(t('Could not open settings'), t('Please try again.')),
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
        <Body muted>{DEFAULT_API_BASE_URL}</Body>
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
        {isHttp ? <Body muted>{t('HTTP is for local development only.')}</Body> : null}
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
      Alert.alert(t('History cleared'));
    } catch {
      Alert.alert(t('Could not clear history'), t('Please try again.'));
    } finally {
      setClearing(false);
    }
  }, [dispatch, email, t]);

  const confirmClear = () => {
    Alert.alert(
      t('Clear all history?'),
      t('This cannot be undone.'),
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
      </View>
    </Card>
  );
}

/** Real evidence providers implemented in the backend (config.py). */
const EVIDENCE_PROVIDERS: readonly { id: string; name: string; note: string }[] = [
  { id: 'google_fact_check', name: 'Google Fact Check Tools', note: 'Published fact-checks.' },
  { id: 'tavily', name: 'Tavily', note: 'Web search for evidence.' },
  { id: 'serper', name: 'Serper', note: 'Google search results.' },
  { id: 'gdelt_cloud', name: 'GDELT Cloud', note: 'Global news.' },
  { id: 'gdelt_doc', name: 'GDELT DOC API', note: 'News article search.' },
  { id: 'newsapi', name: 'NewsAPI.org', note: 'News headlines and articles.' },
  { id: 'gnews', name: 'GNews', note: 'News search.' },
  { id: 'newsdata', name: 'NewsData.io', note: 'News search.' },
  { id: 'currents', name: 'Currents API', note: 'News search.' },
  { id: 'world_news', name: 'World News API', note: 'News search.' },
  { id: 'google_news_rss', name: 'Google News RSS', note: 'Latest headlines.' },
  { id: 'google_alerts_rss', name: 'Google Alerts RSS', note: 'News alerts.' },
];

export function SourcesScreen() {
  const t = useT();
  const isAdmin = useAppSelector(s => s.auth.user?.role === 'admin');
  const [providers, setProviders] = useState<Record<string, boolean> | null>(null);
  const [reachable, setReachable] = useState<boolean | null>(null);

  // Live configured/not-configured status comes from the real /health
  // endpoint; if the backend is unreachable we say so instead of guessing.
  useEffect(() => {
    if (!isAdmin) return;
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
  }, [isAdmin]);

  return (
    <Screen>
      <Card>
        <View style={styles.group}>
          {isAdmin ? (
            <Body muted>
              {reachable === null
                ? t('Checking provider status…')
                : reachable
                  ? t('Live status is shown next to each provider.')
                  : t('Provider status is unavailable right now.')}
            </Body>
          ) : null}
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
          </View>
        </Card>
      ))}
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
            {t('Paste a claim. Weak evidence means Unverified.')}
          </Body>
        </View>
      </Card>
      <Card>
        <View style={styles.group}>
          <Body style={{ fontWeight: '700' }}>{t('Honest limits')}</Body>
          <Body>
            {t('Models can be wrong. Evidence matters more.')}
          </Body>
        </View>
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
  const role = useAppSelector(s => s.auth.user?.role);
  return (
    <Screen>
      {role === 'admin' ? <BackendSection disabled={false} /> : null}
      <LanguageSection disabled={false} />
      <DiscussSection disabled={false} />
      <NotificationsSection disabled={false} />
      <DataSection disabled={false} />
    </Screen>
  );
}

type ProfileSheetKind =
  | 'notifications'
  | 'language'
  | 'chat'
  | 'appearance'
  | 'permissions'
  | 'sources'
  | 'how';

export function ProfileScreen() {
  const t = useT();
  const nav = useNavigation<NativeStackNavigationProp<RootParamList>>();
  const dispatch = useAppDispatch();
  const user = useAppSelector(s => s.auth.user);
  const isAdmin = user?.role === 'admin';
  const language = useAppSelector(s => s.settings.language);
  const theme = useAppSelector(s => s.settings.theme);
  const chatLanguage = useAppSelector(s => s.settings.chatLanguage);
  const defaultRadiusKm = useAppSelector(s => s.settings.defaultRadiusKm);
  const translationMode = useAppSelector(s => s.settings.translationMode);
  const notificationsOn = useAppSelector(s => s.settings.notifications);
  const notificationPrefs = useAppSelector(s => s.settings.notificationPrefs);
  const { busy, confirmSignOut } = useSignOut();
  const { c } = useTheme();
  const { contentMaxWidth } = useResponsive();
  const [sheet, setSheet] = useState<ProfileSheetKind | null>(null);
  const [page, setPage] = useState<'name' | 'password' | 'delete' | null>(null);
  const [providers, setProviders] = useState<Record<string, boolean> | null>(null);
  const closeSheet = useCallback(() => setSheet(null), []);

  // Provider configured status is Admin-only, loaded when sources open.
  useEffect(() => {
    if (sheet !== 'sources' || !isAdmin) return;
    let alive = true;
    getHealth()
      .then(health => { if (alive) setProviders(health.providers); })
      .catch(() => { if (alive) setProviders(null); });
    return () => { alive = false; };
  }, [sheet, isAdmin]);

  const languageLabel =
    appConfig.languages.find(option => option.code === language)?.label ?? language;
  const chatLabel =
    DISCUSS_LANGUAGES.find(option => option.code === chatLanguage)?.label ?? chatLanguage;
  const themeLabel = theme.charAt(0).toUpperCase() + theme.slice(1);

  // Guest must log in or sign up before account changes.
  const openAccountPage = (kind: 'name' | 'password' | 'delete') => {
    if (user) {
      setPage(kind);
      return;
    }
    Alert.alert(t('Log in to continue'), t('Please log in or sign up first.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Log in'), onPress: () => nav.navigate('Login') },
      { text: t('Sign up'), onPress: () => nav.navigate('Signup') },
    ]);
  };

  const confirmClearHistory = () => {
    Alert.alert(
      t('Clear history?'),
      t('Local history will be removed.'),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Clear'),
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                dispatch(clearHistory());
                if (user?.email) await clearStoredHistory(user.email);
                Alert.alert(t('History cleared'));
              } catch {
                Alert.alert(t('Could not clear history'), t('Please try again.'));
              }
            })();
          },
        },
      ],
    );
  };

  if (page === 'name') {
    return (
      <ProfileSubScreen title="Change Name" onBack={() => setPage(null)}>
        <ChangeNameForm disabled={busy} />
      </ProfileSubScreen>
    );
  }
  if (page === 'password') {
    return (
      <ProfileSubScreen title="Change Password" onBack={() => setPage(null)}>
        <ChangePasswordForm onDone={() => setPage(null)} />
      </ProfileSubScreen>
    );
  }
  if (page === 'delete') {
    return (
      <ProfileSubScreen title="Delete Account" onBack={() => setPage(null)}>
        <DeleteAccountForm onDone={() => setPage(null)} />
      </ProfileSubScreen>
    );
  }

  return (
    <View style={[styles.flex, { backgroundColor: c.bg }]} pointerEvents={busy ? 'none' : 'auto'}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { maxWidth: contentMaxWidth, width: '100%', alignSelf: 'center' },
        ]}
      >
        <ProfileHeader />

        <GroupCard title="PREFERENCES">
          <SettingRow label={t('Notifications')} onPress={() => setSheet('notifications')} />
          <SettingRow label={t('App Language')} value={languageLabel} onPress={() => setSheet('language')} />
          <SettingRow label={t('AI Chat')} value={t(chatLabel)} onPress={() => setSheet('chat')} />
          <SettingRow label={t('Appearance')} value={t(themeLabel)} onPress={() => setSheet('appearance')} />
        </GroupCard>

        <GroupCard title="PRIVACY & DATA">
          <SettingRow label={t('Change Name')} onPress={() => openAccountPage('name')} />
          <SettingRow label={t('Change Password')} onPress={() => openAccountPage('password')} />
          <SettingRow label={t('App Permissions')} onPress={() => setSheet('permissions')} />
          <SettingRow label={t('Clear History')} danger onPress={confirmClearHistory} />
          {user && !isAdmin ? (
            <SettingRow label={t('Delete Account')} danger onPress={() => openAccountPage('delete')} />
          ) : null}
        </GroupCard>

        <GroupCard title="ABOUT">
          <SettingRow label={t('Trusted Sources')} onPress={() => setSheet('sources')} />
          <SettingRow label={t('How VeriCheck Works')} onPress={() => setSheet('how')} />
          <SettingRow label={t('Version')} value="1.0 (1)" showArrow={false} />
        </GroupCard>

        {isAdmin ? (
          <View>
            <View style={styles.sectionHeader} accessibilityRole="header">
              <Body muted>{t('ADMIN')}</Body>
            </View>
            <AdminSection disabled={busy} />
            <View style={styles.adminGap} />
            <BackendSection disabled={busy} />
          </View>
        ) : null}

        <View style={styles.footer}>
          {user ? (
            <Btn title={t('Log out')} variant="danger" loading={busy} onPress={confirmSignOut} />
          ) : (
            <Row style={styles.authButtons}>
              <Btn
                title={t('Log in')}
                variant="secondary"
                style={styles.authButton}
                onPress={() => nav.navigate('Login')}
              />
              <Btn
                title={t('Sign up')}
                style={styles.authButton}
                onPress={() => nav.navigate('Signup')}
              />
            </Row>
          )}
        </View>
      </ScrollView>

      <ProfileSheet visible={sheet === 'notifications'} title="Notifications" onClose={closeSheet}>
        <View style={styles.group}>
          <Row>
            <Body style={styles.rowLabel}>{t('Pause all notifications')}</Body>
            <Switch
              accessibilityLabel={t('Pause all notifications')}
              value={!notificationsOn}
              onValueChange={value => { dispatch(setNotifications(!value)); }}
            />
          </Row>
          {NOTIFICATION_ITEMS.map(item => (
            <Row key={item.key}>
              <Body style={styles.rowLabel}>{t(item.label)}</Body>
              <Switch
                accessibilityLabel={t(item.label)}
                disabled={!notificationsOn}
                value={notificationPrefs[item.key]}
                onValueChange={value => { dispatch(setNotificationPref({ key: item.key, value })); }}
              />
            </Row>
          ))}
        </View>
      </ProfileSheet>

      <ProfileSheet visible={sheet === 'language'} title="App Language" onClose={closeSheet}>
        {appConfig.languages.map(option => (
          <OptionRow
            key={option.code}
            label={option.label}
            selected={language === option.code}
            onPress={() => { dispatch(setLanguage(option.code)); closeSheet(); }}
          />
        ))}
        {language === 'ur' ? (
          <Body muted>{t('Urdu translation is partial.')}</Body>
        ) : null}
      </ProfileSheet>

      <ProfileSheet visible={sheet === 'chat'} title="AI Chat" onClose={closeSheet}>
        <Body muted>{t('Chat language')}</Body>
        {DISCUSS_LANGUAGES.map(option => (
          <OptionRow
            key={option.code}
            label={option.label}
            selected={chatLanguage === option.code}
            onPress={() => dispatch(setChatLanguage(option.code))}
          />
        ))}
        <Body muted>{t('Default nearby radius')}</Body>
        {RADIUS_OPTIONS_KM.map(option => (
          <OptionRow
            key={option}
            label={`${option} km`}
            selected={defaultRadiusKm === option}
            onPress={() => dispatch(setDefaultRadiusKm(option))}
          />
        ))}
        <Body muted>{t('Comment translation')}</Body>
        <OptionRow
          label={t('On tap')}
          selected={translationMode === 'manual'}
          onPress={() => dispatch(setTranslationMode('manual'))}
        />
        <OptionRow
          label={t('Automatic')}
          selected={translationMode === 'auto'}
          onPress={() => dispatch(setTranslationMode('auto'))}
        />
      </ProfileSheet>

      <ProfileSheet visible={sheet === 'appearance'} title="Appearance" onClose={closeSheet}>
        {appConfig.themes.map(value => (
          <OptionRow
            key={value}
            label={t(value.charAt(0).toUpperCase() + value.slice(1))}
            selected={theme === value}
            onPress={() => { dispatch(setTheme(value)); closeSheet(); }}
          />
        ))}
      </ProfileSheet>

      <ProfileSheet visible={sheet === 'permissions'} title="App Permissions" onClose={closeSheet}>
        <PermissionsList />
      </ProfileSheet>

      <ProfileSheet visible={sheet === 'sources'} title="Trusted Sources" onClose={closeSheet}>
        <View style={styles.group}>
          {EVIDENCE_PROVIDERS.map(provider => (
            <Row key={provider.id}>
              <Body style={styles.rowLabel}>{provider.name}</Body>
              {isAdmin && providers ? (
                <Body muted>{providers[provider.id] ? t('Configured') : t('Not configured')}</Body>
              ) : null}
            </Row>
          ))}
        </View>
      </ProfileSheet>

      <ProfileSheet visible={sheet === 'how'} title="How VeriCheck Works" onClose={closeSheet}>
        <View style={styles.group}>
          <Body>
            {t('Paste a claim. VeriCheck searches sources and shows evidence. Weak evidence means Unverified.')}
          </Body>
        </View>
      </ProfileSheet>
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
  profileName: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(8),
    minHeight: 44,
    paddingVertical: space(6),
  },
  settingLabel: {
    flex: 1,
    fontSize: 15,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    maxHeight: '85%',
    borderTopLeftRadius: space(20),
    borderTopRightRadius: space(20),
    paddingHorizontal: space(20),
    paddingTop: space(16),
    paddingBottom: space(28),
    gap: space(12),
  },
  sheetTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '700',
  },
  sheetClose: {
    padding: space(8),
  },
  authButtons: {
    gap: space(12),
  },
  authButton: {
    flex: 1,
  },
  adminGap: {
    height: space(12),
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
});
