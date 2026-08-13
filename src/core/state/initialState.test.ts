import { describe, expect, it } from 'vitest'
import { createInitialSnapshot } from './initialState'

describe('createInitialSnapshot', () => {
  const installedAt = new Date('2026-08-11T01:00:00.000Z')

  it('starts without assuming an owner, birthday, or zodiac', () => {
    const snapshot = createInitialSnapshot(installedAt, 'installation-test')
    expect(snapshot.owner).toBeNull()
    expect(snapshot.profile.id).toBe('unassigned')
    expect(snapshot.universe.planetState.designation).toBe('Planet --.--')
    expect(snapshot.universe.planetState.zodiacId).toBeNull()
    expect(snapshot.app.installationId).toBe('installation-test')
  })

  it('starts without a current or legacy completion value', () => {
    expect(createInitialSnapshot(installedAt).universe.legacyCompletion).toBeUndefined()
  })

  it('starts with an unfinished intro and zero opens', () => {
    const app = createInitialSnapshot(installedAt).app
    expect(app.hasCompletedIntro).toBe(false)
    expect(app.openCount).toBe(0)
    expect(app.developerMode).toBe(false)
  })

  it('prepares every future system collection', () => {
    const snapshot = createInitialSnapshot(installedAt)
    expect(snapshot.schemaVersion).toBe(13)
    expect(snapshot.stardustShaping).toEqual({ allocations: [], microSatellites: [], version: 1 })
    expect(snapshot.universeCore).toEqual({ status: 'not_initialized', version: 1 })
    expect(snapshot.universeCoreSnapshots).toEqual([])
    expect(snapshot.unknownCoordinates).toEqual([])
    expect(snapshot.resonanceEvents).toEqual([])
    expect(snapshot.resonanceTraces).toEqual([])
    expect(snapshot.resonanceEngine.status).toBe('not_initialized')
    expect(snapshot.futureBeacons).toEqual([])
    expect(snapshot.futureLayer.status).toBe('not_initialized')
    expect(snapshot.universeMoments).toEqual([])
    expect(snapshot.universeEchoes).toEqual([])
    expect(snapshot.hiddenSignals).toEqual([])
    expect(snapshot.temporalLayer.echoDensityLevel).toBe(0)
    expect(snapshot.calibration.status).toBe('not_started')
    expect(snapshot.calibration.answers).toEqual([])
    expect(snapshot.calibration.axisResults).toEqual([])
    expect(snapshot.universe.planetState.appearance.calibratedAxisCount).toBe(0)
    expect(snapshot.dailyObservations).toEqual([])
    expect(snapshot.celestialEvents).toEqual([])
    expect(snapshot.collections).toEqual({ artifacts: [], giftTokens: [] })
    expect(snapshot.milestones).toEqual({ achieved: [], pending: [] })
    expect(snapshot.signatures).toEqual([])
    expect(snapshot.resonanceComparisons).toEqual([])
    expect(snapshot.starWishState).toEqual({ wishes: [] })
    expect(snapshot.publicProfileSettings.gender).toBe(false)
    expect(snapshot.peers).toEqual([])
    expect(snapshot.encounters).toEqual({ protocolVersion: 1, pendingCommits: [], history: [] })
    expect(snapshot.memoryFragments).toEqual([])
    expect(snapshot.planetLocations).toEqual([])
    expect(snapshot.backup).toEqual({ formatVersion: 1, lastBackupExportAt: null, lastBackupImportAt: null, safetyBackupCount: 0 })
    expect(snapshot.app.pendingRestoreConnection).toBe(false)
    expect(snapshot.app.capabilityPreview).toEqual({})
  })
})
