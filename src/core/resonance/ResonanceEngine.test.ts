import { describe, expect, it, vi } from 'vitest'
import type { CollectedArtifact, SurfaceMotifId } from '../models/universe'
import { UniverseRepository } from '../repository/UniverseRepository'
import { temporalRepository } from '../temporal/temporalTestHelpers'
import { shouldScheduleOccasionalResonance } from './ResonanceEngine'
import { worldCapabilityResolver } from '../capabilities/WorldCapabilityResolver'

function repositoryWithTemporalLayer(motifs: SurfaceMotifId[] = []): ReturnType<typeof temporalRepository> {
  const setup = temporalRepository(motifs)
  const primary = setup.repository.primaryEcho()
  if (!primary) throw new Error('Expected a primary echo')
  setup.repository.revealEcho(primary.id)
  const signal = setup.repository.getSnapshot().hiddenSignals[0]
  if (!signal) throw new Error('Expected a hidden signal')
  setup.repository.advanceHiddenSignal(signal.id)
  setup.repository.advanceHiddenSignal(signal.id)
  setup.repository.advanceHiddenSignal(signal.id)
  setup.repository.decodeHiddenSignal(signal.id)
  expect(worldCapabilityResolver.resolve(setup.repository.getSnapshot()).temporalLayerEstablished).toBe(true)
  return setup
}

function installArtifact(repository: UniverseRepository): CollectedArtifact {
  const artifact: CollectedArtifact = {
    id: 'artifact:resonant-aurora',
    eventId: 'event:historical-artifact',
    title: '极光棱镜',
    description: '只对光路产生响应。',
    obtainedAt: '2026-08-01T04:00:00.000Z',
  }
  const snapshot = structuredClone(repository.getSnapshot())
  snapshot.collections.artifacts.push(artifact)
  repository.replaceSnapshotForRestore(snapshot)
  repository.acknowledgeRestoreConnection()
  return artifact
}

describe('Planet Resonance V10', () => {
  it('always generates the Primary Resonance from temporal facts without Math.random and keeps its seed stable', () => {
    const { repository } = repositoryWithTemporalLayer([])
    const random = vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('Math.random is forbidden') })
    const first = structuredClone(repository.ensurePrimaryPlanetResonance())
    random.mockRestore()
    expect(first).toMatchObject({ state: 'detected', version: 1, localDate: '2026-08-11' })
    expect(first?.seed).toContain('anchor:none')
    expect(first?.seed).toContain('resonance-v1')
    expect(first?.dailyObservationId).toBeTruthy()

    repository.resetPlanetResonanceForDevelopment()
    const second = repository.ensurePrimaryPlanetResonance()
    expect(second?.seed).toBe(first?.seed)
    expect(second?.resonanceKind).toBe(first?.resonanceKind)
    expect(second?.visualState).toEqual(first?.visualState)
  })

  it('supports zero or multiple anchors and deterministically prefers the primary anchor', () => {
    const without = repositoryWithTemporalLayer([]).repository.ensurePrimaryPlanetResonance()
    expect(without?.anchorId).toBeUndefined()

    const { repository } = repositoryWithTemporalLayer(['ocean', 'forest', 'city_lights'])
    const anchorIds = repository.getSnapshot().planetLocations
      .filter((location) => location.kind === 'surface_anchor')
      .map((location) => location.id)
      .sort()
    const withAnchors = repository.ensurePrimaryPlanetResonance()
    expect(withAnchors?.anchorId).toBe(anchorIds[0])
  })

  it('uses an Artifact as a visual enhancer without consuming or rewriting its history', () => {
    const { repository } = repositoryWithTemporalLayer(['ocean'])
    const artifact = installArtifact(repository)
    const dailyBefore = structuredClone(repository.getSnapshot().dailyObservations)
    const artifactsBefore = structuredClone(repository.getSnapshot().collections.artifacts)
    const event = repository.ensurePrimaryPlanetResonance()
    expect(event?.artifactId).toBe(artifact.id)
    expect(event!.visualState.artifactBoost).toBeGreaterThan(0)
    expect(repository.getSnapshot().collections.artifacts).toEqual(artifactsBefore)
    expect(repository.getSnapshot().dailyObservations).toEqual(dailyBefore)

    repository.beginPlanetResonance(event!.id)
    repository.stabilizePlanetResonance(event!.id)
    expect(repository.getSnapshot().collections.artifacts).toEqual(artifactsBefore)
    expect(repository.getSnapshot().dailyObservations).toEqual(dailyBefore)
  })

  it('stabilizes idempotently, creates one permanent Trace and establishes the resonance layer', () => {
    const { repository, storage, dates } = repositoryWithTemporalLayer(['forest'])
    const event = repository.ensurePrimaryPlanetResonance()!
    expect(repository.beginPlanetResonance(event.id)).toBe(true)
    const firstTrace = repository.stabilizePlanetResonance(event.id)
    const secondTrace = repository.stabilizePlanetResonance(event.id)
    expect(secondTrace).toEqual(firstTrace)
    expect(repository.getSnapshot().resonanceTraces).toHaveLength(1)
    expect(worldCapabilityResolver.resolve(repository.getSnapshot()).resonanceLayerEstablished).toBe(true)
    expect(repository.getSnapshot().milestones.achieved.filter((item) => item.id === 'RESONANCE_LAYER_ESTABLISHED')).toHaveLength(1)
    expect(repository.getSnapshot().universeMoments.some((moment) => moment.sourceType === 'first_planet_resonance' && moment.planetSnapshot?.completion === undefined)).toBe(true)

    const reloaded = new UniverseRepository(storage, dates).getSnapshot()
    expect(reloaded.resonanceTraces).toEqual(repository.getSnapshot().resonanceTraces)
    expect(reloaded.resonanceEvents).toEqual(repository.getSnapshot().resonanceEvents)
  })

  it('schedules later Daily Resonances deterministically and only on occasional dates', () => {
    const { repository } = repositoryWithTemporalLayer(['city_lights'])
    const primary = repository.ensurePrimaryPlanetResonance()!
    repository.beginPlanetResonance(primary.id)
    repository.stabilizePlanetResonance(primary.id)
    const universeId = repository.getSnapshot().owner!.universeId
    const candidates = Array.from({ length: 60 }, (_, index) => new Date(2026, 7, 12 + index, 12))
    const eligible = candidates.find((date) => shouldScheduleOccasionalResonance(
      universeId,
      `${date.getFullYear()}-${`${date.getMonth() + 1}`.padStart(2, '0')}-${`${date.getDate()}`.padStart(2, '0')}`,
    ))!
    const ineligible = candidates.find((date) => !shouldScheduleOccasionalResonance(
      universeId,
      `${date.getFullYear()}-${`${date.getMonth() + 1}`.padStart(2, '0')}-${`${date.getDate()}`.padStart(2, '0')}`,
    ))!
    expect(eligible).toBeTruthy()
    expect(ineligible).toBeTruthy()

    repository.setDebugDateOverride(eligible)
    const event = repository.ensureOccasionalPlanetResonance()
    expect(event).toMatchObject({ state: 'latent', dailyObservationId: expect.any(String) })
    expect(repository.ensureOccasionalPlanetResonance()?.id).toBe(event?.id)
    expect(repository.getSnapshot().resonanceEvents).toHaveLength(2)

    repository.setDebugDateOverride(ineligible)
    expect(repository.ensureOccasionalPlanetResonance()).toBeUndefined()
    expect(repository.getSnapshot().resonanceEvents).toHaveLength(2)
  })
})
