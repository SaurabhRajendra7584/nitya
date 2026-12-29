import type {Category, HabitLog, JournalEntry, JournalMood, Task} from '../types';
import {wordCount} from './journal';

export interface YearReview {
  year: number;
  tasksDone: number;
  bestDay: {date: string; count: number} | null; // YYYY-MM-DD
  busiestWeekday: string | null;
  bestMonth: string | null;
  topCategory: string | null;
  entries: number;
  words: number;
  topMood: JournalMood | null;
  habitCheckIns: number;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function topKey<K>(counts: Map<K, number>): K | null {
  let best: K | null = null;
  let max = 0;
  counts.forEach((v, k) => {
    if (v > max) {
      max = v;
      best = k;
    }
  });
  return best;
}

function bump<K>(m: Map<K, number>, k: K) {
  m.set(k, (m.get(k) ?? 0) + 1);
}

/** Everything the "Year in review" screen shows, computed from local data only. */
export function buildYearReview(
  year: number,
  tasks: Task[],
  categories: Category[],
  entries: JournalEntry[],
  habitLogs: HabitLog[],
): YearReview {
  const byDay = new Map<string, number>();
  const byWeekday = new Map<number, number>();
  const byMonth = new Map<number, number>();
  const byCategory = new Map<number, number>();
  let tasksDone = 0;
  for (const t of tasks) {
    if (t.status !== 'done' || !t.completedAt) {
      continue;
    }
    const d = new Date(t.completedAt);
    if (d.getFullYear() !== year) {
      continue;
    }
    tasksDone += 1;
    const key = `${year}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    bump(byDay, key);
    bump(byWeekday, d.getDay());
    bump(byMonth, d.getMonth());
    if (t.categoryId) {
      bump(byCategory, t.categoryId);
    }
  }
  const dayKey = topKey(byDay);
  const wd = topKey(byWeekday);
  const month = topKey(byMonth);
  const cat = topKey(byCategory);

  const yearEntries = entries.filter(e => e.entryDate.startsWith(`${year}-`));
  const moods = new Map<JournalMood, number>();
  yearEntries.forEach(e => e.mood && bump(moods, e.mood));

  return {
    year,
    tasksDone,
    bestDay: dayKey ? {date: dayKey, count: byDay.get(dayKey) ?? 0} : null,
    busiestWeekday: wd === null ? null : WEEKDAYS[wd],
    bestMonth: month === null ? null : MONTHS[month],
    topCategory: cat === null ? null : categories.find(c => c.id === cat)?.name ?? null,
    entries: yearEntries.length,
    words: yearEntries.reduce((s, e) => s + wordCount(e.body), 0),
    topMood: topKey(moods),
    habitCheckIns: habitLogs.filter(l => l.day.startsWith(`${year}-`)).length,
  };
}
