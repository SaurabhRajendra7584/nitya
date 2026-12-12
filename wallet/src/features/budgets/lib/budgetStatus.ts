export type BudgetLevel = 'safe' | 'warning' | 'danger'

export function getBudgetLevel(percentUsed: number): BudgetLevel {
  if (percentUsed >= 100) return 'danger'
  if (percentUsed >= 80) return 'warning'
  return 'safe'
}

export function percentUsed(spentMinor: number, budgetMinor: number): number {
  if (budgetMinor <= 0) return 0
  return Math.round((spentMinor / budgetMinor) * 100)
}
