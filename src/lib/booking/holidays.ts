import { addDays } from './dates'

export const germanStates = [
  { value: 'BW', label: 'Baden-Württemberg' },
  { value: 'BY', label: 'Bayern' },
  { value: 'BE', label: 'Berlin' },
  { value: 'BB', label: 'Brandenburg' },
  { value: 'HB', label: 'Bremen' },
  { value: 'HH', label: 'Hamburg' },
  { value: 'HE', label: 'Hessen' },
  { value: 'MV', label: 'Mecklenburg-Vorpommern' },
  { value: 'NI', label: 'Niedersachsen' },
  { value: 'NW', label: 'Nordrhein-Westfalen' },
  { value: 'RP', label: 'Rheinland-Pfalz' },
  { value: 'SL', label: 'Saarland' },
  { value: 'SN', label: 'Sachsen' },
  { value: 'ST', label: 'Sachsen-Anhalt' },
  { value: 'SH', label: 'Schleswig-Holstein' },
  { value: 'TH', label: 'Thüringen' },
] as const

export type GermanState = (typeof germanStates)[number]['value']

/** Easter Sunday (Gregorian calendar, anonymous algorithm) */
export function easterSunday(year: number): string {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** Wednesday before 23 November */
function repentanceDay(year: number): string {
  let day = `${year}-11-22`
  while (new Date(`${day}T00:00:00Z`).getUTCDay() !== 3) day = addDays(day, -1)
  return day
}

type Rule = { name: string; date: (year: number) => string; states?: GermanState[] }

const fixed = (monthDay: string) => (year: number) => `${year}-${monthDay}`
const easter = (offset: number) => (year: number) => addDays(easterSunday(year), offset)

const rules: Rule[] = [
  { name: 'Neujahr', date: fixed('01-01') },
  { name: 'Heilige Drei Könige', date: fixed('01-06'), states: ['BW', 'BY', 'ST'] },
  { name: 'Internationaler Frauentag', date: fixed('03-08'), states: ['BE', 'MV'] },
  { name: 'Karfreitag', date: easter(-2) },
  { name: 'Ostermontag', date: easter(1) },
  { name: 'Tag der Arbeit', date: fixed('05-01') },
  { name: 'Christi Himmelfahrt', date: easter(39) },
  { name: 'Pfingstmontag', date: easter(50) },
  {
    name: 'Fronleichnam',
    date: easter(60),
    states: ['BW', 'BY', 'HE', 'NW', 'RP', 'SL'],
  },
  { name: 'Mariä Himmelfahrt', date: fixed('08-15'), states: ['SL'] },
  { name: 'Weltkindertag', date: fixed('09-20'), states: ['TH'] },
  { name: 'Tag der Deutschen Einheit', date: fixed('10-03') },
  {
    name: 'Reformationstag',
    date: fixed('10-31'),
    states: ['BB', 'HB', 'HH', 'MV', 'NI', 'SN', 'ST', 'SH', 'TH'],
  },
  { name: 'Allerheiligen', date: fixed('11-01'), states: ['BW', 'BY', 'NW', 'RP', 'SL'] },
  { name: 'Buß- und Bettag', date: repentanceDay, states: ['SN'] },
  { name: '1. Weihnachtstag', date: fixed('12-25') },
  { name: '2. Weihnachtstag', date: fixed('12-26') },
]

/** Public holidays of a year in a German state: day → name */
export function holidays(year: number, state: GermanState = 'BW'): Map<string, string> {
  const result = new Map<string, string>()
  for (const rule of rules) {
    if (!rule.states || rule.states.includes(state)) result.set(rule.date(year), rule.name)
  }
  return result
}

export function holidayName(day: string, state: GermanState = 'BW'): string | null {
  return holidays(Number(day.slice(0, 4)), state).get(day) ?? null
}
