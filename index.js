/**
 * @format
 */

import { AppRegistry } from 'react-native';
import notifee from '@notifee/react-native';
import App from './App';
import { name as appName } from './app.json';
import { handleNotificationEvent } from './src/services/notifications';

// Must be registered here (outside the React tree) so Android can run it via a
// headless JS task even when the app has been fully killed/quit.
notifee.onBackgroundEvent(handleNotificationEvent);

AppRegistry.registerComponent(appName, () => App);
