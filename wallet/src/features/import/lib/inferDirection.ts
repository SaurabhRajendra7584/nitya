import type { ParsedStatementRow } from './statementTypes'

/**
 * Fixes the direction of rows whose Dr/Cr was only guessed, using the running
 * balance column: a row whose amount equals the balance change against a
 * neighbouring row is a credit when the balance went up, a debit when down.
 * Both neighbours are tried so ascending and descending statements work.
 */
export function inferDirectionsFromBalance(rows: ParsedStatementRow[]): void {
  rows.forEach((row, index) => {
    if (row.directionIsConfident || row.balanceMinor == null) return

    for (const neighbour of [rows[index - 1], rows[index + 1]]) {
      if (!neighbour || neighbour.balanceMinor == null) continue
      const delta = row.balanceMinor - neighbour.balanceMinor
      if (Math.abs(delta) !== row.amountMinor) continue
      row.direction = delta > 0 ? 'credit' : 'debit'
      row.directionIsConfident = true
      return
    }
  })
}
