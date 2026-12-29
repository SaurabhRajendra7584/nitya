import {open, type DB, type QueryResult} from '@op-engineering/op-sqlite';
import type {
  Habit,
  HabitLog,
  Category,
  DayStat,
  JournalEntry,
  JournalInput,
  Subtask,
  SubtaskCount,
  Task,
  TaskInput,
  TaskTimer,
  TimerStatus,
} from '../types';
import {nextOccurrence} from '../utils/recurrence';

let dbInstance: DB | null = null;

function getDb(): DB {
  if (dbInstance) {
    return dbInstance;
  }
  const db = open({name: 'taskmanager.db'});
  // SQLite disables foreign keys per-connection by default, which makes the
  // ON DELETE SET NULL / CASCADE rules below no-ops. Turn them on explicitly.
  // Run the PRAGMA before caching so a failure here can't leave a connection
  // with enforcement off cached for the rest of the session.
  db.executeSync('PRAGMA foreign_keys = ON;');
  dbInstance = db;
  return dbInstance;
}

function rowsOf<T>(result: QueryResult): T[] {
  return ((result.rows as unknown as T[] | undefined) ?? []) as T[];
}

function hasColumn(db: DB, table: string, column: string): boolean {
  const result = db.executeSync(`PRAGMA table_info(${table});`);
  const rows = rowsOf<{name: string}>(result);
  return rows.some(row => row.name === column);
}

export async function initDatabase(): Promise<void> {
  const db = getDb();
  db.executeSync(`
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      color TEXT NOT NULL
    );
  `);
  db.executeSync(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      dueDate TEXT,
      priority TEXT NOT NULL DEFAULT 'medium',
      status TEXT NOT NULL DEFAULT 'pending',
      categoryId INTEGER,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      FOREIGN KEY (categoryId) REFERENCES categories(id) ON DELETE SET NULL
    );
  `);
  // Migration: older installs won't have this column yet.
  if (!hasColumn(db, 'tasks', 'reminderLeadMinutes')) {
    db.executeSync('ALTER TABLE tasks ADD COLUMN reminderLeadMinutes INTEGER;');
  }
  const newTaskColumns: Array<[string, string]> = [
    ['recurrence', "TEXT NOT NULL DEFAULT 'none'"],
    ['alertStyle', "TEXT NOT NULL DEFAULT 'notification'"],
    ['pinned', 'INTEGER NOT NULL DEFAULT 0'],
    ['completedAt', 'TEXT'],
    ['estimateMinutes', 'INTEGER'],
    ['waitingOn', 'TEXT'],
  ];
  for (const [name, def] of newTaskColumns) {
    if (!hasColumn(db, 'tasks', name)) {
      db.executeSync(`ALTER TABLE tasks ADD COLUMN ${name} ${def};`);
    }
  }
  // Tasks finished before completedAt existed: best-effort backfill for stats.
  db.executeSync("UPDATE tasks SET completedAt = updatedAt WHERE status = 'done' AND completedAt IS NULL;");
  db.executeSync(`
    CREATE TABLE IF NOT EXISTS subtasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      taskId INTEGER NOT NULL,
      title TEXT NOT NULL,
      done INTEGER NOT NULL DEFAULT 0,
      position INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (taskId) REFERENCES tasks(id) ON DELETE CASCADE
    );
  `);
  db.executeSync('CREATE INDEX IF NOT EXISTS idx_tasks_due ON tasks(dueDate);');
  db.executeSync('CREATE INDEX IF NOT EXISTS idx_subtasks_task ON subtasks(taskId);');

  db.executeSync(`
    CREATE TABLE IF NOT EXISTS timers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      taskId INTEGER NOT NULL,
      durationSeconds INTEGER NOT NULL,
      endsAt TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'running',
      createdAt TEXT NOT NULL,
      FOREIGN KEY (taskId) REFERENCES tasks(id) ON DELETE CASCADE
    );
  `);

  db.executeSync(`
    CREATE TABLE IF NOT EXISTS journal_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL DEFAULT '',
      mood TEXT,
      tags TEXT NOT NULL DEFAULT '',
      entryDate TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );
  `);
  // Rich text: `html` holds the formatted document, `body` stays plain text for search and previews.
  if (!hasColumn(db, 'journal_entries', 'html')) {
    db.executeSync("ALTER TABLE journal_entries ADD COLUMN html TEXT NOT NULL DEFAULT '';");
  }
  db.executeSync('CREATE INDEX IF NOT EXISTS idx_journal_date ON journal_entries(entryDate);');

  // Which calendar event mirrors which task (calendar sync).
  db.executeSync(`
    CREATE TABLE IF NOT EXISTS calendar_links (
      taskId INTEGER PRIMARY KEY,
      eventId TEXT NOT NULL,
      calendarId TEXT NOT NULL
    );
  `);

  db.executeSync(`
    CREATE TABLE IF NOT EXISTS habits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      createdAt TEXT NOT NULL
    );
  `);
  db.executeSync(`
    CREATE TABLE IF NOT EXISTS habit_logs (
      habitId INTEGER NOT NULL,
      day TEXT NOT NULL,
      PRIMARY KEY (habitId, day),
      FOREIGN KEY (habitId) REFERENCES habits(id) ON DELETE CASCADE
    );
  `);

  db.executeSync(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
  `);

  // Repair data from older FK-off installs: a task could keep a categoryId that
  // points at an already-deleted category. With foreign keys now enforced, any
  // later write to such a row would fail, so null the dangling references once.
  db.executeSync(
    'UPDATE tasks SET categoryId = NULL ' +
      'WHERE categoryId IS NOT NULL AND categoryId NOT IN (SELECT id FROM categories);',
  );

  const countResult = db.executeSync('SELECT COUNT(*) as count FROM categories;');
  const count = (rowsOf<{count: number}>(countResult)[0]?.count ?? 0) as number;
  if (count === 0) {
    const defaults: Array<[string, string]> = [
      ['Personal', '#4F8EF7'],
      ['Work', '#F76E6E'],
      ['Shopping', '#4FCB8B'],
    ];
    for (const [name, color] of defaults) {
      db.executeSync('INSERT INTO categories (name, color) VALUES (?, ?);', [name, color]);
    }
  }
}

