import clsx from 'clsx'
import { withAlpha } from '../../../lib/categoryPalette'
import { getAccountIcon } from '../lib/accountTypes'
import type { Account } from '../../../types'

export function AccountPicker({
  accounts,
  value,
  onChange,
}: {
  accounts: Account[]
  value: number | null
  onChange: (id: number) => void
}) {
  if (accounts.length === 0) {
    return <p className="text-xs text-faint">No accounts yet — add one in Account → Accounts.</p>
  }

  return (
    <div className="flex flex-wrap gap-2">
      {accounts.map((account) => {
        const Icon = getAccountIcon(account.type)
        const isSelected = value === account.id

        return (
          <button
            key={account.id}
            type="button"
            onClick={() => onChange(account.id)}
            className={clsx(
              'flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-all',
              isSelected ? 'border-transparent' : 'border-line text-content opacity-60',
            )}
            style={
              isSelected
                ? {
                    backgroundColor: withAlpha(account.color),
                    color: account.color,
                    boxShadow: `0 0 0 1.5px ${account.color}`,
                  }
                : undefined
            }
          >
            <Icon size={14} strokeWidth={2.25} />
            {account.name}
          </button>
        )
      })}
    </div>
  )
}
