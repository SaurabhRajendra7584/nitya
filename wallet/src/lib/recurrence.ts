import { addMonths, addWeeks, format, getDate, getDay, getDaysInMonth, parseISO, setDate, startOfMonth } from 'date-fns'
import type { RecurringFrequency, RecurringRule } from '../types'
import { dayOfMonthOf } from './dates'

export type RuleSchedule = Pick<RecurringRule, 'frequency' | 'interval' | 'dayOfMonth' | 'weekday'>

const WEEKDAY_LABELS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
]

/**
 * The next date a rule should fire after `fromDate`, as a 'YYYY-MM-DD' string.
 *
 * Monthly rules re-anchor on the rule's own dayOfMonth every time instead of
 * advancing from the previous run date: a day-31 rule clamped to Feb 28 would
 * otherwise anchor off 28 forever after, drifting off month-end permanently.
 */
export function computeNextRunDate(schedule: RuleSchedule, fromDate: string): string {
  const from = parseISO(fromDate)

  if (schedule.frequency === 'weekly') {
    // Weekly is always a whole number of weeks, so the weekday can't drift.
    return format(addWeeks(from, schedule.interval), 'yyyy-MM-dd')
  }

  const targetMonth = addMonths(startOfMonth(from), schedule.interval)
  const anchorDay = schedule.dayOfMonth ?? dayOfMonthOf(fromDate)
  const day = Math.min(anchorDay, getDaysInMonth(targetMonth))

  return format(setDate(targetMonth, day), 'yyyy-MM-dd')
}

export function deriveAnchors(
  startDate: string,
  frequency: RecurringFrequency,
): Pick<RecurringRule, 'dayOfMonth' | 'weekday'> {
  const date = parseISO(startDate)

  return frequency === 'monthly'
    ? { dayOfMonth: getDate(date), weekday: null }
    : { dayOfMonth: null, weekday: getDay(date) }
}

export function describeSchedule(schedule: RuleSchedule): string {
  if (schedule.frequency === 'weekly') {
    const weekday = WEEKDAY_LABELS[schedule.weekday ?? 0]
    return schedule.interval === 1
      ? `Weekly on ${weekday}`
      : `Every ${schedule.interval} weeks on ${weekday}`
  }

  const day = withOrdinalSuffix(schedule.dayOfMonth ?? 1)
  return schedule.interval === 1
    ? `Monthly on the ${day}`
    : `Every ${schedule.interval} months on the ${day}`
}

function withOrdinalSuffix(day: number): string {
  const isTeen = day % 100 >= 11 && day % 100 <= 13
  const suffix = isTeen
    ? 'th'
    : day % 10 === 1
      ? 'st'
      : day % 10 === 2
        ? 'nd'
        : day % 10 === 3
          ? 'rd'
          : 'th'

  return `${day}${suffix}`
}
