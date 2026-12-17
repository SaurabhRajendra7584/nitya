import { useLiveQuery } from 'dexie-react-hooks'
import { listBalanceInputs } from '../../../db/repositories/accounts'
import { monthKeyOf, todayKey } from '../../../lib/dates'
import { computeBalances } from '../lib/balances'
import { computeCardBill, type CardBill } from '../lib/cardBill'

/** One entry per active card account, in account order. */
export function useCardBills(): CardBill[] | undefined {
  return useLiveQuery(async () => {
    const today = todayKey()
    const inputs = await listBalanceInputs()
    const { balances } = computeBalances(inputs, monthKeyOf(today))

    return balances
      .filter(({ account }) => account.type === 'card' && !account.isArchived)
      .map(({ account, balanceMinor }) =>
        computeCardBill(account, balanceMinor, inputs.expenses, inputs.transfers, today),
      )
  }, [])
}
