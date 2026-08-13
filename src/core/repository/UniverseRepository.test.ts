import { beforeEach, describe, expect, it } from 'vitest'
import { DateService } from '../../services/date/DateService'
import { MemoryStorage } from '../../services/storage/StorageAdapter'
import { UNIVERSE_STORAGE_KEY, UniverseRepository } from './UniverseRepository'

describe('UniverseRepository', () => {
  let storage: MemoryStorage
  let dates: DateService
  let repository: UniverseRepository

  beforeEach(() => {
    storage = new MemoryStorage()
    dates = new DateService(() => new Date('2026-08-11T01:00:00.000Z'))
    repository = new UniverseRepository(storage, dates)
  })

  it('exposes first-launch state before intro completion', () => {
    expect(repository.getSnapshot().app.hasCompletedIntro).toBe(false)
  })

  it('persists intro completion for returning launches', () => {
    repository.completeIntro()
    const returning = new UniverseRepository(storage, dates)
    expect(returning.getSnapshot().app.hasCompletedIntro).toBe(true)
  })

  it('records opens through the unified app state', () => {
    repository.recordOpen()
    repository.recordOpen()
    expect(repository.getSnapshot().app.openCount).toBe(2)
    expect(storage.getItem(UNIVERSE_STORAGE_KEY)).not.toBeNull()
  })

  it('keeps the legacy completion inspector isolated from current world state', () => {
    repository.setLegacyCompletionForDevelopment(125)
    expect(repository.getSnapshot().universe.legacyCompletion).toBe(99)
    repository.setLegacyCompletionForDevelopment(-5)
    expect(repository.getSnapshot().universe.legacyCompletion).toBe(0)
  })

  it('persists debug date override through the date service', () => {
    repository.setDebugDateOverride(new Date(2026, 7, 25, 12))
    expect(dates.isOwnerBirthday({ month: 8, day: 25 })).toBe(true)
    expect(repository.getSnapshot().app.debugDateOverride).not.toBeNull()
  })

  it('replay marks the full intro as pending again', () => {
    repository.completeIntro()
    repository.replayIntro()
    expect(repository.getSnapshot().app.hasCompletedIntro).toBe(false)
  })

  it('clears persisted observations and returns to a fresh universe', () => {
    repository.completeIntro()
    repository.setLegacyCompletionForDevelopment(42)
    repository.clear()
    const snapshot = repository.getSnapshot()
    expect(snapshot.app.hasCompletedIntro).toBe(false)
    expect(snapshot.universe.legacyCompletion).toBeUndefined()
  })
})
