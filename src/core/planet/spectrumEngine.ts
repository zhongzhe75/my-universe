import { spectrumFamilies } from '../../content/planetPersonalization'
import { SeededRandom } from '../daily/seededRandom'
import type { UniverseSpectrum, ZodiacId } from '../models/universe'

export const SPECTRUM_ALGORITHM_VERSION = 'palette-v1' as const

const round = (value: number): number => Math.round(value * 1_000) / 1_000
const wrapHue = (value: number): number => Math.round((value % 360 + 360) % 360)

export const NEUTRAL_UNIVERSE_SPECTRUM: UniverseSpectrum = {
  id: 'spectrum:neutral:palette-v1',
  primaryHue: 207,
  secondaryHue: 239,
  saturationRange: [24, 34],
  luminosityRange: [18, 55],
  atmosphereTemperature: -0.08,
  auroraBias: 0.42,
  surfaceGlowBias: 0.4,
  dustTintBias: 0.38,
  label: '当前光',
}

export interface SpectrumSeedInput {
  universeId: string
  zodiacId: ZodiacId
  signature: string
}

export function isValidUniverseSpectrum(spectrum: UniverseSpectrum): boolean {
  return Number.isFinite(spectrum.primaryHue)
    && spectrum.primaryHue >= 0 && spectrum.primaryHue < 360
    && Number.isFinite(spectrum.secondaryHue)
    && spectrum.secondaryHue >= 0 && spectrum.secondaryHue < 360
    && spectrum.saturationRange[0] >= 18
    && spectrum.saturationRange[1] <= 52
    && spectrum.saturationRange[0] <= spectrum.saturationRange[1]
    && spectrum.luminosityRange[0] >= 10
    && spectrum.luminosityRange[1] <= 68
    && spectrum.luminosityRange[0] <= spectrum.luminosityRange[1]
    && spectrum.atmosphereTemperature >= -1 && spectrum.atmosphereTemperature <= 1
    && [spectrum.auroraBias, spectrum.surfaceGlowBias, spectrum.dustTintBias].every((value) => value >= 0 && value <= 1)
    && spectrum.label.length > 0
}

/** Generates three stable, equally weighted aesthetic options without Math.random(). */
export function generateUniverseSpectra(input: SpectrumSeedInput): UniverseSpectrum[] {
  const seed = `${input.universeId}|${input.zodiacId}|${input.signature}|${SPECTRUM_ALGORITHM_VERSION}`
  const familyOrder = spectrumFamilies
    .map((family, index) => ({ family, order: new SeededRandom(`${seed}|family:${index}`).next() }))
    .sort((left, right) => left.order - right.order)
    .slice(0, 3)

  return familyOrder.map(({ family }, candidateIndex) => {
    const random = new SeededRandom(`${seed}|candidate:${candidateIndex}|${family.id}`)
    const primaryHue = wrapHue(random.between(family.primaryHue[0], family.primaryHue[1]))
    const secondaryHue = wrapHue(primaryHue + random.between(family.secondaryOffset[0], family.secondaryOffset[1]))
    const saturationMinimum = Math.round(random.between(24, 31))
    const luminosityMinimum = Math.round(random.between(15, 21))
    const spectrum: UniverseSpectrum = {
      id: `spectrum:${family.id}:${candidateIndex + 1}:${SPECTRUM_ALGORITHM_VERSION}`,
      primaryHue,
      secondaryHue,
      saturationRange: [saturationMinimum, Math.round(random.between(36, 45))],
      luminosityRange: [luminosityMinimum, Math.round(random.between(49, 61))],
      atmosphereTemperature: round(random.between(family.temperature[0], family.temperature[1])),
      auroraBias: round(random.between(0.34, 0.68)),
      surfaceGlowBias: round(random.between(0.32, 0.64)),
      dustTintBias: round(random.between(0.3, 0.62)),
      label: family.label,
    }
    if (!isValidUniverseSpectrum(spectrum)) throw new Error(`Invalid spectrum candidate: ${spectrum.id}`)
    return spectrum
  })
}
