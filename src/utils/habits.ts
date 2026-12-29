import {addDays, localDayKey} from './journal';

/**
 * Consecutive days done, counting back from today. If today isn't ticked yet
 * the streak still counts from yesterday, so it doesn't "break" at breakfast.
 */
export function habitStreak(days: Set<string>, today: string = localDayKey()): number {
  let day = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(day)) {
    n += 1;
    day = addDays(day, -1);
  }
  return n;
}

/** The last `count` day keys, oldest first, ending today. */
export function lastDays(count: number, today: string = localDayKey()): string[] {
  return Array.from({length: count}, (_, i) => addDays(today, i - count + 1));
}
