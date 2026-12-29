import React, {useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Alert, AppState, Linking, StatusBar, StyleSheet, Text, View} from 'react-native';
import {
  NavigationContainer,
  DefaultTheme,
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
import {syncAllTasksToCalendar} from './src/services/calendar';
import {applyPendingWidgetActions} from './src/services/widgetActions';
import {getLockConfig, noteBackground, setScribeUnlocked, shouldRelock} from './src/services/lock';
import LockScreen from './src/components/LockScreen';
import {openWallet} from './src/services/wallet';
import HomeScreen from './src/screens/HomeScreen';
import TaskFormScreen from './src/screens/TaskFormScreen';
import CategoriesScreen from './src/screens/CategoriesScreen';
import TimersScreen from './src/screens/TimersScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import StatsScreen from './src/screens/StatsScreen';
import JournalScreen from './src/screens/JournalScreen';
import HabitsScreen from './src/screens/HabitsScreen';
import PlanScreen from './src/screens/PlanScreen';
import ReviewScreen from './src/screens/ReviewScreen';
import BackupScreen from './src/screens/BackupScreen';
import JournalEntryScreen from './src/screens/JournalEntryScreen';
import {colors} from './src/utils/theme';

const Stack = createNativeStackNavigator<RootStackParamList>();
const navigationRef = createNavigationContainerRef<RootStackParamList>();

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: colors.background,
    card: colors.surface,
    border: colors.border,
    text: colors.text,
    primary: colors.primary,
  },
};

/** Makes Do-It (Home) or Scribe (Journal) the only screen, like switching bottom tabs. */
function showRoot(name: 'Home' | 'Journal') {
  navigationRef.resetRoot({index: 0, routes: [{name}]});
}

/** Handles doit://add, today, journal/scribe, task/<id> (widget) and doit://wallet[/add] links. */
function routeDeepLink(url: string | null) {
  if (!url || !navigationRef.isReady()) {
    return;
  }
  if (url.startsWith('doit://add')) {
    navigationRef.navigate('TaskForm');
  } else if (url.startsWith('doit://journal/new') || url.startsWith('doit://scribe/new')) {
    showRoot('Journal');
    navigationRef.navigate('JournalEntry');
  } else if (url.startsWith('doit://journal') || url.startsWith('doit://scribe')) {
    showRoot('Journal');
  } else if (url.startsWith('doit://share')) {
    const m = /[?&]text=([^&]*)/.exec(url);
    let text = '';
    try {
      text = m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : '';
    } catch {
      text = m ? m[1] : '';
    }
    if (text.trim()) {
      Alert.alert('Add to Nitya', text.length > 120 ? text.slice(0, 120) + '…' : text, [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Scribe note',
          onPress: () => {
            showRoot('Journal');
            navigationRef.navigate('JournalEntry', {sharedText: text});
          },
        },
        {text: 'Task', onPress: () => navigationRef.navigate('TaskForm', {prefillTitle: text.split('\n')[0].slice(0, 140)})},
      ]);
    }
  } else if (url.startsWith('doit://today')) {
    showRoot('Home');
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
  const [appLocked, setAppLocked] = useState(false);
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
      applyPendingWidgetActions();
      syncAllTasksToCalendar();
      pendingUrl.current = (await Linking.getInitialURL()) ?? null;
      try {
        setAppLocked((await getLockConfig()).app);
      } catch {}
      setReady(true);
    })();

    const linkSub = Linking.addEventListener('url', ({url}) => routeDeepLink(url));
    // Ticks made on the widget while the app was in the background.
    const appStateSub = AppState.addEventListener('change', state => {
      if (state === 'background') {
        noteBackground();
      } else if (state === 'active') {
        applyPendingWidgetActions();
        // Locks come back after the app has been away for a while.
        if (shouldRelock()) {
          setScribeUnlocked(false);
          getLockConfig()
            .then(cfg => setAppLocked(cfg.app))
            .catch(() => {});
        }
      }
    });
    const unsubscribe = notifee.onForegroundEvent(event => {
      handleNotificationEvent(event).catch(err =>
        console.error('Failed to handle notification event', err),
      );
    });
    return () => {
      linkSub.remove();
      appStateSub.remove();
      unsubscribe();
    };
  }, []);

  if (initFailed) {
    return (
      <View style={styles.loading}>
        <Text style={styles.errorTitle}>Something went wrong</Text>
        <Text style={styles.errorText}>
          We couldn't start the app's storage. Please close and reopen Nitya.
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
        <StatusBar barStyle="dark-content" />
        <NavigationContainer
          theme={navTheme}
          ref={navigationRef}
          onReady={() => {
            routeDeepLink(pendingUrl.current);
            pendingUrl.current = null;
          }}>
          <Stack.Navigator
            screenOptions={{
              headerStyle: {backgroundColor: colors.background},
              headerTintColor: colors.text,
              contentStyle: {backgroundColor: colors.background},
            }}>
            <Stack.Screen
              name="Home"
              component={HomeScreen}
              options={{headerShown: false, animation: 'fade'}}
            />
            <Stack.Screen name="TaskForm" component={TaskFormScreen} options={{title: 'Task'}} />
            <Stack.Screen name="Categories" component={CategoriesScreen} options={{title: 'Categories'}} />
            <Stack.Screen name="Timers" component={TimersScreen} options={{title: 'Focus timers'}} />
            <Stack.Screen name="Profile" component={ProfileScreen} options={{title: 'Settings'}} />
            <Stack.Screen name="Stats" component={StatsScreen} options={{title: 'Insights'}} />
            <Stack.Screen name="Habits" component={HabitsScreen} options={{title: 'Habits'}} />
            <Stack.Screen name="Plan" component={PlanScreen} options={{title: 'Plan my day'}} />
            <Stack.Screen name="Backup" component={BackupScreen} options={{title: 'Backup & restore'}} />
            <Stack.Screen name="Review" component={ReviewScreen} options={{title: 'Year in review'}} />
            <Stack.Screen
              name="Journal"
              component={JournalScreen}
              options={{title: 'Scribe', headerBackVisible: false, animation: 'fade'}}
            />
            <Stack.Screen
              name="JournalEntry"
              component={JournalEntryScreen}
              options={{title: 'Entry'}}
            />
          </Stack.Navigator>
        </NavigationContainer>
        {appLocked && (
          <LockScreen
            mode="unlock"
            onUnlocked={() => {
              setAppLocked(false);
              setScribeUnlocked(true);
            }}
          />
        )}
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
