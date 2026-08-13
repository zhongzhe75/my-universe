import { describe, expect, it } from 'vitest'
import { UNIVERSE_STORAGE_KEY, UniverseRepository } from '../repository/UniverseRepository'
import { TEMPORAL_TEST_NOW, temporalRepository } from './temporalTestHelpers'

describe('UniverseMomentRegistry and Schema V12 backfill', () => {
  it('records only factual significant events through one idempotent registry', () => {
    const { repository } = temporalRepository()
    const initial = repository.getSnapshot()
    expect(initial.universeMoments.map((moment) => moment.sourceType)).toEqual(expect.arrayContaining([
      'calibration_complete', 'zodiac_resonance', 'star_wish_initialized', 'spectrum_stabilized', 'surface_anchored',
    ]))
    const before = initial.universeMoments.length
    repository.updateDisplayName('不构成时间回声的显示名变化')
    expect(repository.getSnapshot().universeMoments).toHaveLength(before)
  })

  it('does not leak Star Wish text, gift tokens, local remarks or friend notes into Moments', () => {
    const { repository } = temporalRepository()
    const privateWish = '这段私密正文绝不能复制到回声'
    repository.saveStarWish(privateWish)
    const wishMoment = repository.getSnapshot().universeMoments.find((moment) => moment.sourceType === 'star_wish_created')
    expect(wishMoment).toMatchObject({ summary: '在这里留下过一条星愿。', privacy: 'private' })
    expect(JSON.stringify(wishMoment)).not.toContain(privateWish)

    const count = repository.getSnapshot().universeMoments.length
    repository.upsertPeer({ protocolVersion: 1, universeId: 'remote-private', universeFingerprint: 'AAAA-BBBB', profileRevision: 1, generatedAt: TEMPORAL_TEST_NOW, checksum: 'public-only' })
    repository.setPeerLocalRemark('remote-private', '只属于本地的备注')
    repository.forceTodayEvent('gift_token', 'I')
    repository.detectTodayEvent()
    repository.recoverTodayEvent()
    const after = repository.getSnapshot().universeMoments.slice(count)
    expect(after.some((moment) => moment.sourceType === 'celestial_event' || moment.sourceType === 'artifact_discovered')).toBe(false)
    expect(JSON.stringify(repository.getSnapshot().universeMoments)).not.toContain('只属于本地的备注')
    expect(repository.getSnapshot().universeMoments.some((moment) => moment.sourceId?.includes('gift'))).toBe(false)
  })

  it('freezes the first Spectrum snapshot when the current Spectrum later changes', () => {
    const { repository } = temporalRepository()
    const firstMoment = repository.getSnapshot().universeMoments.find((moment) => moment.sourceType === 'spectrum_stabilized')!
    const frozen = structuredClone(firstMoment.planetSnapshot)
    const candidates = repository.getSpectrumCandidates()
    repository.stabilizeSpectrum(candidates[1], 1)
    const after = repository.getSnapshot().universeMoments.filter((moment) => moment.sourceType === 'spectrum_stabilized')
    expect(after).toHaveLength(1)
    expect(after[0].planetSnapshot).toEqual(frozen)
    expect(after[0].planetSnapshot?.spectrum?.id).not.toBe(repository.getSnapshot().planetPersonalization.spectrum?.spectrum.id)
  })

  it('migrates V8 world facts into V12, backfills once and immediately schedules a Primary Echo', () => {
    const { repository, storage, dates } = temporalRepository(['ocean', 'forest'])
    const legacy = structuredClone(repository.getSnapshot()) as unknown as Record<string, any>
    legacy.schemaVersion = 8
    delete legacy.universeMoments
    delete legacy.universeEchoes
    delete legacy.hiddenSignals
    delete legacy.temporalLayer
    delete legacy.echoScheduler
    storage.setItem(UNIVERSE_STORAGE_KEY, JSON.stringify(legacy))

    const first = new UniverseRepository(storage, dates).getSnapshot()
    expect(first.schemaVersion).toBe(13)
    expect(first.universeMoments.length).toBeGreaterThanOrEqual(5)
    expect(first.universeMoments.every((moment) => moment.backfilled)).toBe(true)
    expect(first.echoScheduler.primaryEchoId).toBeTruthy()
    expect(first.universeEchoes.find((echo) => echo.id === first.echoScheduler.primaryEchoId)).toMatchObject({ state: 'latent', privacy: 'private' })
    const ids = first.universeMoments.map((moment) => moment.id)
    const second = new UniverseRepository(storage, dates).getSnapshot()
    expect(second.universeMoments.map((moment) => moment.id)).toEqual(ids)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('preserves date-only precision instead of inventing an exact time', () => {
    const { repository, storage, dates } = temporalRepository()
    const legacy = structuredClone(repository.getSnapshot()) as unknown as Record<string, any>
    legacy.schemaVersion = 8
    legacy.calibration.completedAt = undefined
    const calibrationTransition = legacy.milestones.achieved.find((item: { id: string }) => item.id === 'CALIBRATION_ESTABLISHED')
    calibrationTransition.establishedAt = '2026-08-11'
    delete legacy.universeMoments
    delete legacy.universeEchoes
    delete legacy.hiddenSignals
    delete legacy.temporalLayer
    delete legacy.echoScheduler
    storage.setItem(UNIVERSE_STORAGE_KEY, JSON.stringify(legacy))
    const migrated = new UniverseRepository(storage, dates).getSnapshot()
    expect(migrated.universeMoments.find((moment) => moment.sourceType === 'calibration_complete')).toMatchObject({
      occurredAt: '2026-08-11', localDate: '2026-08-11', datePrecision: 'date',
    })
  })
})
