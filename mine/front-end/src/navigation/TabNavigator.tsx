import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Home, Search, History, MessageCircle, User } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { appConfig } from '../config/app';
import { useT } from '../hooks/useT';
import { headerBg, tokens, useTheme } from '../theme';
import { useResponsive } from '../utils/responsive';
import HomeScreen from '../screens/home/HomeScreen';
import ScannerScreen from '../screens/scanner/ScannerScreen';
import HistoryScreen from '../screens/history/HistoryScreen';
import ChatScreen from '../screens/chat/ChatScreen';
import { ProfileScreen } from '../screens/settings/SettingsScreens';
import { TAB_ROUTES } from './routes';
import type { MainTabParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();

interface TabDefinition {
  name: keyof MainTabParamList;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  component: React.ComponentType<any>;
  icon: LucideIcon;
}

/** Add, remove or reorder tabs here only; titles come from appConfig.routes. */
const TABS: readonly TabDefinition[] = [
  { name: TAB_ROUTES.Home, component: HomeScreen, icon: Home },
  { name: TAB_ROUTES.Scanner, component: ScannerScreen, icon: Search },
  { name: TAB_ROUTES.History, component: HistoryScreen, icon: History },
  { name: TAB_ROUTES.Chat, component: ChatScreen, icon: MessageCircle },
  { name: TAB_ROUTES.Profile, component: ProfileScreen, icon: User },
];

const ICONS = Object.fromEntries(TABS.map(tab => [tab.name, tab.icon])) as Record<keyof MainTabParamList, LucideIcon>;

export default function TabNavigator() {
  const { c, isDark } = useTheme();
  const t = useT();
  const { isTablet } = useResponsive();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => {
        const Icon = ICONS[route.name];
        return {
          title: t(appConfig.routes[route.name]),
          tabBarHideOnKeyboard: true,
          tabBarActiveTintColor: c.pri,
          tabBarInactiveTintColor: c.muted,
          // Wide screens: icon and label side by side instead of stacked.
          tabBarLabelPosition: isTablet ? 'beside-icon' : 'below-icon',
          tabBarLabelStyle: { fontSize: tokens.type.small, fontWeight: '600' },
          tabBarStyle: { backgroundColor: c.surf, borderTopColor: c.line },
          tabBarIcon: ({ color, size, focused }) => (
            <Icon color={color} size={size} strokeWidth={focused ? tokens.stroke.active : tokens.stroke.regular} />
          ),
          headerStyle: { backgroundColor: headerBg(isDark) },
          headerTintColor: c.white,
          headerTitleStyle: { fontSize: tokens.type.subtitle, fontWeight: '700' },
        };
      }}
    >
      {TABS.map(tab => (
        <Tab.Screen key={tab.name} name={tab.name} component={tab.component} />
      ))}
    </Tab.Navigator>
  );
}
