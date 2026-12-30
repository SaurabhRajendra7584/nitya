/* eslint-env jest */
/**
 * Jest mocks for native modules that have no implementation under Node.
 * Keeps the smoke test (rendering <App />) from crashing on require/boot.
 */

// op-sqlite: an in-memory no-op DB whose queries return empty result sets.
jest.mock('@op-engineering/op-sqlite', () => ({
  open: () => ({
    executeSync: () => ({rows: [], insertId: 0, rowsAffected: 0}),
    execute: async () => ({rows: [], insertId: 0, rowsAffected: 0}),
    close: () => {},
  }),
}));

// notifee: every call resolves/returns harmlessly; event subscriptions return
// an unsubscribe function so useEffect cleanup works.
jest.mock('@notifee/react-native', () => ({
  __esModule: true,
  default: {
    onForegroundEvent: () => () => {},
    onBackgroundEvent: () => {},
    requestPermission: async () => ({authorizationStatus: 1}),
    createChannels: async () => {},
    createChannel: async () => 'channel',
    createTriggerNotification: async () => 'notif',
    cancelTriggerNotification: async () => {},
    cancelTriggerNotifications: async () => {},
    cancelNotification: async () => {},
    getNotificationSettings: async () => ({android: {alarm: 1}}),
    openAlarmPermissionSettings: async () => {},
  },
  AlarmType: {SET_ALARM_CLOCK: 0, SET_EXACT_AND_ALLOW_WHILE_IDLE: 1},
  AndroidCategory: {ALARM: 'alarm', REMINDER: 'reminder'},
  AndroidVisibility: {PUBLIC: 1},
  AndroidNotificationSetting: {DISABLED: 0, ENABLED: 1, NOT_SUPPORTED: 2},
  RepeatFrequency: {DAILY: 1},
  AndroidImportance: {HIGH: 4, DEFAULT: 3},
  EventType: {DELIVERED: 3, PRESS: 1, ACTION_PRESS: 2},
  TriggerType: {TIMESTAMP: 0},
}));

// text-to-speech: no engine under test.
jest.mock('react-native-tts', () => ({
  __esModule: true,
  default: {
    getInitStatus: async () => 'success',
    speak: () => {},
  },
}));

// date picker: a trivial placeholder component.
jest.mock('@react-native-community/datetimepicker', () => 'DateTimePicker');

// react-native-screens: avoid touching the native screen manager under Node.
jest.mock('react-native-screens', () => {
  const actual = jest.requireActual('react-native-screens');
  return {...actual, enableScreens: () => {}};
});

// safe-area-context ships a ready-made jest mock.
jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);

// react-native-webview needs its native module; the editor screen is never rendered in the smoke test.
jest.mock('react-native-webview', () => ({WebView: 'WebView'}));
