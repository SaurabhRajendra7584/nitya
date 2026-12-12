import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { ChevronLeft, Plus } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { formatMinor } from '../../../lib/currency'
import { useDebtsWithOutstanding, useDebtTotals } from '../hooks/useDebts'
import { DebtRow } from '../components/DebtRow'
import { DebtFormSheet } from '../components/DebtFormSheet'
import { DebtPaymentSheet } from '../components/DebtPaymentSheet'
import type { DebtType } from '../../../types'
import type { DebtWithOutstanding } from '../lib/debtStats'

function RatioCard({
  totalCreditMinor,
  totalDebtMinor,
  debtToCreditRatio,
}: {
  totalCreditMinor: number
  totalDebtMinor: number
  debtToCreditRatio: number | null
}) {
  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-faint">You're owed</p>
          <p className="tabular text-lg font-semibold text-safe">{formatMinor(totalCreditMinor)}</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-faint">You owe</p>
          <p className="tabular text-lg font-semibold text-danger">{formatMinor(totalDebtMinor)}</p>
        </div>
      </div>

      <div className="border-t border-line-soft pt-3 text-center">
        <p className="text-xs text-faint">Debt-to-credit ratio</p>
        <p className="tabular text-2xl font-semibold">
          {debtToCreditRatio === null ? '—' : debtToCreditRatio.toFixed(2)}
        </p>
        <p className="mt-1 text-xs text-faint">
          {debtToCreditRatio === null
            ? 'Nothing lent out yet to compare against.'
            : debtToCreditRatio <= 1
              ? 'What you owe is covered by what you’re owed.'
              : 'You owe more than you’re owed — worth keeping an eye on.'}
        </p>
      </div>
    </Card>
  )
}

export function DebtsPage() {
  const navigate = useNavigate()
  const debts = useDebtsWithOutstanding()
  const totals = useDebtTotals()
  const [tab, setTab] = useState<DebtType>('lent')
  const [isAdding, setIsAdding] = useState(false)
  const [editingDebt, setEditingDebt] = useState<DebtWithOutstanding | null>(null)
  const [repayingDebt, setRepayingDebt] = useState<DebtWithOutstanding | null>(null)

  const tabDebts = (debts ?? [])
    .filter((debt) => debt.type === tab)
    .sort((a, b) => Number(a.isSettled) - Number(b.isSettled) || b.date.localeCompare(a.date))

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
        <h1 className="text-lg font-medium tracking-tight">Debts &amp; loans</h1>
      </div>

      {totals === undefined ? (
        <Card className="h-32 animate-pulse bg-skeleton" />
      ) : (
        <RatioCard
          totalCreditMinor={totals.totalCreditMinor}
          totalDebtMinor={totals.totalDebtMinor}
          debtToCreditRatio={totals.debtToCreditRatio}
        />
      )}

      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-1 rounded-xl border border-line p-1">
          <button
            type="button"
            onClick={() => setTab('lent')}
            className={clsx(
              'flex-1 rounded-lg py-2 text-sm font-medium transition-colors',
              tab === 'lent' ? 'bg-safe/15 text-safe' : 'text-faint',
            )}
          >
            Lent out
          </button>
          <button
            type="button"
            onClick={() => setTab('borrowed')}
            className={clsx(
              'flex-1 rounded-lg py-2 text-sm font-medium transition-colors',
              tab === 'borrowed' ? 'bg-danger/15 text-danger' : 'text-faint',
            )}
          >
            Borrowed
          </button>
        </div>
        <button
          type="button"
          onClick={() => setIsAdding(true)}
          aria-label="Add record"
          className="flex min-h-11 min-w-11 items-center justify-center rounded-full bg-gradient-to-br from-accent-from to-accent-to text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98]"
        >
          <Plus size={18} strokeWidth={2.5} />
        </button>
      </div>

      {debts === undefined ? (
        <Card className="h-24 animate-pulse bg-skeleton" />
      ) : tabDebts.length === 0 ? (
        <Card className="py-6 text-center text-sm text-faint">
          {tab === 'lent' ? 'No money lent out yet.' : 'No borrowed money on record.'}
        </Card>
      ) : (
        <Card className="!py-0 divide-y divide-line-soft">
          {tabDebts.map((debt) => (
            <DebtRow
              key={debt.id}
              debt={debt}
              onEdit={() => setEditingDebt(debt)}
              onRepay={() => setRepayingDebt(debt)}
            />
          ))}
        </Card>
      )}

      {isAdding && <DebtFormSheet defaultType={tab} onClose={() => setIsAdding(false)} />}
      {editingDebt && (
        <DebtFormSheet
          debt={editingDebt}
          defaultType={editingDebt.type}
          onClose={() => setEditingDebt(null)}
        />
      )}
      {repayingDebt && (
        <DebtPaymentSheet debt={repayingDebt} onClose={() => setRepayingDebt(null)} />
      )}
    </div>
  )
}
