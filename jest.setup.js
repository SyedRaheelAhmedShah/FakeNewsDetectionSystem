/**
 * Global Jest mocks for native modules that have no JS implementation in the
 * test environment. These mocks only stand in for device storage / native
 * views in unit tests; they never fabricate verification results.
 */

// AsyncStorage: official in-memory mock shipped by the package.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Safe-area insets: official mock shipped by the package.
jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);

// Keychain: in-memory stand-in for the secure-storage API surface the app uses.
jest.mock('react-native-keychain', () => {
  const store = new Map();
  return {
    ACCESSIBLE: {WHEN_UNLOCKED: 'AccessibleWhenUnlocked'},
    setGenericPassword: jest.fn(async (username, password, options) => {
      store.set(options?.service ?? 'default', {username, password});
      return {service: options?.service ?? 'default', storage: 'mock'};
    }),
    getGenericPassword: jest.fn(async options => {
      return store.get(options?.service ?? 'default') ?? false;
    }),
    resetGenericPassword: jest.fn(async options => {
      store.delete(options?.service ?? 'default');
      return true;
    }),
    hasGenericPassword: jest.fn(async options =>
      store.has(options?.service ?? 'default'),
    ),
  };
});

// Screens/gesture native views are not needed for logic/component tests.
jest.mock('react-native-screens', () => {
  const React = require('react');
  const {View} = require('react-native');
  const passthrough = ({children, ...props}) =>
    React.createElement(View, props, children);
  return {
    enableScreens: jest.fn(),
    enableFreeze: jest.fn(),
    screensEnabled: () => true,
    Screen: passthrough,
    ScreenContainer: passthrough,
    NativeScreen: passthrough,
    NativeScreenContainer: passthrough,
    ScreenStack: passthrough,
    ScreenStackItem: passthrough,
    ScreenStackHeaderConfig: passthrough,
    ScreenStackHeaderLeftView: passthrough,
    ScreenStackHeaderRightView: passthrough,
    ScreenStackHeaderCenterView: passthrough,
    SearchBar: passthrough,
    FullWindowOverlay: passthrough,
  };
});

// Icons: render a placeholder instead of transforming lucide's ESM bundle.
jest.mock('lucide-react-native', () => {
  const React = require('react');
  const Icon = props => React.createElement('LucideIcon', props);
  return new Proxy(
    {__esModule: true, default: Icon},
    {get: (target, prop) => (prop in target ? target[prop] : Icon)},
  );
});
