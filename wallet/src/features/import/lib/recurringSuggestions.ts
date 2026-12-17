import { monthKeyOf } from '../../../lib/dates'
import type { Expense, PaymentMode, RecurringRule } from '../../../types'

export interface RecurringCandidate {
  notes: string
  categoryId: number
  paymentMode: PaymentMode | null
  amountMinor: number
  monthCount: number
  mostRecentDate: string
}

function normalize(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ')
}

/**
 * Finds remarks that showed up this import *and* have appeared in at least
 * one other month of existing history at a similar amount — the pattern of
 * a subscription or bill that's been paid by hand (or imported) every month
 * without ever being set up as a recurring rule here. Only surfaces
 * candidates the just-imported rows actually touched, so this doesn't nag
 * about old patterns unrelated to what was just imported.
 */
export function findRecurringCandidates(
  allExpenses: Expense[],
  importedNotes: string[],
  existingRules: RecurringRule[],
): RecurringCandidate[] {
  const alreadyRecurring = new Set(
    existingRules.map((rule) => normalize(rule.templateNotes)).filter(Boolean),
  )
  const importedKeys = new Set(importedNotes.map(normalize).filter(Boolean))

  const groups = new Map<string, Expense[]>()
  for (const expense of allExpenses) {
    if (expense.recurringRuleId !== null) continue
    const key = normalize(expense.notes)
    if (!key || !importedKeys.has(key)) continue
    const list = groups.get(key)
    if (list) list.push(expense)
    else groups.set(key, [expense])
  }

  const candidates: RecurringCandidate[] = []

  for (const [key, occurrences] of groups) {
    if (alreadyRecurring.has(key)) continue

    const distinctMonths = new Set(occurrences.map((expense) => monthKeyOf(expense.date)))
    if (distinctMonths.size < 2) continue

    // Consistent amounts (within 10%) distinguish a recurring bill from a
    // coincidental repeat of the same merchant name at unrelated amounts.
    const amounts = occurrences.map((expense) => expense.amountMinor)
    if (Math.max(...amounts) > Math.min(...amounts) * 1.1) continue

    const mostRecent = [...occurrences].sort((a, b) => b.date.localeCompare(a.date))[0]

    candidates.push({
      notes: mostRecent.notes,
      categoryId: mostRecent.categoryId,
      paymentMode: mostRecent.paymentMode ?? null,
      amountMinor: mostRecent.amountMinor,
      monthCount: distinctMonths.size,
      mostRecentDate: mostRecent.date,
    })
  }

  return candidates.sort((a, b) => b.monthCount - a.monthCount)
}
