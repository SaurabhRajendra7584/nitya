import { createExpense } from '../../../db/repositories/expenses'
import { addToMonthlyIncome } from '../../../db/repositories/income'
import { createPassiveIncomeEntry } from '../../../db/repositories/passiveIncome'
import { monthKeyOf } from '../../../lib/dates'
import type { ReviewRow } from './reviewRows'

export interface ImportSummary {
  expenseCount: number
  passiveIncomeCount: number
  salaryCreditCount: number
}

/**
 * Writes every included, reviewed row to the database: debits become
 * Expenses, salary-looking credits add to the month's main income, and every
 * other credit becomes a dated passive-income entry — kept out of the main
 * stream but still counted into the month's totals.
 */
export async function commitImport(rows: ReviewRow[], accountId: number | null): Promise<ImportSummary> {
  const summary: ImportSummary = { expenseCount: 0, passiveIncomeCount: 0, salaryCreditCount: 0 }

  for (const row of rows) {
    if (!row.include) continue

    if (row.direction === 'debit') {
      if (row.categoryId === null) continue
      await createExpense({
        amountMinor: row.amountMinor,
        date: row.date,
        categoryId: row.categoryId,
        accountId,
        paymentMode: row.paymentMode,
        tags: [],
        notes: row.description,
        recurringRuleId: null,
        isRecurringInstance: false,
      })
      summary.expenseCount += 1
    } else if (row.isSalary) {
      await addToMonthlyIncome(monthKeyOf(row.date), row.amountMinor, accountId)
      summary.salaryCreditCount += 1
    } else {
      await createPassiveIncomeEntry({
        date: row.date,
        source: row.description || 'Bank credit',
        amountMinor: row.amountMinor,
        accountId,
        notes: 'Imported from bank statement',
      })
      summary.passiveIncomeCount += 1
    }
  }

  return summary
}
