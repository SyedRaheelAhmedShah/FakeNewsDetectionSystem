import ErrorBoundary from './components/common/ErrorBoundary';

import React, { useEffect, useState } from 'react';
import { Alert, StatusBar } from 'react-native';
import { Provider } from 'react-redux';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { restoreSession, storageErrorMessage } from './services/sessionStorage';
import { hydrationFinished, loginSuccess } from './store/slices/authSlice';
import { setOnboarded } from './store/slices/settingsSlice';
import { store } from './store/index';
import {useAppSelector} from './store/hooks';
import { useTheme } from './theme/index';
import {loadPreferences, loadHistory, startPersistence} from './services/localPersistence';
import RootNavigator from './navigation/RootNavigator';

function Themed() {
  const { isDark } = useTheme();
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isActive = true;
    const initializeSession = async () => {
      try {
        const { user, onboarded } = await restoreSession();

        await loadPreferences();
        if (user) await loadHistory(user.email);
        if (!isActive) return;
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
