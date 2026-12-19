import { appConfig } from '../../config/app';
import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Weights } from '../../types/index';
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
  onboarded: boolean;
  splashDone: boolean;
}

type RestorePayload = Pick<
  SettingsState,
  'theme' | 'language' | 'notifications' | 'city' | 'autoVerify'
> &
  Partial<Pick<SettingsState, 'notificationPrefs' | 'homeCategory' | 'weights'>>;

const initialState: SettingsState = {
  ...appConfig.defaults,
  notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
  homeCategory: 'All',
  weights: DEFAULT_WEIGHTS,
  onboarded: false,
  splashDone: false,
};

const settingsSlice = createSlice({
  name: 'settings',
  initialState,
  reducers: {
    restorePreferences(s, a: PayloadAction<RestorePayload>) {
      const { notificationPrefs, ...rest } = a.payload;
      Object.assign(s, rest);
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
  setOnboarded,
  setSplashDone,
} = settingsSlice.actions;
export default settingsSlice.reducer;