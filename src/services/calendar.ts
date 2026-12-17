import {NativeModules, PermissionsAndroid, Platform} from 'react-native';
import {
  deleteCalendarLink,
  getAllCalendarLinks,
  getCalendarLink,
  getSetting,
  getTasks,
  setCalendarLink,
  setSetting,
} from '../db/database';
import type {Task} from '../types';

interface CalendarNative {
  getCalendars(): Promise<{id: string; name: string; account: string; color: number}[]>;
  upsertEvent(
    calendarId: string,
    eventId: string | null,
    title: string,
    description: string,
    startMs: number,
    endMs: number,
    reminderMinutes: number,
  ): Promise<string>;
  deleteEvent(eventId: string): Promise<boolean>;
}

const native: CalendarNative | undefined = NativeModules.CalendarSync;

export const ENABLED_KEY = 'calendarSyncEnabled';
export const CALENDAR_KEY = 'calendarSyncId';
const EVENT_MINUTES = 30;

export const calendarAvailable = Platform.OS === 'android' && native !== undefined;

export interface DeviceCalendar {
  id: string;
  name: string;
  account: string;
  color: number;
}

export interface EventPlan {
  startMs: number;
  endMs: number;
  reminderMinutes: number;
  description: string;
}

/** Pure: what the calendar event for a task should look like, or null when it shouldn't exist. */
export function planEvent(
  task: Pick<Task, 'dueDate' | 'status' | 'description' | 'reminderLeadMinutes'>,
): EventPlan | null {
  if (task.status === 'done' || !task.dueDate) {
    return null;
  }
  const startMs = new Date(task.dueDate).getTime();
  if (Number.isNaN(startMs)) {
    return null;
  }
  const note = task.description?.trim();
  return {
    startMs,
    endMs: startMs + EVENT_MINUTES * 60_000,
    reminderMinutes: task.reminderLeadMinutes ?? 0,
    description: note ? `${note}\n\nFrom Nitya` : 'From Nitya',
  };
}

export async function requestCalendarPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }
  try {
    const result = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.READ_CALENDAR,
      PermissionsAndroid.PERMISSIONS.WRITE_CALENDAR,
    ]);
    return (
      result[PermissionsAndroid.PERMISSIONS.READ_CALENDAR] === PermissionsAndroid.RESULTS.GRANTED &&
      result[PermissionsAndroid.PERMISSIONS.WRITE_CALENDAR] === PermissionsAndroid.RESULTS.GRANTED
    );
  } catch (err) {
    console.warn('Calendar permission request failed', err);
    return false;
  }
}

export async function listCalendars(): Promise<DeviceCalendar[]> {
  if (!native) {
    return [];
  }
  try {
    return await native.getCalendars();
  } catch (err) {
    console.warn('Could not list calendars', err);
    return [];
  }
}

export async function isCalendarSyncEnabled(): Promise<boolean> {
  return (await getSetting(ENABLED_KEY)) === '1';
}

export async function getSyncCalendarId(): Promise<string | null> {
  return getSetting(CALENDAR_KEY);
}

async function activeCalendarId(): Promise<string | null> {
  if (!native || !(await isCalendarSyncEnabled())) {
    return null;
  }
  const id = await getSyncCalendarId();
  return id || null;
}

async function removeLinkedEvent(taskId: number): Promise<void> {
  const link = await getCalendarLink(taskId);
  if (!link || !native) {
    return;
  }
  await native.deleteEvent(link.eventId);
  await deleteCalendarLink(taskId);
}

/** Creates, updates or removes the calendar event that mirrors a task. Never throws. */
export async function syncTaskToCalendar(task: Task): Promise<void> {
  try {
    const calendarId = await activeCalendarId();
    if (!calendarId || !native) {
      return;
    }
    const plan = planEvent(task);
    if (!plan) {
      await removeLinkedEvent(task.id);
      return;
    }
    const link = await getCalendarLink(task.id);
    if (link && link.calendarId !== calendarId) {
      await removeLinkedEvent(task.id);
    }
    const existing = link && link.calendarId === calendarId ? link.eventId : null;
    const eventId = await native.upsertEvent(
      calendarId,
      existing,
      task.title,
      plan.description,
      plan.startMs,
      plan.endMs,
      plan.reminderMinutes,
    );
    await setCalendarLink(task.id, eventId, calendarId);
  } catch (err) {
    console.warn('Calendar sync failed for task', task.id, err);
  }
}

/** Call before a task is deleted. Never throws. */
export async function removeTaskFromCalendar(taskId: number): Promise<void> {
  try {
    await removeLinkedEvent(taskId);
  } catch (err) {
    console.warn('Could not remove calendar event for task', taskId, err);
  }
}

/** Reconciles every task with the chosen calendar. Returns how many events were written. */
export async function syncAllTasksToCalendar(): Promise<number> {
  try {
    const calendarId = await activeCalendarId();
    if (!calendarId || !native) {
      return 0;
    }
    const tasks = await getTasks();
    const ids = new Set(tasks.map(t => t.id));
    for (const link of await getAllCalendarLinks()) {
      if (!ids.has(link.taskId)) {
        await removeLinkedEvent(link.taskId);
      }
    }
    let written = 0;
    for (const task of tasks) {
      await syncTaskToCalendar(task);
      if (planEvent(task)) {
        written += 1;
      }
    }
    return written;
  } catch (err) {
    console.warn('Calendar sync failed', err);
    return 0;
  }
}

/** Turns sync on (asking for permission) and picks a default calendar. Returns false if denied. */
export async function enableCalendarSync(): Promise<boolean> {
  try {
    if (!(await requestCalendarPermission())) {
      return false;
    }
    await setSetting(ENABLED_KEY, '1');
    const calendars = await listCalendars();
    const current = await getSyncCalendarId();
    if (!current || !calendars.some(c => c.id === current)) {
      if (calendars.length > 0) {
        await setSyncCalendar(calendars[0].id);
      }
    }
    return true;
  } catch (err) {
    console.warn('Could not enable calendar sync', err);
    return false;
  }
}

/** Turns sync off and removes the events Nitya created. */
export async function disableCalendarSync(): Promise<void> {
  try {
    for (const link of await getAllCalendarLinks()) {
      await removeLinkedEvent(link.taskId);
    }
  } catch (err) {
    console.warn('Could not clean up calendar events', err);
  }
  await setSetting(ENABLED_KEY, '0');
}

/** Switches calendar: events in the old one are deleted and recreated in the new one. */
export async function setSyncCalendar(calendarId: string): Promise<void> {
  try {
    const previous = await getSyncCalendarId();
    if (previous && previous !== calendarId) {
      for (const link of await getAllCalendarLinks()) {
        await removeLinkedEvent(link.taskId);
      }
    }
    await setSetting(CALENDAR_KEY, calendarId);
    if (previous !== calendarId) {
      await syncAllTasksToCalendar();
    }
  } catch (err) {
    console.warn('Could not switch calendar', err);
  }
}
