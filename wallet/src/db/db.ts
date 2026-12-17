import Dexie, { type EntityTable } from 'dexie'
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
} from '../types'

class AppDatabase extends Dexie {
  categories!: EntityTable<Category, 'id'>
  expenses!: EntityTable<Expense, 'id'>
  monthlyIncome!: EntityTable<MonthlyIncome, 'id'>
  budgets!: EntityTable<Budget, 'id'>
  recurringRules!: EntityTable<RecurringRule, 'id'>
  accounts!: EntityTable<Account, 'id'>
  transfers!: EntityTable<Transfer, 'id'>
  preferences!: EntityTable<Preferences, 'id'>
  passiveIncome!: EntityTable<PassiveIncomeEntry, 'id'>
  debts!: EntityTable<Debt, 'id'>
  debtPayments!: EntityTable<DebtPayment, 'id'>
  receipts!: EntityTable<Receipt, 'id'>
  people!: EntityTable<Person, 'id'>
  personEntries!: EntityTable<PersonEntry, 'id'>
  goals!: EntityTable<Goal, 'id'>

  constructor() {
    super('expense-tracker')

    this.version(1).stores({
      categories: '++id, name, sortOrder',
      expenses: '++id, date, categoryId, [categoryId+date], recurringRuleId, *tags',
    })

    this.version(2).stores({ monthlyIncome: '++id, &monthKey' })

    this.version(3).stores({ budgets: '++id, scope, categoryId, &[scope+categoryId]' })

    // isActive is deliberately not indexed: IndexedDB keys can't be booleans,
    // so due-rule lookups range over nextRunDate and filter active in memory.
    this.version(4).stores({ recurringRules: '++id, nextRunDate' })

    // Money accounts. `expenses` is restated in full because Dexie replaces a
    // table's whole index list when a version redefines it — dropping any of
    // these would silently break the queries that rely on them.
    this.version(5)
      .stores({
        accounts: '++id, sortOrder',
        transfers: '++id, date, fromAccountId, toAccountId',
        preferences: '++id',
        expenses: '++id, date, categoryId, [categoryId+date], recurringRuleId, accountId, *tags',
      })
      .upgrade(async (tx) => {
        // Everything recorded before accounts existed came from somewhere, so
        // it's assigned to one starting account rather than left unattributed
        // — otherwise the balances would open as nonsense.
        const now = Date.now()
        const accountId = await tx.table('accounts').add({
          name: 'Cash',
          type: 'cash',
          openingBalanceMinor: 0,
          color: '#10b981',
          isArchived: false,
          sortOrder: 0,
          createdAt: now,
          updatedAt: now,
        })

        await tx.table('expenses').toCollection().modify({ accountId })
        await tx.table('monthlyIncome').toCollection().modify({ accountId })
        await tx.table('recurringRules').toCollection().modify({ templateAccountId: accountId })

        await tx.table('preferences').put({
          id: 1,
          displayName: '',
          defaultAccountId: accountId,
          updatedAt: now,
        })
      })

    // Passive income becomes its own dated, sourced ledger instead of one
    // lump monthly figure; lending/borrowing gets its own tracked tables.
    this.version(6)
      .stores({
        passiveIncome: '++id, date, accountId',
        debts: '++id, type, date, isSettled',
        debtPayments: '++id, debtId, date',
      })
      .upgrade(async (tx) => {
        // Every pre-existing monthlyIncome row's side-income figure becomes
        // one migrated ledger entry, so switching the dashboard over to
        // summing the new table doesn't silently drop past history. The
        // source row's own field is zeroed in the same pass so nothing ends
        // up counted twice between the old field and the new entry.
        const now = Date.now()
        const incomeRows = await tx.table('monthlyIncome').toArray()

        const migratedEntries = incomeRows
          .filter((row) => (row.passiveIncomeMinor ?? 0) > 0)
          .map((row) => ({
            date: `${row.monthKey}-01`,
            source: 'Migrated side income',
            amountMinor: row.passiveIncomeMinor as number,
            accountId: row.accountId ?? null,
            notes: '',
            createdAt: now,
            updatedAt: now,
          }))

        if (migratedEntries.length > 0) {
          await tx.table('passiveIncome').bulkAdd(migratedEntries)
        }

        await tx
          .table('monthlyIncome')
          .toCollection()
          .modify((row: { passiveIncomeMinor: number }) => {
            row.passiveIncomeMinor = 0
          })
      })

    // Payment mode arrived without a schema bump, so rows saved before it
    // have no key at all. Backfilled to an explicit null so every expense
    // has the same shape for filters, charts and backups.
    this.version(7).stores({}).upgrade(async (tx) => {
      await tx
        .table('expenses')
        .toCollection()
        .modify((row: { paymentMode?: string | null }) => {
          if (row.paymentMode === undefined) row.paymentMode = null
        })
    })

    // Bill photos. Kept in their own table, keyed by expense, so the hot
    // expenses table never carries image data.
    this.version(9).stores({ receipts: '++id, expenseId' })

    // Recurring rules gained a template payment mode after version 7 existed.
    this.version(8).stores({}).upgrade(async (tx) => {
      await tx
        .table('recurringRules')
        .toCollection()
        .modify((row: { templatePaymentMode?: string | null }) => {
          if (row.templatePaymentMode === undefined) row.templatePaymentMode = null
        })
    })

    // People ledger: who the user gave money to / got money from, outside the
    // expense categories. categoryId and accountId are deliberately not
    // indexed (both are optional, and a null can't be an IndexedDB key) —
    // the few lookups that need them filter in memory.
    this.version(10).stores({
      people: '++id, name',
      personEntries: '++id, personId, date',
    })

    // Savings goals.
    this.version(11).stores({ goals: '++id' })
  }
}

export const db = new AppDatabase()
