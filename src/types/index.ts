export type Priority = 'low' | 'medium' | 'high';
export type TaskStatus = 'pending' | 'in_progress' | 'done';
export type Recurrence = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly';
export type AlertStyle = 'notification' | 'alarm';

export interface Category {
  id: number;
  name: string;
  color: string;
}

export interface Task {
  id: number;
  title: string;
  description: string | null;
  dueDate: string | null; // full ISO datetime string (date + time), e.g. 2026-09-30T14:30:00.000Z
  reminderLeadMinutes: number | null; // e.g. 15 = also notify 15 minutes before dueDate
  priority: Priority;
  status: TaskStatus;
  categoryId: number | null;
  recurrence: Recurrence;
  alertStyle: AlertStyle; // 'alarm' = persistent, loud, until dismissed
  pinned: number; // 0 | 1 (SQLite has no boolean)
  estimateMinutes: number | null; // how long the task should take
  waitingOn: string | null; // set when blocked on someone else ("Rahul's reply")
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskInput {
  title: string;
  description: string | null;
  dueDate: string | null;
  reminderLeadMinutes: number | null;
  priority: Priority;
  status: TaskStatus;
  categoryId: number | null;
  recurrence: Recurrence;
  alertStyle: AlertStyle;
  pinned: number;
  estimateMinutes?: number | null;
  waitingOn?: string | null;
}

export interface Habit {
  id: number;
  name: string;
  createdAt: string;
}

export interface HabitLog {
  habitId: number;
  day: string; // YYYY-MM-DD (local)
}

export interface Subtask {
  id: number;
  taskId: number;
  title: string;
  done: number; // 0 | 1
  position: number;
}

export interface SubtaskCount {
  taskId: number;
  total: number;
  done: number;
}

export type TimerStatus = 'running' | 'completed' | 'cancelled';

export interface TaskTimer {
  id: number;
  taskId: number;
  taskTitle: string;
  durationSeconds: number;
  endsAt: string; // ISO datetime the timer will ring at
  status: TimerStatus;
  createdAt: string;
}

export interface DayStat {
  day: string; // YYYY-MM-DD (local)
  count: number;
}

export type JournalMood = 'great' | 'good' | 'okay' | 'low' | 'rough';

export interface JournalEntry {
  id: number;
  title: string;
  body: string; // plain text, used for search, previews and word count
  html: string; // formatted document ('' for entries written before rich text)
  mood: JournalMood | null;
  tags: string[];
  entryDate: string; // local day, YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
}

export interface JournalInput {
  title: string;
  body: string;
  html: string;
  mood: JournalMood | null;
  tags: string[];
  entryDate: string;
}

export type RootStackParamList = {
  Home: undefined;
  Journal: undefined;
  JournalEntry: {entryId?: number; date?: string; title?: string; template?: string; sharedText?: string} | undefined;
  TaskForm: {taskId?: number; prefillTitle?: string} | undefined;
  Habits: undefined;
  Plan: undefined;
  Review: undefined;
  Backup: undefined;
  Categories: undefined;
  Timers: undefined;
  Profile: undefined;
  Stats: undefined;
};

export type TabParamList = {
  Today: undefined;
  Upcoming: undefined;
  All: undefined;
  Focus: undefined;
  Insights: undefined;
};
