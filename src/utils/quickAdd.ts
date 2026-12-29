import type {Priority, Recurrence} from '../types';

export interface ParsedQuickAdd {
  title: string;
  dueDate: Date | null;
  priority: Priority | null;
  recurrence: Recurrence;
  categoryName: string | null;
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

// Hindi/Hinglish day names, in WEEKDAYS order.
const HINDI_WEEKDAYS: string[][] = [
  ['ravivar', 'raviwar', 'itvar', 'itwar'],
  ['somvar', 'somwar'],
  ['mangalvar', 'mangalwar', 'mangal'],
  ['budhvar', 'budhwar', 'budh'],
  ['guruvar', 'guruwar', 'brihaspativar', 'veervar'],
  ['shukravar', 'shukrawar', 'shukra'],
  ['shanivar', 'shaniwar', 'shani'],
];

const PERIOD: Record<string, 'am' | 'pm' | 'night'> = {
  subah: 'am',
  savere: 'am',
  morning: 'am',
  dopahar: 'pm',
  dopehar: 'pm',
  afternoon: 'pm',
  shaam: 'pm',
  sham: 'pm',
  evening: 'pm',
  raat: 'night',
  night: 'night',
};

function clockWithPeriod(hour: number, minutes: string | undefined, period?: string): string {
  const p = period ? PERIOD[period.toLowerCase()] : undefined;
  let meridiem: 'am' | 'pm';
  if (p === 'am') {
    meridiem = 'am';
  } else if (p === 'pm') {
    meridiem = 'pm';
  } else if (p === 'night') {
    meridiem = hour === 12 || hour < 4 ? 'am' : 'pm';
  } else {
    // "6 baje" with no part of day: small numbers are usually the evening.
    meridiem = hour >= 1 && hour <= 6 ? 'pm' : hour === 12 ? 'pm' : 'am';
  }
  return ` ${hour}${minutes ? `:${minutes}` : ''}${meridiem} `;
}

/**
 * Rewrites Hinglish date/time/repeat phrases into the English forms the parser
 * already understands. Only words that are later stripped from the title are touched.
 */
export function normalizeHinglish(input: string): string {
  let t = ` ${input} `;
  const sub = (re: RegExp, to: string | ((...m: string[]) => string)) => {
    t = t.replace(re, to as any);
  };
  const periods = Object.keys(PERIOD).join('|');
  // "kal shaam 6 baje", "subah 7:30", "6 baje shaam", "6 baje"
  sub(
    new RegExp(`\\s(${periods})\\s+(\\d{1,2})(?::(\\d{2}))?(?:\\s*baje)?\\b`, 'gi'),
    (_m, per, h, mm) => clockWithPeriod(parseInt(h, 10), mm, per),
  );
  sub(
    new RegExp(`\\s(\\d{1,2})(?::(\\d{2}))?\\s*baje(?:\\s+(${periods}))?\\b`, 'gi'),
    (_m, h, mm, per) => clockWithPeriod(parseInt(h, 10), mm, per),
  );
  sub(
    new RegExp(`\\s(\\d{1,2})(?::(\\d{2}))?\\s+(?:in the\\s+)?(${periods})\\b`, 'gi'),
    (_m, h, mm, per) => clockWithPeriod(parseInt(h, 10), mm, per),
  );
  // "3 din baad", "2 ghante mein", "10 minute baad"
  sub(/\s(\d+)\s*(din|ghante|ghanta|minute|minat|min|hafte|hafta)\s+(?:baad|bad|mein|me)\b/gi, (_m, n, u) => {
    const unit = /^din/i.test(u) ? 'days' : /^ghant/i.test(u) ? 'hours' : /^haft/i.test(u) ? 'weeks' : 'minutes';
    return ` in ${n} ${unit} `;
  });
  // Repeats
  sub(/\s(?:har\s+din|rozana|roz)\b/gi, ' daily ');
  sub(/\s(?:har\s+(?:hafte|hafta))\b/gi, ' every week ');
  sub(/\s(?:har\s+(?:mahine|mahina|month))\b/gi, ' every month ');
  sub(/\s(?:har\s+(?:saal|sal|year))\b/gi, ' every year ');
  HINDI_WEEKDAYS.forEach((names, i) => {
    sub(new RegExp(`\\s(?:${names.join('|')})(?:\\s+ko)?\\b`, 'gi'), ` ${WEEKDAYS[i]} `);
  });
  // "har monday" / "every monday" = weekly, starting next monday.
  sub(new RegExp(`\\s(?:har|every)\\s+(${WEEKDAYS.join('|')})\\b`, 'gi'), (_m, d) => ` weekly ${d} `);
  // Month end
  sub(
    /\s(?:(?:is\s+)?(?:month|mahine)\s+ke\s+(?:last|aakhri|akhri)\s+din|end\s+of\s+(?:the\s+)?month|month\s+end)\b/gi,
    ' monthend ',
  );
  // Days
  sub(/\s(?:agle|next)\s+(?:hafte|hafta)\b/gi, ' next week ');
  sub(/\saaj\s+raat\b/gi, ' tonight ');
  sub(/\s(?:aaj|aj)\b/gi, ' today ');
  sub(/\s(?:parso|parson|parsoon)\b/gi, ' dayafter ');
  sub(/\s(?:kal|kl)\b/gi, ' tomorrow ');
  return t;
}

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
  let text = normalizeHinglish(` ${input.trim()} `);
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
    const word = /\s(today|tonight|tomorrow|tmrw|dayafter|monthend|next week)\b/i.exec(text);
    const wd = new RegExp(`\\s(?:on\\s+|next\\s+)?(${WEEKDAYS.join('|')})\\b`, 'i').exec(text);
    if (word) {
      const w = word[1].toLowerCase();
      if (w === 'tomorrow' || w === 'tmrw') {
        base.setDate(base.getDate() + 1);
      } else if (w === 'dayafter') {
        base.setDate(base.getDate() + 2);
      } else if (w === 'monthend') {
        base.setMonth(base.getMonth() + 1, 0);
        if (!time && base.getTime() < now.getTime()) {
          base.setMonth(base.getMonth() + 2, 0);
        }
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

  // Leftover Hinglish glue around removed phrases ("... ko", "... pe").
  const title = text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:ko|pe|par|ke)\s+/i, '')
    .replace(/\s+(?:ko|pe|par|ke)$/i, '');
  return {title: title || input.trim(), dueDate, priority, recurrence, categoryName};
}
