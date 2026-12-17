import { parseAmount } from './currency'
import type { PaymentMode, RecurringFrequency } from '../types'

export interface ExpenseFormValues {
  amount: string
  date: string
  categoryId: number | null
  accountId: number | null
  paymentMode: PaymentMode | null
  tags: string
  notes: string
}

export interface ExpenseFormErrors {
  amount?: string
  date?: string
  categoryId?: string
}

export function validateExpenseForm(values: ExpenseFormValues): ExpenseFormErrors {
  const errors: ExpenseFormErrors = {}

  const amount = parseAmount(values.amount)
  if (amount === null || amount <= 0) {
    errors.amount = 'Enter an amount greater than 0.'
  }

  if (!values.date.trim()) {
    errors.date = 'Date is required.'
  }

  if (values.categoryId === null) {
    errors.categoryId = 'Select a category.'
  }

  return errors
}

export interface RecurringFormValues {
  label: string
  amount: string
  categoryId: number | null
  paymentMode: PaymentMode | null
  frequency: RecurringFrequency
  interval: string
  startDate: string
  endDate: string
  tags: string
  notes: string
}

export interface RecurringFormErrors {
  label?: string
  amount?: string
  categoryId?: string
  interval?: string
  startDate?: string
  endDate?: string
}

export function validateRecurringForm(values: RecurringFormValues): RecurringFormErrors {
  const errors: RecurringFormErrors = {}

  if (!values.label.trim()) {
    errors.label = 'Give this a name, e.g. "Rent".'
  }

  const amount = parseAmount(values.amount)
  if (amount === null || amount <= 0) {
    errors.amount = 'Enter an amount greater than 0.'
  }

  if (values.categoryId === null) {
    errors.categoryId = 'Select a category.'
  }

  if (!/^\d+$/.test(values.interval.trim()) || Number(values.interval) < 1) {
    errors.interval = 'Repeat every 1 or more.'
  }

  if (!values.startDate.trim()) {
    errors.startDate = 'Start date is required.'
  }

  // Both are 'YYYY-MM-DD', so a plain string compare orders them correctly.
  if (values.endDate.trim() && values.endDate < values.startDate) {
    errors.endDate = 'End date must be on or after the start date.'
  }

  return errors
}
