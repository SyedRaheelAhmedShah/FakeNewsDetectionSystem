import { useCallback, useMemo } from 'react';
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { appConfig } from '../config/app';
import { useT } from '../hooks/useT';
import { tokens, useTheme } from '../theme';

type RouteTitleKey = keyof typeof appConfig.routes;

/** Base options for every stack screen; themed, no hard-coded colours. */
export function useStackScreenOptions(): NativeStackNavigationOptions {
  const { c, isDark } = useTheme();
  return useMemo(
    () => ({
      headerShown: false,
      statusBarStyle: isDark ? 'light' : 'dark',
      contentStyle: { backgroundColor: c.bg },
      headerStyle: { backgroundColor: c.surf },
      headerTintColor: c.pri,
      headerTitleStyle: { color: c.text, fontSize: tokens.type.subtitle, fontWeight: '700' },
    }),
    [c, isDark],
  );
}

/**
 * Options factory for screens that show a header. The title comes from
 * `appConfig.routes[routeName]` and is translated, so adding a screen needs no per-screen options.
 */
export function useTitledScreenOptions() {
  const t = useT();
  return useCallback(
    ({ route }: { route: { name: string } }): NativeStackNavigationOptions => {
      const key = route.name as RouteTitleKey;
      return { headerShown: true, title: t(appConfig.routes[key] ?? route.name) };
    },
    [t],
  );
}
