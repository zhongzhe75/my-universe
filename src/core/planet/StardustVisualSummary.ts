import type { StardustShapingState, StardustVisualSummary } from '../models/universe'

const normalized = (amount: number, scale: number): number => Math.round(Math.min(1, amount / scale) * 1000) / 1000

export function createStardustVisualSummary(state: StardustShapingState): StardustVisualSummary {
  const publicAllocations = state.allocations.filter((item) => item.isPublic)
  const ring = publicAllocations.filter((item) => item.targetType === 'dust_ring')
  const ringAmount = ring.reduce((sum, item) => sum + item.amount, 0)
  return {
    version: 1,
    birthStarFocus: publicAllocations
      .filter((item) => item.targetType === 'constellation_star' && item.targetId)
      .map((item) => ({ starId: item.targetId!, emphasis: normalized(item.amount, 100), visualSeed: item.visualSeed })),
    surfaceGlows: publicAllocations
      .filter((item) => item.targetType === 'surface_glow' && item.coordinate)
      .map((item) => ({ coordinate: structuredClone(item.coordinate!), intensity: normalized(item.amount, 90), complexity: 1 + Math.min(3, Math.floor(item.amount / 30)), visualSeed: item.visualSeed })),
    ...(ringAmount ? { dustRing: { density: normalized(ringAmount, 160), width: .18 + normalized(ringAmount, 240) * .34, visualSeed: ring.map((item) => item.visualSeed).sort().join('|') } } : {}),
    microSatellites: state.microSatellites
      .filter((satellite) => publicAllocations.some((item) => item.id === satellite.allocationId))
      .map((satellite) => ({ orbitRadius: satellite.orbitRadius, inclination: satellite.inclination, phase: satellite.phase, visualSeed: satellite.visualSeed })),
  }
}
