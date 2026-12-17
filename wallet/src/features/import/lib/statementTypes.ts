export type StatementDirection = 'debit' | 'credit'

export interface ParsedStatementRow {
  date: string
  description: string
  amountMinor: number
  direction: StatementDirection
  /** False when the parser had to guess the direction — surfaced so the review table can flag it. */
  directionIsConfident: boolean
  /** Running balance after this row, when the statement shows one — used to infer debit/credit. */
  balanceMinor?: number | null
}

export interface StatementParseResult {
  rows: ParsedStatementRow[]
  /** Lines/records that didn't parse cleanly enough to include — shown as a count, not silently dropped. */
  skippedCount: number
}
