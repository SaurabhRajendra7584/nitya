import { db } from '../db'
import type {
  Account,
  Budget,
  Category,
  Debt,
  DebtPayment,
  Expense,
  Goal,
  MonthlyIncome,
  PassiveIncomeEntry,
  Person,
  PersonEntry,
  Preferences,
  Receipt,
  RecurringRule,
  Transfer,
} from '../../types'

export interface DatabaseSnapshot {
  categories: Category[]
  expenses: Expense[]
  monthlyIncome: MonthlyIncome[]
  budgets: Budget[]
  recurringRules: RecurringRule[]
  accounts: Account[]
  transfers: Transfer[]
  preferences: Preferences[]
  passiveIncome: PassiveIncomeEntry[]
  debts: Debt[]
  debtPayments: DebtPayment[]
  receipts: Receipt[]
  people: Person[]
  personEntries: PersonEntry[]
  goals: Goal[]
}

export async function dumpDatabase(options: { includeReceipts?: boolean } = {}): Promise<DatabaseSnapshot> {
  const includeReceipts = options.includeReceipts ?? true
  const [
    categories,
    expenses,
    monthlyIncome,
    budgets,
    recurringRules,
    accounts,
    transfers,
    preferences,
    passiveIncome,
    debts,
    debtPayments,
    receipts,
    people,
    personEntries,
    goals,
  ] = await Promise.all([
    db.categories.toArray(),
    db.expenses.toArray(),
    db.monthlyIncome.toArray(),
    db.budgets.toArray(),
    db.recurringRules.toArray(),
    db.accounts.toArray(),
    db.transfers.toArray(),
    db.preferences.toArray(),
    db.passiveIncome.toArray(),
    db.debts.toArray(),
    db.debtPayments.toArray(),
    includeReceipts ? db.receipts.toArray() : Promise.resolve([] as Receipt[]),
    db.people.toArray(),
    db.personEntries.toArray(),
    db.goals.toArray(),
  ])

  return {
    categories,
    expenses,
    monthlyIncome,
    budgets,
    recurringRules,
    accounts,
    transfers,
    preferences,
    passiveIncome,
    debts,
    debtPayments,
    receipts,
    people,
    personEntries,
    goals,
  }
}

/**
 * Full replace, not a merge: every table is cleared and rewritten with the
 * backup's own ids, so a restore reproduces the exact dataset. Safe for a
 * single-user local app, and IndexedDB's key generator advances past the
 * highest id written, so later inserts can't collide with restored rows.
 *
 * One transaction across all five tables means a failure part-way (say, a
 * unique-index violation) rolls the whole thing back rather than leaving the
 * database half-wiped.
 */
export async function restoreDatabase(
  snapshot: DatabaseSnapshot,
  options: { keepReceipts?: boolean } = {},
): Promise<void> {
  // Array form: Dexie's variadic overloads stop at five tables.
  await db.transaction(
    'rw',
    [
      db.categories,
      db.expenses,
      db.monthlyIncome,
      db.budgets,
      db.recurringRules,
      db.accounts,
      db.transfers,
      db.preferences,
      db.passiveIncome,
      db.debts,
      db.debtPayments,
      db.receipts,
      db.people,
      db.personEntries,
      db.goals,
    ],
    async () => {
      await Promise.all([
        db.categories.clear(),
        db.expenses.clear(),
        db.monthlyIncome.clear(),
        db.budgets.clear(),
        db.recurringRules.clear(),
        db.accounts.clear(),
        db.transfers.clear(),
        db.preferences.clear(),
        db.passiveIncome.clear(),
        db.debts.clear(),
        db.debtPayments.clear(),
        // A safety-copy restore carries no photos, so the ones on the device stay.
        options.keepReceipts ? Promise.resolve() : db.receipts.clear(),
        db.people.clear(),
        db.personEntries.clear(),
        db.goals.clear(),
      ])

      await Promise.all([
        db.categories.bulkPut(snapshot.categories),
        db.expenses.bulkPut(snapshot.expenses),
        db.monthlyIncome.bulkPut(snapshot.monthlyIncome),
        db.budgets.bulkPut(snapshot.budgets),
        db.recurringRules.bulkPut(snapshot.recurringRules),
        db.accounts.bulkPut(snapshot.accounts),
        db.transfers.bulkPut(snapshot.transfers),
        db.preferences.bulkPut(snapshot.preferences),
        db.passiveIncome.bulkPut(snapshot.passiveIncome),
        db.debts.bulkPut(snapshot.debts),
        db.debtPayments.bulkPut(snapshot.debtPayments),
        options.keepReceipts ? Promise.resolve() : db.receipts.bulkPut(snapshot.receipts),
        db.people.bulkPut(snapshot.people),
        db.personEntries.bulkPut(snapshot.personEntries),
        db.goals.bulkPut(snapshot.goals),
      ])

      if (options.keepReceipts) {
        const expenseIds = new Set(snapshot.expenses.map((expense) => expense.id))
        await db.receipts.filter((receipt) => !expenseIds.has(receipt.expenseId)).delete()
      }
    },
  )
}
