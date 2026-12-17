import { getDaysInMonth, parseISO } from 'date-fns'
import { monthKeyOf } from '../../../lib/dates'

/**
 * Straight-line projection of where the current month will end, from the
 * average spent per day so far. Null for other months, and for the first
 * couple of days where one big purchase would make the pace meaningless.
 */
export function projectMonthEnd(spentMinor: number, monthKey: string, today: string): number | null {
  if (monthKeyOf(today) !== monthKey || spentMinor <= 0) return null
  const dayOfMonth = Number(today.slice(8, 10))
  if (dayOfMonth < 3) return null
  const daysInMonth = getDaysInMonth(parseISO(`${monthKey}-01`))
  return Math.round((spentMinor / dayOfMonth) * daysInMonth)
}
