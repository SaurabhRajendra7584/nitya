import type { Debt, DebtPayment } from '../../../types'

export interface DebtWithOutstanding extends Debt {
  paidMinor: number
  outstandingMinor: number
}

export function withOutstanding(debts: Debt[], payments: DebtPayment[]): DebtWithOutstanding[] {
  const paidByDebt = new Map<number, number>()
  for (const payment of payments) {
    paidByDebt.set(payment.debtId, (paidByDebt.get(payment.debtId) ?? 0) + payment.amountMinor)
  }

  return debts.map((debt) => {
    const paidMinor = paidByDebt.get(debt.id) ?? 0
    return {
      ...debt,
      paidMinor,
      outstandingMinor: Math.max(debt.principalMinor - paidMinor, 0),
    }
  })
}

export interface DebtTotals {
  /** Still owed TO the user by others — an asset (credit). */
  totalCreditMinor: number
  /** Still owed BY the user to others — a liability (debt). */
  totalDebtMinor: number
  /** Debt ÷ credit. Null when there's nothing lent out to divide by. */
  debtToCreditRatio: number | null
}

export function computeDebtTotals(debts: DebtWithOutstanding[]): DebtTotals {
  let totalCreditMinor = 0
  let totalDebtMinor = 0

  for (const debt of debts) {
    if (debt.type === 'lent') {
      totalCreditMinor += debt.outstandingMinor
    } else {
      totalDebtMinor += debt.outstandingMinor
    }
  }

  return {
    totalCreditMinor,
    totalDebtMinor,
    debtToCreditRatio: totalCreditMinor > 0 ? totalDebtMinor / totalCreditMinor : null,
  }
}
