import { calibrationAxes, calibrationNodes, calibrationSummaryRules } from '../../content/calibration'
import type {
  CalibrationAnswer,
  CalibrationAxisId,
  CalibrationAxisResult,
  CalibrationTraits,
} from '../models/universe'

const clamp = (value: number): number => Math.min(1, Math.max(0, value))
const round = (value: number): number => Math.round(value * 10_000) / 10_000

export function calculateAxisResults(answers: CalibrationAnswer[]): CalibrationAxisResult[] {
  return calibrationAxes.flatMap((axis) => {
    const nodeIds = calibrationNodes.filter((node) => node.axis === axis.id).map((node) => node.id)
    const values = answers.filter((answer) => nodeIds.includes(answer.nodeId)).map((answer) => clamp(answer.value))
    if (values.length === 0) return []
    return [{ axisId: axis.id, value: round(values.reduce((sum, value) => sum + value, 0) / values.length) }]
  })
}

export function axisResultsToTraits(results: CalibrationAxisResult[]): Partial<CalibrationTraits> {
  return Object.fromEntries(results.map((result) => [result.axisId, result.value])) as Partial<CalibrationTraits>
}

export function withNeutralAxes(results: CalibrationAxisResult[]): CalibrationTraits {
  const observed = axisResultsToTraits(results)
  return Object.fromEntries(
    calibrationAxes.map((axis) => [axis.id, observed[axis.id] ?? 0.5]),
  ) as CalibrationTraits
}

export function getCompletedAxisCount(answers: CalibrationAnswer[]): number {
  const answeredIds = new Set(answers.map((answer) => answer.nodeId))
  return calibrationAxes.filter((axis) => {
    const nodes = calibrationNodes.filter((node) => node.axis === axis.id)
    return nodes.every((node) => answeredIds.has(node.id))
  }).length
}

export function getFirstUnansweredIndex(answers: CalibrationAnswer[]): number {
  const answeredIds = new Set(answers.map((answer) => answer.nodeId))
  const index = calibrationNodes.findIndex((node) => !answeredIds.has(node.id))
  return index === -1 ? calibrationNodes.length - 1 : index
}

export function createCoreDescription(results: CalibrationAxisResult[]): string[] {
  const traits = withNeutralAxes(results)
  const matchedRules = calibrationSummaryRules
    .filter((rule) => rule.conditions.every((condition) => {
      const value = traits[condition.axisId]
      return condition.direction === 'high' ? value >= condition.threshold : value <= condition.threshold
    }))
    .map((rule) => rule.text)

  const axisStatements = calibrationAxes
    .map((axis) => {
      const value = traits[axis.id]
      const text = value < 0.42
        ? axis.descriptions.low
        : value > 0.58
          ? axis.descriptions.high
          : axis.descriptions.balanced
      return { text, strength: Math.abs(value - 0.5) }
    })
    .sort((a, b) => b.strength - a.strength)
    .map(({ text }) => text)

  return [...new Set([...matchedRules.slice(0, 1), ...axisStatements])].slice(0, 3)
}

export function getAxisValue(results: CalibrationAxisResult[], axisId: CalibrationAxisId): number {
  return results.find((result) => result.axisId === axisId)?.value ?? 0.5
}

export function createMockCalibrationChoices(): Array<{ nodeId: string; optionId: string }> {
  const preferredIndexes = [1, 2, 2, 1, 2, 2, 1, 2, 2, 1, 2, 1]
  return calibrationNodes.map((node, index) => ({
    nodeId: node.id,
    optionId: node.options[preferredIndexes[index]].id,
  }))
}
