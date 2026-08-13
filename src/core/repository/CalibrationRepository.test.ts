import { beforeEach, describe, expect, it } from 'vitest'
import { calibrationNodes } from '../../content/calibration'
import { DateService } from '../../services/date/DateService'
import { MemoryStorage } from '../../services/storage/StorageAdapter'
import { createInitialSnapshot } from '../state/initialState'
import { worldCapabilityResolver } from '../capabilities/WorldCapabilityResolver'
import { UNIVERSE_STORAGE_KEY, UniverseRepository } from './UniverseRepository'

describe('UniverseRepository calibration flow', () => {
  let storage: MemoryStorage
  let dates: DateService
  let repository: UniverseRepository

  beforeEach(() => {
    storage = new MemoryStorage()
    dates = new DateService(() => new Date('2026-08-11T01:00:00.000Z'))
    repository = new UniverseRepository(storage, dates)
  })

  const answerNode = (index: number, optionIndex = 0) => {
    const node = calibrationNodes[index]
    return repository.answerCalibrationNode(node.id, node.options[optionIndex].id)
  }

  const answerAll = () => calibrationNodes.forEach((_, index) => answerNode(index, index % 4))

  it('starts from the unified default calibration state', () => {
    expect(repository.getSnapshot().calibration).toMatchObject({
      status: 'not_started',
      currentNodeIndex: 0,
      answers: [],
      axisResults: [],
      resultVersion: 1,
    })
  })

  it('starts calibration and records its timestamp', () => {
    repository.startCalibration()
    expect(repository.getSnapshot().calibration.status).toBe('in_progress')
    expect(repository.getSnapshot().calibration.startedAt).toBe('2026-08-11T01:00:00.000Z')
  })

  it('saves one observation without prematurely establishing calibration', () => {
    answerNode(0, 1)
    const snapshot = repository.getSnapshot()
    expect(snapshot.calibration.answers).toHaveLength(1)
    expect(snapshot.calibration.answers[0]).toMatchObject({ nodeId: 'node-01', optionId: 'b', value: 0.68 })
    expect(worldCapabilityResolver.resolve(snapshot).calibrationEstablished).toBe(false)
  })

  it('restores progress and the next node from persisted state', () => {
    answerNode(0)
    answerNode(1)
    const restored = new UniverseRepository(storage, dates)
    expect(restored.getSnapshot().calibration.answers).toHaveLength(2)
    expect(restored.getSnapshot().calibration.currentNodeIndex).toBe(2)
  })

  it('overwrites an existing answer instead of creating a duplicate', () => {
    answerNode(0, 0)
    answerNode(0, 3)
    const answers = repository.getSnapshot().calibration.answers
    expect(answers).toHaveLength(1)
    expect(answers[0]).toMatchObject({ optionId: 'd', value: 0 })
  })

  it('calculates all six axes after twelve observations', () => {
    answerAll()
    expect(repository.getSnapshot().calibration.axisResults).toHaveLength(6)
    expect(repository.getSnapshot().calibration.axisResults.map((result) => result.axisId)).toEqual([
      'structure', 'exploration', 'detail', 'expression', 'connection', 'intuition',
    ])
  })

  it('forms calibration after twelve observations', () => {
    answerAll()
    const snapshot = repository.getSnapshot()
    expect(snapshot.calibration.status).toBe('completed')
    expect(snapshot.calibration.answers).toHaveLength(12)
    expect(snapshot.calibration.completedAt).toBeDefined()
    expect(worldCapabilityResolver.resolve(snapshot).calibrationEstablished).toBe(true)
    expect(snapshot.milestones.pending).toContain('CALIBRATION_ESTABLISHED')
  })

  it('does not replay the transition when an established answer changes', () => {
    answerAll()
    repository.acknowledgeMilestone('CALIBRATION_ESTABLISHED')
    answerNode(11, 2)
    const snapshot = repository.getSnapshot()
    expect(snapshot.milestones.pending).not.toContain('CALIBRATION_ESTABLISHED')
    expect(snapshot.calibration.answers).toHaveLength(12)
  })

  it('writes normalized star-core traits and the completed planet appearance', () => {
    answerAll()
    const snapshot = repository.getSnapshot()
    expect(Object.keys(snapshot.profile.traits)).toHaveLength(6)
    expect(Object.values(snapshot.profile.traits).every((value) => value !== undefined && value >= 0 && value <= 1)).toBe(true)
    expect(snapshot.universe.planetState.appearance.calibratedAxisCount).toBe(6)
    expect(snapshot.universe.planetState.mood).toBe('luminous')
  })

  it('updates the Planet after each observed pair', () => {
    const before = repository.getSnapshot().universe.planetState.appearance
    answerNode(0, 0)
    answerNode(1, 0)
    const after = repository.getSnapshot().universe.planetState.appearance
    expect(after.calibratedAxisCount).toBe(1)
    expect(after.orbitStability).toBe(1)
    expect(after).not.toEqual(before)
  })

  it('resets calibration without clearing the rest of the installed universe', () => {
    repository.completeIntro()
    answerAll()
    repository.resetCalibration()
    const snapshot = repository.getSnapshot()
    expect(snapshot.app.hasCompletedIntro).toBe(true)
    expect(snapshot.calibration.status).toBe('not_started')
    expect(worldCapabilityResolver.resolve(snapshot).calibrationEstablished).toBe(false)
    expect(snapshot.profile.traits).toEqual({})
  })

  it('migrates a phase-one schema while preserving intro state', () => {
    const modern = createInitialSnapshot(new Date('2026-08-11T01:00:00.000Z'))
    const legacy = {
      ...modern,
      schemaVersion: 1,
      profile: { ...modern.profile, traits: [] },
      universe: {
        ...modern.universe,
        planetState: {
          mood: modern.universe.planetState.mood,
          rotationOffset: 0,
          lightLevel: 0.42,
        },
      },
      calibration: { status: 'not-started', progress: 0, answers: [], updatedAt: modern.app.installDate },
      app: {
        hasCompletedIntro: true,
        installDate: modern.app.installDate,
        lastOpenDate: modern.app.lastOpenDate,
        openCount: 3,
        developerMode: false,
        debugDateOverride: null,
      },
    }
    storage.setItem(UNIVERSE_STORAGE_KEY, JSON.stringify(legacy))
    const migrated = new UniverseRepository(storage, dates).getSnapshot()
    expect(migrated.schemaVersion).toBe(13)
    expect(migrated.owner?.setupCompleted).toBe(false)
    expect(migrated.app.hasCompletedIntro).toBe(true)
    expect(migrated.app.openCount).toBe(3)
    expect(migrated.calibration.status).toBe('not_started')
  })
})
