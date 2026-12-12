import { useLiveQuery } from 'dexie-react-hooks'
import { listAccounts, listBalanceInputs } from '../../../db/repositories/accounts'
import { getPreferences } from '../../../db/repositories/preferences'
import { computeBalances, type BalanceSummary } from '../lib/balances'
import type { Account, Preferences } from '../../../types'

export function useAccounts(): Account[] | undefined {
  return useLiveQuery(() => listAccounts(), [])
}

/** Accounts a new expense can be charged to — archived ones are hidden. */
export function useActiveAccounts(): Account[] | undefined {
  const accounts = useAccounts()
  return accounts?.filter((account) => !account.isArchived)
}

export function useAccountBalances(monthKey: string): BalanceSummary | undefined {
  return useLiveQuery(
    async () => computeBalances(await listBalanceInputs(), monthKey),
    [monthKey],
  )
}

export function usePreferences(): Preferences | undefined {
  return useLiveQuery(() => getPreferences(), [])
}
