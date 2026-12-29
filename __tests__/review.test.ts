import {buildYearReview} from '../src/utils/review';
import type {Task} from '../src/types';

const done = (id: number, at: Date, categoryId: number | null = null): Task =>
  ({id, status: 'done', completedAt: at.toISOString(), categoryId}) as unknown as Task;

test('year review counts only that year', () => {
  const r = buildYearReview(
    2026,
    [
      done(1, new Date(2026, 11, 14, 10), 2),
      done(2, new Date(2026, 11, 14, 12), 2),
      done(3, new Date(2026, 4, 3, 12), 1),
      done(4, new Date(2025, 4, 3, 12), 1),
    ],
    [
      {id: 1, name: 'Personal', color: ''},
      {id: 2, name: 'Work', color: ''},
    ],
    [
      {id: 1, title: '', body: 'one two three', html: '', mood: 'good', tags: [], entryDate: '2026-12-01', createdAt: '', updatedAt: ''},
      {id: 2, title: '', body: 'old', html: '', mood: 'low', tags: [], entryDate: '2025-12-01', createdAt: '', updatedAt: ''},
    ],
    [{habitId: 1, day: '2026-01-02'}, {habitId: 1, day: '2025-01-02'}],
  );
  expect(r.tasksDone).toBe(3);
  expect(r.bestDay).toEqual({date: '2026-12-14', count: 2});
  expect(r.busiestWeekday).toBe('Monday');
  expect(r.bestMonth).toBe('December');
  expect(r.topCategory).toBe('Work');
  expect(r.entries).toBe(1);
  expect(r.words).toBe(3);
  expect(r.topMood).toBe('good');
  expect(r.habitCheckIns).toBe(1);
});
