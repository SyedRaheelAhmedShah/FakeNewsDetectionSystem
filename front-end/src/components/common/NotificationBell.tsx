import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Bell } from 'lucide-react-native';
import type { RootParamList } from '../../navigation/types';
import { useAppSelector } from '../../store/hooks';
import {
  fetchServerNotifications, tryRegisterForPush,
} from '../../services/accountSync';
import { useTheme } from '../../theme/index';

/**
 * Bell with unread badge (v9, visibility fixed v12). Polls in-app
 * notifications while the app is open (on focus + every 15s).
 * Reply/like notifications for your comments appear here. Phone push
 * needs Firebase setup; the guarded registration below no-ops until
 * then.
 *
 * The Home header bar is always dark navy in both themes, so the bell
 * must be white. It used the theme text colour before, which is the
 * same dark navy in light theme, so the bell was invisible. The bell
 * shows for Guest too; tapping it as Guest asks to log in.
 */
export default function NotificationBell() {
  const { c } = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootParamList>>();
  const loggedIn = useAppSelector(s => s.auth.isLoggedIn);
  const [unread, setUnread] = useState(0);

  const load = useCallback(async () => {
    if (!loggedIn) {
      setUnread(0);
      return;
    }
    try {
      const notes = await fetchServerNotifications();
      setUnread(notes.filter(n => !n.isRead).length);
    } catch {
      // Backend offline: keep last badge, no error UI in header.
    }
  }, [loggedIn]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  useEffect(() => {
    if (!loggedIn) return;
    void tryRegisterForPush();
    const timer = setInterval(() => { void load(); }, 15000);
    return () => clearInterval(timer);
  }, [loggedIn, load]);

  const onPress = () => {
    if (loggedIn) {
      nav.navigate('Notifications');
      return;
    }
    Alert.alert('Log in', 'Log in to see notifications.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log in', onPress: () => nav.navigate('Login') },
    ]);
  };

  return (
    <Pressable
      testID="notification-bell"
      accessibilityRole="button"
      accessibilityLabel={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      onPress={onPress}
      style={{
        width: 40, height: 40, alignItems: 'center', justifyContent: 'center',
      }}>
      <Bell color={c.white} size={24} />
      {unread > 0 ? (
        <View
          style={{
            position: 'absolute', top: 2, right: 2, minWidth: 18, height: 18,
            borderRadius: 9, backgroundColor: c.bad, alignItems: 'center',
            justifyContent: 'center', paddingHorizontal: 4,
          }}>
          <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>
            {unread > 99 ? '99+' : String(unread)}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
