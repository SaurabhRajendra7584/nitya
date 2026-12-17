import { useState } from 'react'
import { Check, Zap } from 'lucide-react'
import { createExpense, deleteExpense } from '../../../db/repositories/expenses'
import { formatMinor } from '../../../lib/currency'
import { todayKey } from '../../../lib/dates'
import { confirmHaptic } from '../../../lib/haptics'
import { withAlpha } from '../../../lib/categoryPalette'
import { showNotice } from '../../../lib/notice'
import { checkBudgetAfterSave } from '../../budgets/lib/budgetAlert'
import { useFrequentExpenses } from '../hooks/useFrequentExpenses'
import type { Category } from '../../../types'
import type { FrequentExpense } from '../lib/frequent'

export function QuickAddRow({ categoriesById }: { categoriesById: Map<number, Category> }) {
  const suggestions = useFrequentExpenses()
  const [pendingKey, setPendingKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!suggestions || suggestions.length === 0) return null

  async function handleAdd(suggestion: FrequentExpense) {
    const key = `${suggestion.categoryId}|${suggestion.amountMinor}|${suggestion.notes}`
    setPendingKey(key)
    setError(null)

    try {
      const date = todayKey()
      const newId = await createExpense({
        amountMinor: suggestion.amountMinor,
        date,
        categoryId: suggestion.categoryId,
        accountId: suggestion.accountId,
        paymentMode: suggestion.paymentMode,
        tags: suggestion.tags,
        notes: suggestion.notes,
        recurringRuleId: null,
        isRecurringInstance: false,
      })
      confirmHaptic()
      const label = categoriesById.get(suggestion.categoryId)?.name ?? 'Expense'
      // One tap adds, so one tap must be able to take it back — a mis-tap on a
      // chip otherwise means hunting the row down in the Expenses list.
      const undo = {
        label: 'Undo',
        run: () => {
          deleteExpense(newId).catch(() =>
            showNotice({ message: 'Could not undo that expense.', tone: 'warning' }),
          )
        },
      }
      const warning = await checkBudgetAfterSave(date, suggestion.categoryId).catch(() => null)
      showNotice(
        warning
          ? { message: warning, tone: 'warning', action: undo }
          : { message: `${label} · ${formatMinor(suggestion.amountMinor)} added`, action: undo },
      )
    } catch {
      setError('Could not add that expense. Try again.')
    } finally {
      setPendingKey(null)
    }
  }

  return (
    <div className="space-y-1.5">
      <p className="px-1 text-xs font-medium text-faint">Quick add</p>
      <div className="scrollbar-none flex gap-2 overflow-x-auto pb-1">
        {suggestions.map((suggestion) => {
          const key = `${suggestion.categoryId}|${suggestion.amountMinor}|${suggestion.notes}`
          const category = categoriesById.get(suggestion.categoryId)
          const isPending = pendingKey === key

          return (
            <button
              key={key}
              type="button"
              disabled={pendingKey !== null}
              onClick={() => handleAdd(suggestion)}
              className="flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-line bg-elevated px-3 text-xs font-medium transition-transform active:scale-95 disabled:opacity-60"
              style={category ? { borderColor: withAlpha(category.color, '40') } : undefined}
            >
              {isPending ? (
                <Check size={13} className="text-safe" />
              ) : (
                <Zap size={13} className="text-accent-ink" />
              )}
              <span className="max-w-24 truncate">
                {suggestion.notes || category?.name || 'Expense'}
              </span>
              <span className="tabular text-faint">{formatMinor(suggestion.amountMinor)}</span>
            </button>
          )
        })}
      </div>
      {error && <p className="px-1 text-xs text-danger">{error}</p>}
    </div>
  )
}
