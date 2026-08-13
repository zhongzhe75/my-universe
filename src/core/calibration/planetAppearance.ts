import type { CalibrationAxisResult, PlanetAppearanceState } from '../models/universe'
import { getAxisValue } from './calibrationEngine'

const round = (value: number): number => Math.round(value * 10_000) / 10_000

export const DEFAULT_PLANET_APPEARANCE: PlanetAppearanceState = {
  orbitStability: 0.5,
  outerActivity: 0.5,
  surfaceDetail: 0.5,
  auraExpression: 0.5,
  companionPresence: 0.5,
  flowPredictability: 0.5,
  calibratedAxisCount: 0,
}

export function mapAxesToPlanetAppearance(
  results: CalibrationAxisResult[],
  calibratedAxisCount: number,
): PlanetAppearanceState {
  return {
    orbitStability: round(getAxisValue(results, 'structure')),
    outerActivity: round(getAxisValue(results, 'exploration')),
    surfaceDetail: round(getAxisValue(results, 'detail')),
    auraExpression: round(getAxisValue(results, 'expression')),
    companionPresence: round(getAxisValue(results, 'connection')),
    flowPredictability: round(1 - getAxisValue(results, 'intuition')),
    calibratedAxisCount: Math.min(6, Math.max(0, calibratedAxisCount)),
  }
}
