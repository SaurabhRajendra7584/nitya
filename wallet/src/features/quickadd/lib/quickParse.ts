import { addDays, format } from 'date-fns'
import type { PaymentMode } from '../../../types'

export interface QuickParsed {
  amountMinor: number
  /** What was left after pulling out the amount, date and payment words — used as the note. */
  note: string
  /** yyyy-MM-dd */
  date: string
  paymentMode: PaymentMode | null
}

const AMOUNT = /(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(k|l|lakh|lac)?(?![\w])/i
const DATE_WORDS: Array<{ pattern: RegExp; daysAgo: number }> = [
  { pattern: /\b(day before yesterday|parso|parson)\b/i, daysAgo: 2 },
  { pattern: /\b(yesterday|kal|kl)\b/i, daysAgo: 1 },
  { pattern: /\b(today|aaj)\b/i, daysAgo: 0 },
]
const MODE_WORDS: Array<{ pattern: RegExp; mode: PaymentMode }> = [
  { pattern: /\b(upi|gpay|google pay|phonepe|paytm|bhim)\b/i, mode: 'upi' },
  { pattern: /\b(card|credit card|debit card)\b/i, mode: 'card' },
  { pattern: /\bcash\b/i, mode: 'cash' },
]
const FILLER = /\b(spent|spend|paid|pay|for|on|rupees|rupaye|rupaiye|rs|inr|ka|ki|ke|ko|diye|diya|kharcha|expense|add)\b/gi

/**
 * Turns a short typed or spoken line — "200 chai", "uber 350 yesterday upi",
 * "₹1.5k groceries" — into an expense draft. Null when no amount is found.
 */
export function parseQuickExpense(input: string, today: Date = new Date()): QuickParsed | null {
  let text = input.trim()
  if (!text) return null

  let date = format(today, 'yyyy-MM-dd')
  for (const { pattern, daysAgo } of DATE_WORDS) {
    if (pattern.test(text)) {
      date = format(addDays(today, -daysAgo), 'yyyy-MM-dd')
      text = text.replace(pattern, ' ')
      break
    }
  }

  let paymentMode: PaymentMode | null = null
  for (const { pattern, mode } of MODE_WORDS) {
    if (pattern.test(text)) {
      paymentMode = mode
      text = text.replace(pattern, ' ')
      break
    }
  }

  const match = text.match(AMOUNT)
  if (!match) return null

  let value = Number.parseFloat(match[1].replace(/,/g, ''))
  const suffix = match[2]?.toLowerCase()
  if (suffix === 'k') value *= 1_000
  else if (suffix) value *= 100_000

  const amountMinor = Math.round(value * 100)
  if (!Number.isFinite(amountMinor) || amountMinor <= 0) return null

  const note = text
    .replace(match[0], ' ')
    .replace(FILLER, ' ')
    .replace(/[₹,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return {
    amountMinor,
    note: note ? note.charAt(0).toUpperCase() + note.slice(1) : '',
    date,
    paymentMode,
  }
}
