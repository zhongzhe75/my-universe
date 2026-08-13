import { describe, expect, it } from 'vitest'
import { DateService } from './DateService'

describe('DateService', () => {
  it('uses the injected clock', () => {
    const service = new DateService(() => new Date(2026, 7, 11, 9, 25))
    expect(service.toLocalDateString()).toBe('2026-08-11')
  })

  it('recognizes the configured owner birthday', () => {
    const service = new DateService()
    expect(service.isOwnerBirthday({ month: 3, day: 12 }, new Date(2026, 2, 12, 23, 59))).toBe(true)
    expect(service.isOwnerBirthday({ month: 3, day: 12 }, new Date(2026, 7, 25, 23, 59))).toBe(false)
  })

  it('calculates days until this year birthday', () => {
    const service = new DateService()
    expect(service.daysUntilOwnerBirthday({ month: 8, day: 25 }, new Date(2026, 7, 24, 12))).toBe(1)
    expect(service.daysUntilOwnerBirthday({ month: 8, day: 25 }, new Date(2026, 7, 25, 12))).toBe(0)
  })

  it('rolls the birthday countdown into next year', () => {
    const service = new DateService()
    expect(service.daysUntilOwnerBirthday({ month: 8, day: 25 }, new Date(2026, 7, 26, 12))).toBe(364)
  })

  it('resolves the next reveal birthday after the current local day', () => {
    expect(new DateService(() => new Date(2026, 7, 24, 12)).getNextOwnerBirthday({ month: 8, day: 25 })).toBe('2026-08-25')
    expect(new DateService(() => new Date(2026, 7, 25, 12)).getNextOwnerBirthday({ month: 8, day: 25 })).toBe('2027-08-25')
    expect(new DateService(() => new Date(2026, 7, 26, 12)).getNextOwnerBirthday({ month: 8, day: 25 })).toBe('2027-08-25')
  })

  it('overrides and restores the current date for debugging', () => {
    const service = new DateService(() => new Date(2026, 0, 2, 12))
    service.setDebugOverride(new Date(2026, 7, 25, 12))
    expect(service.isOwnerBirthday({ month: 8, day: 25 })).toBe(true)
    expect(service.hasDebugOverride()).toBe(true)
    service.setDebugOverride(null)
    expect(service.toLocalDateString()).toBe('2026-01-02')
  })

  it('rejects an invalid debug override', () => {
    const service = new DateService()
    expect(() => service.setDebugOverride('not-a-date')).toThrow('Invalid debug date override')
  })

  it('shifts by local calendar days without using UTC date boundaries', () => {
    const service = new DateService(() => new Date(2026, 7, 25, 0, 20))
    expect(service.toLocalDateString()).toBe('2026-08-25')
    expect(service.toLocalDateString(service.shiftedLocalDate(1))).toBe('2026-08-26')
    expect(service.toLocalDateString(service.shiftedLocalDate(-1))).toBe('2026-08-24')
  })
})
