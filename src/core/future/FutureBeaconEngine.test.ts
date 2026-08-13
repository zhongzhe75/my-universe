import { describe, expect, it } from 'vitest'
import type { BackupFileGateway, SavedBackupFile } from '../../services/backup/BackupFileGateway'
import { DateService } from '../../services/date/DateService'
import { MemoryStorage } from '../../services/storage/StorageAdapter'
import { UniverseBackupService } from '../backup/UniverseBackupService'
import { publicProfileService } from '../identity/PublicProfileService'
import { UNIVERSE_STORAGE_KEY, UniverseRepository } from '../repository/UniverseRepository'
import { temporalRepository } from '../temporal/temporalTestHelpers'
import { isStarWishContentVisible } from '../zodiac/starWishEngine'
import { localDateString, resolveFutureBeaconDate } from './FutureBeaconEngine'
import { worldCapabilityResolver } from '../capabilities/WorldCapabilityResolver'

class NullGateway implements BackupFileGateway {
  async save(fileName: string): Promise<SavedBackupFile> { return { fileName, shared: false } }
}

function repositoryWithResonanceLayer(): ReturnType<typeof temporalRepository> {
  const setup = temporalRepository(['ocean', 'forest'])
  const echo = setup.repository.primaryEcho()!
  setup.repository.revealEcho(echo.id)
  const signal = setup.repository.getSnapshot().hiddenSignals[0]
  for (let index = 0; index < 3; index += 1) setup.repository.advanceHiddenSignal(signal.id)
  setup.repository.decodeHiddenSignal(signal.id)
  const resonance = setup.repository.ensurePrimaryPlanetResonance()!
  setup.repository.stabilizePlanetResonance(resonance.id)
  expect(worldCapabilityResolver.resolve(setup.repository.getSnapshot()).resonanceLayerEstablished).toBe(true)
  return setup
}

