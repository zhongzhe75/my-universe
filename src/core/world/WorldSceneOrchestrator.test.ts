import { describe, expect, it } from 'vitest'
import { createInitialSnapshot } from '../state/initialState'
import { worldSceneOrchestrator } from './WorldSceneOrchestrator'

describe('WorldSceneOrchestrator', () => {
  it('uses real objects, prioritizes active daily and enforces density', () => {
    const snapshot = createInitialSnapshot(new Date('2026-08-13T00:00:00Z'))
    snapshot.celestialEvents.push({ id: 'event', observationId: 'daily', localDate: '2026-08-13', seed: 'seed', type: 'message', level: 'I', status: 'undiscovered', contentId: 'message', title: 'signal', description: 'signal', residualStardust: 7, generatedAt: 'now' })
    snapshot.unknownCoordinates.push({ id: 'unknown', designation: 'Unknown 001', universeId: 'u', seed: 's', sourceCoreChecksum: 'c', coordinate: { x: 1, y: 1, angle: 1, distance: 1 }, state: 'latent', activity: 'active', trackingProgress: 0, createdAt: 'now', privacy: 'private', version: 1 })
    const result = worldSceneOrchestrator.resolve(snapshot, '2026-08-13', 1)
    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({ type: 'daily_celestial', targetId: 'event' })
    expect(worldSceneOrchestrator.candidates(snapshot, '2026-08-13').every((item) => item.targetId === 'event' || item.targetId === 'unknown')).toBe(true)
  })
})
