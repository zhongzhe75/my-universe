import { describe, expect, it } from 'vitest'
import { DEFAULT_PLANET_APPEARANCE } from '../calibration/planetAppearance'
import { createInitialSnapshot } from '../state/initialState'
import { composePlanetVisualState } from './planetVisualComposition'
import { DailyCelestialEngine } from './DailyCelestialEngine'
import { privateContent } from '../../content/private.example'
import type { OwnerProfile } from '../models/universe'

describe('composePlanetVisualState', () => {
  it('layers daily sky and current event without mutating long-term appearance', () => {
    const snapshot = createInitialSnapshot(new Date(2026, 7, 11, 9))
    const engine = new DailyCelestialEngine(privateContent)
    const owner: OwnerProfile = { universeId: '550e8400-e29b-41d4-a716-446655440000', displayName: 'Aster', birthDate: { month: 8, day: 25 }, gender: 'female', zodiacId: 'virgo', profileRevision: 1, createdAt: '2026-08-11T01:00:00.000Z', updatedAt: '2026-08-11T01:00:00.000Z', setupCompleted: true }
    const observation = engine.generateObservation({
      localDate: '2026-08-11', owner, profile: snapshot.profile, universe: snapshot.universe,
      history: [], generatedAt: '2026-08-11T01:00:00.000Z',
    })
    const event = engine.generateEvent({ observation, owner, profile: snapshot.profile, generatedAt: observation.generatedAt })
    const before = structuredClone(DEFAULT_PLANET_APPEARANCE)
    const result = composePlanetVisualState(DEFAULT_PLANET_APPEARANCE, observation, event)
    expect(result.dailyDustActivity).toBe(observation.skyState.dustActivityModifier)
    expect(result.eventState).toBe('distant')
    expect(DEFAULT_PLANET_APPEARANCE).toEqual(before)
  })

  it('is stable for identical layers', () => {
    expect(composePlanetVisualState(DEFAULT_PLANET_APPEARANCE)).toEqual(composePlanetVisualState(DEFAULT_PLANET_APPEARANCE))
  })

  it('composes zodiac and star-wish traces as quiet additive layers', () => {
    const plain = composePlanetVisualState(DEFAULT_PLANET_APPEARANCE)
    const resonant = composePlanetVisualState(DEFAULT_PLANET_APPEARANCE, undefined, undefined, {
      signatureEstablished: true,
      starWishInitialized: true,
    })
    expect(plain.zodiacFieldConnection).toBe(0)
    expect(plain.starWishPresence).toBe(0)
    expect(resonant.zodiacFieldConnection).toBeGreaterThan(0)
    expect(resonant.starWishPresence).toBeGreaterThan(0)
    expect(resonant.orbitStability).toBe(plain.orbitStability)
    expect(resonant.auraExpression).toBe(plain.auraExpression)
    expect(resonant.companionPresence).toBe(plain.companionPresence)
  })
})
