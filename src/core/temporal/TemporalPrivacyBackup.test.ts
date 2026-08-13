import { describe, expect, it } from 'vitest'
import type { BackupFileGateway } from '../../services/backup/BackupFileGateway'
import { publicProfileService, PROXIMITY_PROTOCOL_VERSION } from '../identity/PublicProfileService'
import { UniverseBackupService } from '../backup/UniverseBackupService'
import { TEMPORAL_TEST_NOW, temporalRepository } from './temporalTestHelpers'

const gateway: BackupFileGateway = { async save(fileName) { return { fileName, shared: false } } }

describe('Temporal privacy and Backup V1 / Schema V12', () => {
  it('exports only abstract temporal intensity to Public Planet and increments revision only for visible changes', async () => {
    const { repository } = temporalRepository(['ocean'])
    const secretWish = '只有本地备份可以保存的星愿正文'
    repository.saveStarWish(secretWish)
    repository.upsertPeer({ protocolVersion: 1, universeId: 'private-peer', universeFingerprint: 'CCCC-DDDD', profileRevision: 1, generatedAt: TEMPORAL_TEST_NOW, checksum: 'remote' })
    repository.setPeerLocalRemark('private-peer', '绝不外发的好友备注')

    const beforeRevealRevision = repository.getSnapshot().owner!.profileRevision
    const primary = repository.primaryEcho()!
    repository.revealEcho(primary.id)
    expect(repository.getSnapshot().owner!.profileRevision).toBe(beforeRevealRevision + 1)
    repository.revealEcho(primary.id)
    expect(repository.getSnapshot().owner!.profileRevision).toBe(beforeRevealRevision + 1)

    const signal = repository.getSnapshot().hiddenSignals[0]
    repository.skipHiddenSignalToTargetForDevelopment(signal.id)
    repository.decodeHiddenSignal(signal.id)
    expect(repository.getSnapshot().owner!.profileRevision).toBe(beforeRevealRevision + 2)
    repository.decodeHiddenSignal(signal.id)
    expect(repository.getSnapshot().owner!.profileRevision).toBe(beforeRevealRevision + 2)

    const publicProfile = await publicProfileService.generate(repository.getSnapshot(), TEMPORAL_TEST_NOW)
    expect(publicProfile.protocolVersion).toBe(PROXIMITY_PROTOCOL_VERSION)
    expect(publicProfile.planet?.temporalVisualSummary).toEqual({
      echoDensityLevel: 2,
      temporalGlowSeed: repository.getSnapshot().temporalLayer.temporalGlowSeed,
    })
    const payload = JSON.stringify(publicProfile)
    expect(payload).not.toContain(secretWish)
    expect(payload).not.toContain('绝不外发的好友备注')
    expect(payload).not.toContain(repository.getSnapshot().universeMoments[0].title)
    expect(payload).not.toContain('universeMoments')
    expect(payload).not.toContain('universeEchoes')
    expect(payload).not.toContain('hiddenSignals')
    expect(payload).not.toContain('fragment')
    expect(payload).not.toContain('localRemark')
    expect(payload).not.toContain('starWishState')
  })

  it('round trips Moments, frozen snapshots, coordinates, signal, Fragment, glyph and milestones exactly', async () => {
    const { repository, storage, dates } = temporalRepository(['ocean', 'forest'])
    repository.saveStarWish('备份应保存正文，但公开快照不能保存')
    const primary = repository.primaryEcho()!
    repository.revealEcho(primary.id)
    const signal = repository.getSnapshot().hiddenSignals[0]
    repository.skipHiddenSignalToTargetForDevelopment(signal.id)
    repository.decodeHiddenSignal(signal.id)
    const expected = structuredClone(repository.getSnapshot())
    const service = new UniverseBackupService(repository, storage, dates, gateway)
    const generated = await service.generateFormalBackup()
    expect(generated.file.formatVersion).toBe(1)
    expect(generated.file.schemaVersion).toBe(13)
    expect(generated.file.appVersion).toBe('0.11.0')
    expect(generated.file.payload.universeMoments).toEqual(expected.universeMoments)
    expect(generated.file.payload.universeEchoes).toEqual(expected.universeEchoes)
    expect(generated.file.payload.hiddenSignals).toEqual(expected.hiddenSignals)
    expect(generated.file.payload.temporalLayer).toEqual(expected.temporalLayer)

    repository.clear()
    await service.restore(await service.validate(generated.text))
    const restored = repository.getSnapshot()
    expect(restored.schemaVersion).toBe(13)
    expect(restored.universeMoments).toEqual(expected.universeMoments)
    expect(restored.universeEchoes).toEqual(expected.universeEchoes)
    expect(restored.hiddenSignals).toEqual(expected.hiddenSignals)
    expect(restored.temporalLayer).toEqual(expected.temporalLayer)
    expect(restored.echoScheduler).toEqual(expected.echoScheduler)
    expect(restored.milestones).toEqual(expected.milestones)
    expect(restored.universe.legacyCompletion).toBeUndefined()
  })
})
