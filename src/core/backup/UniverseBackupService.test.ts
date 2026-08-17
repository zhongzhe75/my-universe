import { beforeEach, describe, expect, it } from 'vitest'
import { DateService } from '../../services/date/DateService'
import type { BackupFileGateway, SavedBackupFile } from '../../services/backup/BackupFileGateway'
import { MemoryStorage } from '../../services/storage/StorageAdapter'
import { UniverseRepository } from '../repository/UniverseRepository'
import { BACKUP_FORMAT, BACKUP_FORMAT_VERSION, BACKUP_MIME_TYPE, CURRENT_APP_VERSION, CURRENT_SCHEMA_VERSION, LEGACY_UNIVERSE_ID } from './backupFormat'
import { BackupValidationError } from './BackupMigrationRegistry'
import { sha256, verifyPayloadChecksum } from './checksum'
import { PRE_IMPORT_BACKUP_KEY, UniverseBackupService } from './UniverseBackupService'

class RecordingGateway implements BackupFileGateway {
  calls: Array<{ fileName: string; contents: string; mimeType?: string }> = []
  async save(fileName: string, contents: string, mimeType?: string): Promise<SavedBackupFile> {
    this.calls.push({ fileName, contents, mimeType })
    return { fileName, shared: false }
  }
}

describe('UniverseBackupService', () => {
  let storage: MemoryStorage
  let dates: DateService
  let repository: UniverseRepository
  let gateway: RecordingGateway
  let service: UniverseBackupService

  beforeEach(() => {
    storage = new MemoryStorage()
    dates = new DateService(() => new Date('2026-08-25T21:36:00+08:00'))
    repository = new UniverseRepository(storage, dates)
    repository.completeOwnerSetup({ displayName: 'Aster', birthDate: { month: 8, day: 25 }, gender: 'female' })
    gateway = new RecordingGateway()
    service = new UniverseBackupService(repository, storage, dates, gateway)
  })

  function installRichHistory() {
    const snapshot = structuredClone(repository.getSnapshot())
    const generatedAt = dates.now().toISOString()
    snapshot.app.hasCompletedIntro = true
    snapshot.app.openCount = 21
    snapshot.calibration.status = 'completed'
    snapshot.calibration.completedAt = generatedAt
    snapshot.calibration.answers = []
    snapshot.profile.traits = { structure: 0.8, exploration: 0.62, detail: 0.7, expression: 0.4, connection: 0.75, intuition: 0.55 }
    snapshot.universe.legacyCompletion = 16.5
    snapshot.universe.stardust = 146
    snapshot.dailyObservations = [{
      id: 'daily:2026-08-25', localDate: '2026-08-25', seed: 'frozen-seed', engineVersion: 1,
      skyState: { starDensityModifier: 1.01, dustActivityModifier: 1.02, auroraModifier: 1.03, cloudDriftModifier: 1, distantLightModifier: 1, meteorActivityModifier: 1.02, atmospherePulseModifier: 1 },
      primarySignalId: 'frozen-signal', primarySignal: '这条过去的信号必须保持不变。', goodFor: [{ id: 'g1', text: '保留已经发生的天象。' }],
      sourceTraitIds: ['detail'], usedTemplateIds: ['frozen-signal'], generatedAt, firstViewedAt: generatedAt, completedAt: generatedAt,
    }]
    snapshot.celestialEvents = [{
      id: 'event:gift', observationId: 'daily:2026-08-25', localDate: '2026-08-25', seed: 'event-seed', type: 'gift_token', level: 'III', status: 'recovered',
      contentId: 'gift:drink', title: '一份补给（历史快照）', description: '当时生成的内容。', redeemable: true, generatedAt, detectedAt: generatedAt, recoveredAt: generatedAt, redeemedAt: generatedAt,
    }, {
      id: 'event:artifact', observationId: 'daily:2026-08-25', localDate: '2026-08-25', seed: 'artifact-seed', type: 'artifact', level: 'II', status: 'recovered',
      contentId: 'artifact:aurora', title: '一片极光碎片', description: '被保留下来的微光。', generatedAt, detectedAt: generatedAt, recoveredAt: generatedAt,
    }]
    snapshot.collections.giftTokens = [{
      id: 'gift:drink', eventId: 'event:gift', title: '一份补给（历史快照）', description: '当时生成的内容。', redeemable: true, obtainedAt: generatedAt, redeemedAt: generatedAt,
    }]
    snapshot.collections.artifacts = [{ id: 'artifact:aurora', eventId: 'event:artifact', title: '一片极光碎片', description: '被保留下来的微光。', obtainedAt: generatedAt }]
    snapshot.universe.discoveredStars.push('artifact:artifact:aurora')
    snapshot.milestones.achieved = [
      { id: 'CALIBRATION_ESTABLISHED', establishedAt: generatedAt },
      { id: 'DAILY_CELESTIAL_ESTABLISHED', establishedAt: generatedAt },
    ]
    repository.replaceSnapshotForRestore(snapshot)
    repository.acknowledgeRestoreConnection()
  }

  it('generates the formal format, identity, versions, timestamp and checksum', async () => {
    const generated = await service.generateFormalBackup()
    expect(generated.file.format).toBe(BACKUP_FORMAT)
    expect(generated.file.formatVersion).toBe(BACKUP_FORMAT_VERSION)
    expect(generated.file.universeId).toBe(repository.getSnapshot().owner?.universeId)
    expect(generated.file.schemaVersion).toBe(CURRENT_SCHEMA_VERSION)
    expect(generated.file.appVersion).toBe(CURRENT_APP_VERSION)
    expect(generated.file.exportedAt).toBe('2026-08-25T13:36:00.000Z')
    expect(generated.file.checksum).toMatch(/^[a-f0-9]{64}$/)
    expect(generated.file.payload.app).not.toHaveProperty('installationId')
    expect(await verifyPayloadChecksum(generated.file.payload, generated.file.checksum)).toBe(true)
  })

  it('exports with the dedicated extension and MIME then records the successful time', async () => {
    await service.exportToDevice()
    expect(gateway.calls[0].fileName).toBe('我的宇宙-2026-08-25.myuniverse')
    expect(gateway.calls[0].mimeType).toBe(BACKUP_MIME_TYPE)
    expect(repository.getSnapshot().backup.lastBackupExportAt).toBe('2026-08-25T13:36:00.000Z')
  })

  it('rejects a payload changed after checksum generation', async () => {
    const generated = await service.generateFormalBackup()
    generated.file.payload.universe.stardust += 1
    await expect(service.validate(JSON.stringify(generated.file))).rejects.toMatchObject({ code: 'checksum-mismatch' })
  })

  it('round trips all core business state and frozen content', async () => {
    installRichHistory()
    const signature = repository.generateSignature().signature
    const wish = repository.saveStarWish('希望未来的自己仍然愿意认真看一会儿星光。')
    repository.sealStarWish(wish.id)
    const generated = await service.generateFormalBackup()
    const before = structuredClone(generated.file.payload)
    const universeId = repository.getSnapshot().owner?.universeId
    const installationId = repository.getSnapshot().app.installationId
    repository.clear()
    const newInstallationId = repository.getSnapshot().app.installationId
    expect(repository.getSnapshot().universe.stardust).toBe(0)
    await service.restore(await service.validate(generated.text))
    const after = repository.getSnapshot()
    expect(after.profile).toEqual(before.profile)
    expect(after.owner).toEqual(before.owner)
    expect(after.owner?.universeId).toBe(universeId)
    expect(after.app.installationId).toBe(newInstallationId)
    expect(after.app.installationId).not.toBe(installationId)
    expect(after.universe).toEqual(before.universe)
    expect(after.dailyObservations).toEqual(before.dailyObservations)
    expect(after.celestialEvents).toEqual(before.celestialEvents)
    expect(after.collections).toEqual(before.collections)
    expect(after.milestones).toEqual(before.milestones)
    expect(after.signatures).toEqual(before.signatures)
    expect(after.resonanceComparisons).toEqual(before.resonanceComparisons)
    expect(after.starWishState).toEqual(before.starWishState)
    expect(after.signatures[0].checksum).toBe(signature.checksum)
    expect(after.starWishState.wishes[0].status).toBe('sealed')
    expect(after.universe.legacyCompletion).toBe(16.5)
    expect(after.collections.giftTokens[0].redeemedAt).toBeTruthy()
    expect(after.dailyObservations[0].primarySignal).toBe('这条过去的信号必须保持不变。')
    expect(after.celestialEvents[0].title).toBe('一份补给（历史快照）')
  })

  it('does not export developer mode, date override, mock calibration or forced cycles', async () => {
    repository.setDeveloperMode(true)
    repository.setDebugDateOverride(new Date(2026, 7, 24, 12))
    repository.completeCalibrationWithMockData()
    const generated = await service.generateFormalBackup()
    expect(generated.file.payload.app).not.toHaveProperty('developerMode')
    expect(generated.file.payload.app).not.toHaveProperty('debugDateOverride')
    expect(generated.file.payload.calibration.status).toBe('not_started')
    expect(generated.file.payload.dailyObservations).toEqual([])
    expect(generated.file.payload.celestialEvents).toEqual([])
  })

  it.each([
    ['not json', 'damaged-json'],
    [JSON.stringify({ hello: 'world' }), 'unrecognized-file'],
  ])('rejects malformed or unrelated input', async (raw, code) => {
    await expect(service.validate(raw)).rejects.toMatchObject({ code })
  })

  it('rejects wrong universe, future format and missing required fields without changing current state', async () => {
    installRichHistory()
    const original = structuredClone(repository.getSnapshot())
    const generated = await service.generateFormalBackup()
    const wrongUniverse = { ...generated.file, universeId: 'Universe-9999' }
    await expect(service.validate(JSON.stringify(wrongUniverse))).rejects.toMatchObject({ code: 'wrong-universe' })
    const future = { ...generated.file, formatVersion: 99 }
    await expect(service.validate(JSON.stringify(future))).rejects.toMatchObject({ code: 'future-version' })
    const missing = structuredClone(generated.file)
    delete (missing.payload as Partial<typeof missing.payload>).profile
    missing.checksum = await sha256(missing.payload)
    await expect(service.validate(JSON.stringify(missing))).rejects.toMatchObject({ code: 'missing-field' })
    const missingWishArray = structuredClone(generated.file)
    delete (missingWishArray.payload.starWishState as Partial<typeof missingWishArray.payload.starWishState>).wishes
    missingWishArray.checksum = await sha256(missingWishArray.payload)
    await expect(service.validate(JSON.stringify(missingWishArray))).rejects.toMatchObject({ code: 'missing-field' })
    expect(repository.getSnapshot()).toEqual(original)
  })

  it('creates a pre-import safety backup and rolls back a failed commit', async () => {
    installRichHistory()
    const original = structuredClone(repository.getSnapshot())
    const generated = await service.generateFormalBackup()
    repository.setLegacyCompletionForDevelopment(41.25)
    const beforeImport = structuredClone(repository.getSnapshot())
    await expect(service.restore(await service.validate(generated.text), { simulateFailureAfterCommit: true })).rejects.toThrow('Simulated')
    expect(repository.getSnapshot()).toEqual(beforeImport)
    const safety = JSON.parse(storage.getItem(PRE_IMPORT_BACKUP_KEY) ?? '[]') as unknown[]
    expect(safety).toHaveLength(1)
    expect(original.universe.legacyCompletion).toBe(16.5)
  })

  it('retains only the three newest pre-import safety backups', async () => {
    const generated = await service.generateFormalBackup()
    const validated = await service.validate(generated.text)
    for (let index = 0; index < 4; index += 1) await service.restore(validated)
    expect(service.inspectSafetyBackups()).toHaveLength(3)
    expect(repository.getSnapshot().backup.safetyBackupCount).toBe(3)
  })

  it.each([1, 2, 3, 4, 5])('migrates a Schema V%s backup payload into Schema V12', async (schemaVersion) => {
    const generated = await service.generateFormalBackup()
    const legacy = structuredClone(generated.file) as unknown as Record<string, unknown>
    legacy.schemaVersion = schemaVersion
    legacy.universeId = LEGACY_UNIVERSE_ID
    const payload = legacy.payload as Record<string, unknown>
    const legacyUniverse = payload.universe as Record<string, unknown>
    legacyUniverse.completion = legacyUniverse.legacyCompletion ?? 16.5
    delete legacyUniverse.legacyCompletion
    ;(payload.profile as Record<string, unknown>).id = LEGACY_UNIVERSE_ID
    delete payload.owner
    delete payload.publicProfileSettings
    delete payload.peers
    delete payload.galaxy
    if (schemaVersion === 1) {
      const calibration = payload.calibration as Record<string, unknown>
      calibration.status = 'not-started'
      calibration.progress = 0
      delete calibration.currentNodeIndex
      delete calibration.axisResults
      ;(payload.profile as Record<string, unknown>).traits = []
      delete ((payload.universe as Record<string, unknown>).planetState as Record<string, unknown>).appearance
    }
    if (schemaVersion < 3) {
      delete payload.collections
      delete payload.milestones
    }
    if (schemaVersion < 4) delete payload.backup
    if (schemaVersion < 5) {
      delete payload.signatures
      delete payload.resonanceComparisons
      delete payload.starWishState
    }
    legacy.checksum = await sha256(payload)
    const validated = await service.validate(JSON.stringify(legacy))
    expect(validated.payload.owner?.universeId).toBe(validated.payload.profile.id)
    expect(validated.payload.owner).toMatchObject({ birthDate: { month: 1, day: 1 }, zodiacId: 'capricorn', setupCompleted: false })
    expect(validated.payload.universe.planetState).toMatchObject({ designation: 'Planet 01.01', zodiacId: 'capricorn' })
    expect(validated.payload.collections).toEqual({ artifacts: [], giftTokens: [] })
    expect(validated.payload.backup.formatVersion).toBe(1)
    if (schemaVersion < 5) {
      expect(validated.payload.signatures).toEqual([])
      expect(validated.payload.resonanceComparisons).toEqual([])
      expect(validated.payload.starWishState).toEqual({ wishes: [] })
    }
  })

  it('migrates a Schema V6 identity backup and marks unauthenticated peers as legacy', async () => {
    const generated = await service.generateFormalBackup()
    const legacy = structuredClone(generated.file) as unknown as Record<string, unknown>
    legacy.schemaVersion = 6
    const payload = legacy.payload as Record<string, unknown>
    const legacyUniverse = payload.universe as Record<string, unknown>
    legacyUniverse.completion = legacyUniverse.legacyCompletion ?? 33
    delete legacyUniverse.legacyCompletion
    delete payload.encounters
    const galaxy = payload.galaxy as Record<string, unknown>
    delete galaxy.orbitMetadata
    legacy.checksum = await sha256(payload)
    const validated = await service.validate(JSON.stringify(legacy))
    expect(validated.payload.owner?.universeId).toBe(generated.file.universeId)
    expect(validated.payload.encounters).toEqual({ protocolVersion: 1, pendingCommits: [], history: [] })
    expect(validated.payload.galaxy.orbitMetadata).toEqual([])
  })

  it('uses deterministic canonical hashing regardless of object key order', async () => {
    expect(await sha256({ b: 2, a: 1 })).toBe(await sha256({ a: 1, b: 2 }))
  })

  it('exposes validation errors as typed failures', async () => {
    await expect(service.validate('[]')).rejects.toBeInstanceOf(BackupValidationError)
  })
})
