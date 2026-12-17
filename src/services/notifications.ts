import notifee, {
  AlarmType,
  AndroidCategory,
  AndroidImportance,
  AndroidNotificationSetting,
  AndroidVisibility,
  EventType,
  RepeatFrequency,
  TriggerType,
  type Event as NotifeeEvent,
} from '@notifee/react-native';
import Tts from 'react-native-tts';
import {completeTask, getSetting, getTasks, snoozeTask} from '../db/database';
import type {AlertStyle, Task} from '../types';
import {syncTaskToCalendar} from './calendar';
import {syncWidget} from './widget';

const DEADLINE_CHANNEL_ID = 'deadlines';
const ALARM_CHANNEL_ID = 'alarms';
const TIMER_CHANNEL_ID = 'timers';
const DIGEST_CHANNEL_ID = 'digest';

export const SNOOZE_MINUTES = 10;
export const DIGEST_SETTING_KEY = 'digestHour'; // '' / null = off, else 0-23
const DIGEST_NOTIFICATION_ID = 'daily-digest';

let ttsReady = false;

async function ensureTts(): Promise<void> {
  if (ttsReady) {
    return;
  }
  try {
    await Tts.getInitStatus();
    ttsReady = true;
  } catch {
    // No TTS engine available on this device - speak() below just becomes a no-op.
  }
}

export async function speak(text: string): Promise<void> {
  await ensureTts();
  try {
    Tts.speak(text);
  } catch {
    // Speech is a bonus on top of the notification, never block on it failing.
  }
}

export async function setUpNotifications(): Promise<void> {
  await notifee.requestPermission();
  await notifee.createChannels([
    {
      id: DEADLINE_CHANNEL_ID,
      name: 'Task reminders',
      importance: AndroidImportance.HIGH,
      sound: 'default',
      vibration: true,
    },
    {
      id: ALARM_CHANNEL_ID,
      name: 'Alarms (keep ringing)',
      description: 'Loud, persistent alerts that ring until you act on them.',
      importance: AndroidImportance.HIGH,
      sound: 'default',
      vibration: true,
      vibrationPattern: [300, 700, 300, 700],
      visibility: AndroidVisibility.PUBLIC,
    },
    {
      id: TIMER_CHANNEL_ID,
      name: 'Timers',
      importance: AndroidImportance.HIGH,
      sound: 'default',
    },
    {
      id: DIGEST_CHANNEL_ID,
      name: 'Daily summary',
      importance: AndroidImportance.DEFAULT,
    },
  ]);
}

/** False when Android 12+ has "Alarms & reminders" switched off for the app. */
export async function canScheduleExactAlarms(): Promise<boolean> {
  try {
    const settings = await notifee.getNotificationSettings();
    return settings.android.alarm !== AndroidNotificationSetting.DISABLED;
  } catch {
    return true;
  }
}

export async function openExactAlarmSettings(): Promise<void> {
  await notifee.openAlarmPermissionSettings();
}

async function getUserName(): Promise<string> {
  const name = await getSetting('userName');
  return name && name.trim() ? name.trim() : 'Hey';
}

export async function cancelTaskNotifications(taskId: number): Promise<void> {
  await notifee.cancelNotification(`task-${taskId}-due`); // clears a ringing alarm too
  await notifee.cancelTriggerNotifications([`task-${taskId}-due`, `task-${taskId}-lead`]);
}

interface NotifiableTask {
  id: number;
  title: string;
  dueDate: string | null;
  reminderLeadMinutes: number | null;
  status: string;
  alertStyle?: AlertStyle;
}

function androidConfig(task: NotifiableTask, kind: 'due' | 'lead') {
  const isAlarm = task.alertStyle === 'alarm' && kind === 'due';
  return {
    channelId: isAlarm ? ALARM_CHANNEL_ID : DEADLINE_CHANNEL_ID,
    importance: AndroidImportance.HIGH,
    pressAction: {id: 'default'},
    category: isAlarm ? AndroidCategory.ALARM : AndroidCategory.REMINDER,
    ...(isAlarm ? {ongoing: true, loopSound: true, autoCancel: false} : {}),
    actions: [
      {title: 'Done', pressAction: {id: 'done'}},
      {title: `Snooze ${SNOOZE_MINUTES}m`, pressAction: {id: 'snooze'}},
    ],
  };
}

