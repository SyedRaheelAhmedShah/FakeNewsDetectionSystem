import type {
  CompositeScreenProps,
  NavigationProp,
  NavigatorScreenParams,
  ParamListBase,
} from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

export type Nav = NavigationProp<ParamListBase>;

export type AuthParamList = {
  // devResetCode only in explicit backend local-dev mode; in-memory only.
  ResetPassword: { email?: string; devResetCode?: string } | undefined;
  Login: undefined;
  Signup: undefined;
  ForgotPassword: undefined;
};

export type MainTabParamList = {
  Home: undefined;
  Scanner: { claim?: string; requestId?: number } | undefined;
  History: undefined;
  Chat: undefined;
  Profile: undefined;
};

export type RootParamList = AuthParamList & {
  Splash: undefined;
  Onboarding: undefined;
  App: NavigatorScreenParams<MainTabParamList> | undefined;
  ResultChat: { resultId: string };
  ScanResult: { resultId: string };
  Learn: undefined;
  Trending: undefined;
  Sources: undefined;
  About: undefined;
  Explore: undefined;
  Timeline: { resultId: string };
  SourceProfile: { domain: string };
  Topics: undefined;
  Alerts: undefined;
  Notifications: undefined;
  Saved: undefined;
  Heatmap: undefined;
  ShareIntake: { sharedText?: string } | undefined;
};

/** Props for any screen registered on the root stack. */
export type RootScreenProps<T extends keyof RootParamList> = NativeStackScreenProps<RootParamList, T>;
/** Props for the auth flow screens. */
export type AuthScreenProps<T extends keyof AuthParamList> = NativeStackScreenProps<AuthParamList, T>;
/** Props for a tab screen, with access to root-stack navigation as well. */
export type TabScreenProps<T extends keyof MainTabParamList> = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, T>,
  NativeStackScreenProps<RootParamList>
>;

// Makes `useNavigation()` / `navigationRef` aware of every route app-wide.
type AppRootParamList = RootParamList;
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace ReactNavigation {
    // eslint-disable-next-line @typescript-eslint/no-empty-interface
    interface RootParamList extends AppRootParamList {}
  }
}
