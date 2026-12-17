import { db } from '../db'
import type {
  Account,
  Debt,
  DebtPayment,
  Expense,
  MonthlyIncome,
  PassiveIncomeEntry,
  PersonEntry,
  Transfer,
} from '../../types'

export function listAccounts(): Promise<Account[]> {
  return db.accounts.orderBy('sortOrder').toArray()
}

export interface BalanceInputs {
  accounts: Account[]
  expenses: Expense[]
  income: MonthlyIncome[]
  transfers: Transfer[]
  passiveIncome: PassiveIncomeEntry[]
  debts: Debt[]
  debtPayments: DebtPayment[]
  personEntries: PersonEntry[]
}

/**
 * A balance is the whole history of an account, so this reads the full tables
 * rather than a month window. Fine at personal scale (thousands of rows), and
 * it keeps the sums honest instead of drifting from a cached figure.
 */
export async function listBalanceInputs(): Promise<BalanceInputs> {
  const [accounts, expenses, income, transfers, passiveIncome, debts, debtPayments, personEntries] = await Promise.all([
    db.accounts.orderBy('sortOrder').toArray(),
    db.expenses.toArray(),
    db.monthlyIncome.toArray(),
    db.transfers.toArray(),
    db.passiveIncome.toArray(),
    db.debts.toArray(),
    db.debtPayments.toArray(),
    db.personEntries.toArray(),
  ])

  return { accounts, expenses, income, transfers, passiveIncome, debts, debtPayments, personEntries }
}

export function getAccount(id: number): Promise<Account | undefined> {
  return db.accounts.get(id)
}

export async function createAccount(
  input: Omit<Account, 'id' | 'sortOrder' | 'isArchived' | 'createdAt' | 'updatedAt'>,
): Promise<number> {
  const now = Date.now()

  return db.transaction('rw', db.accounts, async () => {
    const existing = await db.accounts.toArray()
    const nextSortOrder =
      existing.length > 0 ? Math.max(...existing.map((account) => account.sortOrder)) + 1 : 0

    return db.accounts.add({
      ...input,
      isArchived: false,
      sortOrder: nextSortOrder,
      createdAt: now,
      updatedAt: now,
    } as Account)
  })
}

export function updateAccount(
  id: number,
  changes: Partial<Omit<Account, 'id' | 'createdAt'>>,
): Promise<number> {
  return db.accounts.update(id, { ...changes, updatedAt: Date.now() })
}

/**
 * Archiving keeps history intact and simply hides the account from pickers,
 * which is why there's no plain delete: expenses, income and transfers all
 * point at it, and removing the row would strand them.
 */
export function archiveAccount(id: number, isArchived: boolean): Promise<number> {
  return updateAccount(id, { isArchived })
}

export interface DeletedAccount {
  account: Account
  wasDefault: boolean
}

/**
 * Only ever allowed for an account nothing references — anything else has to
 * be archived instead, so balances and history stay explicable. Returns what
 * was removed so the caller can offer an Undo.
 */
export async function deleteAccountIfUnused(id: number): Promise<DeletedAccount | null> {
  // Array form: Dexie's variadic overloads stop at five tables.
  return db.transaction(
    'rw',
    [
      db.accounts,
      db.expenses,
      db.monthlyIncome,
      db.transfers,
      db.recurringRules,
      db.preferences,
      db.passiveIncome,
      db.debts,
      db.debtPayments,
      db.personEntries,
    ],
    async () => {
      const [
        expenseCount,
        incomeCount,
        transferOut,
        transferIn,
        ruleCount,
        passiveIncomeCount,
        debtCount,
        debtPaymentCount,
        personEntryCount,
      ] = await Promise.all([
        db.expenses.where('accountId').equals(id).count(),
        db.monthlyIncome.filter((row) => row.accountId === id).count(),
        db.transfers.where('fromAccountId').equals(id).count(),
        db.transfers.where('toAccountId').equals(id).count(),
        db.recurringRules.filter((rule) => rule.templateAccountId === id).count(),
        db.passiveIncome.filter((row) => row.accountId === id).count(),
        db.debts.filter((row) => row.accountId === id).count(),
        db.debtPayments.filter((row) => row.accountId === id).count(),
        db.personEntries.filter((row) => row.accountId === id).count(),
      ])

      const blockers: string[] = []
      if (expenseCount > 0) blockers.push(`${expenseCount} expense(s)`)
      if (incomeCount > 0) blockers.push(`${incomeCount} income entry(ies)`)
      if (transferOut + transferIn > 0) blockers.push(`${transferOut + transferIn} transfer(s)`)
      if (ruleCount > 0) blockers.push(`${ruleCount} recurring rule(s)`)
      if (passiveIncomeCount > 0) blockers.push(`${passiveIncomeCount} passive income entry(ies)`)
      if (debtCount + debtPaymentCount > 0) {
        blockers.push(`${debtCount + debtPaymentCount} debt record(s)`)
      }
      if (personEntryCount > 0) blockers.push(`${personEntryCount} money entry(ies) with people`)

      if (blockers.length > 0) {
        throw new Error(
          `This account is used by ${blockers.join(' and ')}. Archive it instead to keep the history.`,
        )
      }

      if ((await db.accounts.count()) <= 1) {
        throw new Error('Keep at least one account — expenses need somewhere to come from.')
      }

      const account = await db.accounts.get(id)
      await db.accounts.delete(id)

      // Never leave the default pointing at a row that no longer exists.
      const preferences = await db.preferences.get(1)
      const wasDefault = preferences?.defaultAccountId === id
      if (wasDefault) {
        const fallback = await db.accounts.orderBy('sortOrder').first()
        await db.preferences.update(1, {
          defaultAccountId: fallback?.id ?? null,
          updatedAt: Date.now(),
        })
      }

      return account ? { account, wasDefault } : null
    },
  )
}

/** Puts a deleted account back under its original id, and makes it the default again if it was. */
export async function restoreAccount(deleted: DeletedAccount): Promise<void> {
  await db.transaction('rw', db.accounts, db.preferences, async () => {
    await db.accounts.put(deleted.account)
    if (deleted.wasDefault) {
      await db.preferences.update(1, { defaultAccountId: deleted.account.id, updatedAt: Date.now() })
    }
  })
}
