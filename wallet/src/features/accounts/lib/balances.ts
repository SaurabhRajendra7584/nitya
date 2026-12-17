import type { BalanceInputs } from '../../../db/repositories/accounts'
import type { Account } from '../../../types'
import { monthKeyOf } from '../../../lib/dates'

export interface AccountBalance {
  account: Account
  /** Opening balance, plus everything in, minus everything out. */
  balanceMinor: number
  spentThisMonthMinor: number
}

export interface BalanceSummary {
  balances: AccountBalance[]
  /** Across active accounts only — an archived account isn't spendable money. */
  totalMinor: number
  /** Rows still not attributed to any account, if an old backfill was undone. */
  unassignedExpenseCount: number
}

export function computeBalances(inputs: BalanceInputs, monthKey: string): BalanceSummary {
  const { accounts, expenses, income, transfers, passiveIncome, debts, debtPayments, personEntries } = inputs

  const balanceByAccount = new Map<number, number>()
  const spentByAccount = new Map<number, number>()

  for (const account of accounts) {
    balanceByAccount.set(account.id, account.openingBalanceMinor)
    spentByAccount.set(account.id, 0)
  }

  const add = (map: Map<number, number>, id: number | null, amount: number) => {
    if (id === null || !map.has(id)) return
    map.set(id, map.get(id)! + amount)
  }

  let unassignedExpenseCount = 0

  for (const expense of expenses) {
    if (expense.accountId === null) unassignedExpenseCount += 1

    add(balanceByAccount, expense.accountId, -expense.amountMinor)
    if (monthKeyOf(expense.date) === monthKey) {
      add(spentByAccount, expense.accountId, expense.amountMinor)
    }
  }

  for (const entry of income) {
    add(balanceByAccount, entry.accountId, entry.amountMinor)
    // `?? 0`: rows saved before side income existed have no such field.
    add(balanceByAccount, entry.accountId, entry.passiveIncomeMinor ?? 0)
  }

  for (const transfer of transfers) {
    add(balanceByAccount, transfer.fromAccountId, -transfer.amountMinor)
    add(balanceByAccount, transfer.toAccountId, transfer.amountMinor)
  }

  for (const entry of passiveIncome) {
    add(balanceByAccount, entry.accountId, entry.amountMinor)
  }

  // Lending money out is cash leaving the account; taking a loan is cash
  // coming in. A repayment reverses that same direction for whichever
  // account it was actually paid from/into.
  for (const debt of debts) {
    add(balanceByAccount, debt.accountId, debt.type === 'lent' ? -debt.principalMinor : debt.principalMinor)
  }
  for (const payment of debtPayments) {
    const debt = debts.find((candidate) => candidate.id === payment.debtId)
    if (!debt) continue
    add(balanceByAccount, payment.accountId, debt.type === 'lent' ? payment.amountMinor : -payment.amountMinor)
  }

  // Money handed to a person leaves the account; money received from one comes in.
  for (const entry of personEntries) {
    add(balanceByAccount, entry.accountId, entry.direction === 'gave' ? -entry.amountMinor : entry.amountMinor)
  }

  const balances = accounts.map((account) => ({
    account,
    balanceMinor: balanceByAccount.get(account.id) ?? 0,
    spentThisMonthMinor: spentByAccount.get(account.id) ?? 0,
  }))

  const totalMinor = balances
    .filter((entry) => !entry.account.isArchived)
    .reduce((sum, entry) => sum + entry.balanceMinor, 0)

  return { balances, totalMinor, unassignedExpenseCount }
}
