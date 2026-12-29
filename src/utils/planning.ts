import type {Task} from '../types';

export function formatMinutes(min: number): string {
  if (min < 60) {
    return `${min}m`;
  }
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

/** Sum of time estimates of open tasks. */
export function plannedMinutes(tasks: Task[]): number {
  return tasks.reduce((sum, t) => sum + (t.status !== 'done' ? t.estimateMinutes ?? 0 : 0), 0);
}

/** Planned minutes of open tasks per day key — the "load" shown on the date rail. */
export function minutesByDay(tasks: Task[], keyOf: (d: Date) => string): Map<string, number> {
  const map = new Map<string, number>();
  for (const t of tasks) {
    if (t.status === 'done' || !t.dueDate || !t.estimateMinutes) {
      continue;
    }
    const key = keyOf(new Date(t.dueDate));
    map.set(key, (map.get(key) ?? 0) + t.estimateMinutes);
  }
  return map;
}

export const ESTIMATES = [15, 30, 60, 120, 240];
export const HEAVY_DAY_MINUTES = 8 * 60;
