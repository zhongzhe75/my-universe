import type { CalibrationTraits, ResonanceComparison, ZodiacId, ZodiacResonanceKind } from '../models/universe'
import { zodiacService } from './ZodiacService'

export function classifyResonance(delta: number): ZodiacResonanceKind {
  const distance = Math.abs(delta)
  if (distance <= .18) return 'resonant'
  if (distance <= .38) return 'neutral'
  return 'divergent'
}

export function calculateResonanceComparisons(traits: CalibrationTraits, zodiacId: ZodiacId, signatureId?: string): ResonanceComparison[] {
  return zodiacService.get(zodiacId).traditionalThemes.map((theme) => {
    const observedAffinity = traits[theme.trait]
    const delta = Math.round((observedAffinity - theme.affinity) * 1_000) / 1_000
    return { themeId: theme.id, traditionalAffinity: theme.affinity, observedAffinity, delta, kind: classifyResonance(delta), zodiacId, ...(signatureId ? { signatureId } : {}) }
  })
}
