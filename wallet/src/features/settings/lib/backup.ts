import type { DatabaseSnapshot } from '../../../db/repositories/backup'
import type { Account, Category, Expense } from '../../../types'
import { isPaymentMode, paymentModeLabel } from '../../../lib/paymentModes'
import { getDisplayCurrency, isCurrencyCode } from '../../../lib/currency'
import { getDoItBridge } from '../../../lib/embedded'

export const BACKUP_APP_ID = 'expense-tracker'
/**
 * 1: original five tables.
 * 2: adds accounts, transfers, preferences.
 * 3: adds passiveIncomeMinor to monthlyIncome rows.
 * 4: adds passiveIncome, debts, debtPayments tables.
 * 5: adds paymentMode to expense rows (and templatePaymentMode to recurring
 *    rules), and an optional currency to preferences. Receipts, people and
 *    personEntries arrived while 5 was current, so a format-5 file may lack
 *    them — they read as empty.
 */
export const BACKUP_SCHEMA_VERSION = 5

export interface BackupFile {
  appId: string
  schemaVersion: number
  exportedAt: string
  data: DatabaseSnapshot
}

export type BackupValidation =
  | { ok: true; snapshot: DatabaseSnapshot }
  | { ok: false; reason: string }

export function buildBackup(snapshot: DatabaseSnapshot, now = new Date()): BackupFile {
  return {
    appId: BACKUP_APP_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    data: snapshot,
  }
}

export function backupFilename(extension: 'json' | 'csv', now = new Date()): string {
  const stamp = now.toISOString().slice(0, 10)
  return extension === 'json'
    ? `mywallet-backup-${stamp}.json`
    : `mywallet-expenses-${stamp}.csv`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isId(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1
}

// Non-negative integers only: a float or negative id wouldn't advance
// IndexedDB's key generator the way a restore relies on.
function isMinorAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function isTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function isDateKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function isMonthKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}$/.test(value)
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function isCategoryRow(row: unknown): boolean {
  return (
    isRecord(row) &&
    isId(row.id) &&
    typeof row.name === 'string' &&
    typeof row.icon === 'string' &&
    typeof row.color === 'string' &&
    typeof row.isDefault === 'boolean' &&
    typeof row.sortOrder === 'number' &&
    isTimestamp(row.createdAt)
  )
}

function isNullableId(value: unknown): boolean {
  return value === null || isId(value)
}

function isExpenseRow(row: unknown): boolean {
  return (
    isRecord(row) &&
    isId(row.id) &&
    isMinorAmount(row.amountMinor) &&
    isDateKey(row.date) &&
    isId(row.categoryId) &&
    isNullableId(row.accountId) &&
    // Loose on absence: rows saved before payment modes existed may simply
    // lack the key, and JSON can't carry an explicit undefined.
    (row.paymentMode == null || isPaymentMode(row.paymentMode)) &&
    isStringArray(row.tags) &&
    typeof row.notes === 'string' &&
    (row.recurringRuleId === null || isId(row.recurringRuleId)) &&
    typeof row.isRecurringInstance === 'boolean' &&
    isTimestamp(row.createdAt) &&
    isTimestamp(row.updatedAt)
  )
}

function isMonthlyIncomeRow(row: unknown): boolean {
  return (
    isRecord(row) &&
    isId(row.id) &&
    isMonthKey(row.monthKey) &&
    isMinorAmount(row.amountMinor) &&
    isMinorAmount(row.passiveIncomeMinor) &&
    isNullableId(row.accountId) &&
    isTimestamp(row.createdAt) &&
    isTimestamp(row.updatedAt)
  )
}

function isAccountRow(row: unknown): boolean {
  return (
    isRecord(row) &&
    isId(row.id) &&
    typeof row.name === 'string' &&
    (row.type === 'cash' || row.type === 'bank' || row.type === 'card' || row.type === 'wallet') &&
    typeof row.openingBalanceMinor === 'number' &&
    Number.isInteger(row.openingBalanceMinor) &&
    typeof row.color === 'string' &&
    typeof row.isArchived === 'boolean' &&
    typeof row.sortOrder === 'number' &&
    isBillingDay(row.statementDay) &&
    isBillingDay(row.dueDay) &&
    isTimestamp(row.createdAt) &&
    isTimestamp(row.updatedAt)
  )
}

