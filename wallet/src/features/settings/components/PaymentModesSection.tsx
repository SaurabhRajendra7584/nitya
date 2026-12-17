import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { db } from '../../../db/db'
import { savePreferences } from '../../../db/repositories/preferences'
import { usePreferences } from '../../accounts/hooks/useAccounts'
import {
  BUILT_IN_PAYMENT_MODES,
  getPaymentModes,
  slugifyPaymentMode,
} from '../../../lib/paymentModes'

const MAX_LABEL_LENGTH = 20

export function PaymentModesSection() {
  const preferences = usePreferences()
  const [label, setLabel] = useState('')
  const [error, setError] = useState<string | null>(null)

  const custom = preferences?.customPaymentModes ?? []

  async function handleAdd() {
    const trimmed = label.trim()
    const value = slugifyPaymentMode(trimmed)
    if (!value) {
      setError('Give the mode a name, e.g. Net banking.')
      return
    }
    if (getPaymentModes().some((mode) => mode.value === value || mode.label.toLowerCase() === trimmed.toLowerCase())) {
      setError('That mode already exists.')
      return
    }

    try {
      await savePreferences({ customPaymentModes: [...custom, { value, label: trimmed }] })
      setLabel('')
      setError(null)
    } catch {
      setError('Could not add that mode. Try again.')
    }
  }

  async function handleRemove(value: string) {
    try {
      const [expenseCount, ruleCount] = await Promise.all([
        db.expenses.filter((expense) => expense.paymentMode === value).count(),
        db.recurringRules.filter((rule) => rule.templatePaymentMode === value).count(),
      ])
      if (expenseCount + ruleCount > 0) {
        setError(
          `Still used by ${expenseCount} expense(s)${ruleCount > 0 ? ` and ${ruleCount} recurring rule(s)` : ''} — change those first.`,
        )
        return
      }
      await savePreferences({ customPaymentModes: custom.filter((mode) => mode.value !== value) })
      setError(null)
    } catch {
      setError('Could not remove that mode. Try again.')
    }
  }

  return (
    <Card className="space-y-3">
      <div>
        <h2 className="text-sm font-medium">Payment modes</h2>
        <p className="mt-1 text-xs text-subtle">
          {BUILT_IN_PAYMENT_MODES.map((mode) => mode.label).join(', ')} are built in. Add your own,
          like Net banking or Paytm.
        </p>
      </div>

      {custom.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {custom.map((mode) => (
            <span
              key={mode.value}
              className="inline-flex min-h-9 items-center gap-1 rounded-full border border-line pl-3 pr-1 text-xs font-medium"
            >
              {mode.label}
              <button
                type="button"
                onClick={() => handleRemove(mode.value)}
                aria-label={`Remove ${mode.label}`}
                className="flex h-8 w-8 items-center justify-center rounded-full text-subtle active:bg-pressed"
              >
                <X size={14} />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex gap-2">
        <input
          type="text"
          value={label}
          maxLength={MAX_LABEL_LENGTH}
          onChange={(event) => {
            setLabel(event.target.value)
            if (error) setError(null)
          }}
          placeholder="e.g. Net banking"
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
        />
        <button
          type="button"
          onClick={handleAdd}
          aria-label="Add payment mode"
          className="flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-gradient-to-br from-accent-from to-accent-to text-on-accent active:scale-[0.97]"
        >
          <Plus size={18} strokeWidth={2.5} />
        </button>
      </div>

      {error && <p className="text-xs text-danger">{error}</p>}
    </Card>
  )
}