export async function scheduleTaskNotifications(task: NotifiableTask): Promise<void> {
  await cancelTaskNotifications(task.id);
  if (!task.dueDate || task.status === 'done') {
    return;
  }

  const dueTime = new Date(task.dueDate).getTime();
  const now = Date.now();
  const name = await getUserName();

  if (dueTime > now) {
    const speech = `${name}, your task "${task.title}" is due now.`;
    await notifee.createTriggerNotification(
      {
        id: `task-${task.id}-due`,
        title: `${name}, "${task.title}" is due now`,
        body: 'Mark it done or snooze it.',
        data: {speech, taskId: String(task.id)},
        android: androidConfig(task, 'due'),
      },
      {
        type: TriggerType.TIMESTAMP,
        timestamp: dueTime,
        alarmManager: {type: AlarmType.SET_ALARM_CLOCK},
      },
    );
  }

  if (task.reminderLeadMinutes && task.reminderLeadMinutes > 0) {
    const leadTime = dueTime - task.reminderLeadMinutes * 60_000;
    if (leadTime > now) {
      const speech = `${name}, your task "${task.title}" is due in ${task.reminderLeadMinutes} minutes.`;
      await notifee.createTriggerNotification(
        {
          id: `task-${task.id}-lead`,
          title: `${name}, "${task.title}" is due in ${task.reminderLeadMinutes} min`,
          body: 'Heads up.',
          data: {speech, taskId: String(task.id)},
          android: androidConfig(task, 'lead'),
        },
        {
          type: TriggerType.TIMESTAMP,
          timestamp: leadTime,
          alarmManager: {type: AlarmType.SET_ALARM_CLOCK},
        },
      );
    }
  }
}

/** Re-arms every open task's reminders. Cheap insurance after updates, restores and time-zone changes. */
export async function rescheduleAllTaskNotifications(): Promise<void> {
  const tasks = await getTasks();
  for (const t of tasks) {
    if (t.status !== 'done' && t.dueDate) {
      await scheduleTaskNotifications(t);
    }
  }
}

/** Schedules (or clears) the repeating morning summary based on the saved hour. */
export async function applyDailyDigest(): Promise<void> {
  await notifee.cancelTriggerNotification(DIGEST_NOTIFICATION_ID);
  const raw = await getSetting(DIGEST_SETTING_KEY);
  if (raw === null || raw === '') {
    return;
  }
  const hour = parseInt(raw, 10);
  if (Number.isNaN(hour) || hour < 0 || hour > 23) {
    return;
  }
  const first = new Date();
  first.setHours(hour, 0, 0, 0);
  if (first.getTime() <= Date.now()) {
    first.setDate(first.getDate() + 1);
  }
  const name = await getUserName();
  await notifee.createTriggerNotification(
    {
      id: DIGEST_NOTIFICATION_ID,
      title: `Good morning, ${name === 'Hey' ? 'there' : name}`,
      body: "Open Nitya to see today's plan.",
      android: {channelId: DIGEST_CHANNEL_ID, pressAction: {id: 'default'}},
    },
    {
      type: TriggerType.TIMESTAMP,
      timestamp: first.getTime(),
      repeatFrequency: RepeatFrequency.DAILY,
      alarmManager: {type: AlarmType.SET_EXACT_AND_ALLOW_WHILE_IDLE},
    },
  );
}

interface NotifiableTimer {
  id: number;
  taskTitle: string;
  endsAt: string;
}

export async function scheduleTimerNotification(timer: NotifiableTimer): Promise<void> {
  const name = await getUserName();
  const speech = `${name}, time's up! Your timer for "${timer.taskTitle}" has finished.`;
  await notifee.createTriggerNotification(
    {
      id: `timer-${timer.id}`,
      title: `${name}, time's up!`,
      body: `Your timer for "${timer.taskTitle}" has finished.`,
      data: {speech},
      android: {
        channelId: TIMER_CHANNEL_ID,
        pressAction: {id: 'default'},
        importance: AndroidImportance.HIGH,
      },
    },
    {
      type: TriggerType.TIMESTAMP,
      timestamp: new Date(timer.endsAt).getTime(),
      alarmManager: {type: AlarmType.SET_ALARM_CLOCK},
    },
  );
}

export async function cancelTimerNotification(timerId: number): Promise<void> {
  await notifee.cancelTriggerNotification(`timer-${timerId}`);
}

/** Call after any task mutation so notifications and the home-screen widget match the database. */
export async function afterTaskChange(task: Task | null): Promise<void> {
  if (task) {
    await scheduleTaskNotifications(task);
    await syncTaskToCalendar(task);
  }
  await syncWidget();
}

export async function handleNotificationEvent(event: NotifeeEvent): Promise<void> {
  const {type, detail} = event;
  if (type === EventType.DELIVERED) {
    const data = detail.notification?.data;
    const speech = typeof data?.speech === 'string' ? data.speech : undefined;
    if (speech) {
      await speak(speech);
    }
    return;
  }

  if (type !== EventType.ACTION_PRESS || !detail.pressAction) {
    return;
  }
  const action = detail.pressAction.id;
  const rawId = detail.notification?.data?.taskId;
  const taskId = typeof rawId === 'string' ? parseInt(rawId, 10) : NaN;
  if (Number.isNaN(taskId)) {
    return;
  }

  if (action === 'done') {
    const {task} = await completeTask(taskId);
    await afterTaskChange(task);
  } else if (action === 'snooze') {
    const task = await snoozeTask(taskId, SNOOZE_MINUTES);
    await afterTaskChange(task);
  } else {
    return;
  }
  if (detail.notification?.id) {
    await notifee.cancelNotification(detail.notification.id);
  }
}