function isBillingDay(value: unknown): boolean {
  return value == null || (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 28)
}

function isTransferRow(row: unknown): boolean {
  return (
    isRecord(row) &&
    isId(row.id) &&
    isId(row.fromAccountId) &&
    isId(row.toAccountId) &&
    row.fromAccountId !== row.toAccountId &&
    isMinorAmount(row.amountMinor) &&
    isDateKey(row.date) &&
    typeof row.notes === 'string' &&
    isTimestamp(row.createdAt) &&
    isTimestamp(row.updatedAt)
  )
}

function isCustomModeList(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.every(
      (mode) =>
        isRecord(mode) &&
        isPaymentMode(mode.value) &&
        typeof mode.label === 'string' &&
        mode.label.trim() !== '',
    )
  )
}

function isPreferencesRow(row: unknown): boolean {
  return (
    isRecord(row) &&
    isId(row.id) &&
    typeof row.displayName === 'string' &&
    isNullableId(row.defaultAccountId) &&
    (row.currency === undefined || isCurrencyCode(row.currency)) &&
    (row.customPaymentModes === undefined || isCustomModeList(row.customPaymentModes)) &&
    isTimestamp(row.updatedAt)
  )
}

function isBudgetRow(row: unknown): boolean {
  if (!isRecord(row) || !isId(row.id) || !isMinorAmount(row.amountMinor)) return false
  if (!isTimestamp(row.createdAt) || !isTimestamp(row.updatedAt)) return false

  return row.scope === 'overall'
    ? row.categoryId === null
    : row.scope === 'category' && isId(row.categoryId)
}

function isRecurringRuleRow(row: unknown): boolean {
  if (!isRecord(row) || !isId(row.id) || typeof row.label !== 'string') return false
  if (!isId(row.templateCategoryId) || !isMinorAmount(row.templateAmountMinor)) return false
  if (!isNullableId(row.templateAccountId)) return false
  if (row.templatePaymentMode != null && !isPaymentMode(row.templatePaymentMode)) return false
  if (typeof row.templateNotes !== 'string' || !isStringArray(row.templateTags)) return false
  if (row.frequency !== 'weekly' && row.frequency !== 'monthly') return false
  if (typeof row.interval !== 'number' || !Number.isInteger(row.interval) || row.interval < 1) {
    return false
  }
  if (row.dayOfMonth !== null && typeof row.dayOfMonth !== 'number') return false
  if (row.weekday !== null && typeof row.weekday !== 'number') return false
  if (!isDateKey(row.startDate) || !isDateKey(row.nextRunDate)) return false
  if (row.lastRunDate !== null && !isDateKey(row.lastRunDate)) return false
  if (row.endDate !== null && !isDateKey(row.endDate)) return false

  return typeof row.isActive === 'boolean' && isTimestamp(row.createdAt) && isTimestamp(row.updatedAt)
}

function isPassiveIncomeRow(row: unknown): boolean {
  return (
    isRecord(row) &&
    isId(row.id) &&
    isDateKey(row.date) &&
    typeof row.source === 'string' &&
    isMinorAmount(row.amountMinor) &&
    isNullableId(row.accountId) &&
    typeof row.notes === 'string' &&
    isTimestamp(row.createdAt) &&
    isTimestamp(row.updatedAt)
  )
}

function isDebtRow(row: unknown): boolean {
  return (
    isRecord(row) &&
    isId(row.id) &&
    (row.type === 'lent' || row.type === 'borrowed') &&
    typeof row.counterparty === 'string' &&
    isMinorAmount(row.principalMinor) &&
    isDateKey(row.date) &&
    (row.dueDate === null || isDateKey(row.dueDate)) &&
    isNullableId(row.accountId) &&
    typeof row.notes === 'string' &&
    typeof row.isSettled === 'boolean' &&
    isTimestamp(row.createdAt) &&
    isTimestamp(row.updatedAt)
  )
}

