import { describe, expect, it } from 'vitest'
import { legacyIdentityDefaults } from './legacyIdentity'

describe('legacy identity defaults', () => {
  it('uses neutral 01.01 Capricorn when an old draft has no birthday', () => {
    expect(legacyIdentityDefaults({})).toEqual({ birthDate: { month: 1, day: 1 }, zodiacId: 'capricorn', designation: 'Planet 01.01' })
  })

  it('preserves a real birthday encoded by an old profile', () => {
    expect(legacyIdentityDefaults({ birthDate: '07-02', zodiac: 'Cancer' })).toEqual({ birthDate: { month: 7, day: 2 }, zodiacId: 'cancer', designation: 'Planet 07.02' })
  })
})
