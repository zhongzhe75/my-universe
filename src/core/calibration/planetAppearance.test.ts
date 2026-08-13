import { describe, expect, it } from 'vitest'
import type { CalibrationAxisResult } from '../models/universe'
import { DEFAULT_PLANET_APPEARANCE, mapAxesToPlanetAppearance } from './planetAppearance'

const completeResults: CalibrationAxisResult[] = [
  { axisId: 'structure', value: 0.8 },
  { axisId: 'exploration', value: 0.7 },
  { axisId: 'detail', value: 0.6 },
  { axisId: 'expression', value: 0.4 },
  { axisId: 'connection', value: 0.3 },
  { axisId: 'intuition', value: 0.2 },
]

describe('mapAxesToPlanetAppearance', () => {
  it('maps all six axes to stable planet parameters', () => {
    expect(mapAxesToPlanetAppearance(completeResults, 6)).toEqual({
      orbitStability: 0.8,
      outerActivity: 0.7,
      surfaceDetail: 0.6,
      auraExpression: 0.4,
      companionPresence: 0.3,
      flowPredictability: 0.8,
      calibratedAxisCount: 6,
    })
  })

  it('maps the same input to the same appearance without randomness', () => {
    expect(mapAxesToPlanetAppearance(completeResults, 6)).toEqual(mapAxesToPlanetAppearance(completeResults, 6))
  })

  it('keeps unanswered axes visually neutral', () => {
    expect(mapAxesToPlanetAppearance([], 0)).toEqual(DEFAULT_PLANET_APPEARANCE)
  })

  it('inverts intuition into predictable flow without changing other axes', () => {
    expect(mapAxesToPlanetAppearance([{ axisId: 'intuition', value: 1 }], 0).flowPredictability).toBe(0)
    expect(mapAxesToPlanetAppearance([{ axisId: 'intuition', value: 0 }], 0).flowPredictability).toBe(1)
  })

  it('clamps calibrated axis count to the six available axes', () => {
    expect(mapAxesToPlanetAppearance([], 20).calibratedAxisCount).toBe(6)
    expect(mapAxesToPlanetAppearance([], -2).calibratedAxisCount).toBe(0)
  })
})
