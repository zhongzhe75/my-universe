import { describe, expect, it, vi } from 'vitest'
import type { BackupFileGateway, SavedBackupFile } from '../../services/backup/BackupFileGateway'
import { DateService } from '../../services/date/DateService'
import { MemoryStorage } from '../../services/storage/StorageAdapter'
import { calibrationNodes } from '../../content/calibration'
import { UniverseBackupService } from '../backup/UniverseBackupService'
import { worldCapabilityResolver } from '../capabilities/WorldCapabilityResolver'
import { publicProfileService } from '../identity/PublicProfileService'
import { UNIVERSE_STORAGE_KEY, UniverseRepository } from '../repository/UniverseRepository'
import { createUniverseCoreSnapshot } from './UniverseCoreEngine'

class NullGateway implements BackupFileGateway {
  async save(fileName: string): Promise<SavedBackupFile> { return { fileName, shared: false } }
}

function repositoryWithFutureLayer(
  birthDate = { month: 8, day: 25 },
  now = new Date(2026, 7, 11, 12),
): { repository: UniverseRepository; storage: MemoryStorage; dates: DateService } {
  const storage = new MemoryStorage()
  const dates = new DateService(() => now)
  const repository = new UniverseRepository(storage, dates)
  repository.completeOwnerSetup({ displayName: '归一观测者', birthDate, gender: 'prefer_not_to_say' })
  repository.startCalibration()
  calibrationNodes.forEach((node) => repository.answerCalibrationNode(node.id, node.options[0].id))
  repository.generateSignature()
  repository.initializeStarWishNode(true)
  repository.stabilizeSpectrum(repository.getSpectrumCandidates()[0], 0)
  repository.setSurfaceMotifs([])
  const echo = repository.primaryEcho()
  if (!echo) throw new Error('Expected a primary echo')
  repository.revealEcho(echo.id)
  const signal = repository.getSnapshot().hiddenSignals[0]
  if (!signal) throw new Error('Expected a hidden signal')
  for (let index = 0; index < 3; index += 1) repository.advanceHiddenSignal(signal.id)
  repository.decodeHiddenSignal(signal.id)
  const resonance = repository.ensurePrimaryPlanetResonance()
  if (!resonance) throw new Error('Expected a primary resonance')
  repository.stabilizePlanetResonance(resonance.id)
  repository.createFutureBeacon({ dateKind: 'one_month' })
  expect(worldCapabilityResolver.resolve(repository.getSnapshot()).futureLayerEstablished).toBe(true)
  return { repository, storage, dates }
}

function stabilizeCore(repository: UniverseRepository) {
  repository.beginUniverseCoreFormation()
  return repository.stabilizeUniverseCore()
}

function stabilizeUnknownCoordinate(repository: UniverseRepository) {
  const coordinate = repository.ensureUnknownCoordinate()
  if (!coordinate) throw new Error('Expected Unknown Coordinate')
  repository.detectUnknownCoordinate(coordinate.id)
  for (let index = 0; index < 3; index += 1) repository.advanceUnknownCoordinateTracking(coordinate.id)
  repository.stabilizeUnknownCoordinate(coordinate.id)
  return repository.getSnapshot().unknownCoordinates[0]
}

describe('Universe Core world state', () => {
  it('generates identical geometry from the same source without Math.random', () => {
    const { repository } = repositoryWithFutureLayer()
    const source = repository.getSnapshot()
    const random = vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('Math.random is forbidden') })
    const first = createUniverseCoreSnapshot(source, '2026-08-11T04:30:00.000Z')
    const second = createUniverseCoreSnapshot(structuredClone(source), '2026-08-11T04:30:00.000Z')
    random.mockRestore()
    expect(second.geometry).toEqual(first.geometry)
    expect(second.checksum).toBe(first.checksum)
  })

  it('freezes Core I as a snapshot and records its first formation once', () => {
    const { repository } = repositoryWithFutureLayer()
    const core = structuredClone(stabilizeCore(repository))
    repository.stabilizeSpectrum(repository.getSpectrumCandidates()[1], 1)
    repository.updateDisplayName('新的名字')
    expect(repository.stabilizeUniverseCore()).toEqual(core)
    expect(repository.getSnapshot().universeCoreSnapshots).toEqual([core])
    expect(worldCapabilityResolver.resolve(repository.getSnapshot()).universeCoreEstablished).toBe(true)
    expect(repository.getSnapshot().milestones.achieved.filter((item) => item.id === 'UNIVERSE_CORE_ESTABLISHED')).toHaveLength(1)
  })

  it('stores structural summaries without private source bodies', () => {
    const { repository } = repositoryWithFutureLayer()
    const wish = repository.saveStarWish('CORE_PRIVATE_STAR_WISH_BODY')
    const current = structuredClone(repository.getSnapshot())
    current.futureBeacons[0].note = 'CORE_PRIVATE_BEACON_NOTE'
    current.starWishState.wishes.find((item) => item.id === wish.id)!.content = 'CORE_PRIVATE_STAR_WISH_BODY'
    repository.replaceSnapshotForRestore(current)
    repository.acknowledgeRestoreConnection()
    const coreJson = JSON.stringify(stabilizeCore(repository))
    expect(coreJson).not.toContain('CORE_PRIVATE_STAR_WISH_BODY')
    expect(coreJson).not.toContain('CORE_PRIVATE_BEACON_NOTE')
  })
})

