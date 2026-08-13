import { describe, expect, it } from 'vitest'
import type { OwnerProfile } from '../../core/models/universe'
import { createOwnerSetupDraft, formatBirthField, normalizeBirthField } from './ownerSetupDraft'

describe('owner setup draft', () => {
  it('starts a new installation at 01 / 01 without assuming Virgo', () => {
    expect(createOwnerSetupDraft(null)).toMatchObject({ month: '01', day: '01', includeYear: false })
  })

  it('uses the existing owner birthday only while editing an existing profile', () => {
    const owner = { birthDate: { year: 1998, month: 7, day: 2 } } as OwnerProfile
    expect(createOwnerSetupDraft(owner)).toEqual({ month: '07', day: '02', includeYear: true, year: 1998 })
  })

  it('normalizes draft input while preserving two-digit display formatting', () => {
    expect(normalizeBirthField('09', 12)).toBe('9')
    expect(normalizeBirthField('99', 12)).toBe('12')
    expect(formatBirthField('9')).toBe('09')
  })
})
