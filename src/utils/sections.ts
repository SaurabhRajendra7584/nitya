import type {Task} from '../types';

export type ViewKey = 'today' | 'upcoming' | 'all' | 'done';

export interface TaskSection {
  key: string;
  title: string;
  accent?: 'danger' | 'primary' | 'muted';
  data: Task[];
}

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function matchesSearch(task: Task, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) {
    return true;
  }
  return (
    task.title.toLowerCase().includes(q) || (task.description ?? '').toLowerCase().includes(q)
  );
}

/**
 * Groups tasks for a view. Pinned tasks float to the top of their section.
 * Today = overdue + due today (+ pinned). Upcoming = after today. All = everything open.
 */
export function buildSections(
  tasks: Task[],
  view: ViewKey,
  query: string,
  now: Date = new Date(),
): TaskSection[] {
  const visible = tasks.filter(t => matchesSearch(t, query));
  const today = startOfDay(now);
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const dayAfter = new Date(today);
  dayAfter.setDate(today.getDate() + 2);

  if (view === 'done') {
    const done = visible
      .filter(t => t.status === 'done')
      .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));
    return done.length ? [{key: 'done', title: 'Completed', accent: 'muted', data: done}] : [];
  }

  const open = visible.filter(t => t.status !== 'done');
  const byDue = (a: Task, b: Task) =>
    b.pinned - a.pinned ||
    (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
    priorityRank(a) - priorityRank(b);

  const overdue: Task[] = [];
  const todayList: Task[] = [];
  const tomorrowList: Task[] = [];
  const later: Task[] = [];
  const noDate: Task[] = [];

  for (const t of open) {
    if (!t.dueDate) {
      noDate.push(t);
      continue;
    }
    const due = new Date(t.dueDate);
    if (due < now) {
      overdue.push(t);
    } else if (due < tomorrow) {
      todayList.push(t);
    } else if (due < dayAfter) {
      tomorrowList.push(t);
    } else {
      later.push(t);
    }
  }
  [overdue, todayList, tomorrowList, later, noDate].forEach(l => l.sort(byDue));

  const sections: TaskSection[] = [];
  const push = (key: string, title: string, data: Task[], accent?: TaskSection['accent']) => {
    if (data.length) {
      sections.push({key, title, data, accent});
    }
  };

  if (view === 'today') {
    push('overdue', 'Overdue', overdue, 'danger');
    push('today', 'Today', todayList, 'primary');
    // Pinned undated tasks still belong on Today.
    push('pinned', 'Pinned', noDate.filter(t => t.pinned === 1));
  } else if (view === 'upcoming') {
    push('tomorrow', 'Tomorrow', tomorrowList, 'primary');
    push('later', 'Later', later);
  } else {
    push('overdue', 'Overdue', overdue, 'danger');
    push('today', 'Today', todayList, 'primary');
    push('tomorrow', 'Tomorrow', tomorrowList);
    push('later', 'Later', later);
    push('nodate', 'No date', noDate, 'muted');
  }
  return sections;
}

function priorityRank(t: Task): number {
  return t.priority === 'high' ? 0 : t.priority === 'medium' ? 1 : 2;
}