function isReceiptRow(row: unknown): boolean {
  return (
    isRecord(row) &&
    isId(row.id) &&
    isId(row.expenseId) &&
    typeof row.dataUrl === 'string' &&
    row.dataUrl.startsWith('data:image/') &&
    isTimestamp(row.createdAt)
  )
}

function isPersonRow(row: unknown): boolean {
  return (
    isRecord(row) &&
    isId(row.id) &&
    typeof row.name === 'string' &&
    row.name.trim() !== '' &&
    typeof row.note === 'string' &&
    (row.remindOn === null || isDateKey(row.remindOn)) &&
    isTimestamp(row.createdAt) &&
    isTimestamp(row.updatedAt)
  )
}

function isGoalRow(row: unknown): boolean {
  return (
    isRecord(row) &&
    isId(row.id) &&
    typeof row.name === 'string' &&
    row.name.trim() !== '' &&
    typeof row.targetMinor === 'number' &&
    Number.isInteger(row.targetMinor) &&
    row.targetMinor > 0 &&
    typeof row.savedMinor === 'number' &&
    Number.isInteger(row.savedMinor) &&
    row.savedMinor >= 0 &&
    (row.deadline === null || isDateKey(row.deadline)) &&
    isTimestamp(row.createdAt) &&
    isTimestamp(row.updatedAt)
  )
}

function isPersonEntryRow(row: unknown): boolean {
  return (
    isRecord(row) &&
    isId(row.id) &&
    isId(row.personId) &&
    (row.direction === 'gave' || row.direction === 'got') &&
    isMinorAmount(row.amountMinor) &&
    isDateKey(row.date) &&
    typeof row.note === 'string' &&
    isNullableId(row.categoryId) &&
    isNullableId(row.accountId) &&
    isTimestamp(row.createdAt) &&
    isTimestamp(row.updatedAt)
  )
}

function isDebtPaymentRow(row: unknown): boolean {
  return (
    isRecord(row) &&
    isId(row.id) &&
    isId(row.debtId) &&
    isMinorAmount(row.amountMinor) &&
    isDateKey(row.date) &&
    isNullableId(row.accountId) &&
    typeof row.notes === 'string' &&
    isTimestamp(row.createdAt)
  )
}

const TABLE_GUARDS: Array<{ table: keyof DatabaseSnapshot; label: string; isValid: (row: unknown) => boolean }> = [
  { table: 'categories', label: 'category', isValid: isCategoryRow },
  { table: 'expenses', label: 'expense', isValid: isExpenseRow },
  { table: 'monthlyIncome', label: 'income', isValid: isMonthlyIncomeRow },
  { table: 'budgets', label: 'budget', isValid: isBudgetRow },
  { table: 'recurringRules', label: 'recurring rule', isValid: isRecurringRuleRow },
  { table: 'accounts', label: 'account', isValid: isAccountRow },
  { table: 'transfers', label: 'transfer', isValid: isTransferRow },
  { table: 'preferences', label: 'preference', isValid: isPreferencesRow },
  { table: 'passiveIncome', label: 'passive income', isValid: isPassiveIncomeRow },
  { table: 'debts', label: 'debt', isValid: isDebtRow },
  { table: 'debtPayments', label: 'debt payment', isValid: isDebtPaymentRow },
  { table: 'receipts', label: 'receipt', isValid: isReceiptRow },
  { table: 'people', label: 'person', isValid: isPersonRow },
  { table: 'personEntries', label: 'give-and-take', isValid: isPersonEntryRow },
  { table: 'goals', label: 'savings goal', isValid: isGoalRow },
]

const LEGACY_ACCOUNT_ID = 1

function withField(rows: unknown, key: string, value: unknown) {
  return Array.isArray(rows)
    ? rows.map((row) => (isRecord(row) && row[key] === undefined ? { ...row, [key]: value } : row))
    : rows
}

