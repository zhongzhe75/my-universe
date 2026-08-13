import { describe, expect, it } from 'vitest'
import type { CalibrationAnswer } from '../models/universe'
import {
  axisResultsToTraits,
  calculateAxisResults,
  createCoreDescription,
  getCompletedAxisCount,
  getFirstUnansweredIndex,
  withNeutralAxes,
} from './calibrationEngine'

const answer = (nodeId: string, value: number, optionId = 'x'): CalibrationAnswer => ({
  nodeId,
  optionId,
  value,
  answeredAt: '2026-08-11T00:00:00.000Z',
})

describe('calibrationEngine', () => {
  it('averages the two observations on one axis', () => {
    const results = calculateAxisResults([answer('node-01', 1), answer('node-02', 0.68)])
    expect(results).toEqual([{ axisId: 'structure', value: 0.84 }])
  })

  it('keeps partially observed axes available in real time', () => {
    expect(calculateAxisResults([answer('node-03', 0.72)])).toEqual([
      { axisId: 'exploration', value: 0.72 },
    ])
  })

  it('uses neutral values only for unobserved planet mappings', () => {
    const traits = withNeutralAxes([{ axisId: 'detail', value: 0.9 }])
    expect(traits.detail).toBe(0.9)
    expect(traits.structure).toBe(0.5)
    expect(traits.intuition).toBe(0.5)
  })

  it('converts observed axis results into profile traits', () => {
    expect(axisResultsToTraits([{ axisId: 'connection', value: 0.75 }])).toEqual({ connection: 0.75 })
  })

  it('counts an axis only after both of its nodes are answered', () => {
    expect(getCompletedAxisCount([answer('node-01', 1)])).toBe(0)
    expect(getCompletedAxisCount([answer('node-01', 1), answer('node-02', 0.6)])).toBe(1)
  })

  it('finds the first unanswered observation node', () => {
    expect(getFirstUnansweredIndex([answer('node-01', 1), answer('node-02', 0.6)])).toBe(2)
  })

  it('builds two to four restrained, deterministic profile lines', () => {
    const results = [
      { axisId: 'structure' as const, value: 0.8 },
      { axisId: 'exploration' as const, value: 0.72 },
      { axisId: 'detail' as const, value: 0.7 },
      { axisId: 'expression' as const, value: 0.3 },
      { axisId: 'connection' as const, value: 0.68 },
      { axisId: 'intuition' as const, value: 0.62 },
    ]
    const first = createCoreDescription(results)
    expect(first.length).toBeGreaterThanOrEqual(2)
    expect(first.length).toBeLessThanOrEqual(4)
    expect(createCoreDescription(results)).toEqual(first)
  })
})
