import { useState } from 'react'
import { Card } from '../../../components/ui/Card'
import { savePreferences } from '../../../db/repositories/preferences'
import { CURRENCIES, formatMinor, getDisplayCurrency, isCurrencyCode } from '../../../lib/currency'

export function CurrencySection() {
  const [error, setError] = useState<string | null>(null)
  const current = getDisplayCurrency()

  async function handleChange(value: string) {
    if (!isCurrencyCode(value) || value === current) return
    setError(null)
    try {
      await savePreferences({ currency: value })
    } catch {
      setError('Could not change the currency. Try again.')
    }
  }

  return (
    <Card className="space-y-3">
      <div>
        <h2 className="text-sm font-medium">Currency</h2>
        <p className="mt-1 text-xs text-subtle">
          Changes how amounts are shown — e.g. {formatMinor(123456)}. Nothing already recorded is
          converted.
        </p>
      </div>

      <select
        value={current}
        onChange={(event) => handleChange(event.target.value)}
        aria-label="Currency"
        className="min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm text-content focus:border-accent-to/50 focus:outline-none"
      >
        {CURRENCIES.map(({ code, label }) => (
          <option key={code} value={code}>
            {code} — {label}
          </option>
        ))}
      </select>

      {error && <p className="text-xs text-danger">{error}</p>}
    </Card>
  )
}