/**
 * Brings an older backup up to the current shape. Each schema version's gap
 * is filled independently and they compose (a schema-1 file needs both), the
 * same way `db.ts`'s own version().upgrade() chain never collapses old steps
 * into new ones.
 */
function migrateLegacyBackup(data: Record<string, unknown>, fromVersion: number): Record<string, unknown> {
  let next = data

  if (fromVersion < 2) {
    // Schema 1 predates accounts entirely: everything is attributed to one
    // starting account so balances open as something sensible, mirroring
    // what the live database's own version(5) migration does.
    const now = Date.now()
    next = {
      ...next,
      expenses: withField(next.expenses, 'accountId', LEGACY_ACCOUNT_ID),
      monthlyIncome: withField(next.monthlyIncome, 'accountId', LEGACY_ACCOUNT_ID),
      recurringRules: withField(next.recurringRules, 'templateAccountId', LEGACY_ACCOUNT_ID),
      accounts: [
        {
          id: LEGACY_ACCOUNT_ID,
          name: 'Cash',
          type: 'cash',
          openingBalanceMinor: 0,
          color: '#10b981',
          isArchived: false,
          sortOrder: 0,
          createdAt: now,
          updatedAt: now,
        },
      ],
      transfers: [],
      preferences: [{ id: 1, displayName: '', defaultAccountId: LEGACY_ACCOUNT_ID, updatedAt: now }],
    }
  }

  if (fromVersion < 3) {
    // Schema 2 predates side income: every existing income row had only a
    // main-income figure, so it contributes nothing extra now.
    next = { ...next, monthlyIncome: withField(next.monthlyIncome, 'passiveIncomeMinor', 0) }
  }

  if (fromVersion < 4) {
    // Schema 3 predates the passive-income ledger and debt tracking entirely.
    next = { ...next, passiveIncome: [], debts: [], debtPayments: [] }
  }

  if (fromVersion < 5) {
    // Schema 4 predates payment modes: nothing recorded one.
    next = {
      ...next,
      expenses: withField(next.expenses, 'paymentMode', null),
      recurringRules: withField(next.recurringRules, 'templatePaymentMode', null),
    }
  }

  return next
}

function findDuplicate<T>(items: T[], keyOf: (item: T) => string): string | null {
  const seen = new Set<string>()

  for (const item of items) {
    const key = keyOf(item)
    if (seen.has(key)) return key
    seen.add(key)
  }

  return null
}

/**
 * Validates a parsed backup completely in memory before any database call, so
 * a corrupt or foreign file can never leave a half-restored database behind.
 */
