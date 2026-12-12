import {
  listDueRules,
  logDueInstances,
  MAX_INSTANCES_PER_TRANSACTION,
} from '../../../db/repositories/recurring'
import { todayKey } from '../../../lib/dates'

// Safety valve for pathological data (a corrupted rule that never advances):
// 50 rounds x 24 instances is far past any real backlog.
const MAX_TRANSACTION_ROUNDS = 50

export interface ReconcileSummary {
  totalLogged: number
  rules: Array<{ ruleId: number; label: string; loggedCount: number }>
}

async function catchUpRule(ruleId: number, today: string): Promise<number> {
  let logged = 0

  for (let round = 0; round < MAX_TRANSACTION_ROUNDS; round += 1) {
    const loggedInRound = await logDueInstances(ruleId, today)
    logged += loggedInRound

    // A short chunk means the rule ran out of due dates, so it's current now.
    if (loggedInRound < MAX_INSTANCES_PER_TRANSACTION) break
  }

  return logged
}

/**
 * There's no server and no background process, so recurring expenses are
 * reconciled when the app opens: every active rule whose next run date has
 * passed logs an expense for each period missed since it last ran.
 */
export async function reconcileRecurringRules(): Promise<ReconcileSummary> {
  const today = todayKey()
  const dueRules = await listDueRules(today)

  const rules: ReconcileSummary['rules'] = []
  let totalLogged = 0

  for (const rule of dueRules) {
    const loggedCount = await catchUpRule(rule.id, today)
    if (loggedCount === 0) continue

    rules.push({ ruleId: rule.id, label: rule.label, loggedCount })
    totalLogged += loggedCount
  }

  return { totalLogged, rules }
}

// Memoized for the same reason seedDefaultCategories is: StrictMode invokes
// bootstrap effects twice in development, and one shared in-flight promise is
// cheaper to reason about than relying on transaction serialization.
let reconcilePromise: Promise<ReconcileSummary> | null = null

export function reconcileOnce(): Promise<ReconcileSummary> {
  if (!reconcilePromise) {
    reconcilePromise = reconcileRecurringRules()
  }
  return reconcilePromise
}
