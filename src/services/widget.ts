import {NativeModules, Platform} from 'react-native';
import {getTasks} from '../db/database';

interface WidgetNative {
  update(json: string): Promise<boolean>;
}

const native: WidgetNative | undefined = NativeModules.TaskWidget;

export interface WidgetItem {
  id: number;
  title: string;
  due: string; // preformatted fallback, e.g. "Today 6:00 PM" / "Overdue"
  dueAt: number; // epoch ms, 0 when pinned without a due date; lets the widget re-label itself
  priority: 'low' | 'medium' | 'high';
  overdue: boolean;
}

function formatDue(due: Date, now: Date): {label: string; overdue: boolean} {
  const time = due.toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'});
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const dayDiff = Math.floor((due.getTime() - startOfToday.getTime()) / 86_400_000);
  if (due.getTime() < now.getTime()) {
    return {label: dayDiff < 0 ? 'Overdue' : `Overdue · ${time}`, overdue: true};
  }
  if (dayDiff === 0) {
    return {label: `Today ${time}`, overdue: false};
  }
  if (dayDiff === 1) {
    return {label: `Tomorrow ${time}`, overdue: false};
  }
  return {
    label: `${due.toLocaleDateString(undefined, {month: 'short', day: 'numeric'})} ${time}`,
    overdue: false,
  };
}

/**
 * Pushes a compact snapshot of the most relevant open tasks to the Android
 * home-screen widget. Never throws: a widget problem must not break a task edit.
 */
export async function syncWidget(): Promise<void> {
  if (Platform.OS !== 'android' || !native) {
    return;
  }
  try {
    const now = new Date();
    const tasks = await getTasks();
    const open = tasks.filter(t => t.status !== 'done');
    const horizon = new Date(now);
    horizon.setHours(23, 59, 59, 999);
    horizon.setDate(horizon.getDate() + 1); // today + tomorrow

    const relevant = open.filter(
      t => t.pinned === 1 || (t.dueDate !== null && new Date(t.dueDate).getTime() <= horizon.getTime()),
    );
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const doneToday = tasks.filter(
      t => t.status === 'done' && t.completedAt && new Date(t.completedAt) >= startOfToday,
    ).length;

    // Soonest first (overdue, then today, then tomorrow); pinned tasks without a date go last.
    const dueMs = (t: (typeof relevant)[number]) =>
      t.dueDate ? new Date(t.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
    const ordered = [...relevant].sort((a, b) => dueMs(a) - dueMs(b));

    const items: WidgetItem[] = ordered.slice(0, 12).map(t => {
      const d = t.dueDate ? formatDue(new Date(t.dueDate), now) : {label: 'Pinned', overdue: false};
      return {
        id: t.id,
        title: t.title,
        due: d.label,
        dueAt: t.dueDate ? new Date(t.dueDate).getTime() : 0,
        priority: t.priority,
        overdue: d.overdue,
      };
    });

    await native.update(
      JSON.stringify({
        openCount: open.length,
        dueCount: relevant.length,
        doneToday,
        items,
        updatedAt: now.toISOString(),
      }),
    );
  } catch (err) {
    console.warn('Widget sync failed', err);
  }
}
