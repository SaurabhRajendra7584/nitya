import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CreditCard } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { formatMinor, toEditableAmount } from '../../../lib/currency'
import { formatShortDate } from '../../../lib/dates'
import { useAccounts } from '../hooks/useAccounts'
import { useCardBills } from '../hooks/useCardBills'
import { TransferSheet, type TransferPreset } from '../components/TransferSheet'
import { AccountFormSheet } from '../components/AccountFormSheet'
import type { Account } from '../../../types'

function dueLabel(daysLeft: number): { text: string; tone: string } {
  if (daysLeft < 0) return { text: `Overdue by ${-daysLeft} day${daysLeft === -1 ? '' : 's'}`, tone: 'text-danger' }
  if (daysLeft === 0) return { text: 'Due today', tone: 'text-danger' }
  if (daysLeft <= 3) return { text: `Due in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`, tone: 'text-warn' }
  return { text: `Due in ${daysLeft} days`, tone: 'text-faint' }
}

export function CardBillsPage() {
  const bills = useCardBills()
  const accounts = useAccounts()
  const [transfer, setTransfer] = useState<TransferPreset | null>(null)
  const [editing, setEditing] = useState<Account | null>(null)

  const activeAccounts = useMemo(
    () => accounts?.filter((account) => !account.isArchived) ?? [],
    [accounts],
  )

  function payBill(cardId: number, amountMinor: number) {
    const source = activeAccounts.find((account) => account.id !== cardId && account.type !== 'card')
    setTransfer({
      fromAccountId: source?.id ?? null,
      toAccountId: cardId,
      amount: amountMinor > 0 ? toEditableAmount(amountMinor) : '',
      notes: 'Card bill payment',
    })
  }

  return (
    <div className="space-y-4 px-4 pt-6">
      <div className="flex items-center gap-3">
        <Link
          to="/accounts"
          aria-label="Back to Accounts"
          className="-ml-1.5 flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed"
        >
          <ArrowLeft size={20} />
        </Link>
        <h1 className="text-lg font-medium tracking-tight">Card bills</h1>
      </div>

      {bills === undefined ? (
        <Card className="h-32 animate-pulse bg-skeleton" />
      ) : bills.length === 0 ? (
        <Card className="space-y-2 text-sm text-subtle">
          <CreditCard size={20} className="text-accent-ink" />
          <p className="font-medium text-muted">No card accounts yet</p>
          <p className="text-xs text-faint">
            Add an account of type Card, with its statement and due days, to see each bill and get
            reminded before it&apos;s due.
          </p>
        </Card>
      ) : (
        bills.map(({ account, outstandingMinor, unbilledMinor, statement }) => (
          <Card key={account.id} className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{account.name}</p>
                <p className="text-xs text-faint">
                  {statement
                    ? `Statement day ${account.statementDay} · due day ${account.dueDay}`
                    : 'No billing days set'}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-xs text-faint">Outstanding</p>
                <p className="tabular text-sm font-semibold">{formatMinor(outstandingMinor)}</p>
              </div>
            </div>

            {statement ? (
              <div className="space-y-1 rounded-xl bg-elevated px-3 py-2.5">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-subtle">Last statement ({formatShortDate(statement.closedOn)})</span>
                  <span className="tabular font-medium">{formatMinor(statement.billMinor)}</span>
                </div>
                {statement.paidMinor > 0 && (
                  <div className="flex items-baseline justify-between text-xs text-faint">
                    <span>Paid since</span>
                    <span className="tabular">− {formatMinor(statement.paidMinor)}</span>
                  </div>
                )}
                <div className="flex items-baseline justify-between text-sm">
                  <span className={statement.remainingMinor > 0 ? dueLabel(statement.daysLeft).tone : 'text-safe'}>
                    {statement.remainingMinor > 0
                      ? `${dueLabel(statement.daysLeft).text} · ${formatShortDate(statement.dueDate)}`
                      : 'Paid'}
                  </span>
                  <span className="tabular font-semibold">{formatMinor(statement.remainingMinor)}</span>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setEditing(account)}
                className="min-h-11 w-full rounded-xl border border-line text-xs font-medium text-muted active:bg-pressed"
              >
                Set statement &amp; due day
              </button>
            )}

            {statement && (
              <p className="text-xs text-faint">
                {formatMinor(unbilledMinor)} spent since — goes on the next bill.
              </p>
            )}

            <button
              type="button"
              onClick={() => payBill(account.id, statement?.remainingMinor ?? outstandingMinor)}
              disabled={activeAccounts.length < 2}
              className="min-h-11 w-full rounded-xl bg-gradient-to-br from-accent-from to-accent-to text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98] disabled:opacity-40"
            >
              Pay bill
            </button>
          </Card>
        ))
      )}

      {transfer && (
        <TransferSheet accounts={activeAccounts} preset={transfer} onClose={() => setTransfer(null)} />
      )}
      {editing && <AccountFormSheet account={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
