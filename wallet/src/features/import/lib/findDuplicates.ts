import { listExpensesBetween } from '../../../db/repositories/expenses'
import { listPassiveIncomeBetween } from '../../../db/repositories/passiveIncome'
import type { ParsedStatementRow } from './statementTypes'

function keyOf(date: string, amountMinor: number): string {
  return `${date}|${amountMinor}`
}

function countKeys(rows: Array<{ date: string; amountMinor: number }>): Map<string, number> {
  const counts = new Map<string, number>()
  for (const row of rows) {
    const key = keyOf(row.date, row.amountMinor)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

/**
 * Flags statement rows that are probably already in the app — the same
 * statement imported twice, or an expense first entered by hand — by an exact
 * date + amount match. Matching consumes one existing row per statement row,
 * so two genuine ₹50 coffees on one day where only one was recorded leaves
 * the second one un-flagged. Salary credits aren't checked: they merge into
 * one monthly income figure, so there's no per-credit row to match against.
 */
export async function findLikelyDuplicates(rows: ParsedStatementRow[]): Promise<boolean[]> {
  if (rows.length === 0) return []

  const dates = rows.map((row) => row.date).sort()
  const start = dates[0]
  const end = dates[dates.length - 1]

  const [expenses, passiveIncome] = await Promise.all([
    listExpensesBetween(start, end),
    listPassiveIncomeBetween(start, end),
  ])
  const remaining = {
    debit: countKeys(expenses),
    credit: countKeys(passiveIncome),
  }

  return rows.map((row) => {
    const pool = remaining[row.direction]
    const key = keyOf(row.date, row.amountMinor)
    const available = pool.get(key) ?? 0
    if (available === 0) return false
    pool.set(key, available - 1)
    return true
  })
}