// ---- Categories ----

export async function getCategories(): Promise<Category[]> {
  const db = getDb();
  const result = db.executeSync('SELECT * FROM categories ORDER BY name ASC;');
  return rowsOf<Category>(result);
}

export async function createCategory(name: string, color: string): Promise<number> {
  const db = getDb();
  const result = db.executeSync('INSERT INTO categories (name, color) VALUES (?, ?);', [name, color]);
  return result.insertId ?? 0;
}

export async function deleteCategory(id: number): Promise<void> {
  const db = getDb();
  db.executeSync('DELETE FROM categories WHERE id = ?;', [id]);
}

// ---- Tasks ----

export async function getTasks(): Promise<Task[]> {
  const db = getDb();
  const result = db.executeSync(
    'SELECT * FROM tasks ORDER BY ' +
      "CASE status WHEN 'done' THEN 1 ELSE 0 END ASC, " +
      'pinned DESC, ' +
      "CASE WHEN dueDate IS NULL THEN 1 ELSE 0 END ASC, " +
      'dueDate ASC, ' +
      "CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END ASC;",
  );
  return rowsOf<Task>(result);
}

export async function getTaskById(id: number): Promise<Task | null> {
  const db = getDb();
  const result = db.executeSync('SELECT * FROM tasks WHERE id = ?;', [id]);
  const rows = rowsOf<Task>(result);
  return rows.length > 0 ? rows[0] : null;
}

