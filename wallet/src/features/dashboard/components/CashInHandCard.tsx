import { useState } from 'react'
import { Banknote } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { formatMinor } from '../../../lib/currency'
import { formatMonthLabel, todayKey, monthKeyOf } from '../../../lib/dates'
import { useAccountBalances, useActiveAccounts } from '../../accounts/hooks/useAccounts'
import { TransferSheet } from '../../accounts/components/TransferSheet'
import type { Expense } from '../../../types'

/**
 * What's physically in the wallet, and how much of the viewed month went out
 * as cash. Hidden when there's no Cash account to track. "Withdraw" opens a
 * transfer from a bank account into cash, which is how an ATM visit should be
 * recorded — it moves money rather than spending it.
 */
export function CashInHandCard({ expenses, monthKey }: { expenses: Expense[]; monthKey: string }) {
  const accounts = useActiveAccounts()
  const summary = useAccountBalances(monthKeyOf(todayKey()))
  const [isWithdrawing, setIsWithdrawing] = useState(false)

  const cashAccounts = accounts?.filter((account) => account.type === 'cash') ?? []
  if (!accounts || !summary || cashAccounts.length === 0) return null

  const cashIds = new Set(cashAccounts.map((account) => account.id))
  const cashInHandMinor = summary.balances
    .filter(({ account }) => cashIds.has(account.id))
    .reduce((sum, entry) => sum + entry.balanceMinor, 0)
  const cashSpentMinor = expenses
    .filter((expense) => expense.paymentMode === 'cash')
    .reduce((sum, expense) => sum + expense.amountMinor, 0)
  const source = accounts.find((account) => account.type !== 'cash')

  return (
    <>
      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Banknote size={18} className="shrink-0 text-accent-ink" />
            <div>
              <p className="text-xs text-faint">Cash in hand</p>
              <p className={cashInHandMinor < 0 ? 'tabular text-lg font-semibold text-danger' : 'tabular text-lg font-semibold'}>
                {formatMinor(cashInHandMinor)}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs text-faint">Cash spent · {formatMonthLabel(monthKey)}</p>
            <p className="tabular text-sm font-medium">{formatMinor(cashSpentMinor)}</p>
          </div>
        </div>

        {cashInHandMinor < 0 && (
          <p className="text-xs text-warn">
            Cash expenses add up to more than the cash you have recorded — log an ATM withdrawal or
            check the opening balance.
          </p>
        )}

        {source && (
          <button
            type="button"
            onClick={() => setIsWithdrawing(true)}
            className="min-h-11 w-full rounded-xl border border-line text-xs font-medium text-muted active:bg-pressed"
          >
            Withdrew cash from ATM
          </button>
        )}
      </Card>

      {isWithdrawing && source && (
        <TransferSheet
          accounts={accounts}
          preset={{ fromAccountId: source.id, toAccountId: cashAccounts[0].id, notes: 'ATM withdrawal' }}
          onClose={() => setIsWithdrawing(false)}
        />
      )}
    </>
  )
}