describe('Future Beacon V10', () => {
  it('resolves birthday, one-month, one-year and custom dates as future local dates', () => {
    const now = new Date(2026, 7, 11, 12)
    const birthDate = { month: 8, day: 25 }
    expect(localDateString(resolveFutureBeaconDate('next_birthday', now, birthDate))).toBe('2026-08-25')
    expect(localDateString(resolveFutureBeaconDate('one_month', now, birthDate))).toBe('2026-09-11')
    expect(localDateString(resolveFutureBeaconDate('one_year', now, birthDate))).toBe('2027-08-11')
    expect(localDateString(resolveFutureBeaconDate('custom', now, birthDate, '2026-12-20'))).toBe('2026-12-20')
    expect(() => resolveFutureBeaconDate('custom', now, birthDate, '2026-08-11')).toThrow(/future/i)
    expect(() => resolveFutureBeaconDate('custom', now, birthDate, '2025-08-11')).toThrow(/future/i)
  })

  it('creates a pure-time Beacon without a Star Wish or note and establishes the future layer', () => {
    const { repository } = repositoryWithResonanceLayer()
    const beacon = repository.createFutureBeacon({ dateKind: 'next_birthday' })
    expect(beacon).toMatchObject({ createdLocalDate: '2026-08-11', state: 'approaching', version: 1 })
    expect(beacon.linkedStarWishId).toBeUndefined()
    expect(beacon.note).toBeUndefined()
    expect(beacon.sourcePlanetSnapshot.completion).toBeUndefined()
    expect(beacon.sourceSignatureChecksum).toBeTruthy()
    expect(worldCapabilityResolver.resolve(repository.getSnapshot()).futureLayerEstablished).toBe(true)
    expect(repository.getSnapshot().milestones.achieved.filter((item) => item.id === 'FUTURE_LAYER_ESTABLISHED')).toHaveLength(1)
    expect(repository.getSnapshot().universeMoments.some((moment) => moment.sourceType === 'first_future_beacon')).toBe(true)
  })

  it('freezes the source Planet Snapshot instead of re-rendering it from current state', () => {
    const { repository } = repositoryWithResonanceLayer()
    const beacon = repository.createFutureBeacon({ dateKind: 'one_year', note: '记得今天的海。' })
    const frozen = structuredClone(beacon.sourcePlanetSnapshot)
    repository.setCalibrationAxisForDevelopment('expression', 1)
    repository.stabilizeSpectrum(repository.getSpectrumCandidates()[1], 1)
    expect(repository.getSnapshot().futureBeacons[0].sourcePlanetSnapshot).toEqual(frozen)
    expect(repository.getSnapshot().universe.planetState.appearance).not.toEqual(frozen.appearanceSnapshot)
  })

  it('links a sealed Star Wish without letting arrival or opening bypass its reveal rule', () => {
    const { repository } = repositoryWithResonanceLayer()
    const wish = repository.saveStarWish('这段正文必须继续封存。')
    repository.sealStarWish(wish.id)
    const beacon = repository.createFutureBeacon({ dateKind: 'custom', customLocalDate: '2026-08-12', linkedStarWishId: wish.id })
    repository.setDebugDateOverride(new Date(2026, 7, 12, 12))
    expect(repository.getSnapshot().futureBeacons.find((item) => item.id === beacon.id)?.state).toBe('arrived')
    expect(repository.openFutureBeacon(beacon.id)).toBe(true)
    const currentWish = repository.getSnapshot().starWishState.wishes.find((item) => item.id === wish.id)!
    expect(currentWish.status).toBe('sealed')
    expect(isStarWishContentVisible(currentWish, '2026-08-12')).toBe(false)
    expect(repository.getSnapshot().universeMoments.some((moment) => moment.sourceType === 'future_beacon_opened')).toBe(true)
    expect(worldCapabilityResolver.resolve(repository.getSnapshot()).futureLayerEstablished).toBe(true)
  })

  it('validates note length and linked Wish identity without making partial changes', () => {
    const { repository } = repositoryWithResonanceLayer()
    expect(() => repository.createFutureBeacon({ dateKind: 'one_month', note: '星'.repeat(1_001) })).toThrow(/too long/i)
    expect(() => repository.createFutureBeacon({ dateKind: 'one_month', linkedStarWishId: 'missing-wish' })).toThrow(/not found/i)
    expect(repository.getSnapshot().futureBeacons).toEqual([])
    expect(worldCapabilityResolver.resolve(repository.getSnapshot()).futureLayerEstablished).toBe(false)
  })

  it('round trips Resonance Trace, Beacon, linked Wish and Historical Snapshot through Backup V1', async () => {
    const { repository, storage, dates } = repositoryWithResonanceLayer()
    const wish = repository.saveStarWish('备份后也必须保持连接。')
    const beacon = repository.createFutureBeacon({ dateKind: 'one_year', linkedStarWishId: wish.id, note: '只保存在私人备份。' })
    const expected = structuredClone({
      events: repository.getSnapshot().resonanceEvents,
      traces: repository.getSnapshot().resonanceTraces,
      beacons: repository.getSnapshot().futureBeacons,
    })
    const service = new UniverseBackupService(repository, storage, dates, new NullGateway())
    const generated = await service.generateFormalBackup()
    expect(generated.file.schemaVersion).toBe(13)
    expect(generated.file.payload.futureBeacons[0]).toEqual(beacon)
    repository.clear()
    await service.restore(await service.validate(generated.text))
    expect(repository.getSnapshot().resonanceEvents).toEqual(expected.events)
    expect(repository.getSnapshot().resonanceTraces).toEqual(expected.traces)
    expect(repository.getSnapshot().futureBeacons).toEqual(expected.beacons)
  })

  it('keeps all Beacon and private Resonance sources out of Public Profile / Encounter payload data', async () => {
    const { repository, dates } = repositoryWithResonanceLayer()
    const wish = repository.saveStarWish('绝不能进入公开 Payload 的正文。')
    const beacon = repository.createFutureBeacon({ dateKind: 'one_year', linkedStarWishId: wish.id, note: '绝不能公开的未来记录。' })
    const resonance = repository.getSnapshot().resonanceEvents[0]
    const profile = await publicProfileService.generate(repository.getSnapshot(), dates.now().toISOString())
    const publicJson = JSON.stringify(profile)
    expect(publicJson).not.toContain(beacon.id)
    expect(publicJson).not.toContain(beacon.revealAt)
    expect(publicJson).not.toContain(beacon.note!)
    expect(publicJson).not.toContain(wish.id)
    expect(publicJson).not.toContain(wish.content)
    expect(publicJson).not.toContain(resonance.id)
    expect(publicJson).not.toContain(resonance.dailyObservationId!)
    expect(publicJson).not.toContain(resonance.artifactId ?? 'artifact:never-public')
    expect(profile.protocolVersion).toBe(1)
  })

  it('migrates V9 legacy completion as metadata while deriving real layers from data', () => {
    const { repository, dates } = repositoryWithResonanceLayer()
    repository.resetPlanetResonanceForDevelopment()
    const legacy = structuredClone(repository.getSnapshot()) as unknown as Record<string, unknown>
    legacy.schemaVersion = 9
    const legacyUniverse = legacy.universe as Record<string, unknown>
    delete legacyUniverse.legacyCompletion
    legacyUniverse.completion = 66
    delete legacy.resonanceEvents
    delete legacy.resonanceTraces
    delete legacy.resonanceEngine
    delete legacy.futureBeacons
    delete legacy.futureLayer
    const storage = new MemoryStorage()
    storage.setItem(UNIVERSE_STORAGE_KEY, JSON.stringify(legacy))
    const migrated = new UniverseRepository(storage, new DateService(() => dates.now())).getSnapshot()
    expect(migrated.schemaVersion).toBe(13)
    expect(migrated.universe.legacyCompletion).toBe(66)
    expect(worldCapabilityResolver.resolve(migrated).temporalLayerEstablished).toBe(true)
    expect(worldCapabilityResolver.resolve(migrated).resonanceLayerEstablished).toBe(false)
    expect(migrated.resonanceEngine).toMatchObject({ status: 'not_initialized', version: 1 })
    expect(migrated.resonanceEvents).toEqual([])
    expect(migrated.resonanceTraces).toEqual([])
    expect(migrated.futureLayer).toMatchObject({ status: 'not_initialized', beaconIds: [], version: 1 })
    expect(migrated.futureBeacons).toEqual([])
    expect(migrated.hiddenSignals.some((signal) => signal.state === 'decoded')).toBe(true)
  })
})
