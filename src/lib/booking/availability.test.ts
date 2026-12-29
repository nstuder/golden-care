import {
  availability,
  closedReason,
  defaultBookingConfig,
  isBookableSlot,
  slotKey,
  toBookingConfig,
} from './availability'
import { berlinDay } from './dates'

// Monday, 4 January 2027
const today = '2027-01-04'
const config = defaultBookingConfig

describe('toBookingConfig', () => {
  it('uses the defaults for an empty global', () => {
    expect(toBookingConfig({})).toEqual(defaultBookingConfig)
    expect(toBookingConfig(null)).toEqual(defaultBookingConfig)
  })

  it('normalises the CMS values', () => {
    const result = toBookingConfig({
      weekdays: ['mo', 'xx'],
      times: ['14:00', '9:00', '09:00', '09:00'],
      horizonWeeks: 2,
      leadDays: 0,
      state: 'BY',
      // Date fields arrive as instants; Berlin midnight is 23:00 UTC the day before
      blocked: [
        { from: '2027-02-09T23:00:00.000Z', to: null },
        { from: '2027-03-10', to: '2027-03-01' },
      ],
    })
    expect(result).toMatchObject({
      weekdays: ['mo'],
      times: ['09:00', '14:00'],
      horizonDays: 14,
      leadDays: 0,
      state: 'BY',
      blocked: [
        { from: '2027-02-10', to: '2027-02-10' },
        { from: '2027-03-01', to: '2027-03-10' },
      ],
    })
  })
})

describe('availability', () => {
  it('lists Tue, Wed, Thu and Sat from tomorrow, without holidays', () => {
    const days = availability(config, new Set(), today)
    expect(days.slice(0, 4).map((d) => d.date)).toEqual([
      '2027-01-05', // Tue
      // Wed 6 Jan is Heilige Drei Könige
      '2027-01-07', // Thu
      '2027-01-09', // Sat
      '2027-01-12', // Tue
    ])
    expect(days[0].slots).toEqual([
      { time: '09:00', available: true },
      { time: '14:00', available: true },
    ])
    expect(days.at(-1)!.date <= '2027-03-01').toBe(true)
  })

  it('marks taken slots', () => {
    const days = availability(config, new Set([slotKey('2027-01-05', '14:00')]), today)
    expect(days[0].slots[1]).toEqual({ time: '14:00', available: false })
  })

  it('skips blocked periods and returns nothing when disabled', () => {
    const blocked = { ...config, blocked: [{ from: '2027-01-05', to: '2027-01-09' }] }
    expect(availability(blocked, new Set(), today)[0].date).toBe('2027-01-12')
    expect(availability({ ...config, enabled: false }, new Set(), today)).toEqual([])
  })
})

describe('isBookableSlot', () => {
  it('checks day, time and booking window', () => {
    expect(isBookableSlot(config, '2027-01-05', '09:00', today)).toBe(true)
    expect(isBookableSlot(config, '2027-01-05', '10:00', today)).toBe(false)
    expect(isBookableSlot(config, '2027-01-04', '09:00', today)).toBe(false) // today
    expect(isBookableSlot(config, '2027-01-08', '09:00', today)).toBe(false) // Friday
    expect(isBookableSlot(config, '2027-01-06', '09:00', today)).toBe(false) // holiday
    expect(isBookableSlot(config, '2027-06-01', '09:00', today)).toBe(false) // too far
    expect(isBookableSlot(config, '2027-02-30', '09:00', today)).toBe(false)
  })

  it('explains why a day is closed', () => {
    expect(closedReason(config, '2027-01-06')).toBe('Heilige Drei Könige')
    expect(closedReason(config, '2027-01-10')).toBe('Kein Buchungstag')
  })
})

describe('berlinDay', () => {
  it('uses the Berlin calendar day', () => {
    expect(berlinDay(new Date('2027-01-04T23:30:00Z'))).toBe('2027-01-05')
    expect(berlinDay(new Date('2027-07-04T21:59:00Z'))).toBe('2027-07-04')
  })
})
