import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, Plus } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { formatMinor } from '../../../lib/currency'
import { useMonthParam } from '../../../hooks/useMonthParam'
import { useMaxNavigableMonth } from '../../../hooks/useMaxNavigableMonth'
import { MonthSwitcher } from '../../dashboard/components/MonthSwitcher'
import { usePassiveIncomeForMonth } from '../hooks/usePassiveIncome'
import { PassiveIncomeRow } from '../components/PassiveIncomeRow'
import { PassiveIncomeFormSheet } from '../components/PassiveIncomeFormSheet'
import type { PassiveIncomeEntry } from '../../../types'

export function PassiveIncomePage() {
  const navigate = useNavigate()
  const [monthKey, setMonthKey] = useMonthParam()
  const maxMonthKey = useMaxNavigableMonth()
  const entries = usePassiveIncomeForMonth(monthKey)
  const [isAdding, setIsAdding] = useState(false)
  const [editingEntry, setEditingEntry] = useState<PassiveIncomeEntry | null>(null)

  const totalMinor = (entries ?? []).reduce((sum, entry) => sum + entry.amountMinor, 0)

  return (
    <div className="space-y-4 px-4 pt-6">
      <div className="flex items-center gap-2">
        <button
          onClick={() => navigate(-1)}
          aria-label="Back"
          className="-ml-2 flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed"
        >
          <ChevronLeft size={20} />
        </button>
        <h1 className="text-lg font-medium tracking-tight">Passive income</h1>
      </div>

      <MonthSwitcher monthKey={monthKey} onChange={setMonthKey} maxMonthKey={maxMonthKey} />

      <Card className="flex items-center justify-between">
        <div>
          <p className="text-xs text-faint">Total this month</p>
          <p className="tabular text-2xl font-semibold text-safe">{formatMinor(totalMinor)}</p>
        </div>
        <button
          type="button"
          onClick={() => setIsAdding(true)}
          className="flex min-h-11 items-center gap-1.5 rounded-full bg-gradient-to-br from-accent-from to-accent-to px-4 text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98]"
        >
          <Plus size={16} strokeWidth={2.5} />
          Add
        </button>
      </Card>

      <p className="px-1 text-xs text-faint">
        Kept separate here from your main income, but counted into Remaining Balance and Savings
        Rate on Home alongside it.
      </p>

      {entries === undefined ? (
        <Card className="h-24 animate-pulse bg-skeleton" />
      ) : entries.length === 0 ? (
        <Card className="py-6 text-center text-sm text-faint">
          No passive income logged for this month yet.
        </Card>
      ) : (
        <Card className="!py-0 divide-y divide-line-soft">
          {entries.map((entry) => (
            <PassiveIncomeRow key={entry.id} entry={entry} onEdit={() => setEditingEntry(entry)} />
          ))}
        </Card>
      )}

      {isAdding && <PassiveIncomeFormSheet onClose={() => setIsAdding(false)} />}
      {editingEntry && (
        <PassiveIncomeFormSheet entry={editingEntry} onClose={() => setEditingEntry(null)} />
      )}
    </div>
  )
}
