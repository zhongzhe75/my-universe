import { beforeEach, describe, expect, it } from 'vitest'
import { DateService } from '../../services/date/DateService'
import type { BackupFileGateway, SavedBackupFile } from '../../services/backup/BackupFileGateway'
import { MemoryStorage } from '../../services/storage/StorageAdapter'
import { UniverseBackupService } from '../backup/UniverseBackupService'
import { publicProfileService } from '../identity/PublicProfileService'
import { UniverseRepository } from './UniverseRepository'
import { worldCapabilityResolver } from '../capabilities/WorldCapabilityResolver'

class NullGateway implements BackupFileGateway {
  async save(fileName: string): Promise<SavedBackupFile> { return { fileName, shared: false } }
}

describe('Planet personalization repository', () => {
  let storage: MemoryStorage
  let dates: DateService
  let repository: UniverseRepository

  beforeEach(() => {
    storage = new MemoryStorage()
    dates = new DateService(() => new Date('2026-08-11T08:00:00.000Z'))
    repository = new UniverseRepository(storage, dates)
    repository.completeOwnerSetup({ displayName: 'Aster', birthDate: { month: 8, day: 25 }, gender: 'female' })
  })

  it('persists a spectrum, increments revision for changes, and never repeats its milestone', () => {
    const candidates = repository.getSpectrumCandidates()
    expect(repository.stabilizeSpectrum(candidates[0], 0)).toBe(true)
    expect(repository.getSnapshot()).toMatchObject({ owner: { profileRevision: 2 }, planetPersonalization: { status: 'spectrum_stable', spectrum: { spectrum: candidates[0] } } })
    expect(worldCapabilityResolver.resolve(repository.getSnapshot()).planetSpectrumEstablished).toBe(true)
    expect(repository.stabilizeSpectrum(candidates[0], 0)).toBe(false)
    expect(repository.getSnapshot().owner?.profileRevision).toBe(2)
    expect(repository.stabilizeSpectrum(candidates[1], 1)).toBe(true)
    expect(repository.getSnapshot().owner?.profileRevision).toBe(3)
    expect(repository.getSnapshot().milestones.achieved.filter((item) => item.id === 'PLANET_SPECTRUM_ESTABLISHED')).toHaveLength(1)
    expect(new UniverseRepository(storage, dates).getSnapshot().planetPersonalization.spectrum?.spectrum).toEqual(candidates[1])
  })

  it('accepts zero, one and three motifs, but rejects more than three', () => {
    repository.stabilizeSpectrum(null)
    let revision = repository.getSnapshot().owner!.profileRevision
    expect(repository.setSurfaceMotifs([])).toBe(true)
    expect(repository.getSnapshot()).toMatchObject({ planetPersonalization: { status: 'surface_anchored', surfaceMotifs: [] } })
    expect(worldCapabilityResolver.resolve(repository.getSnapshot()).planetSurfaceEstablished).toBe(true)
    expect(repository.getSnapshot().owner!.profileRevision).toBe(++revision)
    expect(repository.setSurfaceMotifs(['ocean'])).toBe(true)
    expect(repository.getSnapshot().planetLocations.filter((item) => item.kind === 'surface_anchor')).toHaveLength(1)
    expect(repository.getSnapshot().owner!.profileRevision).toBe(++revision)
    expect(repository.setSurfaceMotifs(['ocean', 'forest', 'city_lights'])).toBe(true)
    expect(repository.getSnapshot().planetLocations.filter((item) => item.kind === 'surface_anchor')).toHaveLength(3)
    expect(repository.getSnapshot().owner!.profileRevision).toBe(++revision)
    expect(() => repository.setSurfaceMotifs(['ocean', 'forest', 'city_lights', 'snow'])).toThrow(/maximum of 3/i)
    expect(repository.getSnapshot().owner!.profileRevision).toBe(revision)
    expect(repository.getSnapshot().planetPersonalization.surfaceMotifs).toHaveLength(3)
    expect(repository.getSnapshot().milestones.achieved.filter((item) => item.id === 'PLANET_SURFACE_ESTABLISHED')).toHaveLength(1)
  })

  it('keeps anchor coordinates and a renamed local place stable without changing public revision', async () => {
    repository.stabilizeSpectrum(repository.getSpectrumCandidates()[0], 0)
    repository.setSurfaceMotifs(['ocean', 'forest', 'city_lights'])
    const before = repository.getSnapshot()
    const ocean = before.planetLocations.find((item) => item.motifId === 'ocean')!
    const revision = before.owner!.profileRevision
    repository.renameSurfaceAnchor(ocean.id, '摸鱼海')
    expect(repository.getSnapshot().owner!.profileRevision).toBe(revision)

    const reloaded = new UniverseRepository(storage, dates).getSnapshot()
    expect(reloaded.planetLocations.find((item) => item.id === ocean.id)).toMatchObject({ localName: '摸鱼海', latitude: ocean.latitude, longitude: ocean.longitude, isPublic: false })
    const publicProfile = await publicProfileService.generate(reloaded, '2026-08-11T08:00:00.000Z')
    expect(publicProfile.planet).toMatchObject({ snapshotVersion: 3, spectrum: before.planetPersonalization.spectrum?.spectrum, surfaceVisualSummary: { initialized: true }, temporalVisualSummary: { echoDensityLevel: 0, temporalGlowSeed: '' } })
    expect(publicProfile.planet?.surfaceVisualSummary?.motifs.map((item) => item.motifId)).toEqual(['ocean', 'forest', 'city_lights'])
    expect(JSON.stringify(publicProfile)).not.toContain('摸鱼海')
    expect(JSON.stringify(publicProfile)).not.toContain('localName')
  })

  it('round trips spectrum, motifs, locations, private names and transitions through Backup Format V1 / Schema V12', async () => {
    repository.stabilizeSpectrum(repository.getSpectrumCandidates()[2], 2)
    repository.setSurfaceMotifs(['ocean', 'snow'])
    const ocean = repository.getSnapshot().planetLocations.find((item) => item.motifId === 'ocean')!
    repository.renameSurfaceAnchor(ocean.id, '蓝海')
    const before = structuredClone(repository.getSnapshot())
    const service = new UniverseBackupService(repository, storage, dates, new NullGateway())
    const backup = await service.generateFormalBackup()
    expect(backup.file.formatVersion).toBe(1)
    expect(backup.file.schemaVersion).toBe(13)
    repository.clear()
    await service.restore(await service.validate(backup.text))
    const restored = repository.getSnapshot()
    expect(restored.planetPersonalization).toEqual(before.planetPersonalization)
    expect(restored.planetLocations).toEqual(before.planetLocations)
    expect(restored.milestones).toEqual(before.milestones)
  })

  it('round trips shaping and increments revision only for public visible changes', async () => {
    repository.addStardustForDevelopment(220)
    const initialRevision = repository.getSnapshot().owner!.profileRevision
    const publicGlow = repository.allocateStardust({ targetType: 'surface_glow', coordinate: { latitude: 8, longitude: 22 }, amount: 40, isPublic: true })
    expect(repository.getSnapshot().owner!.profileRevision).toBe(initialRevision + 1)
    repository.allocateStardust({ targetType: 'surface_glow', coordinate: { latitude: -8, longitude: -22 }, amount: 30, isPublic: false })
    expect(repository.getSnapshot().owner!.profileRevision).toBe(initialRevision + 1)
    repository.allocateStardust({ targetType: 'micro_satellite', amount: 60, isPublic: true })
    const before = structuredClone(repository.getSnapshot().stardustShaping)
    const service = new UniverseBackupService(repository, storage, dates, new NullGateway())
    const backup = await service.generateFormalBackup()
    repository.clear()
    await service.restore(await service.validate(backup.text))
    expect(repository.getSnapshot().stardustShaping).toEqual(before)
    expect(repository.releaseStardustAllocation(publicGlow.id)).toBe(40)
  })

  it('publishes only an abstract shaping summary', async () => {
    repository.addStardustForDevelopment(100)
    repository.allocateStardust({ targetType: 'surface_glow', coordinate: { latitude: 1, longitude: 2 }, amount: 42, isPublic: true })
    const profile = await publicProfileService.generate(repository.getSnapshot(), '2026-08-11T08:00:00.000Z')
    const summary = profile.planet?.stardustVisualSummary
    const visual = JSON.stringify(summary)
    expect(summary?.surfaceGlows).toHaveLength(1)
    expect(summary?.surfaceGlows[0].intensity).toBeCloseTo(42 / 90, 3)
    expect(summary?.surfaceGlows[0]).not.toHaveProperty('amount')
    expect(summary).not.toHaveProperty('allocations')
    expect(visual).not.toContain('"amount"')
    expect(JSON.stringify(profile)).not.toContain('freeStardust')
    expect(JSON.stringify(profile)).not.toContain('allocations')
  })
})
