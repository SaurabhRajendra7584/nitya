import type {Priority, Recurrence} from '../types';

export interface ParsedQuickAdd {
  title: string;
  dueDate: Date | null;
  priority: Priority | null;
  recurrence: Recurrence;
  categoryName: string | null;
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function parseTime(text: string): {hours: number; minutes: number; match: string} | null {
  // "3pm", "3:30 pm", "at 15:45"
  const m =
    /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i.exec(text) ??
    /\bat\s+(\d{1,2}):(\d{2})\b/i.exec(text);
  if (!m) {
    return null;
  }
  let hours = parseInt(m[1], 10);
  const minutes = m[2] ? parseInt(m[2], 10) : 0;
  const meridiem = m[3]?.toLowerCase();
  if (meridiem === 'pm' && hours < 12) {
    hours += 12;
  }
  if (meridiem === 'am' && hours === 12) {
    hours = 0;
  }
  if (hours > 23 || minutes > 59) {
    return null;
  }
  return {hours, minutes, match: m[0]};
}

/**
 * Turns "Call mom tomorrow 6pm !high #Personal every week" into structured fields.
 * Intentionally conservative: anything unrecognised stays in the title.
 */
export function parseQuickAdd(input: string, now: Date = new Date()): ParsedQuickAdd {
  let text = ` ${input.trim()} `;
  let dueDate: Date | null = null;
  let priority: Priority | null = null;
  let recurrence: Recurrence = 'none';
  let categoryName: string | null = null;

  const strip = (re: RegExp | string) => {
    text = text.replace(re, ' ');
  };

  // Priority: !high / !h / !!! / p1
  const pri = /\s(?:!(high|medium|med|low|h|m|l)|p([123]))\b/i.exec(text);
  if (pri) {
    const k = (pri[1] ?? '').toLowerCase();
    if (k.startsWith('h') || pri[2] === '1') {
      priority = 'high';
    } else if (k.startsWith('m') || pri[2] === '2') {
      priority = 'medium';
    } else {
      priority = 'low';
    }
    strip(pri[0]);
  }

  const cat = /\s#([\w-]+)/.exec(text);
  if (cat) {
    categoryName = cat[1];
    strip(cat[0]);
  }

  // Recurrence
  const rec = /\severy\s+(day|weekday|week|month|year)s?\b|\s(daily|weekly|monthly|yearly)\b/i.exec(text);
  if (rec) {
    const word = (rec[1] ?? rec[2]).toLowerCase();
    if (word.startsWith('day') || word === 'daily') {
      recurrence = 'daily';
    } else if (word.startsWith('weekday')) {
      recurrence = 'weekdays';
    } else if (word.startsWith('week')) {
      recurrence = 'weekly';
    } else if (word.startsWith('month')) {
      recurrence = 'monthly';
    } else {
      recurrence = 'yearly';
    }
    strip(rec[0]);
  }

  // Time
  const time = parseTime(text);
  if (time) {
    strip(new RegExp(time.match.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
  }

  // Date
  const base = new Date(now);
  base.setSeconds(0, 0);
  let dateSet = false;
  const inRel = /\sin\s+(\d+)\s*(min|mins|minute|minutes|hour|hours|hr|hrs|day|days|week|weeks)\b/i.exec(text);
  if (inRel) {
    const n = parseInt(inRel[1], 10);
    const unit = inRel[2].toLowerCase();
    const d = new Date(now);
    d.setSeconds(0, 0);
    if (unit.startsWith('min')) {
      d.setMinutes(d.getMinutes() + n);
    } else if (unit.startsWith('h')) {
      d.setHours(d.getHours() + n);
    } else if (unit.startsWith('d')) {
      d.setDate(d.getDate() + n);
    } else {
      d.setDate(d.getDate() + n * 7);
    }
    dueDate = d;
    strip(inRel[0]);
    // Relative offsets already carry a time of day.
  } else {
    const word = /\s(today|tonight|tomorrow|tmrw|next week)\b/i.exec(text);
    const wd = new RegExp(`\\s(?:on\\s+|next\\s+)?(${WEEKDAYS.join('|')})\\b`, 'i').exec(text);
    if (word) {
      const w = word[1].toLowerCase();
      if (w === 'tomorrow' || w === 'tmrw') {
        base.setDate(base.getDate() + 1);
      } else if (w === 'next week') {
        base.setDate(base.getDate() + 7);
      } else if (w === 'tonight') {
        base.setHours(20, 0, 0, 0);
      }
      dateSet = true;
      strip(word[0]);
    } else if (wd) {
      const target = WEEKDAYS.indexOf(wd[1].toLowerCase());
      let diff = (target - base.getDay() + 7) % 7;
      if (diff === 0) {
        diff = 7;
      }
      base.setDate(base.getDate() + diff);
      dateSet = true;
      strip(wd[0]);
    }
    if (time) {
      base.setHours(time.hours, time.minutes, 0, 0);
      if (!dateSet && base.getTime() <= now.getTime()) {
        base.setDate(base.getDate() + 1); // "3pm" when it's already 5pm means tomorrow
      }
      dueDate = base;
    } else if (dateSet) {
      if (!/\stonight\b/i.test(input)) {
        base.setHours(9, 0, 0, 0);
      }
      dueDate = base;
    }
  }

  // A repeat with no date starts today/tomorrow at 9.
  if (recurrence !== 'none' && !dueDate) {
    const d = new Date(now);
    d.setHours(9, 0, 0, 0);
    if (d.getTime() <= now.getTime()) {
      d.setDate(d.getDate() + 1);
    }
    dueDate = d;
  }

  const title = text.replace(/\s+/g, ' ').trim();
  return {title: title || input.trim(), dueDate, priority, recurrence, categoryName};
}
