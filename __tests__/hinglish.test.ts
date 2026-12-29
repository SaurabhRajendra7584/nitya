import {parseQuickAdd} from '../src/utils/quickAdd';

// Monday 14 Dec 2026, 9:41 AM
const NOW = new Date(2026, 11, 14, 9, 41);
const at = (d: Date | null) =>
  d ? `${d.getDate()}/${d.getMonth() + 1} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}` : null;

test('kal shaam 6 baje', () => {
  const r = parseQuickAdd('kal shaam 6 baje mom ko call karna', NOW);
  expect(r.title).toBe('mom ko call karna');
  expect(at(r.dueDate)).toBe('15/12 18:00');
});

test('subah and plain baje', () => {
  expect(at(parseQuickAdd('Gym subah 7 baje', NOW).dueDate)).toBe('15/12 7:00');
  expect(at(parseQuickAdd('Doodh lana 5 baje', NOW).dueDate)).toBe('14/12 17:00');
  expect(at(parseQuickAdd('Dawai raat 10 baje', NOW).dueDate)).toBe('14/12 22:00');
});

test('relative Hinglish', () => {
  expect(at(parseQuickAdd('Report bhejna 3 din baad', NOW).dueDate)).toBe('17/12 9:41');
  expect(at(parseQuickAdd('Chai 10 minute baad', NOW).dueDate)).toBe('14/12 9:51');
  expect(at(parseQuickAdd('Bank jaana parso 11am', NOW).dueDate)).toBe('16/12 11:00');
});

test('repeats', () => {
  const gym = parseQuickAdd('har somvar 7 baje gym', NOW);
  expect(gym.recurrence).toBe('weekly');
  expect(gym.title).toBe('gym');
  expect(at(gym.dueDate)).toBe('21/12 7:00');
  expect(parseQuickAdd('Paani peena roz', NOW).recurrence).toBe('daily');
  const rent = parseQuickAdd('rent dena har mahine', NOW);
  expect(rent.recurrence).toBe('monthly');
  expect(rent.title).toBe('rent dena');
});

test('month end', () => {
  const r = parseQuickAdd('Rent month ke last din', NOW);
  expect(r.title).toBe('Rent');
  expect(at(r.dueDate)).toBe('31/12 9:00');
});

test('english still works and words inside titles survive', () => {
  expect(at(parseQuickAdd('Call mom tomorrow 6pm', NOW).dueDate)).toBe('15/12 18:00');
  expect(parseQuickAdd('Kalpana ka birthday gift', NOW).title).toBe('Kalpana ka birthday gift');
  expect(parseQuickAdd('Aaj ka plan likhna', NOW).title).toBe('ka plan likhna');
});
