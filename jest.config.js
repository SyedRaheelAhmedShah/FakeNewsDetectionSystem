/**
 * Jest configuration (React Native 0.88 preset).
 * The preset already transforms react-native/@react-native packages; the
 * extra entries below cover navigation, icons and Redux packages that ship
 * untranspiled ESM in node_modules.
 */
module.exports = {
  preset: '@react-native/jest-preset',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|react-native-safe-area-context|react-native-screens|react-native-svg|react-native-keychain|react-native-permissions|react-native-device-info|react-native-image-picker|@react-native-documents|@react-native-async-storage|lucide-react-native|@reduxjs/toolkit|react-redux|redux|redux-thunk|reselect|immer)/)',
  ],
  // lucide-react-native ships .mjs; the preset transform only covers js/ts/tsx.
  transform: {
    '^.+\\.(js|ts|tsx|mjs)$': 'babel-jest',
    '^.+\\.(bmp|gif|jpg|jpeg|mp4|png|psd|svg|webp)$':
      require.resolve('@react-native/jest-preset/jest/assetFileTransformer.js'),
  },
  testPathIgnorePatterns: ['/node_modules/', '/android/', '/ios/'],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'mjs', 'json'],
};