export function validateBackup(json: unknown): BackupValidation {
  if (!isRecord(json)) return { ok: false, reason: "This file isn't a backup object." }
  if (json.appId !== BACKUP_APP_ID) {
    return { ok: false, reason: "This file isn't a MyWallet backup." }
  }
  if (typeof json.schemaVersion !== 'number' || !Number.isInteger(json.schemaVersion)) {
    return { ok: false, reason: 'This backup has no valid schema version.' }
  }
  if (json.schemaVersion > BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      reason: `This backup was made by a newer version of the app (format ${json.schemaVersion}). Update the app first.`,
    }
  }
  if (!isRecord(json.data)) return { ok: false, reason: 'This backup has no data section.' }

  const migrated =
    json.schemaVersion < BACKUP_SCHEMA_VERSION
      ? migrateLegacyBackup(json.data, json.schemaVersion)
      : json.data
  // Receipts and the people ledger arrived while format 5 was current, so a
  // format-5 file may lack them.
  const data: Record<string, unknown> = {
    ...migrated,
    receipts: migrated.receipts === undefined ? [] : migrated.receipts,
    people: migrated.people === undefined ? [] : migrated.people,
    personEntries: migrated.personEntries === undefined ? [] : migrated.personEntries,
    goals: migrated.goals === undefined ? [] : migrated.goals,
  }

  for (const { table, label, isValid } of TABLE_GUARDS) {
    const rows = data[table]
    if (!Array.isArray(rows)) {
      return { ok: false, reason: `This backup is missing its ${label} list.` }
    }

    const badIndex = rows.findIndex((row) => !isValid(row))
    if (badIndex !== -1) {
      return { ok: false, reason: `A ${label} entry in this backup is damaged (item ${badIndex + 1}).` }
    }

    const duplicateId = findDuplicate(rows as Array<{ id: number }>, (row) => String(row.id))
    if (duplicateId !== null) {
      return { ok: false, reason: `Two ${label} entries share the id ${duplicateId}.` }
    }
  }

  const snapshot = data as unknown as DatabaseSnapshot

  // A receipt whose expense is gone (deleted, photo not yet pruned) is just dropped.
  const expenseIds = new Set(snapshot.expenses.map((expense) => expense.id))
  snapshot.receipts = snapshot.receipts.filter((receipt) => expenseIds.has(receipt.expenseId))

  // These mirror unique indexes in the schema — catching them here produces a
  // readable message instead of an opaque constraint error mid-transaction.
  const duplicateMonth = findDuplicate(snapshot.monthlyIncome, (row) => row.monthKey)
  if (duplicateMonth !== null) {
    return { ok: false, reason: `This backup has two income entries for ${duplicateMonth}.` }
  }

  const duplicateBudget = findDuplicate(snapshot.budgets, (row) => `${row.scope}:${row.categoryId}`)
  if (duplicateBudget !== null) {
    return { ok: false, reason: 'This backup has two budgets for the same target.' }
  }

  // Dangling references would render as permanently broken rows, so reject the
  // file rather than importing data the app can't display.
  const categoryIds = new Set(snapshot.categories.map((category) => category.id))
  const ruleIds = new Set(snapshot.recurringRules.map((rule) => rule.id))

  if (snapshot.expenses.some((expense) => !categoryIds.has(expense.categoryId))) {
    return { ok: false, reason: 'An expense in this backup points at a category the file is missing.' }
  }
  if (
    snapshot.expenses.some(
      (expense) => expense.recurringRuleId !== null && !ruleIds.has(expense.recurringRuleId),
    )
  ) {
    return { ok: false, reason: 'An expense points at a recurring rule the file is missing.' }
  }
  if (snapshot.budgets.some((budget) => budget.categoryId !== null && !categoryIds.has(budget.categoryId))) {
    return { ok: false, reason: 'A budget in this backup points at a category the file is missing.' }
  }
  const accountIds = new Set(snapshot.accounts.map((account) => account.id))
  const missingAccount = (id: number | null) => id !== null && !accountIds.has(id)

  if (snapshot.expenses.some((expense) => missingAccount(expense.accountId))) {
    return { ok: false, reason: 'An expense points at an account the file is missing.' }
  }
  if (snapshot.monthlyIncome.some((entry) => missingAccount(entry.accountId))) {
    return { ok: false, reason: 'An income entry points at an account the file is missing.' }
  }
  if (snapshot.recurringRules.some((rule) => missingAccount(rule.templateAccountId))) {
    return { ok: false, reason: 'A recurring rule points at an account the file is missing.' }
  }
  if (
    snapshot.transfers.some(
      (transfer) => missingAccount(transfer.fromAccountId) || missingAccount(transfer.toAccountId),
    )
  ) {
    return { ok: false, reason: 'A transfer points at an account the file is missing.' }
  }
  if (snapshot.preferences.some((row) => missingAccount(row.defaultAccountId))) {
    return { ok: false, reason: 'The saved default account is missing from this file.' }
  }

  if (snapshot.recurringRules.some((rule) => !categoryIds.has(rule.templateCategoryId))) {
    return { ok: false, reason: 'A recurring rule points at a category the file is missing.' }
  }

  if (snapshot.passiveIncome.some((entry) => missingAccount(entry.accountId))) {
    return { ok: false, reason: 'A passive income entry points at an account the file is missing.' }
  }
  if (snapshot.debts.some((debt) => missingAccount(debt.accountId))) {
    return { ok: false, reason: 'A debt points at an account the file is missing.' }
  }
  if (snapshot.debtPayments.some((payment) => missingAccount(payment.accountId))) {
    return { ok: false, reason: 'A debt payment points at an account the file is missing.' }
  }

  const debtIds = new Set(snapshot.debts.map((debt) => debt.id))
  if (snapshot.debtPayments.some((payment) => !debtIds.has(payment.debtId))) {
    return { ok: false, reason: 'A debt payment points at a debt the file is missing.' }
  }

  const personIds = new Set(snapshot.people.map((person) => person.id))
  if (snapshot.personEntries.some((entry) => !personIds.has(entry.personId))) {
    return { ok: false, reason: 'A give-and-take entry points at a person the file is missing.' }
  }
  if (snapshot.personEntries.some((entry) => missingAccount(entry.accountId))) {
    return { ok: false, reason: 'A give-and-take entry points at an account the file is missing.' }
  }
  if (
    snapshot.personEntries.some((entry) => entry.categoryId !== null && !categoryIds.has(entry.categoryId))
  ) {
    return { ok: false, reason: 'A give-and-take entry points at a category the file is missing.' }
  }

  return { ok: true, snapshot }
}

