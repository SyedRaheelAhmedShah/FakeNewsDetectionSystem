import React, { useMemo } from 'react';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import type { Theme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAppSelector } from '../store/hooks';
import { useTheme } from '../theme/index';
import SplashScreen from '../screens/onboarding/SplashScreen';
import OnboardingScreen from '../screens/onboarding/OnboardingScreen';
import LoginScreen from '../screens/auth/LoginScreen';
import SignupScreen from '../screens/auth/SignupScreen';
import ForgotPasswordScreen from '../screens/auth/ForgotPasswordScreen';
import OTPScreen from '../screens/auth/OTPScreen';
import ResetPasswordScreen from '../screens/auth/ResetPasswordScreen';
import { ResultChatScreen } from '../screens/chat/ChatScreen';
import ScanResultScreen from '../screens/scanner/ScanResultScreen';
import LearnScreen from '../screens/learn/LearnScreen';
import { SourcesScreen, AboutScreen } from '../screens/settings/SettingsScreens';
import AppShell from './AppShell';
import { linking } from './linking';
import { navigationRef } from './navigationRef';
import { ROUTES } from './routes';
import { useStackScreenOptions, useTitledScreenOptions } from './screenOptions';
import type { RootParamList } from './types';

const Stack = createNativeStackNavigator<RootParamList>();

type Phase = 'splash' | 'onboarding' | 'auth' | 'app';

/**
 * App flow, driven purely by Redux state (so logout automatically returns to Login):
 *   splash -> onboarding (first run) -> auth (login/signup/forgot/otp/reset) -> app (tabs + detail screens)
 * Each phase mounts only its own screens, so unauthenticated users can never reach app routes,
 * not even through a deep link.
 */
function usePhase(): Phase {
  const { splashDone, onboarded } = useAppSelector(s => s.settings);
  const loggedIn = useAppSelector(s => s.auth.isLoggedIn);
  const hydrated = useAppSelector(s => s.auth.hydrated);
  if (!splashDone || !hydrated) return 'splash';
  if (loggedIn) return 'app';
  return onboarded ? 'auth' : 'onboarding';
}

export default function RootNavigator() {
  const { c, isDark } = useTheme();
  const phase = usePhase();
  const screenOptions = useStackScreenOptions();
  const titled = useTitledScreenOptions();

  const navTheme = useMemo<Theme>(
    () => ({
      ...DefaultTheme,
      dark: isDark,
      colors: { ...DefaultTheme.colors, background: c.bg, card: c.surf, text: c.text, border: c.line, primary: c.pri },
    }),
    [c, isDark],
  );

  return (
    <NavigationContainer ref={navigationRef} theme={navTheme} linking={linking}>
      <Stack.Navigator screenOptions={screenOptions}>
        {phase === 'splash' && <Stack.Screen name={ROUTES.Splash} component={SplashScreen} />}

        {phase === 'onboarding' && <Stack.Screen name={ROUTES.Onboarding} component={OnboardingScreen} />}

        {phase === 'auth' && (
          <>
            {/* `pop` makes the logout transition feel like going back, not forward. */}
              <Stack.Screen name={ROUTES.Login} component={LoginScreen} options={{ animationTypeForReplace: 'pop' }} />
              <Stack.Group screenOptions={titled}>
              <Stack.Screen name={ROUTES.Signup} component={SignupScreen} />
              <Stack.Screen name={ROUTES.ForgotPassword} component={ForgotPasswordScreen} />
              <Stack.Screen name={ROUTES.OTP} component={OTPScreen} />
              <Stack.Screen name={ROUTES.ResetPassword} component={ResetPasswordScreen} />
            </Stack.Group>
          </>
        )}

        {phase === 'app' && (
          <>
            {/* The tab headers are always dark navy, so the status bar stays light in both themes. */}
            <Stack.Screen name={ROUTES.App} component={AppShell} options={{ statusBarStyle: 'light' }} />
            <Stack.Group screenOptions={titled}>
              <Stack.Screen name={ROUTES.ScanResult} component={ScanResultScreen} />
              <Stack.Screen name={ROUTES.ResultChat} component={ResultChatScreen} />
              <Stack.Screen name={ROUTES.Learn} component={LearnScreen} />
              <Stack.Screen name={ROUTES.Sources} component={SourcesScreen} />
              <Stack.Screen name={ROUTES.About} component={AboutScreen} />
            </Stack.Group>
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
