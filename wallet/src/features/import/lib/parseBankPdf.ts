import { parseStatementAmountMinor } from './parseAmount'
import { inferDirectionsFromBalance } from './inferDirection'
import { parseStatementDate } from './parseStatementDate'
import type { ParsedStatementRow, StatementParseResult } from './statementTypes'

// Loaded on demand — this page is the only place in the app that needs a PDF
// renderer, and pdfjs-dist is large enough to keep out of the main bundle.
async function loadPdfJs() {
  const pdfjsLib = await import('pdfjs-dist')
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).href
  return pdfjsLib
}

const LEADING_DATE = /^(\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}\s+[A-Za-z]{3,}\s+\d{2,4})/
const MONEY_TOKEN = /-?\d[\d,]*\.\d{2}/g

/** Reconstructs each page's text as left-to-right lines from positioned glyphs, since plain page text loses row structure. */
async function extractLines(file: File): Promise<string[]> {
  const pdfjsLib = await loadPdfJs()
  const buffer = await file.arrayBuffer()
  const document_ = await pdfjsLib.getDocument({ data: buffer }).promise

  const lines: string[] = []

  for (let pageNumber = 1; pageNumber <= document_.numPages; pageNumber += 1) {
    const page = await document_.getPage(pageNumber)
    const content = await page.getTextContent()

    const byLine = new Map<number, Array<{ x: number; str: string }>>()

    for (const item of content.items) {
      if (!('str' in item) || item.str.trim() === '') continue
      // Rounds y to the nearest 3px so glyphs on the same visual row (which
      // can differ by a sub-pixel amount) land in the same bucket.
      const y = Math.round(item.transform[5] / 3) * 3
      const x = item.transform[4]

      const bucket = byLine.get(y)
      if (bucket) {
        bucket.push({ x, str: item.str })
      } else {
        byLine.set(y, [{ x, str: item.str }])
      }
    }

    const sortedLines = Array.from(byLine.entries()).sort((a, b) => b[0] - a[0])
    for (const [, items] of sortedLines) {
      const line = items
        .sort((a, b) => a.x - b.x)
        .map((item) => item.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
      if (line) lines.push(line)
    }
  }

  return lines
}

function parseLine(line: string): ParsedStatementRow | null {
  const dateMatch = line.match(LEADING_DATE)
  if (!dateMatch) return null

  const date = parseStatementDate(dateMatch[1])
  if (!date) return null

  const rest = line.slice(dateMatch[0].length).trim()
  const amounts = rest.match(MONEY_TOKEN)
  if (!amounts || amounts.length === 0) return null

  const description = rest.replace(MONEY_TOKEN, ' ').replace(/\s+/g, ' ').trim()
  if (!description) return null

  // Three numeric columns is the strongest signal: separate debit/credit
  // columns (one of them zero/blank) plus a running balance.
  if (amounts.length >= 3) {
    const [debitRaw, creditRaw] = amounts
    const debitMinor = parseStatementAmountMinor(debitRaw) ?? 0
    const creditMinor = parseStatementAmountMinor(creditRaw) ?? 0

    if (debitMinor > 0 && creditMinor === 0) {
      return { date, description, amountMinor: debitMinor, direction: 'debit', directionIsConfident: true }
    }
    if (creditMinor > 0 && debitMinor === 0) {
      return { date, description, amountMinor: creditMinor, direction: 'credit', directionIsConfident: true }
    }
  }

  // Two columns: read as (amount, balance) — direction guessed from any
  // nearby Dr/Cr wording, defaulting to debit (the more common statement row).
  const balanceMinor =
    amounts.length >= 2 ? Math.abs(parseStatementAmountMinor(amounts[amounts.length - 1]) ?? 0) : null
  const primaryRaw = amounts[0]
  const primaryMinor = Math.abs(parseStatementAmountMinor(primaryRaw) ?? 0)
  if (primaryMinor <= 0) return null

  const mentionsCredit = /\bcr\b|credit(?!ed by mistake)/i.test(line)
  const mentionsDebit = /\bdr\b|debit/i.test(line)

  return {
    date,
    description,
    amountMinor: primaryMinor,
    direction: mentionsCredit && !mentionsDebit ? 'credit' : 'debit',
    directionIsConfident: mentionsCredit !== mentionsDebit,
    balanceMinor,
  }
}

export async function parseBankPdf(file: File): Promise<StatementParseResult | { error: string }> {
  let lines: string[]
  try {
    lines = await extractLines(file)
  } catch {
    return { error: "Couldn't read this PDF. It may be a scanned image rather than exported text." }
  }

  const rows: ParsedStatementRow[] = []
  let skippedCount = 0

  for (const line of lines) {
    const row = parseLine(line)
    if (row) {
      rows.push(row)
    } else if (LEADING_DATE.test(line)) {
      // Looked like the start of a transaction row but didn't fully parse —
      // worth counting so the user knows some rows needed a closer look.
      skippedCount += 1
    }
  }

  if (rows.length === 0) {
    return {
      error:
        "Couldn't find any transaction rows in this PDF. Bank statement layouts vary a lot — a CSV export from the same bank will work more reliably.",
    }
  }

  inferDirectionsFromBalance(rows)
  return { rows, skippedCount }
}
