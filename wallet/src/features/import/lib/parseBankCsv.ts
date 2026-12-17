import { parseCsvText } from './parseCsv'
import { parseStatementAmountMinor } from './parseAmount'
import { inferDirectionsFromBalance } from './inferDirection'
import { parseStatementDate } from './parseStatementDate'
import type { ParsedStatementRow, StatementParseResult } from './statementTypes'

const DATE_HEADERS = ['date', 'txn date', 'transaction date', 'value date', 'posting date', 'tran date']
const DESCRIPTION_HEADERS = [
  'narration',
  'description',
  'remarks',
  'particulars',
  'details',
  'transaction details',
  'transaction remarks',
  'memo',
]
const DEBIT_HEADERS = ['debit', 'withdrawal', 'withdrawal amt', 'withdrawal amt.', 'withdrawal amount', 'dr']
const CREDIT_HEADERS = ['credit', 'deposit', 'deposit amt', 'deposit amt.', 'deposit amount', 'cr']
const AMOUNT_HEADERS = ['amount', 'amount (inr)', 'transaction amount', 'amt']
const TYPE_HEADERS = ['type', 'dr/cr', 'cr/dr', 'transaction type']
const BALANCE_HEADERS = ['balance', 'closing balance', 'available balance', 'balance (inr)']

function normalizeHeader(cell: string): string {
  // Drops bracketed suffixes and trailing punctuation so "Withdrawal Amount (INR )"
  // and "Debit." match their plain candidates.
  return cell
    .replace(/\(.*?\)/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.:]+$/, '')
    .trim()
}

function findColumn(headerRow: string[], candidates: string[]): number {
  const normalized = headerRow.map(normalizeHeader)
  for (const candidate of candidates) {
    const index = normalized.indexOf(candidate)
    if (index !== -1) return index
  }
  return -1
}

interface ColumnMap {
  date: number
  description: number
  debit: number
  credit: number
  amount: number
  type: number
  balance: number
}

/** Scans the first several rows for one that looks like a header — needs a recognisable date AND description column. */
function findHeaderRow(rows: string[][]): { headerIndex: number; columns: ColumnMap } | null {
  const scanLimit = Math.min(rows.length, 10)

  for (let i = 0; i < scanLimit; i += 1) {
    const columns: ColumnMap = {
      date: findColumn(rows[i], DATE_HEADERS),
      description: findColumn(rows[i], DESCRIPTION_HEADERS),
      debit: findColumn(rows[i], DEBIT_HEADERS),
      credit: findColumn(rows[i], CREDIT_HEADERS),
      amount: findColumn(rows[i], AMOUNT_HEADERS),
      type: findColumn(rows[i], TYPE_HEADERS),
      balance: findColumn(rows[i], BALANCE_HEADERS),
    }

    const hasAmountInfo = columns.debit !== -1 || columns.credit !== -1 || columns.amount !== -1

    if (columns.date !== -1 && columns.description !== -1 && hasAmountInfo) {
      return { headerIndex: i, columns }
    }
  }

  return null
}

function cell(row: string[], index: number): string {
  return index === -1 ? '' : (row[index] ?? '')
}

/** Picks comma, semicolon or tab from the first lines — some banks (and regional Excel) export with ; or tabs. */
function detectDelimiter(text: string): string {
  const sample = text.split(/\r?\n/).slice(0, 10).join('\n')
  const counts = [',', ';', '\t'].map((d) => [d, sample.split(d).length - 1] as const)
  return counts.sort((a, b) => b[1] - a[1])[0][0]
}

export function parseBankCsv(text: string): StatementParseResult | { error: string } {
  const rows = parseCsvText(text, detectDelimiter(text))
  if (rows.length === 0) return { error: 'This file has no rows.' }

  const header = findHeaderRow(rows)
  if (!header) {
    return {
      error:
        "Couldn't find a date, description and amount column in this file. Check it's a plain transaction export, not a formatted statement.",
    }
  }

  const { headerIndex, columns } = header
  const parsed: ParsedStatementRow[] = []
  let skippedCount = 0

  for (let i = headerIndex + 1; i < rows.length; i += 1) {
    const row = rows[i]

    const date = parseStatementDate(cell(row, columns.date))
    const description = cell(row, columns.description).trim()

    let amountMinor: number | null = null
    let direction: 'debit' | 'credit' = 'debit'
    let directionIsConfident = true

    if (columns.debit !== -1 || columns.credit !== -1) {
      const debitRaw = cell(row, columns.debit).trim()
      const creditRaw = cell(row, columns.credit).trim()
      const debitMinor = debitRaw ? parseStatementAmountMinor(debitRaw) : null
      const creditMinor = creditRaw ? parseStatementAmountMinor(creditRaw) : null

      if (debitMinor) {
        amountMinor = Math.abs(debitMinor)
        direction = 'debit'
      } else if (creditMinor) {
        amountMinor = Math.abs(creditMinor)
        direction = 'credit'
      }
    } else {
      const raw = cell(row, columns.amount).trim()
      const signed = raw ? parseStatementAmountMinor(raw) : null

      if (signed !== null && signed !== 0) {
        amountMinor = Math.abs(signed)
        const typeCell = cell(row, columns.type).trim().toLowerCase()

        if (columns.type !== -1 && typeCell) {
          direction = typeCell.startsWith('cr') || typeCell.includes('credit') ? 'credit' : 'debit'
        } else {
          // No explicit Dr/Cr column: fall back to the amount's own sign, or
          // a trailing "Dr"/"Cr" marker inside the cell text.
          direction = signed < 0 ? 'debit' : /\bcr\b/i.test(raw) ? 'credit' : 'debit'
          directionIsConfident = signed < 0 || /\b(dr|cr)\b/i.test(raw)
        }
      }
    }

    if (!date || !description || amountMinor === null || amountMinor <= 0) {
      skippedCount += 1
      continue
    }

    const balanceRaw = cell(row, columns.balance).trim()
    const balanceMinor = balanceRaw ? parseStatementAmountMinor(balanceRaw) : null

    parsed.push({
      date,
      description,
      amountMinor,
      direction,
      directionIsConfident,
      balanceMinor: balanceMinor === null ? null : Math.abs(balanceMinor),
    })
  }

  inferDirectionsFromBalance(parsed)
  return { rows: parsed, skippedCount }
}
