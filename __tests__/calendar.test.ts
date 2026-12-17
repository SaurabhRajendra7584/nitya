jest.mock('../src/db/database', () => ({}));

import {planEvent} from '../src/services/calendar';

const base = {
  dueDate: '2026-12-20T09:30:00.000Z',
  status: 'pending' as const,
  description: null as string | null,
  reminderLeadMinutes: null as number | null,
};

describe('planEvent', () => {
  it('makes a 30 minute event at the due time with a reminder at the start', () => {
    const plan = planEvent(base);
    const start = new Date(base.dueDate).getTime();
    expect(plan).toEqual({
      startMs: start,
      endMs: start + 30 * 60_000,
      reminderMinutes: 0,
      description: 'From Nitya',
    });
  });

  it('uses the lead time and appends the description note', () => {
    const plan = planEvent({...base, reminderLeadMinutes: 15, description: '  Bring ID  '});
    expect(plan?.reminderMinutes).toBe(15);
    expect(plan?.description).toBe('Bring ID\n\nFrom Nitya');
  });

  it('returns null for done tasks, tasks without a date, and bad dates', () => {
    expect(planEvent({...base, status: 'done'})).toBeNull();
    expect(planEvent({...base, dueDate: null})).toBeNull();
    expect(planEvent({...base, dueDate: 'not a date'})).toBeNull();
  });
});
