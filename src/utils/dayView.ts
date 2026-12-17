import type {Task} from '../types';

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  );
}

export function shiftDays(d: Date, n: number): Date {
  const x = startOfDay(d);
  x.setDate(x.getDate() + n);
  return x;
}

/** Moves by whole months, clamping the day (31 Jan + 1 month = 28/29 Feb). */
export function shiftMonths(d: Date, n: number): Date {
  const x = startOfDay(d);
  const day = x.getDate();
  x.setDate(1);
  x.setMonth(x.getMonth() + n);
  const last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate();
  x.setDate(Math.min(day, last));
  return x;
}

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export function dayDiff(to: Date, from: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / 86_400_000);
}

/**
 * Tasks that belong to one calendar day.
 * - Any day: tasks due that day, plus tasks completed that day.
 * - Today additionally: overdue open tasks and open tasks with no date.
 */
export function tasksForDay(tasks: Task[], day: Date, now: Date = new Date()): Task[] {
  const isToday = sameDay(day, now);
  const start = startOfDay(day).getTime();
  const end = start + 86_400_000;
  const todayStart = startOfDay(now).getTime();
  const picked = tasks.filter(t => {
    const due = t.dueDate ? new Date(t.dueDate).getTime() : null;
    if (due !== null && due >= start && due < end) {
      return true;
    }
    if (t.status === 'done' && t.completedAt) {
      const c = new Date(t.completedAt).getTime();
      if (c >= start && c < end) {
        return true;
      }
    }
    if (isToday && t.status !== 'done') {
      return due === null || due < todayStart;
    }
    return false;
  });
  const rank = (t: Task) => (t.status === 'done' ? 1 : 0);
  return picked.sort((a, b) => {
    if (rank(a) !== rank(b)) {
      return rank(a) - rank(b);
    }
    const da = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
    const db = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
    return da - db;
  });
}

/** Open tasks due on each day, keyed by `YYYY-MM-DD`; drives the dots on the date rail. */
export function countsByDay(tasks: Task[], keyOf: (d: Date) => string): Map<string, number> {
  const map = new Map<string, number>();
  for (const t of tasks) {
    if (!t.dueDate) {
      continue;
    }
    const key = keyOf(new Date(t.dueDate));
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
}