export async function createTask(input: TaskInput): Promise<number> {
  const db = getDb();
  const now = new Date().toISOString();
  const result = db.executeSync(
    `INSERT INTO tasks (title, description, dueDate, reminderLeadMinutes, priority, status, categoryId, recurrence, alertStyle, pinned, estimateMinutes, waitingOn, completedAt, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      input.title,
      input.description,
      input.dueDate,
      input.reminderLeadMinutes,
      input.priority,
      input.status,
      input.categoryId,
      input.recurrence,
      input.alertStyle,
      input.pinned,
      input.estimateMinutes ?? null,
      input.waitingOn ?? null,
      input.status === 'done' ? now : null,
      now,
      now,
    ],
  );
  return result.insertId ?? 0;
}

export async function updateTask(id: number, input: TaskInput): Promise<void> {
  const db = getDb();
  const now = new Date().toISOString();
  db.executeSync(
    `UPDATE tasks SET title = ?, description = ?, dueDate = ?, reminderLeadMinutes = ?, priority = ?, status = ?, categoryId = ?,
       recurrence = ?, alertStyle = ?, pinned = ?, estimateMinutes = ?, waitingOn = ?,
       completedAt = CASE WHEN ? = 'done' THEN COALESCE(completedAt, ?) ELSE NULL END,
       updatedAt = ?
     WHERE id = ?;`,
    [
      input.title,
      input.description,
      input.dueDate,
      input.reminderLeadMinutes,
      input.priority,
      input.status,
      input.categoryId,
      input.recurrence,
      input.alertStyle,
      input.pinned,
      input.estimateMinutes ?? null,
      input.waitingOn ?? null,
      input.status,
      now,
      now,
      id,
    ],
  );
}

export async function setTaskStatus(id: number, status: Task['status']): Promise<void> {
  const db = getDb();
  const now = new Date().toISOString();
  db.executeSync('UPDATE tasks SET status = ?, completedAt = ?, updatedAt = ? WHERE id = ?;', [
    status,
    status === 'done' ? now : null,
    now,
    id,
  ]);
}

/** Moves a task to a new due date/time (or clears it with null). */
export async function setTaskDueDate(id: number, dueDate: string | null): Promise<void> {
  const db = getDb();
  db.executeSync('UPDATE tasks SET dueDate = ?, updatedAt = ? WHERE id = ?;', [
    dueDate,
    new Date().toISOString(),
    id,
  ]);
}

export async function setTaskPinned(id: number, pinned: boolean): Promise<void> {
  const db = getDb();
  db.executeSync('UPDATE tasks SET pinned = ?, updatedAt = ? WHERE id = ?;', [
    pinned ? 1 : 0,
    new Date().toISOString(),
    id,
  ]);
}

export async function snoozeTask(id: number, minutes: number): Promise<Task | null> {
  const db = getDb();
  const due = new Date(Date.now() + minutes * 60_000);
  due.setSeconds(0, 0);
  db.executeSync(
    "UPDATE tasks SET dueDate = ?, status = 'pending', completedAt = NULL, updatedAt = ? WHERE id = ?;",
    [due.toISOString(), new Date().toISOString(), id],
  );
  return getTaskById(id);
}

/**
 * Completes a task. Recurring tasks roll forward to their next occurrence (and
 * reset subtasks) instead of staying done. Returns the task as it now stands.
 */
export async function completeTask(id: number): Promise<{task: Task | null; rolledOver: boolean}> {
  const task = await getTaskById(id);
  if (!task) {
    return {task: null, rolledOver: false};
  }
  const db = getDb();
  const now = new Date().toISOString();
  if (task.recurrence !== 'none' && task.dueDate) {
    const next = nextOccurrence(new Date(task.dueDate), task.recurrence);
    if (next) {
      // Log the completion in history, then roll the same row forward.
      db.executeSync(
        `INSERT INTO tasks (title, description, dueDate, reminderLeadMinutes, priority, status, categoryId, recurrence, alertStyle, pinned, completedAt, createdAt, updatedAt)
         VALUES (?, ?, ?, NULL, ?, 'done', ?, 'none', 'notification', 0, ?, ?, ?);`,
        [task.title, task.description, task.dueDate, task.priority, task.categoryId, now, now, now],
      );
      db.executeSync(
        "UPDATE tasks SET dueDate = ?, status = 'pending', completedAt = NULL, updatedAt = ? WHERE id = ?;",
        [next.toISOString(), now, id],
      );
      db.executeSync('UPDATE subtasks SET done = 0 WHERE taskId = ?;', [id]);
      return {task: await getTaskById(id), rolledOver: true};
    }
  }
  await setTaskStatus(id, 'done');
  return {task: await getTaskById(id), rolledOver: false};
}

// ---- Subtasks ----

export async function getSubtasks(taskId: number): Promise<Subtask[]> {
  const db = getDb();
  return rowsOf<Subtask>(
    db.executeSync('SELECT * FROM subtasks WHERE taskId = ? ORDER BY position ASC, id ASC;', [taskId]),
  );
}

export async function getSubtaskCounts(): Promise<SubtaskCount[]> {
  const db = getDb();
  return rowsOf<SubtaskCount>(
    db.executeSync(
      'SELECT taskId, COUNT(*) as total, COALESCE(SUM(done), 0) as done FROM subtasks GROUP BY taskId;',
    ),
  );
}

export async function addSubtask(taskId: number, title: string): Promise<void> {
  const db = getDb();
  const pos =
    rowsOf<{p: number}>(
      db.executeSync('SELECT COALESCE(MAX(position), -1) + 1 as p FROM subtasks WHERE taskId = ?;', [taskId]),
    )[0]?.p ?? 0;
  db.executeSync('INSERT INTO subtasks (taskId, title, done, position) VALUES (?, ?, 0, ?);', [
    taskId,
    title,
    pos,
  ]);
}

export async function toggleSubtask(id: number, done: boolean): Promise<void> {
  const db = getDb();
  db.executeSync('UPDATE subtasks SET done = ? WHERE id = ?;', [done ? 1 : 0, id]);
}

export async function deleteSubtask(id: number): Promise<void> {
  const db = getDb();
  db.executeSync('DELETE FROM subtasks WHERE id = ?;', [id]);
}

// ---- Stats ----

function localDay(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Completed-task counts per local day for the last `days` days (oldest first, zero-filled). */
export async function getCompletionsByDay(days: number): Promise<DayStat[]> {
  const db = getDb();
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));
  const rows = rowsOf<{completedAt: string}>(
    db.executeSync("SELECT completedAt FROM tasks WHERE status = 'done' AND completedAt >= ?;", [
      new Date(start.getTime() - 24 * 3600_000).toISOString(),
    ]),
  );
  const counts = new Map<string, number>();
  rows.forEach(r => {
    const key = localDay(new Date(r.completedAt));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  const out: DayStat[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const key = localDay(d);
    out.push({day: key, count: counts.get(key) ?? 0});
  }
  return out;
}

export async function getTotals(): Promise<{open: number; done: number; overdue: number}> {
  const db = getDb();
  const r = rowsOf<{open: number; done: number; overdue: number}>(
    db.executeSync(
      `SELECT
         COALESCE(SUM(CASE WHEN status != 'done' THEN 1 ELSE 0 END), 0) as open,
         COALESCE(SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END), 0) as done,
         COALESCE(SUM(CASE WHEN status != 'done' AND dueDate IS NOT NULL AND dueDate < ? THEN 1 ELSE 0 END), 0) as overdue
       FROM tasks;`,
      [new Date().toISOString()],
    ),
  )[0];
  return r ?? {open: 0, done: 0, overdue: 0};
}

export function computeStreak(stats: DayStat[]): number {
  // Consecutive days ending today (or yesterday, so an unfinished today doesn't zero it).
  let i = stats.length - 1;
  if (i >= 0 && stats[i].count === 0) {
    i--;
  }
  let streak = 0;
  while (i >= 0 && stats[i].count > 0) {
    streak++;
    i--;
  }
  return streak;
}

// Returns the ids of the timers that belonged to this task so the caller can
// cancel their scheduled notifications (deleting the rows does not).
export async function deleteTask(id: number): Promise<number[]> {
  const db = getDb();
  const timerResult = db.executeSync('SELECT id FROM timers WHERE taskId = ?;', [id]);
  const timerIds = rowsOf<{id: number}>(timerResult).map(row => row.id);
  db.executeSync('DELETE FROM tasks WHERE id = ?;', [id]);
  db.executeSync('DELETE FROM timers WHERE taskId = ?;', [id]);
  return timerIds;
}

// ---- Timers ----

export async function getTimers(): Promise<TaskTimer[]> {
  const db = getDb();
  const result = db.executeSync(
    `SELECT timers.*, tasks.title as taskTitle FROM timers
     JOIN tasks ON tasks.id = timers.taskId
     ORDER BY CASE timers.status WHEN 'running' THEN 0 ELSE 1 END ASC, timers.endsAt ASC;`,
  );
  return rowsOf<TaskTimer>(result);
}

export async function createTimer(taskId: number, durationSeconds: number): Promise<TaskTimer> {
  const db = getDb();
  const now = new Date();
  const endsAt = new Date(now.getTime() + durationSeconds * 1000).toISOString();
  const result = db.executeSync(
    `INSERT INTO timers (taskId, durationSeconds, endsAt, status, createdAt) VALUES (?, ?, ?, 'running', ?);`,
    [taskId, durationSeconds, endsAt, now.toISOString()],
  );
  const id = result.insertId ?? 0;
  return {
    id,
    taskId,
    taskTitle: '',
    durationSeconds,
    endsAt,
    status: 'running',
    createdAt: now.toISOString(),
  };
}

// Marks every running timer for a task as completed and returns their ids so
// the caller can cancel their scheduled notifications. Used when a task is
// marked done, so a finished task doesn't still fire a "time's up" alarm.
export async function completeRunningTimersForTask(taskId: number): Promise<number[]> {
  const db = getDb();
  const result = db.executeSync(
    "SELECT id FROM timers WHERE taskId = ? AND status = 'running';",
    [taskId],
  );
  const ids = rowsOf<{id: number}>(result).map(row => row.id);
  if (ids.length > 0) {
    db.executeSync(
      "UPDATE timers SET status = 'completed' WHERE taskId = ? AND status = 'running';",
      [taskId],
    );
  }
  return ids;
}

export async function setTimerStatus(id: number, status: TimerStatus): Promise<void> {
  const db = getDb();
  db.executeSync('UPDATE timers SET status = ? WHERE id = ?;', [status, id]);
}

export async function deleteTimer(id: number): Promise<void> {
  const db = getDb();
  db.executeSync('DELETE FROM timers WHERE id = ?;', [id]);
}

// ---- Journal ----

type JournalRow = Omit<JournalEntry, 'tags'> & {tags: string};

function toJournalEntry(row: JournalRow): JournalEntry {
  return {...row, tags: row.tags ? row.tags.split(',').filter(Boolean) : []};
}

export async function getJournalEntries(search = ''): Promise<JournalEntry[]> {
  const db = getDb();
  const term = search.trim();
  if (!term) {
    // The list only needs plain text; skip the (possibly image-heavy) html column.
    const result = db.executeSync(
      "SELECT id, title, body, '' AS html, mood, tags, entryDate, createdAt, updatedAt " +
        'FROM journal_entries ORDER BY entryDate DESC, createdAt DESC LIMIT 1000;',
    );
    return rowsOf<JournalRow>(result).map(toJournalEntry);
  }
  const like = `%${term.replace(/[\\%_]/g, m => `\\${m}`)}%`;
  const result = db.executeSync(
    `SELECT id, title, body, '' AS html, mood, tags, entryDate, createdAt, updatedAt
     FROM journal_entries
     WHERE title LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\' OR tags LIKE ? ESCAPE '\\'
     ORDER BY entryDate DESC, createdAt DESC LIMIT 1000;`,
    [like, like, like],
  );
  return rowsOf<JournalRow>(result).map(toJournalEntry);
}

export async function getJournalEntry(id: number): Promise<JournalEntry | null> {
  const db = getDb();
  const result = db.executeSync('SELECT * FROM journal_entries WHERE id = ?;', [id]);
  const row = rowsOf<JournalRow>(result)[0];
  return row ? toJournalEntry(row) : null;
}

/** Inserts when `id` is omitted, otherwise updates. Returns the entry id. */
export async function saveJournalEntry(input: JournalInput, id?: number): Promise<number> {
  const db = getDb();
  const now = new Date().toISOString();
  const tags = input.tags.join(',');
  if (id !== undefined) {
    db.executeSync(
      `UPDATE journal_entries
       SET title = ?, body = ?, html = ?, mood = ?, tags = ?, entryDate = ?, updatedAt = ?
       WHERE id = ?;`,
      [input.title, input.body, input.html, input.mood, tags, input.entryDate, now, id],
    );
    return id;
  }
  const result = db.executeSync(
    `INSERT INTO journal_entries (title, body, html, mood, tags, entryDate, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
    [input.title, input.body, input.html, input.mood, tags, input.entryDate, now, now],
  );
  return Number(result.insertId);
}

