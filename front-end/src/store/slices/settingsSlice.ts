import { appConfig } from '../../config/app';
import { getApiBaseUrl } from '../../config';
import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Weights } from '../../types/index';
import type { DiscussLanguage, RadiusKm } from '../../types/discuss';
import { DEFAULT_WEIGHTS } from '../../constants/index';

export type NotificationKey =
  | 'verificationCompleted'
  | 'savedReportUpdates'
  | 'factCheckAlerts'
  | 'accountSecurity'
  | 'productUpdates';

export type NotificationPrefs = Record<NotificationKey, boolean>;

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  verificationCompleted: true,
  savedReportUpdates: true,
  factCheckAlerts: true,
  accountSecurity: true,
  productUpdates: false,
};

interface SettingsState {
  language: string;
  theme: 'light' | 'dark' | 'system';
  notifications: boolean;
  notificationPrefs: NotificationPrefs;
  city: string;
  homeCategory: string;
  autoVerify: boolean;
  weights: Weights;
  /** Backend origin shown in Settings. Changing it must go through
   *  config.setApiBaseUrl() for validation+persistence, then dispatch
   *  setBackendUrl with the returned URL (localPersistence also syncs). */
  backendUrl: string;
  onboarded: boolean;
  splashDone: boolean;
  /** Discuss: preferred AI-chat language ('auto' = detect from message). */
  chatLanguage: DiscussLanguage;
  /** Discuss: default Nearby radius in km. */
  defaultRadiusKm: RadiusKm;
  /** Discuss: translate comments automatically or only on tap. */
  translationMode: 'auto' | 'manual';
  /** Discuss: report ids the user follows for discussion alerts (local). */
  followedReportIds: string[];
}

type RestorePayload = Pick<
  SettingsState,
  'theme' | 'language' | 'notifications' | 'city' | 'autoVerify'
> &
  Partial<Pick<SettingsState, 'notificationPrefs' | 'homeCategory' | 'weights' | 'backendUrl' | 'chatLanguage' | 'defaultRadiusKm' | 'translationMode' | 'followedReportIds'>>;

const initialState: SettingsState = {
  ...appConfig.defaults,
  notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
  homeCategory: 'All',
  weights: DEFAULT_WEIGHTS,
  backendUrl: getApiBaseUrl(),
  onboarded: false,
  splashDone: false,
  chatLanguage: 'auto',
  defaultRadiusKm: 10,
  translationMode: 'manual',
  followedReportIds: [],
};

const settingsSlice = createSlice({
  name: 'settings',
  initialState,
  reducers: {
    restorePreferences(s, a: PayloadAction<RestorePayload>) {
      const { notificationPrefs, backendUrl, ...rest } = a.payload;
      Object.assign(s, rest);
      if (typeof backendUrl === 'string' && backendUrl) s.backendUrl = backendUrl;
      if (notificationPrefs) {
        s.notificationPrefs = { ...DEFAULT_NOTIFICATION_PREFS, ...notificationPrefs };
      }
    },
    setHomeCategory(s, a: PayloadAction<string>) { s.homeCategory = a.payload; },
    setCity(s, a: PayloadAction<string>) { s.city = a.payload; },
    setAutoVerify(s, a: PayloadAction<boolean>) { s.autoVerify = a.payload; },
    setNotifications(s, a: PayloadAction<boolean>) { s.notifications = a.payload; },
    setNotificationPref(s, a: PayloadAction<{ key: NotificationKey; value: boolean }>) {
      s.notificationPrefs[a.payload.key] = a.payload.value;
    },
    setLanguage(s, a: PayloadAction<string>) { s.language = a.payload; },
    setTheme(s, a: PayloadAction<'light' | 'dark' | 'system'>) { s.theme = a.payload; },
    setWeight(s, a: PayloadAction<{ key: keyof Weights; value: number }>) { s.weights[a.payload.key] = a.payload.value; },
    resetWeights(s) { s.weights = DEFAULT_WEIGHTS; },
    setBackendUrl(s, a: PayloadAction<string>) { s.backendUrl = a.payload; },
    setChatLanguage(s, a: PayloadAction<DiscussLanguage>) { s.chatLanguage = a.payload; },
    setDefaultRadiusKm(s, a: PayloadAction<RadiusKm>) { s.defaultRadiusKm = a.payload; },
    setTranslationMode(s, a: PayloadAction<'auto' | 'manual'>) { s.translationMode = a.payload; },
    toggleFollowReport(s, a: PayloadAction<string>) {
      s.followedReportIds = s.followedReportIds.includes(a.payload)
        ? s.followedReportIds.filter(id => id !== a.payload)
        : [a.payload, ...s.followedReportIds].slice(0, 100);
    },
    setOnboarded(s) { s.onboarded = true; },
    setSplashDone(s) { s.splashDone = true; },
  },
});

export const {
  restorePreferences,
  setCity,
  setHomeCategory,
  setAutoVerify,
  setNotifications,
  setNotificationPref,
  setLanguage,
  setTheme,
  setWeight,
  resetWeights,
  setBackendUrl,
  setChatLanguage,
  setDefaultRadiusKm,
  setTranslationMode,
  toggleFollowReport,
  setOnboarded,
  setSplashDone,
} = settingsSlice.actions;
export default settingsSlice.reducer;