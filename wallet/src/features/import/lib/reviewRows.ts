import { fallbackCategoryId, guessCategoryId, looksLikeSalary } from './categorize'
import type { StatementDirection } from './statementTypes'
import type { Category } from '../../../types'
import type { ParsedStatementRow } from './statementTypes'

export interface ReviewRow {
  key: number
  date: string
  description: string
  amountMinor: number
  direction: StatementDirection
  directionIsConfident: boolean
  include: boolean
  /** Only meaningful for debit rows. */
  categoryId: number | null
  /** Only meaningful for credit rows: salary goes to main income, everything else to the passive income ledger. */
  isSalary: boolean
  /** An entry with the same date and amount is already recorded — left unticked so it isn't doubled. */
  isLikelyDuplicate: boolean
}

export function buildReviewRows(
  parsed: ParsedStatementRow[],
  categories: Category[],
  duplicateFlags: boolean[] = [],
): ReviewRow[] {
  return parsed.map((row, index) => ({
    key: index,
    date: row.date,
    description: row.description,
    amountMinor: row.amountMinor,
    direction: row.direction,
    directionIsConfident: row.directionIsConfident,
    include: !duplicateFlags[index],
    isLikelyDuplicate: duplicateFlags[index] ?? false,
    categoryId:
      row.direction === 'debit' ? (guessCategoryId(row.description, categories) ?? fallbackCategoryId(categories)) : null,
    isSalary: row.direction === 'credit' && looksLikeSalary(row.description),
  }))
}
