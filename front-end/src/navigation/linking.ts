import type {LinkingOptions} from '@react-navigation/native';
import {appConfig} from '../config/app';
import type {RootParamList} from './types';

/**
 * Deep links, e.g. `vericheck://result/123` or `vericheck://app/history`.
 * ResetPassword is deliberately absent: it needs in-memory params (email /
 * reset token) and must only be reachable through the flow that created it.
 * Links to screens that are not mounted (e.g. a result while logged out) are ignored by the navigator.
 * Remember to register the scheme natively (Info.plist / AndroidManifest).
 */
export const linking: LinkingOptions<RootParamList> = {
  prefixes: [`${appConfig.deepLinkScheme}://`],
  config: {
    screens: {
      Login: 'login',
      Signup: 'signup',
      ForgotPassword: 'forgot-password',
      App: {
        path: 'app',
        screens: {
          Home: 'home',
          Scanner: 'verify',
          History: 'history',
          Chat: 'chat',
          Profile: 'profile',
        },
      },
      ScanResult: 'result/:resultId',
      ResultChat: 'result/:resultId/chat',
      Learn: 'learn',
      Trending: 'trending',
      Sources: 'sources',
      About: 'about',
      Explore: 'explore',
      Timeline: 'result/:resultId/timeline',
      SourceProfile: 'source/:domain',
      Topics: 'topics',
      Alerts: 'alerts',
      Saved: 'saved',
      Heatmap: 'heatmap',
      ShareIntake: 'share',
    },
  },
};
