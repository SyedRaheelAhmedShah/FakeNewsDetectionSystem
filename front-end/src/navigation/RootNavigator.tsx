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
import ResetPasswordScreen from '../screens/auth/ResetPasswordScreen';
import { ResultChatScreen } from '../screens/chat/ChatScreen';
import ScanResultScreen from '../screens/scanner/ScanResultScreen';
import LearnScreen from '../screens/learn/LearnScreen';
import TrendingScreen from '../screens/trending/TrendingScreen';
import { SourcesScreen, AboutScreen } from '../screens/settings/SettingsScreens';
import ExploreScreen from '../screens/explore/ExploreScreen';
import TimelineScreen from '../screens/explore/TimelineScreen';
import SourceProfileScreen from '../screens/explore/SourceProfileScreen';
import TopicsAlertsScreen from '../screens/explore/TopicsAlertsScreen';
import NotificationsScreen from '../screens/history/Notifications';
import SavedReportsScreen from '../screens/explore/SavedReportsScreen';
import HeatmapScreen from '../screens/explore/HeatmapScreen';
import ShareIntakeScreen from '../screens/explore/ShareIntakeScreen';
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
 *   splash -> onboarding (first run) -> auth (login/signup/forgot/reset) -> app (tabs + detail screens)
 * Each phase mounts only its own screens, so unauthenticated users can never reach app routes,
 * not even through a deep link.
 */
function usePhase(): Phase {
  const { splashDone, onboarded } = useAppSelector(s => s.settings);
  const loggedIn = useAppSelector(s => s.auth.isLoggedIn);
  const guestMode = useAppSelector(s => s.auth.guestMode);
  const hydrated = useAppSelector(s => s.auth.hydrated);
  if (!splashDone || !hydrated) return 'splash';
  if (loggedIn || guestMode) return 'app';
  // After onboarding the user continues as Guest (3 free searches).
  return onboarded ? 'app' : 'onboarding';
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
              <Stack.Screen name={ROUTES.ResetPassword} component={ResetPasswordScreen} />
            </Stack.Group>
          </>
        )}

        {phase === 'app' && (
          <>
            {/* The tab headers are always dark navy, so the status bar stays light in both themes. */}
            <Stack.Screen name={ROUTES.App} component={AppShell} options={{ statusBarStyle: 'light' }} />
            {/* Guest can sign up / log in from the limit prompt or Profile. */}
            <Stack.Screen name={ROUTES.Login} component={LoginScreen} />
            <Stack.Group screenOptions={titled}>
              <Stack.Screen name={ROUTES.Signup} component={SignupScreen} />
              <Stack.Screen name={ROUTES.ForgotPassword} component={ForgotPasswordScreen} />
              <Stack.Screen name={ROUTES.ResetPassword} component={ResetPasswordScreen} />
              <Stack.Screen name={ROUTES.ScanResult} component={ScanResultScreen} />
              <Stack.Screen name={ROUTES.ResultChat} component={ResultChatScreen} />
              <Stack.Screen name={ROUTES.Learn} component={LearnScreen} />
              {/* Stack screen (not a tab): reachable from Home / deep link vericheck://trending. */}
              <Stack.Screen name={ROUTES.Trending} component={TrendingScreen} options={{ title: 'Trending' }} />
              <Stack.Screen name={ROUTES.Sources} component={SourcesScreen} />
              <Stack.Screen name={ROUTES.About} component={AboutScreen} />
              <Stack.Screen name={ROUTES.Explore} component={ExploreScreen} options={{ title: 'Explore' }} />
              <Stack.Screen name={ROUTES.Timeline} options={{ title: 'Claim timeline' }}>
                {({ route }) => <TimelineScreen resultId={route.params.resultId} />}
              </Stack.Screen>
              <Stack.Screen name={ROUTES.SourceProfile} options={{ title: 'Source profile' }}>
                {({ route }) => <SourceProfileScreen domain={route.params.domain} />}
              </Stack.Screen>
              <Stack.Screen name={ROUTES.Topics} component={TopicsAlertsScreen} options={{ title: 'Topics & alerts' }} />
              <Stack.Screen name={ROUTES.Alerts} component={TopicsAlertsScreen} options={{ title: 'Alerts' }} />
              <Stack.Screen name={ROUTES.Notifications} component={NotificationsScreen} options={{ title: 'Notifications' }} />
              <Stack.Screen name={ROUTES.Saved} component={SavedReportsScreen} options={{ title: 'Saved reports' }} />
              <Stack.Screen name={ROUTES.Heatmap} component={HeatmapScreen} options={{ title: 'Misinformation heatmap' }} />
              <Stack.Screen name={ROUTES.ShareIntake} options={{ title: 'Verify shared content' }}>
                {({ route }) => <ShareIntakeScreen sharedText={route.params?.sharedText} />}
              </Stack.Screen>
            </Stack.Group>
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
