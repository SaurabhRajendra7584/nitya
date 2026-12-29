import {habitStreak, lastDays} from '../src/utils/habits';

test('streak counts back from today, or from yesterday if today is open', () => {
  const s = new Set(['2026-12-12', '2026-12-13', '2026-12-14']);
  expect(habitStreak(s, '2026-12-14')).toBe(3);
  expect(habitStreak(s, '2026-12-15')).toBe(3);
  expect(habitStreak(s, '2026-12-16')).toBe(0);
  expect(habitStreak(new Set(), '2026-12-16')).toBe(0);
});

test('lastDays ends today, oldest first', () => {
  expect(lastDays(3, '2026-01-01')).toEqual(['2025-12-30', '2025-12-31', '2026-01-01']);
});
