import {parseQuickAdd} from '../src/utils/quickAdd';
import {nextOccurrence} from '../src/utils/recurrence';
import {buildSections} from '../src/utils/sections';
import type {Task} from '../src/types';

// Wednesday 2026-11-25 10:00 local
const NOW = new Date(2026, 10, 25, 10, 0, 0, 0);

describe('parseQuickAdd', () => {
  it('parses tomorrow + time + priority + category', () => {
    const r = parseQuickAdd('Call mom tomorrow 6pm !high #Personal', NOW);
    expect(r.title).toBe('Call mom');
    expect(r.priority).toBe('high');
    expect(r.categoryName).toBe('Personal');
    expect(r.dueDate?.getDate()).toBe(26);
    expect(r.dueDate?.getHours()).toBe(18);
  });

  it('rolls a past time of day to tomorrow', () => {
    const r = parseQuickAdd('Stretch 9am', NOW);
    expect(r.dueDate?.getDate()).toBe(26);
    expect(r.dueDate?.getHours()).toBe(9);
  });

  it('parses relative offsets', () => {
    const r = parseQuickAdd('Check oven in 30 minutes', NOW);
    expect(r.title).toBe('Check oven');
    expect(r.dueDate?.getTime()).toBe(NOW.getTime() + 30 * 60_000);
  });

  it('parses weekday names and recurrence', () => {
    const r = parseQuickAdd('Team sync friday 2pm every week', NOW);
    expect(r.title).toBe('Team sync');
    expect(r.recurrence).toBe('weekly');
    expect(r.dueDate?.getDay()).toBe(5);
    expect(r.dueDate?.getHours()).toBe(14);
  });

  it('leaves plain text alone', () => {
    const r = parseQuickAdd('Buy milk', NOW);
    expect(r.title).toBe('Buy milk');
    expect(r.dueDate).toBeNull();
    expect(r.recurrence).toBe('none');
  });
});

describe('buildSections', () => {
  const mk = (id: number, dueDate: string | null, extra: Partial<Task> = {}): Task => ({
    id,
    title: `t${id}`,
    description: null,
    dueDate,
    reminderLeadMinutes: null,
    priority: 'medium',
    status: 'pending',
    categoryId: null,
    recurrence: 'none',
    alertStyle: 'notification',
    pinned: 0,
    estimateMinutes: null,
    waitingOn: null,
    completedAt: null,
    createdAt: '',
    updatedAt: '',
    ...extra,
  });

  it('splits overdue / today / tomorrow / later / none', () => {
    const tasks = [
      mk(1, new Date(2026, 10, 24, 9).toISOString()),
      mk(2, new Date(2026, 10, 25, 18).toISOString()),
      mk(3, new Date(2026, 10, 26, 9).toISOString()),
      mk(4, new Date(2026, 10, 30, 9).toISOString()),
      mk(5, null),
      mk(6, null, {status: 'done', completedAt: NOW.toISOString()}),
    ];
    const all = buildSections(tasks, 'all', '', NOW);
    expect(all.map(s => s.key)).toEqual(['overdue', 'today', 'tomorrow', 'later', 'nodate']);
    expect(buildSections(tasks, 'today', '', NOW).map(s => s.key)).toEqual(['overdue', 'today']);
    expect(buildSections(tasks, 'done', '', NOW)[0].data[0].id).toBe(6);
  });

  it('filters by search and floats pinned first', () => {
    const tasks = [
      mk(1, new Date(2026, 10, 25, 18).toISOString()),
      mk(2, new Date(2026, 10, 25, 19).toISOString(), {pinned: 1}),
    ];
    expect(buildSections(tasks, 'today', '', NOW)[0].data[0].id).toBe(2);
    expect(buildSections(tasks, 'today', 't1', NOW)[0].data).toHaveLength(1);
  });
});

describe('nextOccurrence', () => {
  it('returns null for non-recurring', () => {
    expect(nextOccurrence(NOW, 'none', NOW)).toBeNull();
  });

  it('skips weekends for weekdays', () => {
    const friday = new Date(2026, 10, 27, 9, 0);
    const n = nextOccurrence(friday, 'weekdays', friday)!;
    expect(n.getDay()).toBe(1);
  });

  it('clamps month ends', () => {
    const jan31 = new Date(2027, 0, 31, 9, 0);
    const n = nextOccurrence(jan31, 'monthly', jan31)!;
    expect(n.getMonth()).toBe(1);
    expect(n.getDate()).toBe(28);
  });

  it('skips ahead past now for long-overdue tasks', () => {
    const old = new Date(2026, 0, 1, 9, 0);
    const n = nextOccurrence(old, 'daily', NOW)!;
    expect(n.getTime()).toBeGreaterThan(NOW.getTime());
    expect(n.getTime() - NOW.getTime()).toBeLessThanOrEqual(24 * 3600_000);
  });
});
