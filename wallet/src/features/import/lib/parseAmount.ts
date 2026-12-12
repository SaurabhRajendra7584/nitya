/**
 * Parses a bank-statement amount cell into signed minor units (paise). Unlike
 * lib/currency's parseAmount (which validates a clean user-typed number),
 * this tolerates the mess real exports contain: currency symbols, thousands
 * separators, trailing "Dr"/"Cr" markers, and parenthesised negatives.
 */
export function parseStatementAmountMinor(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  const isParenNegative = /^\(.*\)$/.test(trimmed)
  const hasDrMarker = /\bdr\b\.?$/i.test(trimmed) || /^-/.test(trimmed)
  const hasCrMarker = /\bcr\b\.?$/i.test(trimmed)

  const numeric = trimmed
    .replace(/[₹$]|INR|Rs\.?/gi, '')
    .replace(/\b(dr|cr)\b\.?/gi, '')
    .replace(/[(),]/g, '')
    .replace(/,/g, '')
    .trim()

  if (!/^-?\d+(\.\d+)?$/.test(numeric)) return null

  const value = Math.round(Math.abs(Number.parseFloat(numeric)) * 100)
  if (!Number.isFinite(value) || value === 0) return value === 0 ? 0 : null

  const isNegative = isParenNegative || (hasDrMarker && !hasCrMarker)
  return isNegative ? -value : value
}
