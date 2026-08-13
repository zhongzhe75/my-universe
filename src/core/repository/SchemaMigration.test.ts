import { describe, expect, it } from 'vitest'
import { DateService } from '../../services/date/DateService'
import { MemoryStorage } from '../../services/storage/StorageAdapter'
import { createInitialSnapshot } from '../state/initialState'
import { UNIVERSE_STORAGE_KEY, UniverseRepository } from './UniverseRepository'

describe('schema migration', () => {
  it('normalizes an incomplete legacy daily observation without changing its frozen text', () => {
    const storage = new MemoryStorage()
    const dates = new DateService(() => new Date('2026-08-13T00:00:00Z'))
    const legacy = createInitialSnapshot(dates.now()) as unknown as Record<string, any>
    legacy.schemaVersion = 12
    legacy.dailyObservations = [{ id: 'legacy', localDate: '2026-08-10', primarySignal: '已经发生', generatedAt: 'old' }]
    storage.setItem(UNIVERSE_STORAGE_KEY, JSON.stringify(legacy))
    const observation = new UniverseRepository(storage, dates).getSnapshot().dailyObservations[0]
    expect(observation.primarySignal).toBe('已经发生')
    expect(observation.skyState).toMatchObject({ distantLightModifier: 1, auroraModifier: 1 })
  })

  it('migrates V12 stardust into V13 as entirely free material', () => {
    const storage = new MemoryStorage()
    const dates = new DateService(() => new Date('2026-08-13T00:00:00Z'))
    const legacy = createInitialSnapshot(dates.now()) as unknown as Record<string, unknown>
    legacy.schemaVersion = 12
    delete legacy.stardustShaping
    ;(legacy.universe as { stardust: number }).stardust = 182
    storage.setItem(UNIVERSE_STORAGE_KEY, JSON.stringify(legacy))
    const migrated = new UniverseRepository(storage, dates).getSnapshot()
    expect(migrated.schemaVersion).toBe(13)
    expect(migrated.universe.stardust).toBe(182)
    expect(migrated.stardustShaping).toEqual({ allocations: [], microSatellites: [], version: 1 })
  })
  it('migrates Schema V7 to V12 without changing encounter, peer or relationship-secret continuity', () => {
    const storage = new MemoryStorage()
    const dates = new DateService(() => new Date(2026, 7, 11, 9))
    const current = createInitialSnapshot(dates.now())
    const legacy = structuredClone(current) as unknown as Record<string, any>
    legacy.schemaVersion = 7
    delete legacy.planetPersonalization
    delete legacy.app.planetLayerDebug
    legacy.owner = { universeId: 'local-v7', displayName: '旧观测者', birthDate: { month: 8, day: 25 }, gender: 'female', zodiacId: 'virgo', profileRevision: 7, createdAt: 'old', updatedAt: 'old', setupCompleted: true }
    legacy.profile.id = 'local-v7'
    legacy.peers = [{ peerUniverseId: 'remote-v7', remoteProfile: { protocolVersion: 1, universeId: 'remote-v7', universeFingerprint: 'AAAA-BBBB', profileRevision: 2, generatedAt: 'old', checksum: 'public' }, localMetadata: { localRemark: '保留备注', addedAt: 'old' }, relationship: { relationshipId: 'relationship-v7', kind: 'friend', status: 'accepted', requestedByUniverseId: 'local-v7', requestedAt: 'old', respondedAt: 'old' }, authState: 'verified', authentication: { relationshipId: 'relationship-v7', relationshipSecret: 'c2VjcmV0LXY3', authState: 'verified', localUniverseId: 'local-v7', remoteUniverseId: 'remote-v7', relationshipRevision: 1, establishedAt: 'old' }, firstMetAt: 'old', lastSyncedAt: 'old', lastReceivedRevision: 2 }]
    legacy.encounters = { protocolVersion: 1, pendingCommits: [], history: [{ id: 'history-v7', kind: 'profile_synced', peerUniverseId: 'remote-v7', occurredAt: 'old' }] }
    storage.setItem(UNIVERSE_STORAGE_KEY, JSON.stringify(legacy))

    const migrated = new UniverseRepository(storage, dates).getSnapshot()
    expect(migrated.schemaVersion).toBe(13)
    expect(migrated.planetPersonalization).toEqual({ status: 'not_initialized', surfaceMotifs: [], version: 1 })
    expect(migrated.peers[0].localMetadata.localRemark).toBe('保留备注')
    expect(migrated.peers[0].authentication?.relationshipSecret).toBe('c2VjcmV0LXY3')
    expect(migrated.encounters.history[0].id).toBe('history-v7')
  })

  it('migrates Schema V2 without losing intro, calibration, traits, legacy completion or developer settings', () => {
    const storage = new MemoryStorage()
    const dates = new DateService(() => new Date(2026, 7, 11, 9))
    const current = createInitialSnapshot(dates.now())
    current.app.hasCompletedIntro = true
    current.app.openCount = 8
    current.app.developerMode = true
    current.app.debugDateOverride = new Date(2026, 7, 25, 12).toISOString()
    current.calibration.status = 'completed'
    current.calibration.completedAt = dates.now().toISOString()
    current.profile.traits = { structure: 0.8, exploration: 0.6 }
    const raw = structuredClone(current) as unknown as Record<string, any>
    raw.universe.completion = 8.25
    delete raw.universe.legacyCompletion
    const { collections: _collections, milestones: _milestones, ...withoutV3 } = raw
    const legacy = {
      ...withoutV3,
      schemaVersion: 2,
      app: { ...withoutV3.app, pendingSyncEvent: null },
    }
    storage.setItem(UNIVERSE_STORAGE_KEY, JSON.stringify(legacy))

    const migrated = new UniverseRepository(storage, dates).getSnapshot()
    expect(migrated.schemaVersion).toBe(13)
    expect(migrated.owner).toMatchObject({ birthDate: { month: 1, day: 1 }, zodiacId: 'capricorn', setupCompleted: false })
    expect(migrated.universe.planetState).toMatchObject({ designation: 'Planet 01.01', zodiacId: 'capricorn' })
    expect(migrated.owner?.universeId).toBe(migrated.profile.id)
    expect(migrated.app.hasCompletedIntro).toBe(true)
    expect(migrated.app.openCount).toBe(8)
    expect(migrated.app.developerMode).toBe(true)
    expect(migrated.app.debugDateOverride).toBe(legacy.app.debugDateOverride)
    expect(migrated.calibration.status).toBe('completed')
    expect(migrated.profile.traits).toEqual(current.profile.traits)
    expect(migrated.universe.legacyCompletion).toBe(8.25)
    expect(migrated.milestones.achieved.map((item) => item.id)).toContain('CALIBRATION_ESTABLISHED')
    expect(migrated.collections).toEqual({ artifacts: [], giftTokens: [] })
    expect(migrated.backup.lastBackupExportAt).toBeNull()
    expect(migrated.app.pendingRestoreConnection).toBe(false)
  })

  it('migrates Schema V3 to V12 while preserving the full celestial timeline', () => {
    const storage = new MemoryStorage()
    const dates = new DateService(() => new Date(2026, 7, 11, 9))
    const current = createInitialSnapshot(dates.now())
    current.app.hasCompletedIntro = true
    current.universe.stardust = 146
    current.dailyObservations.push({
      id: 'daily:2026-08-10', localDate: '2026-08-10', seed: 'frozen', engineVersion: 1,
      skyState: { starDensityModifier: 1, dustActivityModifier: 1, auroraModifier: 1, cloudDriftModifier: 1, distantLightModifier: 1, meteorActivityModifier: 1, atmospherePulseModifier: 1 },
      primarySignalId: 'signal-old', primarySignal: '已经发生的信号', goodFor: [], sourceTraitIds: [], usedTemplateIds: ['signal-old'], generatedAt: dates.now().toISOString(),
    })
    const { backup: _backup, ...withoutV4 } = current
    const legacy = {
      ...withoutV4,
      schemaVersion: 3,
      app: { ...withoutV4.app, pendingRestoreConnection: undefined },
    }
    storage.setItem(UNIVERSE_STORAGE_KEY, JSON.stringify(legacy))

    const migrated = new UniverseRepository(storage, dates).getSnapshot()
    expect(migrated.schemaVersion).toBe(13)
    expect(migrated.universe.stardust).toBe(146)
    expect(migrated.dailyObservations[0].primarySignal).toBe('已经发生的信号')
    expect(migrated.backup).toEqual({ formatVersion: 1, lastBackupExportAt: null, lastBackupImportAt: null, safetyBackupCount: 0 })
    expect(migrated.signatures).toEqual([])
    expect(migrated.starWishState).toEqual({ wishes: [] })
  })

  it('migrates Schema V4 to V12 without changing continuity metadata', () => {
    const storage = new MemoryStorage()
    const dates = new DateService(() => new Date(2026, 7, 11, 9))
    const current = createInitialSnapshot(dates.now())
    current.backup.lastBackupExportAt = dates.now().toISOString()
    const { signatures: _signatures, resonanceComparisons: _comparisons, starWishState: _wishes, ...withoutV5 } = current
    storage.setItem(UNIVERSE_STORAGE_KEY, JSON.stringify({ ...withoutV5, schemaVersion: 4 }))
    const migrated = new UniverseRepository(storage, dates).getSnapshot()
    expect(migrated.schemaVersion).toBe(13)
    expect(migrated.backup.lastBackupExportAt).toBe(dates.now().toISOString())
    expect(migrated.signatures).toEqual([])
    expect(migrated.resonanceComparisons).toEqual([])
    expect(migrated.starWishState).toEqual({ wishes: [] })
  })
})
