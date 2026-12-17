import type { Expense } from '../../../types'

export interface NoteSuggestion {
  notes: string
  categoryId: number
  accountId: number | null
  paymentMode: string | null
  amountMinor: number
}

const MIN_CHARS = 2

function normalize(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ')
}

/**
 * What the user last did for a note like this one: the most recent expense
 * whose note equals (preferred) or starts with what they've typed. Expects
 * `expenses` newest first, so the first hit is the latest.
 */
export function findNoteSuggestion(typed: string, expenses: Expense[]): NoteSuggestion | null {
  const query = normalize(typed)
  if (query.length < MIN_CHARS) return null

  let prefixMatch: Expense | null = null
  for (const expense of expenses) {
    const notes = normalize(expense.notes)
    if (!notes) continue
    if (notes === query) return toSuggestion(expense)
    if (!prefixMatch && notes.startsWith(query)) prefixMatch = expense
  }

  return prefixMatch ? toSuggestion(prefixMatch) : null
}

function toSuggestion(expense: Expense): NoteSuggestion {
  return {
    notes: expense.notes.trim(),
    categoryId: expense.categoryId,
    accountId: expense.accountId,
    paymentMode: expense.paymentMode ?? null,
    amountMinor: expense.amountMinor,
  }
}
