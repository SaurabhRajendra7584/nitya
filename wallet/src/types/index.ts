export interface Category {
  id: number
  name: string
  icon: string
  color: string
  isDefault: boolean
  sortOrder: number
  createdAt: number
}

export type AccountType = 'cash' | 'bank' | 'card' | 'wallet'

export interface Account {
  id: number
  name: string
  type: AccountType
  // Balance before any tracked activity — what was already in the account on
  // the day it was added here.
  openingBalanceMinor: number
  color: string
  isArchived: boolean
  sortOrder: number
  createdAt: number
  updatedAt: number
}

export interface Transfer {
  id: number
  fromAccountId: number
  toAccountId: number
  amountMinor: number
  date: string
  notes: string
  createdAt: number
  updatedAt: number
}

/** Single-row table (id 1). Lives in the database so backups carry it. */
/** Two-decimal currencies only — every amount is stored as integer hundredths. */
export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'SGD' | 'AUD' | 'CAD'

export interface Preferences {
  id: number
  displayName: string
  defaultAccountId: number | null
  /** Display currency. Absent on rows saved before it existed — read as INR. */
  currency?: CurrencyCode
  updatedAt: number
}

export type PaymentMode = 'cash' | 'card' | 'upi' | 'psh'

export interface Expense {
  id: number
  amountMinor: number
  date: string
  categoryId: number
  // Which account the money left. Null only for rows created before accounts
  // existed and never reassigned.
  accountId: number | null
  paymentMode: PaymentMode | null
  tags: string[]
  notes: string
  recurringRuleId: number | null
  isRecurringInstance: boolean
  createdAt: number
  updatedAt: number
}

export interface MonthlyIncome {
  id: number
  monthKey: string
  /** Salary or the equivalent main earning for the month. */
  amountMinor: number
  /**
   * Rent, dividends, freelance, interest — anything that isn't the main
   * income. Counted into the same total for Remaining/Savings-rate, but kept
   * as its own figure everywhere it's displayed.
   */
  passiveIncomeMinor: number
  /** Which account the month's income landed in, for balance purposes. */
  accountId: number | null
  createdAt: number
  updatedAt: number
}

export type RecurringFrequency = 'weekly' | 'monthly'

export interface RecurringRule {
  id: number
  label: string
  templateCategoryId: number
  templateAccountId: number | null
  templateAmountMinor: number
  templateNotes: string
  templateTags: string[]
  frequency: RecurringFrequency
  interval: number
  // Anchors are derived from startDate, so they can never disagree with it:
  // dayOfMonth is set for monthly rules, weekday (0=Sun) for weekly ones.
  dayOfMonth: number | null
  weekday: number | null
  startDate: string
  nextRunDate: string
  lastRunDate: string | null
  isActive: boolean
  endDate: string | null
  createdAt: number
  updatedAt: number
}

export interface Budget {
  id: number
  scope: 'overall' | 'category'
  categoryId: number | null
  amountMinor: number
  createdAt: number
  updatedAt: number
}

/**
 * A single passive-income event — rent, dividends, freelance, interest — kept
 * as its own dated, sourced ledger rather than one lump monthly figure, so it
 * can be reported on separately from the main income stream while still
 * counting toward the same monthly total.
 */
export interface PassiveIncomeEntry {
  id: number
  date: string
  source: string
  amountMinor: number
  accountId: number | null
  notes: string
  createdAt: number
  updatedAt: number
}

/** 'lent' = money owed TO the user (an asset/credit); 'borrowed' = money the user owes (a liability/debt). */
export type DebtType = 'lent' | 'borrowed'

export interface Debt {
  id: number
  type: DebtType
  counterparty: string
  principalMinor: number
  date: string
  dueDate: string | null
  accountId: number | null
  notes: string
  isSettled: boolean
  createdAt: number
  updatedAt: number
}

/** A partial or full repayment against a Debt — reduces its outstanding balance. */
export interface DebtPayment {
  id: number
  debtId: number
  amountMinor: number
  date: string
  accountId: number | null
  notes: string
  createdAt: number
}
