import type { Category, PaymentMode } from '../../../types'

/**
 * Common Indian bank-statement narration keywords mapped to the default
 * category names shipped in db/seed.ts. Matched in order, first hit wins —
 * so more specific merchants (e.g. "swiggy") are listed before generic terms.
 */
const KEYWORD_RULES: Array<{ pattern: RegExp; categoryName: string }> = [
  { pattern: /swiggy|zomato|restaurant|cafe|dine|eatery|food\s?panda/i, categoryName: 'Food & Dining' },
  { pattern: /big\s?basket|grofers|blinkit|zepto|dmart|grocery|supermarket|kirana/i, categoryName: 'Groceries' },
  { pattern: /uber|ola|rapido|irctc(?!.*hotel)|petrol|diesel|fuel|metro|parking|toll|fastag/i, categoryName: 'Transport' },
  { pattern: /amazon|flipkart|myntra|ajio|meesho|nykaa|mall|shopping/i, categoryName: 'Shopping' },
  { pattern: /electricity|water\s?bill|gas\s?bill|broadband|wifi|recharge|dth|mobile\s?bill|postpaid|prepaid/i, categoryName: 'Bills & Utilities' },
  { pattern: /hospital|pharmacy|medical|clinic|apollo|diagnostic|doctor|medicine/i, categoryName: 'Health' },
  { pattern: /netflix|spotify|hotstar|prime\s?video|bookmyshow|pvr|inox|movie|gaming/i, categoryName: 'Entertainment' },
  { pattern: /flight|indigo|airlines|makemytrip|goibibo|yatra|hotel|oyo|airbnb/i, categoryName: 'Travel' },
  { pattern: /school|college|tuition|udemy|coursera|byju|course|exam\s?fee/i, categoryName: 'Education' },
  { pattern: /rent|maintenance\s?charge|society/i, categoryName: 'Home' },
  { pattern: /donat|charity|temple|trust/i, categoryName: 'Gifts & Donations' },
  { pattern: /gym|fitness|dumbbell|yoga/i, categoryName: 'Health' },
]

/**
 * Narration prefixes Indian banks use for the payment rail: "UPI/…" for UPI,
 * and POS/ECOM (HDFC, Axis), VPS/IPS (ICICI) or PCD (Kotak) for card swipes
 * and online card payments. NEFT/IMPS and ATM withdrawals map to no mode.
 */
const PAYMENT_MODE_RULES: Array<{ pattern: RegExp; mode: PaymentMode }> = [
  { pattern: /\bUPI/i, mode: 'upi' },
  { pattern: /\b(POS|ECOM|VPS|IPS|PCD)\b|debit\s?card/i, mode: 'card' },
]

export function guessPaymentMode(remark: string): PaymentMode | null {
  return PAYMENT_MODE_RULES.find((rule) => rule.pattern.test(remark))?.mode ?? null
}

/** Narration keywords that mean a credit is the main/salary income, not passive income. */
const SALARY_PATTERN = /salary|sal\s?credit|payroll|wages/i

export function looksLikeSalary(remark: string): boolean {
  return SALARY_PATTERN.test(remark)
}

function findCategoryByName(categories: Category[], name: string): Category | null {
  const lower = name.toLowerCase()
  return categories.find((category) => category.name.toLowerCase() === lower) ?? null
}

/** Best-guess category for a bank statement remark, or null if nothing matched. */
export function guessCategoryId(remark: string, categories: Category[]): number | null {
  const trimmed = remark.trim()
  if (!trimmed) return null

  // A category the user renamed to match their own vocabulary (e.g. "Eating
  // out") should win over the generic keyword table below.
  for (const category of categories) {
    if (category.name.length >= 4 && trimmed.toLowerCase().includes(category.name.toLowerCase())) {
      return category.id
    }
  }

  for (const rule of KEYWORD_RULES) {
    if (rule.pattern.test(trimmed)) {
      const match = findCategoryByName(categories, rule.categoryName)
      if (match) return match.id
    }
  }

  return null
}

/** The category new, unrecognised expenses fall back to. */
export function fallbackCategoryId(categories: Category[]): number | null {
  const other = categories.find((category) => /^others?$/i.test(category.name.trim()))
  return other?.id ?? categories[0]?.id ?? null
}
