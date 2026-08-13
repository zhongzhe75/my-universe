import { describe, expect, it, vi } from 'vitest'
import { privateContent } from '../../content/private.example'
import { createInitialSnapshot } from '../state/initialState'
import { DailyCelestialEngine } from './DailyCelestialEngine'
import { SpecialDateResolver } from './SpecialDateResolver'
import type { OwnerProfile } from '../models/universe'

function input(localDate = '2026-08-11') {
  const snapshot = createInitialSnapshot(new Date(2026, 7, 11, 9, 0))
  snapshot.profile.traits = {
    structure: 0.82, exploration: 0.68, detail: 0.74,
    expression: 0.42, connection: 0.61, intuition: 0.57,
  }
  const owner: OwnerProfile = {
    universeId: '550e8400-e29b-41d4-a716-446655440000', displayName: 'Aster',
    birthDate: { month: 8, day: 25 }, gender: 'female', zodiacId: 'virgo',
    profileRevision: 1, createdAt: '2026-08-11T01:00:00.000Z', updatedAt: '2026-08-11T01:00:00.000Z', setupCompleted: true,
  }
  return {
    localDate,
    owner,
    profile: snapshot.profile,
    universe: snapshot.universe,
    history: snapshot.dailyObservations,
    generatedAt: `${localDate}T09:00:00.000Z`,
  }
}

describe('DailyCelestialEngine', () => {
  const engine = new DailyCelestialEngine(privateContent)

  it('uses the same date and universe id to build the same seed', () => {
    const universeId = '550e8400-e29b-41d4-a716-446655440000'
    expect(engine.seedFor('2026-08-25', universeId)).toBe(engine.seedFor('2026-08-25', universeId))
    expect(engine.seedFor('2026-08-25', universeId)).not.toBe(engine.seedFor('2026-08-26', universeId))
  })

  it('generates a stable observation for identical input', () => {
    expect(engine.generateObservation(input())).toEqual(engine.generateObservation(input()))
  })

  it('does not depend on Math.random', () => {
    const random = vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('unexpected random') })
    expect(() => engine.generateObservation(input())).not.toThrow()
    random.mockRestore()
  })

  it('uses traits in the visual and template weighting input', () => {
    const high = input()
    const low = input()
    high.profile.traits.exploration = 1
    low.profile.traits.exploration = 0
    const highSky = engine.generateObservation(high).skyState
    const lowSky = engine.generateObservation(low).skyState
    expect(highSky.dustActivityModifier).toBeGreaterThan(lowSky.dustActivityModifier)
  })

  it('avoids the seven most recent primary signal templates', () => {
    const history = []
    for (let day = 1; day <= 8; day += 1) {
      const localDate = `2026-09-${`${day}`.padStart(2, '0')}`
      const observation = engine.generateObservation({ ...input(localDate), history: [...history] })
      if (day === 8) {
        expect(history.slice(-7).map((item) => item.primarySignalId)).not.toContain(observation.primarySignalId)
      }
      history.push(observation)
    }
  })

  it('recognizes 08-25 and lifts its special sky state', () => {
    const observation = engine.generateObservation(input('2026-08-25'))
    expect(observation.specialDateKind).toBe('birthday')
    expect(observation.skyState.dustActivityModifier).toBeGreaterThanOrEqual(0.84)
  })

  it('creates one deterministic event from a frozen observation', () => {
    const observation = engine.generateObservation(input())
    const eventInput = { observation, owner: input().owner, profile: input().profile, generatedAt: input().generatedAt }
    expect(engine.generateEvent(eventInput)).toEqual(engine.generateEvent(eventInput))
  })
})

describe('SpecialDateResolver', () => {
  it('only identifies local August 25 as the reserved birthday kind', () => {
    const resolver = new SpecialDateResolver()
    expect(resolver.resolve('2026-08-25', { month: 8, day: 25 })).toBe('birthday')
    expect(resolver.resolve('2026-08-24', { month: 8, day: 25 })).toBeUndefined()
    expect(resolver.resolve('2026-03-12', { month: 3, day: 12 })).toBe('birthday')
    expect(resolver.resolve('2026-08-25', { month: 3, day: 12 })).toBeUndefined()
  })
})