export async function deleteJournalEntry(id: number): Promise<void> {
  const db = getDb();
  db.executeSync('DELETE FROM journal_entries WHERE id = ?;', [id]);
}

export async function getJournalDays(): Promise<string[]> {
  const db = getDb();
  const result = db.executeSync(
    'SELECT DISTINCT entryDate FROM journal_entries ORDER BY entryDate DESC;',
  );
  return rowsOf<{entryDate: string}>(result).map(r => r.entryDate);
}

// ---- Backup / restore ----

/** Tables that make up a backup, parents before children. Timers and calendar links are device state. */
const BACKUP_TABLES = ['categories', 'tasks', 'subtasks', 'journal_entries', 'habits', 'habit_logs'] as const;

/** Settings that never leave the phone: the PIN and its salt. */
const SECRET_SETTINGS = ['lockPinHash', 'lockSalt', 'lockPinLength', 'lockApp', 'lockScribe', 'lockBiometric'];

export type BackupData = Record<string, Array<Record<string, unknown>>>;

export async function dumpAll(): Promise<BackupData> {
  const db = getDb();
  const out: BackupData = {};
  for (const table of BACKUP_TABLES) {
    out[table] = rowsOf<Record<string, unknown>>(db.executeSync(`SELECT * FROM ${table};`));
  }
  out.app_settings = rowsOf<{key: string; value: string}>(
    db.executeSync('SELECT key, value FROM app_settings;'),
  ).filter(r => !SECRET_SETTINGS.includes(r.key));
  return out;
}

