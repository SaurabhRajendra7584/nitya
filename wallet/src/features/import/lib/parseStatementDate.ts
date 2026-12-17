import { format, isValid, parse } from 'date-fns'

// Tried in order — day-first formats come before month-first ones because
// Indian bank exports overwhelmingly use dd/mm/yyyy, and a wrong day-first
// guess on an unambiguous date (day > 12) simply fails isValid and falls
// through to the next candidate.
const CANDIDATE_FORMATS = [
  'yyyy-MM-dd',
  'dd/MM/yyyy',
  'dd-MM-yyyy',
  'dd.MM.yyyy',
  'dd/MM/yy',
  'dd-MM-yy',
  'd MMM yyyy',
  'dd-MMM-yyyy',
  'dd-MMM-yy',
  'd-MMM-yyyy',
  'MMM d, yyyy',
  'MM/dd/yyyy',
]

/** Parses a bank statement's date cell into this app's yyyy-MM-dd key, or null if nothing matched. */
export function parseStatementDate(raw: string): string | null {
  // Some exports append a time ("01/02/2026 10:15:00") — only the day matters.
  const trimmed = raw.trim().replace(/[ T]\d{1,2}:\d{2}(:\d{2})?(\s*[AP]M)?$/i, '')
  if (!trimmed) return null

  for (const pattern of CANDIDATE_FORMATS) {
    const parsed = parse(trimmed, pattern, new Date())
    if (isValid(parsed) && parsed.getFullYear() >= 1990 && parsed.getFullYear() <= 2100) {
      return format(parsed, 'yyyy-MM-dd')
    }
  }

  return null
}
