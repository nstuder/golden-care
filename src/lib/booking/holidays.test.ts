import { easterSunday, holidayName, holidays } from './holidays'

describe('holidays', () => {
  it('computes Easter Sunday', () => {
    expect(easterSunday(2026)).toBe('2026-04-05')
    expect(easterSunday(2027)).toBe('2027-03-28')
    expect(easterSunday(2028)).toBe('2028-04-16')
  })

  it('includes the Baden-Württemberg holidays', () => {
    const bw = holidays(2027, 'BW')
    expect(bw.get('2027-01-06')).toBe('Heilige Drei Könige')
    expect(bw.get('2027-03-26')).toBe('Karfreitag')
    expect(bw.get('2027-05-06')).toBe('Christi Himmelfahrt')
    expect(bw.get('2027-05-27')).toBe('Fronleichnam')
    expect(bw.get('2027-11-01')).toBe('Allerheiligen')
    expect(bw.has('2027-10-31')).toBe(false)
    expect(bw.size).toBe(12)
  })

  it('knows state-specific days', () => {
    expect(holidayName('2026-11-18', 'SN')).toBe('Buß- und Bettag')
    expect(holidayName('2026-11-18', 'BW')).toBeNull()
    expect(holidayName('2026-10-31', 'NI')).toBe('Reformationstag')
  })
})