/** Replaces the current data with a backup, all-or-nothing. */
export async function restoreAll(data: BackupData): Promise<void> {
  const db = getDb();
  for (const table of [...BACKUP_TABLES, 'app_settings']) {
    if (!Array.isArray(data[table])) {
      throw new Error(`The backup is missing "${table}"`);
    }
  }
  db.executeSync('BEGIN;');
  try {
    // Children first so foreign keys never block the delete.
    for (const table of [...BACKUP_TABLES].reverse()) {
      db.executeSync(`DELETE FROM ${table};`);
    }
    db.executeSync('DELETE FROM timers;');
    db.executeSync('DELETE FROM calendar_links;');
    for (const table of BACKUP_TABLES) {
      for (const row of data[table]) {
        const cols = Object.keys(row).filter(c => /^\w+$/.test(c));
        if (cols.length === 0) {
          continue;
        }
        db.executeSync(
          `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')});`,
          cols.map(c => row[c] as string | number | null),
        );
      }
    }
    for (const row of data.app_settings) {
      if (!SECRET_SETTINGS.includes(String(row.key))) {
        db.executeSync(
          `INSERT INTO app_settings (key, value) VALUES (?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
          [String(row.key), row.value as string | null],
        );
      }
    }
    db.executeSync('COMMIT;');
  } catch (err) {
    db.executeSync('ROLLBACK;');
    throw err;
  }
}

// ---- Habits ----

export async function getHabits(): Promise<Habit[]> {
  const db = getDb();
  return rowsOf<Habit>(db.executeSync('SELECT * FROM habits ORDER BY id ASC;'));
}

export async function createHabit(name: string): Promise<number> {
  const db = getDb();
  const result = db.executeSync('INSERT INTO habits (name, createdAt) VALUES (?, ?);', [
    name,
    new Date().toISOString(),
  ]);
  return result.insertId ?? 0;
}

export async function deleteHabit(id: number): Promise<void> {
  const db = getDb();
  db.executeSync('DELETE FROM habit_logs WHERE habitId = ?;', [id]);
  db.executeSync('DELETE FROM habits WHERE id = ?;', [id]);
}

/** Every check-in on or after `sinceDay` (YYYY-MM-DD). */
export async function getHabitLogs(sinceDay: string): Promise<HabitLog[]> {
  const db = getDb();
  return rowsOf<HabitLog>(
    db.executeSync('SELECT habitId, day FROM habit_logs WHERE day >= ? ORDER BY day ASC;', [sinceDay]),
  );
}

export async function setHabitDone(habitId: number, day: string, done: boolean): Promise<void> {
  const db = getDb();
  if (done) {
    db.executeSync('INSERT OR IGNORE INTO habit_logs (habitId, day) VALUES (?, ?);', [habitId, day]);
  } else {
    db.executeSync('DELETE FROM habit_logs WHERE habitId = ? AND day = ?;', [habitId, day]);
  }
}

// ---- Settings ----

export async function getSetting(key: string): Promise<string | null> {
  const db = getDb();
  const result = db.executeSync('SELECT value FROM app_settings WHERE key = ?;', [key]);
  const rows = rowsOf<{value: string}>(result);
  return rows.length > 0 ? rows[0].value : null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = getDb();
  db.executeSync(
    `INSERT INTO app_settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
    [key, value],
  );
}

// ---- Calendar links (task -> calendar event) ----

export interface CalendarLink {
  taskId: number;
  eventId: string;
  calendarId: string;
}

export async function getCalendarLink(taskId: number): Promise<CalendarLink | null> {
  const db = getDb();
  const result = db.executeSync('SELECT * FROM calendar_links WHERE taskId = ?;', [taskId]);
  return rowsOf<CalendarLink>(result)[0] ?? null;
}

export async function getAllCalendarLinks(): Promise<CalendarLink[]> {
  const db = getDb();
  return rowsOf<CalendarLink>(db.executeSync('SELECT * FROM calendar_links;'));
}

export async function setCalendarLink(
  taskId: number,
  eventId: string,
  calendarId: string,
): Promise<void> {
  const db = getDb();
  db.executeSync(
    `INSERT INTO calendar_links (taskId, eventId, calendarId) VALUES (?, ?, ?)
     ON CONFLICT(taskId) DO UPDATE SET eventId = excluded.eventId, calendarId = excluded.calendarId;`,
    [taskId, eventId, calendarId],
  );
}

export async function deleteCalendarLink(taskId: number): Promise<void> {
  const db = getDb();
  db.executeSync('DELETE FROM calendar_links WHERE taskId = ?;', [taskId]);
}