function csvColumns(): string[] {
  // The currency goes in the header because the amount cells are bare numbers.
  return ['Date', 'Category', 'Account', 'Payment mode', `Amount (${getDisplayCurrency()})`, 'Notes', 'Tags', 'Recurring']
}

function escapeCsvField(value: string): string {
  // A leading =, +, -, @ or control character makes spreadsheets treat the
  // text as a formula. Prefixing an apostrophe *and* quoting the field is what
  // actually keeps it inert on import, rather than either one alone.
  const needsFormulaGuard = /^[=+\-@\t\r]/.test(value)
  const guarded = needsFormulaGuard ? `'${value}` : value

  return needsFormulaGuard || /["\r\n,]/.test(guarded)
    ? `"${guarded.replace(/"/g, '""')}"`
    : guarded
}

export function toExpensesCsv(
  expenses: Expense[],
  categories: Category[],
  accounts: Account[] = [],
): string {
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]))
  const accountNames = new Map(accounts.map((account) => [account.id, account.name]))

  const rows = [...expenses]
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
    .map((expense) =>
      [
        expense.date,
        categoryNames.get(expense.categoryId) ?? 'Uncategorized',
        expense.accountId === null ? '' : (accountNames.get(expense.accountId) ?? 'Removed'),
        paymentModeLabel(expense.paymentMode),
        // A bare decimal, not formatMinor's symbol-prefixed string, so spreadsheets
        // read the column as numbers.
        (expense.amountMinor / 100).toFixed(2),
        expense.notes,
        expense.tags.join('; '),
        expense.isRecurringInstance ? 'Yes' : 'No',
      ]
        .map((field) => escapeCsvField(String(field)))
        .join(','),
    )

  // Leading BOM: without it Excel on Windows decodes UTF-8 notes as the system
  // codepage and mangles any non-ASCII text.
  return `\uFEFF${[csvColumns().join(','), ...rows].join('\r\n')}\r\n`
}

export function downloadTextFile(filename: string, contents: string, mimeType: string): void {
  const bridge = getDoItBridge()
  if (bridge) {
    bridge.saveFile(filename, contents, mimeType)
    return
  }

  const url = URL.createObjectURL(new Blob([contents], { type: mimeType }))
  const link = document.createElement('a')

  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()

  // Revoking synchronously can cancel the download in some browsers.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const LAST_BACKUP_KEY = 'expense-tracker:last-backup-at'

export function readLastBackupAt(): string | null {
  try {
    return window.localStorage.getItem(LAST_BACKUP_KEY)
  } catch {
    // Private-mode browsers can throw on access; a missing nudge is harmless.
    return null
  }
}

export function writeLastBackupAt(now = new Date()): void {
  try {
    window.localStorage.setItem(LAST_BACKUP_KEY, now.toISOString())
  } catch {
    // Ignored for the same reason.
  }
}
