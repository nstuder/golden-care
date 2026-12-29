import type { Weekday } from '@/lib/hours'

/** All dates are plain calendar days (YYYY-MM-DD) in the salon's time zone. */
export const TIME_ZONE = 'Europe/Berlin'

const DAY = /^\d{4}-\d{2}-\d{2}$/

export function isIsoDay(value: unknown): value is string {
  if (typeof value !== 'string' || !DAY.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

/** Calendar day of an instant in Berlin, e.g. for "today" or a date field from the CMS */
export function berlinDay(instant: Date | string = new Date()): string {
  const date = typeof instant === 'string' ? new Date(instant) : instant
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

const utc = (day: string) => new Date(`${day}T00:00:00Z`)

export function addDays(day: string, days: number): string {
  const date = utc(day)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

const weekdayCodes: Weekday[] = ['su', 'mo', 'tu', 'we', 'th', 'fr', 'sa']

export function weekdayOf(day: string): Weekday {
  return weekdayCodes[utc(day).getUTCDay()]
}

/** "Samstag, 9. Januar 2027" (or "Sa., 09.01.2027" with `short`) */
export function formatDay(day: string, { short = false } = {}): string {
  return new Intl.DateTimeFormat(
    'de-DE',
    short
      ? { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }
      : { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' },
  ).format(utc(day))
}

/** "Samstag, 9. Januar 2027 um 09:00 Uhr" */
export function formatSlot(day: string, time: string): string {
  return `${formatDay(day)} um ${time} Uhr`
}
