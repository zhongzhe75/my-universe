import { describe, expect, it } from 'vitest'
import { createInitialSnapshot } from '../state/initialState'
import { createStardustVisualSummary } from './StardustVisualSummary'
import { freeStardust, MICRO_SATELLITE_LIMIT, MICRO_SATELLITE_MINIMUM, stardustShapingEngine } from './StardustShapingEngine'

describe('StardustShapingEngine', () => {
  it('allocates only free stardust and releases the complete amount', () => {
    const state = createInitialSnapshot(new Date('2026-08-13T00:00:00Z')).stardustShaping
    const allocation = stardustShapingEngine.allocate(state, 80, { targetType: 'surface_glow', coordinate: { latitude: 4, longitude: 8 }, amount: 50 }, 'universe', 'now')
    expect(freeStardust(80, state)).toBe(30)
    expect(() => stardustShapingEngine.allocate(state, 80, { targetType: 'dust_ring', amount: 31 }, 'universe', 'later')).toThrow('Not enough')
    expect(stardustShapingEngine.release(state, allocation.id)).toBe(50)
    expect(freeStardust(80, state)).toBe(80)
  })

  it('requires the minimum material and enforces the satellite limit with deterministic orbits', () => {
    const state = createInitialSnapshot(new Date()).stardustShaping
    expect(() => stardustShapingEngine.allocate(state, 500, { targetType: 'micro_satellite', amount: MICRO_SATELLITE_MINIMUM - 1 }, 'u', '0')).toThrow('at least')
    for (let index = 0; index < MICRO_SATELLITE_LIMIT; index += 1) stardustShapingEngine.allocate(state, 500, { targetType: 'micro_satellite', amount: MICRO_SATELLITE_MINIMUM }, 'u', `${index}`)
    expect(state.microSatellites).toHaveLength(MICRO_SATELLITE_LIMIT)
    expect(state.microSatellites[0]).toMatchObject({ orbitIndex: 0, allocationId: state.allocations[0].id })
    expect(() => stardustShapingEngine.allocate(state, 500, { targetType: 'micro_satellite', amount: MICRO_SATELLITE_MINIMUM }, 'u', '4')).toThrow('limit')
  })

  it('publishes abstract visuals without precise resource amounts', () => {
    const state = createInitialSnapshot(new Date()).stardustShaping
    stardustShapingEngine.allocate(state, 100, { targetType: 'surface_glow', coordinate: { latitude: 3, longitude: 8 }, amount: 42 }, 'u', 'now')
    const summary = createStardustVisualSummary(state)
    expect(summary.surfaceGlows[0].intensity).toBeCloseTo(42 / 90, 3)
    expect(summary.surfaceGlows[0]).not.toHaveProperty('amount')
    expect(summary).not.toHaveProperty('allocations')
  })
})
