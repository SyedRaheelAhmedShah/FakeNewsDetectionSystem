import type { MainTabParamList, RootParamList } from './types';

/**
 * Route names as constants: `navigate(ROUTES.Login)` is checked by the compiler,
 * and renaming a screen becomes a single-file change.
 */
export const ROUTES: { [K in keyof RootParamList]: K } = {
  Splash: 'Splash',
  Onboarding: 'Onboarding',
  Login: 'Login',
  Signup: 'Signup',
  ForgotPassword: 'ForgotPassword',
  ResetPassword: 'ResetPassword',
  OTP: 'OTP',
  App: 'App',
  ScanResult: 'ScanResult',
  ResultChat: 'ResultChat',
  Learn: 'Learn',
  Sources: 'Sources',
  About: 'About',
};

export const TAB_ROUTES: { [K in keyof MainTabParamList]: K } = {
  Home: 'Home',
  Scanner: 'Scanner',
  History: 'History',
  Chat: 'Chat',
  Profile: 'Profile',
};
