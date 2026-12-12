module.exports = {
  preset: '@react-native/jest-preset',
  // /wallet is a separate Vite app with its own tooling.
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/wallet/'],
  modulePathIgnorePatterns: ['<rootDir>/wallet/'],
  setupFiles: [
    'react-native-gesture-handler/jestSetup',
    '<rootDir>/jest.setup.js',
  ],
  // The RN preset only transforms a handful of node_modules; the navigation,
  // gesture-handler and native-addon packages ship untransformed ESM, so add
  // them to the allow-list here.
  transformIgnorePatterns: [
    'node_modules/(?!(?:jest-)?@?react-native' +
      '|@react-native-community' +
      '|@react-navigation' +
      '|react-native-gesture-handler' +
      '|react-native-screens' +
      '|react-native-safe-area-context' +
      '|react-native-tts' +
      '|@op-engineering/op-sqlite' +
      '|@notifee/react-native' +
      ')/',
  ],
};
