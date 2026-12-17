import { addDays, endOfWeek, format, startOfWeek, subDays } from 'date-fns'
import { listExpensesBetween } from '../../../db/repositories/expenses'
import { db } from '../../../db/db'
import { formatMinor } from '../../../lib/currency'
import { cancelWeeklySpendSummary, scheduleWeeklySpendSummary } from '../../../lib/notifications'

const ENABLED_KEY = 'expense-tracker:weekly-spend-summary'

export function isWeeklySummaryEnabled(): boolean {
  try {
    return window.localStorage.getItem(ENABLED_KEY) === '1'
  } catch {
    return false
  }
}

export function setWeeklySummaryEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(ENABLED_KEY, enabled ? '1' : '0')
  } catch {
    // Non-fatal.
  }
}

const key = (date: Date) => format(date, 'yyyy-MM-dd')
const sum = (rows: Array<{ amountMinor: number }>) => rows.reduce((total, row) => total + row.amountMinor, 0)

/**
 * Plans the next Sunday-7pm summary from what's recorded now. A phone can't
 * compute numbers at fire time, so it's re-planned whenever expenses change —
 * accurate as of the last time the user logged something.
 */
export async function syncWeeklySpendSummary(): Promise<void> {
  if (!isWeeklySummaryEnabled()) {
    await cancelWeeklySpendSummary()
    return
  }

  const now = new Date()
  const weekStart = startOfWeek(now, { weekStartsOn: 1 })
  const weekEnd = endOfWeek(now, { weekStartsOn: 1 })
  const fireAt = new Date(weekEnd)
  fireAt.setHours(19, 0, 0, 0)

  const lastWeekStart = subDays(weekStart, 7)
  const [thisWeek, lastWeek, categories] = await Promise.all([
    listExpensesBetween(key(weekStart), key(weekEnd)),
    listExpensesBetween(key(lastWeekStart), key(addDays(lastWeekStart, 6))),
    db.categories.toArray(),
  ])

  const thisTotal = sum(thisWeek)
  const lastTotal = sum(lastWeek)

  const byCategory = new Map<number, number>()
  for (const expense of thisWeek) {
    byCategory.set(expense.categoryId, (byCategory.get(expense.categoryId) ?? 0) + expense.amountMinor)
  }
  const topId = [...byCategory.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
  const topName = categories.find((category) => category.id === topId)?.name

  const parts = [`You spent ${formatMinor(thisTotal)} this week`]
  if (lastTotal > 0) {
    const change = Math.round(((thisTotal - lastTotal) / lastTotal) * 100)
    parts.push(
      change === 0 ? 'about the same as last week' : `${Math.abs(change)}% ${change > 0 ? 'more' : 'less'} than last week`,
    )
  }
  if (topName) parts.push(`most on ${topName}`)

  await scheduleWeeklySpendSummary(fireAt, 'Your week in spending', `${parts.join(' · ')}.`)
}
