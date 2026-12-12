import { formatMonthLabel, formatShortDate, monthKeyOf } from '../../../lib/dates'

/**
 * Summarises the period a parsed statement covers, for the success message
 * shown right after upload. A single calendar month names itself ("for
 * August 2026"); anything wider (a statement spanning a month boundary, or
 * one that's just a handful of transactions) falls back to its date range
 * ("from Aug 28 to Sep 5, 2026") — each phrased so it reads naturally
 * slotted into "Transactions {phrase} loaded".
 */
export function describeImportPeriod(dates: string[]): string {
  if (dates.length === 0) return 'for this statement'

  const sorted = [...dates].sort()
  const earliest = sorted[0]
  const latest = sorted[sorted.length - 1]

  return monthKeyOf(earliest) === monthKeyOf(latest)
    ? `for ${formatMonthLabel(monthKeyOf(earliest))}`
    : `from ${formatShortDate(earliest)} to ${formatShortDate(latest)}`
}
