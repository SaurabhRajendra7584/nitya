export const MAX_SPLIT_PEOPLE = 8

/** "Rahul, Amit" → ["Rahul", "Amit"]; blanks and repeats (any case) dropped. */
export function parseSplitPeople(text: string): string[] {
  const seen = new Set<string>()
  const people: string[] = []
  for (const part of text.split(',')) {
    const name = part.trim()
    const key = name.toLowerCase()
    if (!name || seen.has(key)) continue
    seen.add(key)
    people.push(name)
  }
  return people.slice(0, MAX_SPLIT_PEOPLE)
}

export interface EqualSplit {
  /** What each other person owes. */
  shareMinor: number
  /** What's left for the payer, including any odd paise from rounding. */
  mineMinor: number
}

/** Splits a bill between the payer and `otherCount` people, giving the leftover paise to the payer. */
export function splitEqually(totalMinor: number, otherCount: number): EqualSplit {
  const shareMinor = Math.floor(totalMinor / (otherCount + 1))
  return { shareMinor, mineMinor: totalMinor - shareMinor * otherCount }
}
