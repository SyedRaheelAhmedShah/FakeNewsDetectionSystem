const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * The app entry is index.js at the repo root; application code lives in
 * front-end/src. No custom resolver/watchFolders are needed for that layout
 * because front-end/ is inside the project root Metro already watches.
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
