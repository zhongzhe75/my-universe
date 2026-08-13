import { describe, expect, it } from 'vitest'
import { planetObservationEngine, observationCell, screenPointToPlanetCoordinate } from './PlanetObservationEngine'

const base = {
  universeId: 'universe-observation', localDate: '2026-08-13', rotation: { longitude: 0, pitch: 0 },
  lightingState: .52, dailySky: { starDensityModifier: 1, dustActivityModifier: 1.06, auroraModifier: 1, cloudDriftModifier: .96, distantLightModifier: 1, meteorActivityModifier: 1, atmospherePulseModifier: 1 },
  echoes: [], traces: [], locations: [], motifs: [], allocations: [],
}

describe('PlanetObservationEngine', () => {
  it('maps screen points to the visible surface and rejects outside/back-facing points', () => {
    expect(screenPointToPlanetCoordinate({ x: .5, y: .5 }, base.rotation)).toEqual({ latitude: 0, longitude: 0 })
    expect(screenPointToPlanetCoordinate({ x: .05, y: .05 }, base.rotation)).toBeNull()
  })

  it('keeps the same date and cell stable without Math.random', () => {
    const coordinate = { latitude: 4, longitude: 4 }
    const first = planetObservationEngine.resolve({ ...base, coordinate })
    const second = planetObservationEngine.resolve({ ...base, coordinate: { latitude: 11, longitude: 12 } })
    expect(observationCell(coordinate)).toEqual(observationCell({ latitude: 11, longitude: 12 }))
    expect(second.text).toBe(first.text)
  })

  it('allows different cells to form different context observations', () => {
    const results = [{ latitude: -40, longitude: -70 }, { latitude: 5, longitude: 5 }, { latitude: 45, longitude: 70 }]
      .map((coordinate) => planetObservationEngine.resolve({ ...base, coordinate }).text)
    expect(new Set(results).size).toBeGreaterThan(1)
  })

  it('resolves Echo before Anchor and Anchor before unknown surface', () => {
    const coordinate = { latitude: 0, longitude: 0 }
    const result = planetObservationEngine.resolve({ ...base, coordinate, echoes: [{ id: 'echo', momentId: 'moment', coordinate, state: 'latent', glyphSeed: 'seed', privacy: 'private', version: 1 }], locations: [{ id: 'anchor', label: '未命名海域', latitude: 0, longitude: 0, kind: 'surface_anchor', status: 'unlocked', memoryFragmentIds: [], motifId: 'ocean', isPublic: false }] })
    expect(result.context).toBe('echo')
    const anchor = planetObservationEngine.resolve({ ...base, coordinate, locations: [{ id: 'anchor', label: '未命名海域', latitude: 0, longitude: 0, kind: 'surface_anchor', status: 'unlocked', memoryFragmentIds: [], motifId: 'ocean', isPublic: false }] })
    expect(anchor.context).toBe('surface_anchor')
  })

  it('refuses a back-facing coordinate', () => {
    expect(() => planetObservationEngine.resolve({ ...base, coordinate: { latitude: 0, longitude: 180 } })).toThrow('Back-facing')
  })
})
