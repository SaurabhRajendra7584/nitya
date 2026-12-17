import type {JournalMood} from '../types';

export const MOODS: {key: JournalMood; emoji: string; label: string}[] = [
  {key: 'great', emoji: '😄', label: 'Great'},
  {key: 'good', emoji: '🙂', label: 'Good'},
  {key: 'okay', emoji: '😐', label: 'Okay'},
  {key: 'low', emoji: '😔', label: 'Low'},
  {key: 'rough', emoji: '😣', label: 'Rough'},
];

const PROMPTS = [
  'What is one thing that went well today?',
  'What is on your mind right now?',
  'What are you grateful for today?',
  'What drained your energy today, and what gave you energy?',
  'What would make tomorrow a good day?',
  'What did you learn today?',
  'Who made a difference in your day?',
  'What are you avoiding, and why?',
  'Describe a small moment you want to remember.',
  'What is one thing you would do differently today?',
  'What are you looking forward to?',
  'What does your ideal day look like?',
  'What worried you today, and is it in your control?',
  'What is a win from this week, big or small?',
];

export function moodEmoji(mood: JournalMood | null): string {
  return MOODS.find(m => m.key === mood)?.emoji ?? '';
}

export function localDayKey(d: Date = new Date()): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export function parseDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key: string, delta: number): string {
  const d = parseDayKey(key);
  d.setDate(d.getDate() + delta);
  return localDayKey(d);
}

export function journalPrompt(now: Date = new Date()): string {
  const startOfYear = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now.getTime() - startOfYear.getTime()) / 86_400_000);
  return PROMPTS[dayOfYear % PROMPTS.length];
}

export function wordCount(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

/** Consecutive days with an entry, counting back from today (or yesterday if today is still empty). */
export function computeJournalStreak(days: string[], today: string = localDayKey()): number {
  const set = new Set(days);
  let cursor = set.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (set.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function parseTags(raw: string): string[] {
  const tags = raw
    .split(/[,\s]+/)
    .map(t => t.replace(/^#+/, '').trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set(tags));
}

export function formatEntryDate(key: string): string {
  return parseDayKey(key).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function monthLabel(key: string): string {
  return parseDayKey(key).toLocaleDateString(undefined, {month: 'long', year: 'numeric'});
}
