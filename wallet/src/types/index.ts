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
  /** Card accounts only: day of month the statement closes (1-28). */
  statementDay?: number | null
  /** Card accounts only: day of month the bill is due (1-28). */
  dueDay?: number | null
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

/** Two-decimal currencies only — every amount is stored as integer hundredths. */
export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'SGD' | 'AUD' | 'CAD'

/** Single-row table (id 1). Lives in the database so backups carry it. */
export interface Preferences {
  id: number
  displayName: string
  defaultAccountId: number | null
  /** Display currency. Absent on rows saved before it existed — read as INR. */
  currency?: CurrencyCode
  /** Extra payment modes beyond the built-ins. Absent until the first one is added. */
  customPaymentModes?: CustomPaymentMode[]
  updatedAt: number
}

/** A built-in mode (cash, card, upi, psh) or a custom one the user added — stored as its slug. */
export type PaymentMode = string

export interface CustomPaymentMode {
  value: string
  label: string
}

/** A photo of a bill, kept as a downscaled JPEG data URL so it travels inside backups. */
export interface Receipt {
  id: number
  expenseId: number
  dataUrl: string
  createdAt: number
}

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
  /** Absent on rules saved before payment modes reached recurring rules — read as null. */
  templatePaymentMode?: PaymentMode | null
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

/**
 * Someone the user swaps money with outside of ordinary spending — a friend,
 * a relative, a landlord. Kept as its own ledger instead of a category so the
 * "who owes whom" balance stays visible until it is settled.
 */
export interface Person {
  id: number
  name: string
  note: string
  /** Their UPI id (name@bank), for a one-tap "Pay via UPI" when the user owes them. */
  upiId?: string
  /** Day (yyyy-MM-dd) to be reminded about whatever is still pending with this person. */
  remindOn: string | null
  createdAt: number
  updatedAt: number
}

/** Money the user is putting aside for something — a trip, a phone, an emergency fund. */
export interface Goal {
  id: number
  name: string
  targetMinor: number
  savedMinor: number
  /** Day (yyyy-MM-dd) the user wants to be there by, if any. */
  deadline: string | null
  createdAt: number
  updatedAt: number
}

/** 'gave' = money went from the user to the person; 'got' = money came from the person to the user. */
export type PersonEntryDirection = 'gave' | 'got'

export interface PersonEntry {
  id: number
  personId: number
  direction: PersonEntryDirection
  amountMinor: number
  date: string
  note: string
  /** Optional label (e.g. Borrowing, Lending). Only a label: these entries never count as spending. */
  categoryId: number | null
  /** Optional: the account the cash moved through. Null = not tracked in any account. */
  accountId: number | null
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
