import type { Expense, PaymentMode } from '../../../types'

export interface FrequentExpense {
  categoryId: number
  accountId: number | null
  paymentMode: PaymentMode | null
  amountMinor: number
  notes: string
  tags: string[]
  count: number
  lastUsedDate: string
}

const LOOKBACK_DAYS = 60
const MIN_OCCURRENCES = 2
const MAX_SUGGESTIONS = 4

function groupKey(expense: Expense): string {
  // Notes distinguish otherwise-identical spends ("Coffee" vs "Parking", both
  // ₹40 in Transport) — without it those would wrongly merge into one chip.
  return `${expense.categoryId}|${expense.amountMinor}|${expense.notes.trim().toLowerCase()}`
}

/**
 * The N most habitual expenses from recent history — same category, amount
 * and note, seen at least twice in the last 60 days — so a quick-add chip
 * always reflects what's actually been logged, not a manually maintained list
 * that drifts out of date.
 */
export function findFrequentExpenses(expenses: Expense[], today: string): FrequentExpense[] {
  const cutoff = addDaysToKey(today, -LOOKBACK_DAYS)
  const recent = expenses.filter((expense) => expense.date >= cutoff && expense.date <= today)

  const groups = new Map<string, Expense[]>()
  for (const expense of recent) {
    const key = groupKey(expense)
    const bucket = groups.get(key)
    if (bucket) bucket.push(expense)
    else groups.set(key, [expense])
  }

  const candidates: FrequentExpense[] = []
  for (const bucket of groups.values()) {
    if (bucket.length < MIN_OCCURRENCES) continue

    const mostRecent = bucket.reduce((latest, expense) =>
      expense.date > latest.date ? expense : latest,
    )

    candidates.push({
      categoryId: mostRecent.categoryId,
      accountId: mostRecent.accountId,
      // Not part of the group key: the same coffee paid by UPI one day and
      // cash the next is still one habit, so the chip repeats the latest mode.
      paymentMode: mostRecent.paymentMode ?? null,
      amountMinor: mostRecent.amountMinor,
      notes: mostRecent.notes,
      tags: mostRecent.tags,
      count: bucket.length,
      lastUsedDate: mostRecent.date,
    })
  }

  return candidates
    .sort((a, b) => b.count - a.count || b.lastUsedDate.localeCompare(a.lastUsedDate))
    .slice(0, MAX_SUGGESTIONS)
}

function addDaysToKey(dateKey: string, delta: number): string {
  const date = new Date(`${dateKey}T00:00:00`)
  date.setDate(date.getDate() + delta)
  return date.toISOString().slice(0, 10)
}
