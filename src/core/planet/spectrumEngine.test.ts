import { describe, expect, it, vi } from 'vitest'
import { generateUniverseSpectra, isValidUniverseSpectrum } from './spectrumEngine'

const input = { universeId: 'universe-alpha', zodiacId: 'virgo' as const, signature: 'a1b2c3d4' }

describe('Universe Spectrum palette-v1', () => {
  it('returns the same three legal spectra for the same universe', () => {
    const first = generateUniverseSpectra(input)
    expect(first).toEqual(generateUniverseSpectra(input))
    expect(first).toHaveLength(3)
    expect(new Set(first.map((item) => item.id)).size).toBe(3)
    expect(first.every(isValidUniverseSpectrum)).toBe(true)
  })

  it('usually changes the candidates for another universe', () => {
    expect(generateUniverseSpectra({ ...input, universeId: 'universe-beta' })).not.toEqual(generateUniverseSpectra(input))
  })

  it('never reads Math.random', () => {
    const random = vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('Math.random is forbidden') })
    expect(() => generateUniverseSpectra(input)).not.toThrow()
    random.mockRestore()
  })

  it('keeps all candidates restrained rather than producing a premium or neon option', () => {
    for (const spectrum of generateUniverseSpectra(input)) {
      expect(spectrum.saturationRange[1]).toBeLessThanOrEqual(52)
      expect(spectrum.luminosityRange[0]).toBeGreaterThanOrEqual(10)
      expect(spectrum.label).not.toMatch(/premium|theme|皮肤/i)
    }
  })
})
