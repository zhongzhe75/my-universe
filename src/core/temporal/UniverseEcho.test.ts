import { describe, expect, it, vi } from 'vitest'
import { deterministicEchoCoordinate } from './EchoScheduler'
import { temporalRepository } from './temporalTestHelpers'
import type { PlanetLocation } from '../models/universe'
import { UniverseRepository } from '../repository/UniverseRepository'
import { worldCapabilityResolver } from '../capabilities/WorldCapabilityResolver'

describe('Universe Echo and Hidden Signal', () => {
  it('keeps Echo coordinates deterministic with zero or multiple Surface Anchors', () => {
    const zeroA = deterministicEchoCoordinate('universe-a', 'moment-a', [])
    const zeroB = deterministicEchoCoordinate('universe-a', 'moment-a', [])
    expect(zeroA).toEqual(zeroB)
    expect(zeroA.anchorId).toBeUndefined()

    const anchors: PlanetLocation[] = [
      { id: 'anchor:b', label: 'B', latitude: 10, longitude: 20, kind: 'surface_anchor', status: 'unlocked', memoryFragmentIds: [], isPublic: false },
      { id: 'anchor:a', label: 'A', latitude: -15, longitude: 45, kind: 'surface_anchor', status: 'unlocked', memoryFragmentIds: [], isPublic: false },
    ]
    const anchoredA = deterministicEchoCoordinate('universe-a', 'moment-a', [...anchors])
    const anchoredB = deterministicEchoCoordinate('universe-a', 'moment-a', [...anchors].reverse())
    expect(anchoredA).toEqual(anchoredB)
    expect(anchors.map((anchor) => anchor.id)).toContain(anchoredA.anchorId)
  })

  it('makes the Primary Echo discoverable from an established surface and reveals it only once', () => {
    const { repository, storage, dates } = temporalRepository()
    const primary = repository.primaryEcho()!
    expect(primary.state).toBe('latent')
    expect(repository.detectEcho(primary.id)).toBe(true)
    expect(repository.revealEcho(primary.id)).toBe(true)
    expect(worldCapabilityResolver.resolve(repository.getSnapshot()).temporalLayerEstablished).toBe(true)
    expect(repository.revealEcho(primary.id)).toBe(false)
    expect(repository.getSnapshot().milestones.achieved.filter((item) => item.id === 'TEMPORAL_LAYER_ESTABLISHED')).toHaveLength(1)
    const reloaded = new UniverseRepository(storage, dates)
    expect(reloaded.primaryEcho()).toMatchObject({ id: primary.id, state: 'revealed', coordinate: primary.coordinate })
    expect(worldCapabilityResolver.resolve(reloaded.getSnapshot()).temporalLayerEstablished).toBe(true)
  })

  it('generates and decodes the first Hidden Signal without Math.random, Artifact or Anchor', () => {
    const { repository } = temporalRepository()
    const random = vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('Math.random is forbidden') })
    const primary = repository.primaryEcho()!
    repository.revealEcho(primary.id)
    const signal = repository.getSnapshot().hiddenSignals[0]
    const signature = repository.getSnapshot().signatures.at(-1)!
    expect(signal.seed).toBe(`${repository.getSnapshot().owner!.universeId}|${primary.id}|${signature.checksum}|hidden-signal-v1`)
    expect(signal.attachedAnchorId).toBeUndefined()
    expect(signal.responsiveArtifactId).toBeUndefined()
    expect(repository.advanceHiddenSignal(signal.id)).toBe(1)
    expect(repository.advanceHiddenSignal(signal.id)).toBe(2)
    expect(repository.advanceHiddenSignal(signal.id)).toBe(3)
    expect(repository.decodeHiddenSignal(signal.id)).toBe(true)
    expect(worldCapabilityResolver.resolve(repository.getSnapshot()).temporalLayerEstablished).toBe(true)
    expect(repository.getSnapshot().temporalLayer.glyphs).toHaveLength(1)
    expect(repository.decodeHiddenSignal(signal.id)).toBe(false)
    expect(repository.getSnapshot().milestones.achieved.filter((item) => item.id === 'HIDDEN_SIGNAL_DECODED')).toHaveLength(1)
    random.mockRestore()
  })

  it('uses a stable Surface Anchor target and allows an Artifact to enhance without consuming it', () => {
    const { repository, storage, dates } = temporalRepository(['ocean', 'forest'])
    repository.forceTodayEvent('artifact', 'II')
    repository.detectTodayEvent()
    repository.recoverTodayEvent()
    const artifact = structuredClone(repository.getSnapshot().collections.artifacts[0])
    repository.revealEcho(repository.primaryEcho()!.id)
    const signal = repository.getSnapshot().hiddenSignals[0]
    expect(signal.attachedAnchorId).toBeTruthy()
    expect(signal.responsiveArtifactId).toBe(artifact.id)
    repository.skipHiddenSignalToTargetForDevelopment(signal.id)
    repository.decodeHiddenSignal(signal.id)
    expect(repository.getSnapshot().collections.artifacts[0]).toEqual(artifact)
    expect(repository.getSnapshot().planetLocations.find((location) => location.id === signal.attachedAnchorId)?.memoryFragmentIds).toContain(signal.fragment.id)
    const restored = new UniverseRepository(storage, dates)
    expect(restored.getSnapshot().hiddenSignals[0]).toEqual(repository.getSnapshot().hiddenSignals[0])
    expect(restored.getSnapshot().temporalLayer.glyphs[0]).toEqual(repository.getSnapshot().temporalLayer.glyphs[0])
  })

  it('uses only configuration-driven factual Fragment text', () => {
    const { repository } = temporalRepository()
    repository.revealEcho(repository.primaryEcho()!.id)
    const fragment = repository.getSnapshot().hiddenSignals[0].fragment
    expect(fragment).toMatchObject({ sourceLabel: '星图校准', firstObserved: '2026-08-11', privacy: 'private' })
    expect(fragment.originCompletion).toBeUndefined()
    expect(fragment.echoCompletion).toBeUndefined()
    expect(fragment.statement).toBe('这颗星球记得自己曾经从这里开始。')
  })
})
