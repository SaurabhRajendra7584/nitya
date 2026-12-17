import { useState } from 'react'
import { QrCode } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { getMyUpiId, isValidUpiId, setMyUpiId } from '../../../lib/upi'

/** The user's own UPI id — used to build "pay me" links when someone owes them money. */
export function UpiSection() {
  const [value, setValue] = useState(getMyUpiId)
  const [saved, setSaved] = useState(false)
  const invalid = value.trim() !== '' && !isValidUpiId(value)

  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2">
        <QrCode size={18} className="text-accent-ink" />
        <h2 className="text-sm font-medium">My UPI ID</h2>
      </div>
      <input
        type="text"
        value={value}
        autoCapitalize="none"
        autoCorrect="off"
        onChange={(event) => {
          setValue(event.target.value)
          setSaved(false)
          if (isValidUpiId(event.target.value) || event.target.value.trim() === '') setMyUpiId(event.target.value)
        }}
        onBlur={() => setSaved(!invalid && value.trim() !== '')}
        placeholder="yourname@bank"
        aria-label="My UPI ID"
        className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
      />
      {invalid && <p className="text-xs text-danger">That doesn't look like a UPI ID (name@bank).</p>}
      {saved && <p className="text-xs text-safe">Saved on this phone.</p>}
      <p className="text-xs text-faint">
        On a person who owes you, "Ask via UPI" shares a message with a pay link filled with this ID and the pending amount.
      </p>
    </Card>
  )
}
