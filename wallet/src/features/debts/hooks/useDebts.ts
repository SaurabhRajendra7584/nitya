import { useLiveQuery } from 'dexie-react-hooks'
import { listAllDebtPayments, listDebts, listPaymentsForDebt } from '../../../db/repositories/debts'
import { withOutstanding, computeDebtTotals, type DebtWithOutstanding } from '../lib/debtStats'
import type { DebtTotals } from '../lib/debtStats'

export function useDebtsWithOutstanding(): DebtWithOutstanding[] | undefined {
  return useLiveQuery(async () => {
    const [debts, payments] = await Promise.all([listDebts(), listAllDebtPayments()])
    return withOutstanding(debts, payments)
  }, [])
}

export function useDebtTotals(): DebtTotals | undefined {
  const debts = useDebtsWithOutstanding()
  return debts && computeDebtTotals(debts)
}

export function useDebtPayments(debtId: number) {
  return useLiveQuery(() => listPaymentsForDebt(debtId), [debtId])
}
