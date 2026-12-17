import {
  addDays,
  computeJournalStreak,
  journalPrompt,
  localDayKey,
  parseTags,
  wordCount,
} from '../src/utils/journal';

describe('computeJournalStreak', () => {
  it('counts consecutive days ending today', () => {
    expect(computeJournalStreak(['2026-12-10', '2026-12-09', '2026-12-08'], '2026-12-10')).toBe(3);
  });

  it('keeps the streak alive when today is not written yet', () => {
    expect(computeJournalStreak(['2026-12-09', '2026-12-08'], '2026-12-10')).toBe(2);
  });

  it('breaks on a gap and is zero when the last entry is older than yesterday', () => {
    expect(computeJournalStreak(['2026-12-10', '2026-12-08'], '2026-12-10')).toBe(1);
    expect(computeJournalStreak(['2026-12-07'], '2026-12-10')).toBe(0);
    expect(computeJournalStreak([], '2026-12-10')).toBe(0);
  });

  it('handles month and year boundaries', () => {
    expect(computeJournalStreak(['2027-01-01', '2026-12-31', '2026-12-30'], '2027-01-01')).toBe(3);
  });
});

describe('journal helpers', () => {
  it('addDays crosses month ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('localDayKey zero-pads', () => {
    expect(localDayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('parseTags strips #, lowercases and dedupes', () => {
    expect(parseTags('#Work, #work  health')).toEqual(['work', 'health']);
    expect(parseTags('   ')).toEqual([]);
  });

  it('wordCount ignores extra whitespace', () => {
    expect(wordCount('  hello   world \n again ')).toBe(3);
    expect(wordCount('')).toBe(0);
  });

  it('journalPrompt is stable within a day', () => {
    const d = new Date(2026, 5, 1, 9);
    expect(journalPrompt(d)).toBe(journalPrompt(new Date(2026, 5, 1, 22)));
  });
});
