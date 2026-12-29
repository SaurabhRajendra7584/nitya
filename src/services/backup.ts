import {NativeModules} from 'react-native';
import {dumpAll, restoreAll, type BackupData} from '../db/database';
import {MIME, saveFile} from '../scribe/files';
import {rescheduleAllTaskNotifications} from './notifications';
import {syncAllTasksToCalendar} from './calendar';
import {syncWidget} from './widget';

const crypto: {
  encrypt(passphrase: string, plain: string): Promise<string>;
  decrypt(passphrase: string, encoded: string): Promise<string>;
} | undefined = NativeModules.BackupCrypto;

// Hermes provides these globals; the project's TS lib config doesn't declare them.
declare function btoa(data: string): string;
declare function atob(data: string): string;

const MAGIC = 'NITYA1:';
export const MIN_PASSPHRASE = 6;

function need() {
  if (!crypto) {
    throw new Error('Encrypted backup is not available in this build');
  }
  return crypto;
}

export function backupFileName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `Nitya-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.nitya`;
}

function toBase64Utf8(text: string): string {
  // The file is plain ASCII (MAGIC + base64), so btoa is safe.
  return btoa(text);
}

/** Encrypts every task, note, habit and setting with a passphrase and asks where to save it. */
export async function exportBackup(passphrase: string): Promise<boolean> {
  if (passphrase.length < MIN_PASSPHRASE) {
    throw new Error(`Use at least ${MIN_PASSPHRASE} characters for the passphrase`);
  }
  const data = await dumpAll();
  const payload = JSON.stringify({app: 'nitya', version: 1, createdAt: new Date().toISOString(), data});
  const encoded = await need().encrypt(passphrase, payload);
  const saved = await saveFile(backupFileName(), MIME.txt, toBase64Utf8(MAGIC + encoded));
  return !!saved;
}

/** Decrypts a backup file's contents (base64 of the file bytes) and replaces the current data. */
export async function importBackup(fileBase64: string, passphrase: string): Promise<{tasks: number; notes: number}> {
  const text = atob(fileBase64).trim();
  if (!text.startsWith(MAGIC)) {
    throw new Error('This is not a Nitya backup file');
  }
  let json: string;
  try {
    json = await need().decrypt(passphrase, text.slice(MAGIC.length));
  } catch (err: any) {
    if (err?.code === 'WRONG_PASSPHRASE') {
      throw new Error('Wrong passphrase, or the file is damaged');
    }
    throw err;
  }
  const parsed = JSON.parse(json) as {app?: string; data?: BackupData};
  if (parsed.app !== 'nitya' || !parsed.data) {
    throw new Error('This is not a Nitya backup file');
  }
  await restoreAll(parsed.data);
  // Reminders, calendar events and the widget all derive from the data; rebuild them.
  await rescheduleAllTaskNotifications().catch(() => {});
  await syncAllTasksToCalendar().catch(() => {});
  await syncWidget();
  return {tasks: parsed.data.tasks.length, notes: parsed.data.journal_entries.length};
}