describe('Unknown Coordinate V12', () => {
  it('is deterministic, privately stable, and remains an unknown area rather than an ending', () => {
    const { repository } = repositoryWithFutureLayer()
    const core = stabilizeCore(repository)
    const random = vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('Math.random is forbidden') })
    const first = structuredClone(repository.ensureUnknownCoordinate())
    const second = repository.ensureUnknownCoordinate()
    random.mockRestore()
    expect(second).toEqual(first)
    expect(first?.designation).toBe('Unknown Coordinate 001')
    expect(first?.seed).toBe(`${repository.getSnapshot().owner!.universeId}|${core.checksum}|001|unknown-coordinate-v1`)
    expect(first?.coordinate.distance).toBeGreaterThanOrEqual(1.65)
    const stable = stabilizeUnknownCoordinate(repository)
    expect(stable).toMatchObject({ state: 'stabilized', activity: 'quiet', trackingProgress: 3 })
    expect(repository.stabilizeUnknownCoordinate(stable.id)).toBe(false)
    expect(worldCapabilityResolver.resolve(repository.getSnapshot()).unknownCoordinatesAvailable).toBe(true)
    expect(repository.getSnapshot().milestones.achieved.filter((item) => item.id === 'UNKNOWN_COORDINATE_ESTABLISHED')).toHaveLength(1)
    expect(JSON.stringify(repository.getSnapshot().unknownCoordinates)).not.toContain('owner_birthday')
  })

  it('does not change state on the owner birthday', () => {
    const { repository } = repositoryWithFutureLayer({ month: 3, day: 12 }, new Date(2026, 2, 11, 12))
    stabilizeCore(repository)
    const coordinate = stabilizeUnknownCoordinate(repository)
    const before = structuredClone(coordinate)
    repository.setDebugDateOverride(new Date(2026, 2, 12, 12))
    expect(repository.getSnapshot().unknownCoordinates[0]).toEqual(before)
  })

  it('keeps Core and Unknown Coordinate private and omits completion from Public Profile', async () => {
    const { repository, dates } = repositoryWithFutureLayer()
    const core = stabilizeCore(repository)
    const coordinate = stabilizeUnknownCoordinate(repository)
    const profile = await publicProfileService.generate(repository.getSnapshot(), dates.now().toISOString())
    const json = JSON.stringify(profile)
    expect(profile).not.toHaveProperty('universeCompletion')
    expect(json).not.toContain(core.id)
    expect(json).not.toContain(core.checksum)
    expect(json).not.toContain(coordinate.id)
    expect(json).not.toContain(coordinate.seed)
    expect(profile.protocolVersion).toBe(1)
  })

  it('round trips Unknown Coordinates and Core snapshots through a V12 formal backup', async () => {
    const { repository, storage, dates } = repositoryWithFutureLayer()
    const core = stabilizeCore(repository)
    const coordinate = stabilizeUnknownCoordinate(repository)
    const service = new UniverseBackupService(repository, storage, dates, new NullGateway())
    const generated = await service.generateFormalBackup()
    expect(generated.file.schemaVersion).toBe(13)
    expect(generated.file.payload.universeCoreSnapshots[0]).toEqual(core)
    expect(generated.file.payload.unknownCoordinates[0]).toEqual(coordinate)
    repository.clear()
    await service.restore(await service.validate(generated.text))
    expect(repository.getSnapshot().universeCoreSnapshots[0]).toEqual(core)
    expect(repository.getSnapshot().unknownCoordinates[0]).toEqual(coordinate)
  })

  it('migrates a V11 Final Coordinate to Unknown Coordinate 001 without losing history', () => {
    const { repository, dates } = repositoryWithFutureLayer()
    const core = stabilizeCore(repository)
    const coordinate = stabilizeUnknownCoordinate(repository)
    const raw = structuredClone(repository.getSnapshot()) as unknown as Record<string, unknown>
    raw.schemaVersion = 11
    const rawUniverse = raw.universe as Record<string, unknown>
    delete rawUniverse.legacyCompletion
    rawUniverse.completion = 99
    delete raw.unknownCoordinates
    raw.finalCoordinate = {
      ...coordinate,
      id: `final-coordinate:${coordinate.universeId}`,
      sourceCoreChecksum: core.checksum,
      state: 'ready',
      unlockRule: { type: 'owner_birthday' },
    }
    const storage = new MemoryStorage()
    storage.setItem(UNIVERSE_STORAGE_KEY, JSON.stringify(raw))
    const migrated = new UniverseRepository(storage, new DateService(() => dates.now())).getSnapshot()
    const unknown = migrated.unknownCoordinates[0]
    expect(migrated.schemaVersion).toBe(13)
    expect(migrated.universe.legacyCompletion).toBe(99)
    expect(unknown).toMatchObject({
      designation: 'Unknown Coordinate 001',
      seed: coordinate.seed,
      coordinate: coordinate.coordinate,
      createdAt: coordinate.createdAt,
      stabilizedAt: coordinate.stabilizedAt,
      state: 'stabilized',
      activity: 'quiet',
      legacy: {
        sourceType: 'final_coordinate_v11',
        state: 'ready',
        archivedUnlockRule: { type: 'owner_birthday' },
      },
    })
  })
})
