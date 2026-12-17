import type { CurrencyCode } from '../types'

/**
 * Only currencies with two decimal places: amounts are stored as integer
 * hundredths everywhere (toMinor, parseAmount's 2-digit limit), so a
 * 0-decimal currency like JPY would read 100x off throughout. Switching only
 * changes how amounts are shown — nothing stored is converted.
 */
export const CURRENCIES: Array<{ code: CurrencyCode; label: string; locale: string }> = [
  { code: 'INR', label: 'Indian rupee', locale: 'en-IN' },
  { code: 'USD', label: 'US dollar', locale: 'en-US' },
  { code: 'EUR', label: 'Euro', locale: 'en-IE' },
  { code: 'GBP', label: 'British pound', locale: 'en-GB' },
  { code: 'AED', label: 'UAE dirham', locale: 'en-AE' },
  { code: 'SGD', label: 'Singapore dollar', locale: 'en-SG' },
  { code: 'AUD', label: 'Australian dollar', locale: 'en-AU' },
  { code: 'CAD', label: 'Canadian dollar', locale: 'en-CA' },
]

export const DEFAULT_CURRENCY: CurrencyCode = 'INR'

export function isCurrencyCode(value: unknown): value is CurrencyCode {
  return typeof value === 'string' && CURRENCIES.some((currency) => currency.code === value)
}

function buildFormatter(code: CurrencyCode): Intl.NumberFormat {
  const locale = CURRENCIES.find((currency) => currency.code === code)?.locale ?? 'en-IN'
  return new Intl.NumberFormat(locale, { style: 'currency', currency: code })
}

// Module-level so the dozens of formatMinor call sites stay plain synchronous
// calls. App sets it from the stored preference before its children render.
let displayCurrency: CurrencyCode = DEFAULT_CURRENCY
let formatter = buildFormatter(DEFAULT_CURRENCY)

export function getDisplayCurrency(): CurrencyCode {
  return displayCurrency
}

/** Idempotent — safe to call on every render with the stored preference. */
export function setDisplayCurrency(code: CurrencyCode): void {
  if (code === displayCurrency) return
  displayCurrency = code
  formatter = buildFormatter(code)
}

export function formatMinor(amountMinor: number): string {
  return formatter.format(amountMinor / 100)
}

// Strips thousands-separator commas, then requires a plain non-negative
// decimal (at most 2 fraction digits) — rejects anything parseFloat would
// otherwise silently truncate or coerce (e.g. "1,234.56", "Infinity").
export function parseAmount(input: string): number | null {
  const cleaned = input.trim().replace(/,/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null
  return Number.parseFloat(cleaned)
}

export function toMinor(input: string): number {
  const amount = parseAmount(input)
  return amount === null ? 0 : Math.round(amount * 100)
}

// Inverse of toMinor, for seeding an editable text input from stored cents.
// Not formatMinor: that adds a currency symbol and grouping separators, which
// would then have to survive a parseAmount round-trip on every save.
export function toEditableAmount(amountMinor: number): string {
  return (amountMinor / 100).toString()
}

/** "INR 1,234.50" — the ISO code instead of a symbol, for output (like a PDF's built-in fonts) that can't draw ₹. */
export function formatMinorPlain(amountMinor: number): string {
  const locale = CURRENCIES.find((currency) => currency.code === displayCurrency)?.locale ?? 'en-IN'
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: displayCurrency,
    currencyDisplay: 'code',
  })
    .format(amountMinor / 100)
    .replace(/\u00a0/g, ' ')
}
