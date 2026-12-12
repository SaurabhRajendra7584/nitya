import React, {useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Linking, StatusBar, StyleSheet, Text, View} from 'react-native';
import {
  NavigationContainer,
  DarkTheme,
  createNavigationContainerRef,
} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import notifee from '@notifee/react-native';

import type {RootStackParamList} from './src/types';
import {initDatabase} from './src/db/database';
import {
  applyDailyDigest,
  handleNotificationEvent,
  rescheduleAllTaskNotifications,
  setUpNotifications,
} from './src/services/notifications';
import {syncWidget} from './src/services/widget';
import {openWallet} from './src/services/wallet';
import HomeScreen from './src/screens/HomeScreen';
import TaskFormScreen from './src/screens/TaskFormScreen';
import CategoriesScreen from './src/screens/CategoriesScreen';
import TimersScreen from './src/screens/TimersScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import StatsScreen from './src/screens/StatsScreen';
import {colors} from './src/utils/theme';

const Stack = createNativeStackNavigator<RootStackParamList>();
const navigationRef = createNavigationContainerRef<RootStackParamList>();

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.background,
    card: colors.surface,
    border: colors.border,
    text: colors.text,
    primary: colors.primary,
  },
};

/** Handles doit://add, doit://task/<id> (home-screen widget) and doit://wallet[/add] links. */
function routeDeepLink(url: string | null) {
  if (!url || !navigationRef.isReady()) {
    return;
  }
  if (url.startsWith('doit://add')) {
    navigationRef.navigate('TaskForm');
  } else if (url.startsWith('doit://wallet')) {
    openWallet(url.startsWith('doit://wallet/add'));
  } else {
    const match = /^doit:\/\/task\/(\d+)/.exec(url);
    if (match) {
      navigationRef.navigate('TaskForm', {taskId: parseInt(match[1], 10)});
    }
  }
}

function App() {
  const [ready, setReady] = useState(false);
  const [initFailed, setInitFailed] = useState(false);
  const pendingUrl = useRef<string | null>(null);

  useEffect(() => {
    (async () => {
      // The database is required; if it can't open, every screen would throw,
      // so surface a dedicated error state instead of a broken app.
      try {
        await initDatabase();
      } catch (err) {
        console.error('Failed to initialize database', err);
        setInitFailed(true);
        return;
      }
      // Notifications and the widget are bonuses — failing here shouldn't block the app.
      try {
        await setUpNotifications();
        await rescheduleAllTaskNotifications();
        await applyDailyDigest();
      } catch (err) {
        console.error('Failed to set up notifications', err);
      }
      syncWidget();
      pendingUrl.current = (await Linking.getInitialURL()) ?? null;
      setReady(true);
    })();

    const linkSub = Linking.addEventListener('url', ({url}) => routeDeepLink(url));
    const unsubscribe = notifee.onForegroundEvent(event => {
      handleNotificationEvent(event).catch(err =>
        console.error('Failed to handle notification event', err),
      );
    });
    return () => {
      linkSub.remove();
      unsubscribe();
    };
  }, []);

  if (initFailed) {
    return (
      <View style={styles.loading}>
        <Text style={styles.errorTitle}>Something went wrong</Text>
        <Text style={styles.errorText}>
          We couldn't start the app's storage. Please close and reopen Do-It.
        </Text>
      </View>
    );
  }

  if (!ready) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaProvider>
        <StatusBar barStyle="light-content" />
        <NavigationContainer
          theme={navTheme}
          ref={navigationRef}
          onReady={() => {
            routeDeepLink(pendingUrl.current);
            pendingUrl.current = null;
          }}>
          <Stack.Navigator
            screenOptions={{
              headerStyle: {backgroundColor: colors.surface},
              headerTintColor: colors.text,
              contentStyle: {backgroundColor: colors.background},
            }}>
            <Stack.Screen name="Home" component={HomeScreen} options={{headerShown: false}} />
            <Stack.Screen name="TaskForm" component={TaskFormScreen} options={{title: 'Task'}} />
            <Stack.Screen name="Categories" component={CategoriesScreen} options={{title: 'Categories'}} />
            <Stack.Screen name="Timers" component={TimersScreen} options={{title: 'Focus timers'}} />
            <Stack.Screen name="Profile" component={ProfileScreen} options={{title: 'Settings'}} />
            <Stack.Screen name="Stats" component={StatsScreen} options={{title: 'Insights'}} />
          </Stack.Navigator>
        </NavigationContainer>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    paddingHorizontal: 32,
  },
  errorTitle: {color: colors.text, fontSize: 18, fontWeight: '700', marginBottom: 8},
  errorText: {color: colors.textMuted, fontSize: 14, textAlign: 'center', lineHeight: 20},
});

export default App;
