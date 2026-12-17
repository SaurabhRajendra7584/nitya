import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowLeftRight, ChevronRight, CreditCard, Pencil, Plus, Trash2 } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Card } from '../../../components/ui/Card'
import { formatMinor } from '../../../lib/currency'
import { formatShortDate, monthKeyOf, todayKey } from '../../../lib/dates'
import { withAlpha } from '../../../lib/categoryPalette'
import { deleteTransfer, listTransfers, restoreTransfer } from '../../../db/repositories/transfers'
import { showNotice } from '../../../lib/notice'
import { useAccountBalances, useAccounts } from '../hooks/useAccounts'
import { AccountFormSheet } from '../components/AccountFormSheet'
import { TransferSheet } from '../components/TransferSheet'
import { getAccountIcon, getAccountTypeLabel } from '../lib/accountTypes'
import type { Account } from '../../../types'

export function AccountsPage() {
  const monthKey = monthKeyOf(todayKey())
  const accounts = useAccounts()
  const summary = useAccountBalances(monthKey)
  const transfers = useLiveQuery(() => listTransfers(), [])

  const [editing, setEditing] = useState<'create' | Account | null>(null)
  const [isTransferring, setIsTransferring] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const accountsById = useMemo(() => {
    const map = new Map<number, Account>()
    for (const account of accounts ?? []) map.set(account.id, account)
    return map
  }, [accounts])

  const isLoading = accounts === undefined || summary === undefined || transfers === undefined

  const activeAccounts = accounts?.filter((account) => !account.isArchived) ?? []
  const recentTransfers = transfers?.slice(0, 5) ?? []

  async function handleDeleteTransfer(id: number) {
    try {
      const removed = await deleteTransfer(id)
      if (removed) {
        showNotice({
          message: 'Transfer deleted',
          action: {
            label: 'Undo',
            run: () => {
              restoreTransfer(removed).catch(() =>
                showNotice({ message: 'Could not restore that transfer.', tone: 'warning' }),
              )
            },
          },
        })
      }
    } catch {
      setError('Could not delete that transfer. Try again.')
    }
  }

  return (
    <div className="space-y-4 px-4 pt-6">
      <div className="flex items-center gap-3">
        <Link
          to="/account"
          aria-label="Back to Account"
          className="-ml-1.5 flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed"
        >
          <ArrowLeft size={20} />
        </Link>
        <h1 className="text-lg font-medium tracking-tight">Accounts</h1>
      </div>

      {error && (
        <p className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2.5 text-sm text-danger">
          {error}
        </p>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((index) => (
            <Card key={index} className="h-20 animate-pulse bg-skeleton" />
          ))}
        </div>
      ) : (
        <>
          <div>
            <p className="text-sm text-subtle">Total balance</p>
            <p className="tabular text-4xl font-semibold">{formatMinor(summary.totalMinor)}</p>
            <p className="mt-1 text-xs text-faint">
              Across {activeAccounts.length} active account
              {activeAccounts.length === 1 ? '' : 's'}
            </p>
          </div>

          {summary.unassignedExpenseCount > 0 && (
            <Card className="text-xs text-warn">
              {summary.unassignedExpenseCount} expense
              {summary.unassignedExpenseCount === 1 ? '' : 's'} aren&apos;t assigned to an account,
              so they don&apos;t affect any balance. Open one and pick an account to include it.
            </Card>
          )}

          <div className="space-y-2">
            {summary.balances.map(({ account, balanceMinor, spentThisMonthMinor }) => {
              const Icon = getAccountIcon(account.type)

              return (
                <Card
                  key={account.id}
                  className={account.isArchived ? 'flex items-center gap-3 opacity-50' : 'flex items-center gap-3'}
                >
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                    style={{ backgroundColor: withAlpha(account.color), color: account.color }}
                  >
                    <Icon size={18} strokeWidth={2.25} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {account.name}
                      {account.isArchived && (
                        <span className="ml-1.5 text-xs font-normal text-faint">archived</span>
                      )}
                    </p>
                    <p className="text-xs text-faint">
                      {getAccountTypeLabel(account.type)}
                      {spentThisMonthMinor > 0 &&
                        ` · ${formatMinor(spentThisMonthMinor)} spent this month`}
                    </p>
                  </div>

                  <p
                    className={
                      balanceMinor < 0
                        ? 'tabular shrink-0 text-sm font-semibold text-danger'
                        : 'tabular shrink-0 text-sm font-semibold'
                    }
                  >
                    {formatMinor(balanceMinor)}
                  </p>

                  <button
                    type="button"
                    onClick={() => setEditing(account)}
                    aria-label={`Edit ${account.name}`}
                    className="-mr-1 flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-subtle active:bg-pressed"
                  >
                    <Pencil size={16} />
                  </button>
                </Card>
              )
            })}
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => setEditing('create')}
              className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-accent-from to-accent-to text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98]"
            >
              <Plus size={18} strokeWidth={2.5} />
              Add account
            </button>
            <button
              onClick={() => setIsTransferring(true)}
              disabled={activeAccounts.length < 2}
              className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-line text-sm font-medium text-muted active:bg-pressed disabled:opacity-40"
            >
              <ArrowLeftRight size={16} />
              Move money
            </button>
          </div>

          {activeAccounts.some((account) => account.type === 'card') && (
            <Link to="/cards">
              <Card className="flex min-h-11 items-center gap-3">
                <CreditCard size={18} className="shrink-0 text-accent-ink" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">Card bills</p>
                  <p className="text-xs text-faint">Statement totals, due dates and pay-bill</p>
                </div>
                <ChevronRight size={18} className="shrink-0 text-faint" />
              </Card>
            </Link>
          )}

          {activeAccounts.length < 2 && (
            <p className="px-1 text-xs text-faint">
              Add a second account to move money between them.
            </p>
          )}

          {recentTransfers.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-medium text-subtle">Recent transfers</h2>
              <Card className="divide-y divide-line-soft p-0">
                {recentTransfers.map((transfer) => (
                  <div key={transfer.id} className="flex items-center gap-2 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">
                        {accountsById.get(transfer.fromAccountId)?.name ?? 'Removed'} →{' '}
                        {accountsById.get(transfer.toAccountId)?.name ?? 'Removed'}
                      </p>
                      <p className="text-xs text-faint">
                        {formatShortDate(transfer.date)}
                        {transfer.notes && ` · ${transfer.notes}`}
                      </p>
                    </div>
                    <p className="tabular shrink-0 text-sm font-medium">
                      {formatMinor(transfer.amountMinor)}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleDeleteTransfer(transfer.id)}
                      aria-label="Delete transfer"
                      className="-mr-1 flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-subtle active:bg-danger/20 active:text-danger"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </Card>
            </div>
          )}
        </>
      )}

      {editing !== null && (
        <AccountFormSheet
          account={editing === 'create' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}

      {isTransferring && (
        <TransferSheet accounts={activeAccounts} onClose={() => setIsTransferring(false)} />
      )}
    </div>
  )
}
