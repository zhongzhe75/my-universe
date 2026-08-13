import { beforeEach, describe, expect, it } from 'vitest'
import { DateService } from '../../services/date/DateService'
import { MemoryStorage } from '../../services/storage/StorageAdapter'
import { UniverseRepository } from '../repository/UniverseRepository'
import { canRevealStarWish, isStarWishContentVisible } from './starWishEngine'
import { worldCapabilityResolver } from '../capabilities/WorldCapabilityResolver'

describe('Star Wish', () => {
  let dates: DateService
  let repository: UniverseRepository

  beforeEach(() => {
    dates = new DateService(() => new Date(2026, 7, 24, 12))
    repository = new UniverseRepository(new MemoryStorage(), dates)
    repository.completeOwnerSetup({ displayName: '星愿观测者', birthDate: { month: 8, day: 25 }, gender: 'prefer_not_to_say' })
    repository.completeCalibrationWithMockData()
    repository.generateSignature()
  })

  it('creates, saves and restores a wish through repository persistence', () => {
    const storage = new MemoryStorage()
    repository = new UniverseRepository(storage, dates)
    repository.completeOwnerSetup({ displayName: '星愿观测者', birthDate: { month: 8, day: 25 }, gender: 'prefer_not_to_say' })
    repository.completeCalibrationWithMockData(); repository.generateSignature()
    const wish = repository.saveStarWish('希望未来的自己仍然喜欢今天的星光 ✨')
    expect(wish.status).toBe('active')
    expect(new UniverseRepository(storage, dates).getSnapshot().starWishState.wishes[0]).toEqual(wish)
  })

  it('seals until the owner birthday and reveals on that date', () => {
    const wish = repository.saveStarWish('明天再见。')
    expect(repository.sealStarWish(wish.id)).toBe(true)
    let sealed = repository.getSnapshot().starWishState.wishes[0]
    expect(sealed.revealRule?.revealOnLocalDate).toBe('2026-08-25')
    expect(isStarWishContentVisible(sealed, '2026-08-24')).toBe(false)
    expect(canRevealStarWish(sealed, '2026-08-24')).toBe(false)
    repository.setDebugDateOverride(new Date(2026, 7, 25, 12))
    sealed = repository.getSnapshot().starWishState.wishes[0]
    expect(canRevealStarWish(sealed, '2026-08-25')).toBe(true)
    expect(repository.revealStarWish(wish.id)).toBe(true)
    expect(repository.getSnapshot().starWishState.wishes[0].status).toBe('revealed')
  })

  it('initializes the unnamed star when choosing later without requiring private text', () => {
    expect(repository.initializeStarWishNode(true)).toBe(true)
    expect(repository.getSnapshot().starWishState.wishes).toEqual([])
    expect(repository.getSnapshot().starWishState.skippedAt).toBeTruthy()
    expect(worldCapabilityResolver.resolve(repository.getSnapshot()).starWishFieldEstablished).toBe(true)
  })

  it('records Zodiac Resonance and Star Wish Field formation exactly once', () => {
    repository.initializeStarWishNode(false)
    repository.initializeStarWishNode(false)
    const snapshot = repository.getSnapshot()
    expect(snapshot.milestones.achieved.filter((item) => item.id === 'ZODIAC_RESONANCE_ESTABLISHED')).toHaveLength(1)
    expect(snapshot.milestones.achieved.filter((item) => item.id === 'STAR_WISH_FIELD_ESTABLISHED')).toHaveLength(1)
    expect(worldCapabilityResolver.resolve(snapshot).starWishFieldEstablished).toBe(true)
  })
})
