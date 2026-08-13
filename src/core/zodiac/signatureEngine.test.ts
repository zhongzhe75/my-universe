import { describe, expect, it, vi } from 'vitest'
import type { CalibrationAxisResult } from '../models/universe'
import { MemoryStorage } from '../../services/storage/StorageAdapter'
import { DateService } from '../../services/date/DateService'
import { UniverseRepository } from '../repository/UniverseRepository'
import { generateUniverseSignature } from './signatureEngine'
import { worldCapabilityResolver } from '../capabilities/WorldCapabilityResolver'

const axes = (value: number): CalibrationAxisResult[] => [
  'structure', 'exploration', 'detail', 'expression', 'connection', 'intuition',
].map((axisId) => ({ axisId: axisId as CalibrationAxisResult['axisId'], value }))

describe('Universe Signature v1', () => {
  it('maps identical traits to identical seed, geometry and checksum', () => {
    const first = generateUniverseSignature(axes(0.62), '2026-08-25T01:00:00.000Z')
    const second = generateUniverseSignature(axes(0.62), '2027-08-25T01:00:00.000Z')
    expect(second.seed).toBe(first.seed)
    expect(second.geometry).toEqual(first.geometry)
    expect(second.checksum).toBe(first.checksum)
  })

  it('does not depend on Math.random', () => {
    const random = vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('Math.random is forbidden') })
    expect(() => generateUniverseSignature(axes(0.4), 'now')).not.toThrow()
    expect(random).not.toHaveBeenCalled()
    random.mockRestore()
  })

  it('changes the signature when traits change', () => {
    expect(generateUniverseSignature(axes(0), 'now').checksum).not.toBe(generateUniverseSignature(axes(1), 'now').checksum)
  })

  it.each([0, 1])('keeps every extreme geometry complete and valid at %s', (value) => {
    const geometry = generateUniverseSignature(axes(value), 'now').geometry
    expect(geometry.outerNodes).toHaveLength(8)
    expect(geometry.microNodes).toHaveLength(25)
    expect(geometry.connections.length).toBeGreaterThanOrEqual(10)
    expect([...geometry.outerNodes, ...geometry.microNodes].every((node) => Number.isFinite(node.x) && Number.isFinite(node.y))).toBe(true)
    expect(geometry.orbitRadii.every((radius) => radius > 0)).toBe(true)
  })

  it('freezes Signature I after first resonance even if calibration traits later move', () => {
    const repository = new UniverseRepository(new MemoryStorage(), new DateService(() => new Date(2026, 7, 25, 9)))
    repository.completeCalibrationWithMockData()
    const first = structuredClone(repository.generateSignature().signature)
    repository.setCalibrationAxisForDevelopment('detail', 0)
    const second = repository.generateSignature().signature
    expect(second).toEqual(first)
    expect(worldCapabilityResolver.resolve(repository.getSnapshot()).zodiacResonanceEstablished).toBe(true)
    expect(repository.getSnapshot().milestones.achieved.filter((item) => item.id === 'ZODIAC_RESONANCE_ESTABLISHED')).toHaveLength(1)
  })
})
