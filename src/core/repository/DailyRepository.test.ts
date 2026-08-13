import { beforeEach, describe, expect, it } from 'vitest'
import { DateService } from '../../services/date/DateService'
import { MemoryStorage } from '../../services/storage/StorageAdapter'
import { UniverseRepository } from './UniverseRepository'
import { worldCapabilityResolver } from '../capabilities/WorldCapabilityResolver'

describe('UniverseRepository daily celestial cycle', () => {
  let storage: MemoryStorage
  let dates: DateService
  let repository: UniverseRepository

  beforeEach(() => {
    storage = new MemoryStorage()
    dates = new DateService(() => new Date(2026, 7, 11, 9, 0))
    repository = new UniverseRepository(storage, dates)
    repository.completeCalibrationWithMockData()
    repository.acknowledgeMilestone('CALIBRATION_ESTABLISHED')
  })

  function readDetectRecover() {
    repository.viewTodayObservation()
    expect(repository.detectTodayEvent()).toBe(true)
    expect(repository.recoverTodayEvent()).toBe(true)
  }

  it('generates only one observation and event for a local date', () => {
    const first = repository.ensureTodayCycle()
    const second = repository.ensureTodayCycle()
    expect(first.observation).toEqual(second.observation)
    expect(repository.getSnapshot().dailyObservations).toHaveLength(1)
    expect(repository.getSnapshot().celestialEvents).toHaveLength(1)
  })

  it('keeps today frozen after traits change', () => {
    const before = structuredClone(repository.ensureTodayCycle().observation)
    repository.setCalibrationAxisForDevelopment('exploration', 1)
    expect(repository.ensureTodayCycle().observation).toEqual(before)
  })

  it('uses the new profile for a date that has not yet been generated', () => {
    const today = repository.ensureTodayCycle().observation
    repository.setCalibrationAxisForDevelopment('exploration', 1)
    repository.setDebugDateOverride(new Date(2026, 7, 12, 12))
    const tomorrow = repository.ensureTodayCycle().observation
    expect(tomorrow.localDate).toBe('2026-08-12')
    expect(tomorrow.seed).not.toBe(today.seed)
    expect(repository.getSnapshot().dailyObservations).toHaveLength(2)
  })

  it('persists the same event after an app restart', () => {
    repository.ensureTodayCycle()
    repository.detectTodayEvent()
    const restored = new UniverseRepository(storage, dates)
    expect(restored.ensureTodayCycle().event.status).toBe('detected')
    expect(restored.getSnapshot().celestialEvents).toHaveLength(1)
  })

  it('does not grant a recovered event twice', () => {
    repository.ensureTodayCycle()
    repository.forceTodayEvent('stardust', 'I')
    readDetectRecover()
    const stardust = repository.getSnapshot().universe.stardust
    expect(repository.recoverTodayEvent()).toBe(false)
    expect(repository.getSnapshot().universe.stardust).toBe(stardust)
  })

  it('adds deterministic stardust to the universe', () => {
    repository.ensureTodayCycle()
    repository.forceTodayEvent('stardust', 'II')
    readDetectRecover()
    const snapshot = repository.getSnapshot()
    expect(snapshot.universe.stardust).toBe((snapshot.celestialEvents[0].stardustAmount ?? 0) + (snapshot.celestialEvents[0].residualStardust ?? 0))
    expect(snapshot.universe.stardust).toBeGreaterThan(0)
  })

  it('settles residual stardust for every event type once per local date', () => {
    for (const type of ['message', 'artifact', 'micro_mission', 'gift_token'] as const) {
      const day = 11 + repository.getSnapshot().celestialEvents.length
      repository.setDebugDateOverride(new Date(2026, 7, day, 12))
      repository.ensureTodayCycle()
      repository.forceTodayEvent(type, type === 'gift_token' ? 'III' : 'II')
      const before = repository.getSnapshot().universe.stardust
      readDetectRecover()
      const event = repository.getSnapshot().celestialEvents.find((item) => item.localDate === dates.toLocalDateString())!
      expect(event.residualStardust).toBeGreaterThanOrEqual(6)
      expect(event.residualClaimedAt).toBeTruthy()
      expect(repository.getSnapshot().universe.stardust - before).toBe(event.residualStardust)
      expect(repository.recoverTodayEvent()).toBe(false)
    }
  })

  it('allows a new claim tomorrow and never backfills a skipped date', () => {
    repository.setDebugDateOverride(new Date(2026, 7, 13, 12))
    repository.ensureTodayCycle(); repository.forceTodayEvent('message', 'I'); readDetectRecover()
    const firstTotal = repository.getSnapshot().universe.stardust
    repository.setDebugDateOverride(new Date(2026, 7, 15, 12))
    repository.ensureTodayCycle(); repository.forceTodayEvent('message', 'I'); readDetectRecover()
    expect(repository.getSnapshot().universe.stardust).toBeGreaterThan(firstTotal)
    expect(repository.getSnapshot().dailyObservations.some((item) => item.localDate === '2026-08-14')).toBe(false)
  })

  it('does not collect the same gift token twice across dates', () => {
    repository.ensureTodayCycle()
    repository.forceTodayEvent('gift_token', 'III')
    readDetectRecover()
    repository.setDebugDateOverride(new Date(2026, 7, 12, 12))
    repository.ensureTodayCycle()
    repository.forceTodayEvent('gift_token', 'III')
    readDetectRecover()
    expect(repository.getSnapshot().collections.giftTokens).toHaveLength(1)
  })

  it('writes an artifact into collection, discovered stars and history', () => {
    repository.ensureTodayCycle()
    repository.forceTodayEvent('artifact', 'II')
    readDetectRecover()
    const snapshot = repository.getSnapshot()
    expect(snapshot.collections.artifacts).toHaveLength(1)
    expect(snapshot.universe.discoveredStars.some((item) => item.startsWith('artifact:'))).toBe(true)
    expect(snapshot.celestialEvents[0].status).toBe('recovered')
  })

  it('records the daily celestial transition exactly once', () => {
    repository.ensureTodayCycle()
    readDetectRecover()
    let snapshot = repository.getSnapshot()
    expect(worldCapabilityResolver.resolve(snapshot).dailyCelestialEstablished).toBe(true)
    expect(snapshot.milestones.pending).toContain('DAILY_CELESTIAL_ESTABLISHED')
    expect(snapshot.milestones.achieved.filter((item) => item.id === 'DAILY_CELESTIAL_ESTABLISHED')).toHaveLength(1)
    repository.acknowledgeMilestone('DAILY_CELESTIAL_ESTABLISHED')
    repository.viewTodayObservation()
    snapshot = new UniverseRepository(storage, dates).getSnapshot()
    expect(worldCapabilityResolver.resolve(snapshot).dailyCelestialEstablished).toBe(true)
    expect(snapshot.milestones.pending).not.toContain('DAILY_CELESTIAL_ESTABLISHED')
    expect(snapshot.milestones.achieved.filter((item) => item.id === 'DAILY_CELESTIAL_ESTABLISHED')).toHaveLength(1)
  })

  it('regenerates only through the explicit development path', () => {
    repository.ensureTodayCycle()
    repository.forceTodayEvent('stardust', 'I')
    readDetectRecover()
    expect(repository.getSnapshot().universe.stardust).toBeGreaterThan(0)
    repository.regenerateToday(true)
    const snapshot = repository.getSnapshot()
    expect(snapshot.dailyObservations).toHaveLength(1)
    expect(snapshot.celestialEvents).toHaveLength(1)
    expect(snapshot.celestialEvents[0].status).toBe('undiscovered')
    expect(snapshot.universe.stardust).toBe(0)
  })
})
