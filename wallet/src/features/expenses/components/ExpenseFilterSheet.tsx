import { useState } from 'react'
import { X } from 'lucide-react'
import clsx from 'clsx'
import { CategoryChip } from '../../categories/components/CategoryChip'
import { toEditableAmount, toMinor, parseAmount } from '../../../lib/currency'
import { useSheetDismiss } from '../../../hooks/useSheetDismiss'
import { PAYMENT_MODES } from '../../../lib/paymentModes'
import { type ExpenseFilters, emptyFilters } from '../lib/search'
import type { Account, Category, PaymentMode } from '../../../types'

export function ExpenseFilterSheet({
  filters,
  categories,
  accounts,
  tags,
  onApply,
  onClose,
}: {
  filters: ExpenseFilters
  categories: Category[]
  accounts: Account[]
  tags: Array<{ tag: string; count: number }>
  onApply: (next: ExpenseFilters) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState<ExpenseFilters>(filters)
  const { backdropProps, dialogProps } = useSheetDismiss(onClose)

  function toggleCategory(id: number) {
    setDraft((current) => {
      const next = new Set(current.categoryIds)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return { ...current, categoryIds: next }
    })
  }

  function toggleAccount(id: number) {
    setDraft((current) => {
      const next = new Set(current.accountIds)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return { ...current, accountIds: next }
    })
  }

  function togglePaymentMode(mode: PaymentMode) {
    setDraft((current) => {
      const next = new Set(current.paymentModes)
      if (next.has(mode)) next.delete(mode)
      else next.add(mode)
      return { ...current, paymentModes: next }
    })
  }

  return (
    <div {...backdropProps} className="fixed inset-0 z-50 flex flex-col justify-end bg-backdrop">
      <div
        {...dialogProps}
        aria-label="Filter expenses"
        className="max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-line bg-surface-hi p-4 pb-10 focus:outline-none"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-medium tracking-tight">Filter</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="-mr-1.5 flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed"
          >
            <X size={20} />
          </button>
        </div>

        <div className="space-y-5">
          {categories.length > 0 && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-subtle">Categories</label>
              <div className="flex flex-wrap gap-2">
                {categories.map((category) => (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => toggleCategory(category.id)}
                    className={clsx(
                      'min-h-11 rounded-full border px-1',
                      draft.categoryIds.has(category.id)
                        ? 'border-accent-to/60 bg-accent-to/10'
                        : 'border-line opacity-60',
                    )}
                  >
                    <CategoryChip category={category} size="sm" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {accounts.length > 0 && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-subtle">Accounts</label>
              <div className="flex flex-wrap gap-2">
                {accounts.map((account) => (
                  <button
                    key={account.id}
                    type="button"
                    onClick={() => toggleAccount(account.id)}
                    className={clsx(
                      'min-h-11 rounded-full border px-3 text-xs font-medium',
                      draft.accountIds.has(account.id)
                        ? 'border-accent-to/60 bg-accent-to/10 text-accent-ink'
                        : 'border-line text-subtle',
                    )}
                  >
                    {account.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Payment mode</label>
            <div className="flex flex-wrap gap-2">
              {PAYMENT_MODES.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => togglePaymentMode(value)}
                  className={clsx(
                    'min-h-11 rounded-full border px-3 text-xs font-medium',
                    draft.paymentModes.has(value)
                      ? 'border-accent-to/60 bg-accent-to/10 text-accent-ink'
                      : 'border-line text-subtle',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {tags.length > 0 && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-subtle">Tag</label>
              <div className="flex flex-wrap gap-2">
                {tags.slice(0, 12).map(({ tag, count }) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() =>
                      setDraft((current) => ({
                        ...current,
                        tag: current.tag === tag ? null : tag,
                      }))
                    }
                    className={clsx(
                      'min-h-11 rounded-full border px-3 text-xs font-medium',
                      draft.tag === tag
                        ? 'border-accent-to/60 bg-accent-to/10 text-accent-ink'
                        : 'border-line text-subtle',
                    )}
                  >
                    {tag} <span className="text-faint">({count})</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-subtle">From</label>
              <input
                type="date"
                value={draft.startDate ?? ''}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, startDate: event.target.value || null }))
                }
                className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content focus:border-accent-to/50 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-subtle">To</label>
              <input
                type="date"
                value={draft.endDate ?? ''}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, endDate: event.target.value || null }))
                }
                className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content focus:border-accent-to/50 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-subtle">Min amount</label>
              <input
                type="text"
                inputMode="decimal"
                value={draft.minAmountMinor !== null ? toEditableAmount(draft.minAmountMinor) : ''}
                onChange={(event) => {
                  const parsed = parseAmount(event.target.value)
                  setDraft((current) => ({
                    ...current,
                    minAmountMinor: parsed === null ? null : toMinor(event.target.value),
                  }))
                }}
                placeholder="0.00"
                className="tabular w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-subtle">Max amount</label>
              <input
                type="text"
                inputMode="decimal"
                value={draft.maxAmountMinor !== null ? toEditableAmount(draft.maxAmountMinor) : ''}
                onChange={(event) => {
                  const parsed = parseAmount(event.target.value)
                  setDraft((current) => ({
                    ...current,
                    maxAmountMinor: parsed === null ? null : toMinor(event.target.value),
                  }))
                }}
                placeholder="0.00"
                className="tabular w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setDraft({ ...emptyFilters(), query: draft.query })}
              className="min-h-11 flex-1 rounded-xl border border-line text-sm font-medium text-muted active:bg-pressed"
            >
              Clear filters
            </button>
            <button
              type="button"
              onClick={() => onApply(draft)}
              className="min-h-11 flex-1 rounded-xl bg-gradient-to-br from-accent-from to-accent-to text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98]"
            >
              Apply
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
