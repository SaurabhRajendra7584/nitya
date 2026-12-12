import type {Recurrence} from '../types';

export const RECURRENCE_LABEL: Record<Recurrence, string> = {
  none: 'Does not repeat',
  daily: 'Every day',
  weekdays: 'Weekdays',
  weekly: 'Every week',
  monthly: 'Every month',
  yearly: 'Every year',
};

/** Adds `months`, clamping to the last day of the target month (Jan 31 + 1mo = Feb 28/29). */
function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(day, lastDay));
  return result;
}

/** The next occurrence strictly after `from` (and after `now`, so overdue repeats skip ahead). */
export function nextOccurrence(
  due: Date,
  recurrence: Recurrence,
  now: Date = new Date(),
): Date | null {
  if (recurrence === 'none') {
    return null;
  }
  let next = new Date(due);
  // Bounded loop: a task overdue for years still resolves quickly.
  for (let i = 0; i < 5000; i++) {
    switch (recurrence) {
      case 'daily':
        next.setDate(next.getDate() + 1);
        break;
      case 'weekdays':
        do {
          next.setDate(next.getDate() + 1);
        } while (next.getDay() === 0 || next.getDay() === 6);
        break;
      case 'weekly':
        next.setDate(next.getDate() + 7);
        break;
      case 'monthly':
        next = addMonths(due, monthsBetween(due, next) + 1);
        break;
      case 'yearly':
        next = addMonths(due, monthsBetween(due, next) + 12);
        break;
    }
    if (next.getTime() > now.getTime()) {
      return next;
    }
  }
  return next;
}

function monthsBetween(a: Date, b: Date): number {
  return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
}
