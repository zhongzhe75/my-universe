import { describe, expect, it } from 'vitest'
import type { CalibrationTraits } from '../models/universe'
import { calculateResonanceComparisons, classifyResonance } from './resonanceEngine'

const traits: CalibrationTraits = { structure: 0.76, exploration: 0.68, detail: 0.82, expression: 0.64, connection: 0.4, intuition: 0.55 }

describe('dynamic zodiac resonance comparison', () => {
  it('classifies close observations as resonant and distant ones as divergent', () => {
    expect(classifyResonance(0.1)).toBe('resonant')
    expect(classifyResonance(-0.7)).toBe('divergent')
  })

  it('produces resonant comparisons for matching observed signals', () => {
    expect(calculateResonanceComparisons(traits, 'virgo').every((item) => item.kind === 'resonant')).toBe(true)
  })

  it('respects divergent observations without changing calibration traits', () => {
    const input = { ...traits, structure: 0, detail: 0 }
    const before = structuredClone(input)
    const comparisons = calculateResonanceComparisons(input, 'virgo')
    expect(comparisons.find((item) => item.themeId === 'virgo-element')?.kind).toBe('divergent')
    expect(comparisons.find((item) => item.themeId === 'virgo-ruler')?.kind).toBe('divergent')
    expect(input).toEqual(before)
  })
})
