/**
 * @format
 */

import { AppRegistry } from 'react-native';
import notifee from '@notifee/react-native';
import App from './App';
import { name as appName } from './app.json';
import { handleNotificationEvent } from './src/services/notifications';
import { initDatabase } from './src/db/database';
import { applyPendingWidgetActions } from './src/services/widgetActions';

// Must be registered here (outside the React tree) so Android can run it via a
// headless JS task even when the app has been fully killed/quit.
notifee.onBackgroundEvent(handleNotificationEvent);

// A task ticked on the home-screen widget is completed here, even with the app closed.
AppRegistry.registerHeadlessTask('WidgetDone', () => async () => {
  await initDatabase();
  await applyPendingWidgetActions();
});

AppRegistry.registerComponent(appName, () => App);
