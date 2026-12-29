import { isValidTime, weekdays as allWeekdays, type Weekday } from '@/lib/hours'

import { addDays, berlinDay, isIsoDay, weekdayOf } from './dates'
import { germanStates, holidayName, type GermanState } from './holidays'

export type BookingConfig = {
  enabled: boolean
  weekdays: Weekday[]
  /** Start times, e.g. ["09:00", "14:00"] */
  times: string[]
  /** Bookable up to this many days ahead */
  horizonDays: number
  /** Earliest bookable day relative to today (1 = tomorrow) */
  leadDays: number
  state: GermanState
  /** Closed periods (holidays, vacation), inclusive */
  blocked: { from: string; to: string }[]
}

export const defaultBookingConfig: BookingConfig = {
  enabled: true,
  weekdays: ['tu', 'we', 'th', 'sa'],
  times: ['09:00', '14:00'],
  horizonDays: 8 * 7,
  leadDays: 1,
  state: 'BW',
  blocked: [],
}

type BookingGlobalLike = {
  enabled?: boolean | null
  weekdays?: string[] | null
  times?: (string | { time?: string | null })[] | null
  horizonWeeks?: number | null
  leadDays?: number | null
  state?: string | null
  blocked?: { from?: string | null; to?: string | null }[] | null
}

const weekdayValues = allWeekdays.map((d) => d.value) as string[]
const stateValues = germanStates.map((s) => s.value) as string[]

/** Normalises the "booking" global; dates from the CMS are converted to Berlin calendar days */
export function toBookingConfig(input?: BookingGlobalLike | null): BookingConfig {
  if (!input) return defaultBookingConfig
  const d = defaultBookingConfig
  const int = (v: unknown, fallback: number, min: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.round(v)) : fallback

  const weekdays = Array.isArray(input.weekdays)
    ? (input.weekdays.filter((w) => weekdayValues.includes(w)) as Weekday[])
    : d.weekdays
  const times = Array.isArray(input.times)
    ? [
        ...new Set(
          input.times.map((t) => (typeof t === 'string' ? t : t?.time)?.trim()).filter(isValidTime),
        ),
      ].sort()
    : d.times
  const toDay = (v?: string | null) => (!v ? null : isIsoDay(v) ? v : berlinDay(v))
  const blocked = (input.blocked ?? []).flatMap((range) => {
    const from = toDay(range?.from)
    const to = toDay(range?.to) ?? from
    if (!from || !to) return []
    return [from <= to ? { from, to } : { from: to, to: from }]
  })

  return {
    enabled: input.enabled ?? d.enabled,
    weekdays,
    times,
    horizonDays: int(input.horizonWeeks, d.horizonDays / 7, 1) * 7,
    leadDays: int(input.leadDays, d.leadDays, 0),
    state: (stateValues.includes(input.state ?? '') ? input.state : d.state) as GermanState,
    blocked,
  }
}

export const slotKey = (day: string, time: string) => `${day} ${time}`

/** Why a day cannot be booked, or null if it can */
export function closedReason(config: BookingConfig, day: string): string | null {
  if (!config.weekdays.includes(weekdayOf(day))) return 'Kein Buchungstag'
  const holiday = holidayName(day, config.state)
  if (holiday) return holiday
  if (config.blocked.some((range) => range.from <= day && day <= range.to)) return 'Geschlossen'
  return null
}

/** First and last bookable day */
export function bookingWindow(config: BookingConfig, today: string = berlinDay()) {
  return { first: addDays(today, config.leadDays), last: addDays(today, config.horizonDays) }
}

export type AvailabilityDay = { date: string; slots: { time: string; available: boolean }[] }

/** Open days within the booking window, with every slot marked free or taken */
export function availability(
  config: BookingConfig,
  taken: Set<string>,
  today: string = berlinDay(),
): AvailabilityDay[] {
  if (!config.enabled || !config.times.length) return []
  const { first, last } = bookingWindow(config, today)
  const days: AvailabilityDay[] = []
  for (let day = first; day <= last; day = addDays(day, 1)) {
    if (closedReason(config, day)) continue
    days.push({
      date: day,
      slots: config.times.map((time) => ({ time, available: !taken.has(slotKey(day, time)) })),
    })
  }
  return days
}

/** Whether a customer may request this slot (ignoring whether it is already taken) */
export function isBookableSlot(
  config: BookingConfig,
  day: string,
  time: string,
  today: string = berlinDay(),
): boolean {
  if (!config.enabled || !isIsoDay(day) || !config.times.includes(time)) return false
  const { first, last } = bookingWindow(config, today)
  return day >= first && day <= last && !closedReason(config, day)
}
