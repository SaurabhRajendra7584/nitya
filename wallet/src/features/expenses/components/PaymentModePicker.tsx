import { getPaymentModes } from '../../../lib/paymentModes'
import type { PaymentMode } from '../../../types'

/** One button per mode; tapping the active one clears it, since a mode is optional. */
export function PaymentModePicker({
  value,
  onChange,
}: {
  value: PaymentMode | null
  onChange: (mode: PaymentMode | null) => void
}) {
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {getPaymentModes().map(({ value: mode, label }) => {
        const active = value === mode
        return (
          <button
            key={mode}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(active ? null : mode)}
            className={`min-h-11 rounded-xl border text-sm font-medium transition-colors ${
              active
                ? 'border-accent-to/60 bg-accent-from/10 text-accent-to'
                : 'border-line bg-surface text-muted active:bg-pressed'
            }`}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}
