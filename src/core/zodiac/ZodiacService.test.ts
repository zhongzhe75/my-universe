import { describe, expect, it } from 'vitest'
import { zodiacRegistry, zodiacService } from './ZodiacService'

describe('ZodiacService', () => {
  const boundaries = [
    [1, 19, 'capricorn'], [1, 20, 'aquarius'], [2, 18, 'aquarius'], [2, 19, 'pisces'],
    [3, 20, 'pisces'], [3, 21, 'aries'], [4, 19, 'aries'], [4, 20, 'taurus'],
    [5, 20, 'taurus'], [5, 21, 'gemini'], [6, 20, 'gemini'], [6, 21, 'cancer'],
    [7, 22, 'cancer'], [7, 23, 'leo'], [8, 22, 'leo'], [8, 23, 'virgo'],
    [9, 22, 'virgo'], [9, 23, 'libra'], [10, 22, 'libra'], [10, 23, 'scorpio'],
    [11, 21, 'scorpio'], [11, 22, 'sagittarius'], [12, 21, 'sagittarius'], [12, 22, 'capricorn'],
  ] as const

  it.each(boundaries)('resolves %s-%s as %s', (month, day, expected) => {
    expect(zodiacService.resolve(month, day).id).toBe(expected)
  })

  it('keeps the birthday-gift identity exact for 08-25', () => {
    expect(zodiacService.resolve(8, 25)).toMatchObject({ id: 'virgo', nameEn: 'Virgo', symbol: '♍' })
    expect(zodiacService.planetDesignation({ month: 8, day: 25 })).toBe('Planet 08.25')
  })

  it('defines all twelve signs without inventing astronomy highlights', () => {
    expect(zodiacRegistry).toHaveLength(12)
    expect(zodiacRegistry.find((item) => item.id === 'virgo')?.astronomyHighlights?.[0].id).toBe('spica')
    expect(zodiacRegistry.filter((item) => item.astronomyHighlights)).toHaveLength(1)
  })
})
