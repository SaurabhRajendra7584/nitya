import { AlertTriangle } from 'lucide-react'
import { formatMinor } from '../../../lib/currency'
import { formatShortDate } from '../../../lib/dates'
import { getPaymentModes, isPaymentMode } from '../../../lib/paymentModes'
import type { Category } from '../../../types'
import type { ReviewRow } from '../lib/reviewRows'

export function ImportPreviewRow({
  row,
  categories,
  onChange,
}: {
  row: ReviewRow
  categories: Category[]
  onChange: (next: ReviewRow) => void
}) {
  return (
    <div className="space-y-2 px-4 py-3">
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={row.include}
          onChange={(event) => onChange({ ...row, include: event.target.checked })}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-line accent-current"
        />

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm">{row.description || '(no remark)'}</p>
          <p className="flex items-center gap-1 text-xs text-faint">
            {formatShortDate(row.date)}
            {row.isLikelyDuplicate && (
              <span className="inline-flex items-center gap-0.5 text-warn">
                <AlertTriangle size={11} />
                already recorded?
              </span>
            )}
            {!row.directionIsConfident && (
              <span className="inline-flex items-center gap-0.5 text-warn">
                <AlertTriangle size={11} />
                check direction
              </span>
            )}
          </p>
        </div>

        <div className="shrink-0 text-right">
          <button
            type="button"
            onClick={() =>
              onChange({ ...row, direction: row.direction === 'debit' ? 'credit' : 'debit' })
            }
            className={`tabular text-sm font-medium ${row.direction === 'debit' ? 'text-danger' : 'text-safe'}`}
            title="Tap to switch between expense and income"
          >
            {row.direction === 'debit' ? '−' : '+'} {formatMinor(row.amountMinor)}
          </button>
        </div>
      </div>

      {row.include && row.direction === 'debit' && (
        <div className="ml-7 flex gap-2">
          <select
            aria-label="Category"
            value={row.categoryId ?? ''}
            onChange={(event) => onChange({ ...row, categoryId: Number(event.target.value) })}
            className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-2 py-1.5 text-xs text-content focus:border-accent-to/50 focus:outline-none"
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Payment mode"
            value={row.paymentMode ?? ''}
            onChange={(event) => {
              const value = event.target.value
              onChange({ ...row, paymentMode: isPaymentMode(value) ? value : null })
            }}
            className="w-24 shrink-0 rounded-lg border border-line bg-surface px-2 py-1.5 text-xs text-content focus:border-accent-to/50 focus:outline-none"
          >
            <option value="">No mode</option>
            {getPaymentModes().map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      )}

      {row.include && row.direction === 'credit' && (
        <label className="ml-7 flex w-fit items-center gap-1.5 text-xs text-faint">
          <input
            type="checkbox"
            checked={row.isSalary}
            onChange={(event) => onChange({ ...row, isSalary: event.target.checked })}
            className="h-3.5 w-3.5 rounded border-line accent-current"
          />
          This is main/salary income, not passive income
        </label>
      )}
    </div>
  )
}
