import {countsByDay, dayDiff, shiftMonths, tasksForDay} from '../src/utils/dayView';
import {localDayKey} from '../src/utils/journal';
import type {Task} from '../src/types';

const mk = (id: number, p: Partial<Task>): Task =>
  ({id, title: `t${id}`, status: 'pending', dueDate: null, completedAt: null, ...p}) as unknown as Task;

const now = new Date(2026, 11, 14, 9, 41);

test('today shows overdue, due today and undated open tasks', () => {
  const tasks = [
    mk(1, {dueDate: new Date(2026, 11, 13, 18).toISOString()}),
    mk(2, {dueDate: new Date(2026, 11, 14, 11).toISOString()}),
    mk(3, {}),
    mk(4, {dueDate: new Date(2026, 11, 15, 11).toISOString()}),
  ];
  expect(tasksForDay(tasks, now, now).map(t => t.id)).toEqual([1, 2, 3]);
});

test('other days only show tasks due or completed that day', () => {
  const tasks = [
    mk(1, {dueDate: new Date(2026, 11, 15, 8).toISOString()}),
    mk(2, {}),
    mk(3, {status: 'done', completedAt: new Date(2026, 11, 12, 10).toISOString()}),
  ];
  expect(tasksForDay(tasks, new Date(2026, 11, 15), now).map(t => t.id)).toEqual([1]);
  expect(tasksForDay(tasks, new Date(2026, 11, 12), now).map(t => t.id)).toEqual([3]);
});

test('shiftMonths clamps the day and dayDiff counts days', () => {
  expect(shiftMonths(new Date(2026, 0, 31), 1).getDate()).toBe(28);
  expect(shiftMonths(new Date(2026, 11, 14), 1).getMonth()).toBe(0);
  expect(dayDiff(new Date(2026, 11, 18), now)).toBe(4);
  expect(dayDiff(new Date(2026, 11, 10), now)).toBe(-4);
});

test('countsByDay groups by day key', () => {
  const m = countsByDay(
    [
      mk(1, {dueDate: new Date(2026, 11, 14, 8).toISOString()}),
      mk(2, {dueDate: new Date(2026, 11, 14, 20).toISOString()}),
    ],
    localDayKey,
  );
  expect(m.get('2026-12-14')).toBe(2);
});
