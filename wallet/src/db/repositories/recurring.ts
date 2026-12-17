import { db } from '../db'
import { computeNextRunDate } from '../../lib/recurrence'
import type { Expense, RecurringRule } from '../../types'

// Chunk size for one catch-up transaction. Bounding the write set means a
// crash mid-catch-up can't leave nextRunDate desynced from what was actually
// logged; the caller re-runs until the rule is current.
export const MAX_INSTANCES_PER_TRANSACTION = 24

const MAX_FAST_FORWARD_STEPS = 600

export function listRecurringRules(): Promise<RecurringRule[]> {
  return db.recurringRules.orderBy('nextRunDate').toArray()
}

export function getRecurringRule(id: number): Promise<RecurringRule | undefined> {
  return db.recurringRules.get(id)
}

export function createRecurringRule(
  input: Omit<RecurringRule, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<number> {
  const now = Date.now()
  return db.recurringRules.add({ ...input, createdAt: now, updatedAt: now } as RecurringRule)
}

export function updateRecurringRule(
  id: number,
  changes: Partial<Omit<RecurringRule, 'id' | 'createdAt'>>,
): Promise<number> {
  return db.recurringRules.update(id, { ...changes, updatedAt: Date.now() })
}

export interface DeletedRecurringRule {
  rule: RecurringRule
  instanceIds: number[]
}

/**
 * Instances this rule already logged are real spending history, so they stay —
 * only their backlink to the rule is cleared, which keeps the database free of
 * references to a rule that no longer exists (and keeps backups restorable).
 * They still carry isRecurringInstance, so the list keeps showing the badge.
 * Returns the rule and the instances it unlinked, so the caller can offer an Undo.
 */
export async function deleteRecurringRule(id: number): Promise<DeletedRecurringRule | null> {
  return db.transaction('rw', db.expenses, db.recurringRules, async () => {
    const rule = await db.recurringRules.get(id)
    const instanceIds = (await db.expenses.where('recurringRuleId').equals(id).primaryKeys()) as number[]
    await db.expenses.where('recurringRuleId').equals(id).modify({ recurringRuleId: null })
    await db.recurringRules.delete(id)
    return rule ? { rule, instanceIds } : null
  })
}

/** Puts a deleted rule back under its original id and re-links the instances it had logged. */
export async function restoreRecurringRule(deleted: DeletedRecurringRule): Promise<void> {
  await db.transaction('rw', db.expenses, db.recurringRules, async () => {
    await db.recurringRules.put(deleted.rule)
    if (deleted.instanceIds.length > 0) {
      await db.expenses
        .where('id')
        .anyOf(deleted.instanceIds)
        .filter((expense) => expense.recurringRuleId === null)
        .modify({ recurringRuleId: deleted.rule.id })
    }
  })
}

export async function listDueRules(today: string): Promise<RecurringRule[]> {
  const dueByDate = await db.recurringRules.where('nextRunDate').belowOrEqual(today).toArray()
  return dueByDate.filter((rule) => rule.isActive)
}

function instanceOf(rule: RecurringRule, date: string): Expense {
  const now = Date.now()

  return {
    amountMinor: rule.templateAmountMinor,
    date,
    categoryId: rule.templateCategoryId,
    accountId: rule.templateAccountId,
    tags: [...rule.templateTags],
    notes: rule.templateNotes,
    paymentMode: rule.templatePaymentMode ?? null,
    recurringRuleId: rule.id,
    isRecurringInstance: true,
    createdAt: now,
    updatedAt: now,
  } as Expense
}

/**
 * Logs up to MAX_INSTANCES_PER_TRANSACTION missed instances for one rule in a
 * single transaction and advances its nextRunDate to match. Returns how many
 * were logged — a full chunk means the rule may still be behind, so callers
 * should call again.
 */
export function logDueInstances(ruleId: number, today: string): Promise<number> {
  return db.transaction('rw', db.expenses, db.recurringRules, async () => {
    const rule = await db.recurringRules.get(ruleId)
    if (!rule || !rule.isActive) return 0

    let cursor = rule.nextRunDate
    let lastRunDate = rule.lastRunDate
    let isActive = true
    let logged = 0

    while (cursor <= today && logged < MAX_INSTANCES_PER_TRANSACTION) {
      if (rule.endDate !== null && cursor > rule.endDate) break

      await db.expenses.add(instanceOf(rule, cursor))
      lastRunDate = cursor
      cursor = computeNextRunDate(rule, cursor)
      logged += 1
    }

    // An expired rule deactivates itself, so it stops being scanned as due on
    // every future app open.
    if (rule.endDate !== null && cursor > rule.endDate) isActive = false

    await db.recurringRules.update(ruleId, {
      nextRunDate: cursor,
      lastRunDate,
      isActive,
      updatedAt: Date.now(),
    })

    return logged
  })
}

/**
 * Manual "log now": records one instance and advances the schedule a single
 * step. An overdue rule is dated at the period it belongs to; paying one early
 * is dated today, because that's when the money actually left. Either way the
 * cycle advances from the rule's own next run date, so it stays anchored.
 * Works on paused rules too — it's an explicit action.
 */
export function logNextInstance(ruleId: number, today: string): Promise<string | null> {
  return db.transaction('rw', db.expenses, db.recurringRules, async () => {
    const rule = await db.recurringRules.get(ruleId)
    if (!rule) return null

    const loggedDate = rule.nextRunDate <= today ? rule.nextRunDate : today
    await db.expenses.add(instanceOf(rule, loggedDate))

    await db.recurringRules.update(ruleId, {
      nextRunDate: computeNextRunDate(rule, rule.nextRunDate),
      lastRunDate: loggedDate,
      updatedAt: Date.now(),
    })

    return loggedDate
  })
}

export function pauseRule(id: number): Promise<number> {
  return updateRecurringRule(id, { isActive: false })
}

/**
 * Resuming skips the periods that elapsed while paused rather than letting the
 * next app-open reconciliation back-log them: a subscription paused for three
 * months shouldn't produce three charges the moment it's switched back on.
 */
export function resumeRule(id: number, today: string): Promise<number | null> {
  return db.transaction('rw', db.recurringRules, async () => {
    const rule = await db.recurringRules.get(id)
    if (!rule) return null

    let cursor = rule.nextRunDate
    for (let step = 0; step < MAX_FAST_FORWARD_STEPS && cursor <= today; step += 1) {
      cursor = computeNextRunDate(rule, cursor)
    }

    const isExpired = rule.endDate !== null && cursor > rule.endDate

    return db.recurringRules.update(id, {
      nextRunDate: cursor,
      isActive: !isExpired,
      updatedAt: Date.now(),
    })
  })
}
