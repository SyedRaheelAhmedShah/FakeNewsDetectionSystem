import ErrorBoundary from './components/common/ErrorBoundary';

import React, { useEffect, useState } from 'react';
import { Alert, StatusBar } from 'react-native';
import { Provider } from 'react-redux';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { restoreSession, clearSession, storageErrorMessage } from './services/sessionStorage';
import { hydrationFinished, loginSuccess, logout, setRememberedEmail } from './store/slices/authSlice';
import { setSessionExpiredHandler } from './services/api';
import { setOnboarded } from './store/slices/settingsSlice';
import { store } from './store/index';
import {useAppSelector} from './store/hooks';
import { useTheme } from './theme/index';
import {loadPreferences, loadHistory, startPersistence, clearStoredHistory} from './services/localPersistence';
import { getHttpStatus } from './utils/errors';
import RootNavigator from './navigation/RootNavigator';

function Themed() {
  const { isDark } = useTheme();
  const [retryKey, setRetryKey] = useState(0);

  // Definitive session loss (refresh rejected) anywhere in the app:
  // clear local user data and return to Login (RootNavigator phase switch).
  useEffect(() => {
    setSessionExpiredHandler(() => {
      const email = store.getState().auth.user?.email;
      if (!store.getState().auth.isLoggedIn) return;
      store.dispatch(logout());
      if (email) void clearStoredHistory(email).catch(() => {});
      Alert.alert('Session expired', 'Please sign in again.');
    });
    return () => setSessionExpiredHandler(null);
  }, []);

  useEffect(() => {
    let isActive = true;
    const initializeSession = async () => {
      try {
        const session = await restoreSession();
        const { onboarded, rememberedEmail } = session;
        let { user } = session;
        if (!user && session.sessionExpired) {
          Alert.alert('Session expired', 'Please sign in again.');
        } else if (!user && session.restoreError) {
          Alert.alert('Could not restore session', session.restoreError);
        }

        await loadPreferences();
        if (user) {
          try { await loadHistory(user.email); }
          catch (e) {
            if (getHttpStatus(e) !== 401) throw e;
            await clearSession();
            await clearStoredHistory(user.email);
            user = null;
            Alert.alert('Session expired', 'Please sign in again.');
          }
        }
        if (!isActive) return;
        store.dispatch(setRememberedEmail(rememberedEmail));
        if (onboarded) {
          store.dispatch(setOnboarded()) }
        if (user) {
          store.dispatch(loginSuccess(user)) }
        store.dispatch(hydrationFinished()) } 
        
      catch (error: unknown) {
        if (!isActive) return;
        const message = storageErrorMessage(error);
        console.warn('[Session initialization]', message);
        Alert.alert('Storage unavailable',message,[{
          text: 'Retry',
          onPress: () => setRetryKey(value => value + 1),
            }],
    { cancelable: false })}};
    void initializeSession();
    return () => {
      isActive = false;
    };
  }, [retryKey]);
  useEffect(() => startPersistence(), []);
  const loggedIn = useAppSelector(state => state.auth.isLoggedIn);
  const lightContent = loggedIn || isDark;
  return (
    <>
      <StatusBar
        barStyle={lightContent ? 'light-content' : 'dark-content'}
      />
      <RootNavigator />
    </>
  );
}
export default function App() {
  return (
    <Provider store={store}>
      <SafeAreaProvider>
        <ErrorBoundary><Themed /></ErrorBoundary>
      </SafeAreaProvider>
    </Provider>
  );
}
