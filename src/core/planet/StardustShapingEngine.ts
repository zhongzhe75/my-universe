import { hashSeed } from '../daily/seededRandom'
import type { MicroSatellite, StardustAllocation, StardustAllocationTargetType, StardustShapingState } from '../models/universe'

export const MICRO_SATELLITE_MINIMUM = 60
export const MICRO_SATELLITE_LIMIT = 3

export function allocatedStardust(state: StardustShapingState): number {
  return state.allocations.reduce((sum, allocation) => sum + allocation.amount, 0)
}

export function freeStardust(total: number, state: StardustShapingState): number {
  return Math.max(0, total - allocatedStardust(state))
}

export interface AllocateStardustInput {
  targetType: StardustAllocationTargetType
  targetId?: string
  coordinate?: { latitude: number; longitude: number }
  amount: number
  isPublic?: boolean
}

export class StardustShapingEngine {
  allocate(state: StardustShapingState, total: number, input: AllocateStardustInput, universeId: string, now: string): StardustAllocation {
    const amount = Math.floor(input.amount)
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Stardust amount must be a positive integer')
    if (amount > freeStardust(total, state)) throw new Error('Not enough free stardust')
    if (input.targetType === 'surface_glow' && !input.coordinate) throw new Error('Surface glow requires a coordinate')
    if (input.targetType === 'constellation_star' && !input.targetId) throw new Error('Birth star focus requires a target star')
    if (input.targetType === 'micro_satellite') {
      if (amount < MICRO_SATELLITE_MINIMUM) throw new Error(`Micro satellite requires at least ${MICRO_SATELLITE_MINIMUM} stardust`)
      if (state.microSatellites.length >= MICRO_SATELLITE_LIMIT) throw new Error('Micro satellite limit reached')
    }
    const index = state.allocations.length + 1
    const id = `stardust:${input.targetType}:${hashSeed(`${universeId}|${now}|${index}|${input.targetId ?? ''}|${input.coordinate?.latitude ?? ''}|${input.coordinate?.longitude ?? ''}` ).toString(16)}`
    const allocation: StardustAllocation = {
      id,
      targetType: input.targetType,
      ...(input.targetId ? { targetId: input.targetId } : {}),
      ...(input.coordinate ? { coordinate: { latitude: Math.max(-90, Math.min(90, input.coordinate.latitude)), longitude: ((input.coordinate.longitude + 180) % 360 + 360) % 360 - 180 } } : {}),
      amount,
      visualSeed: `${id}|shaping-visual-v1`,
      isPublic: input.isPublic ?? true,
      createdAt: now,
      updatedAt: now,
    }
    state.allocations.push(allocation)
    state.firstShapedAt ??= now
    state.version += 1
    if (allocation.targetType === 'micro_satellite') state.microSatellites.push(this.satelliteFor(allocation, state.microSatellites.length))
    return allocation
  }

  release(state: StardustShapingState, allocationId: string): number {
    const allocation = state.allocations.find((item) => item.id === allocationId)
    if (!allocation) return 0
    state.allocations = state.allocations.filter((item) => item.id !== allocationId)
    state.microSatellites = state.microSatellites.filter((item) => item.allocationId !== allocationId)
    state.version += 1
    return allocation.amount
  }

  private satelliteFor(allocation: StardustAllocation, orbitIndex: number): MicroSatellite {
    const seed = hashSeed(allocation.visualSeed)
    return {
      id: `satellite:${allocation.id}`,
      allocationId: allocation.id,
      orbitIndex,
      orbitRadius: 54 + orbitIndex * 8 + seed % 5,
      inclination: -28 + seed % 57,
      phase: (seed % 1000) / 1000,
      visualSeed: allocation.visualSeed,
      formedAt: allocation.createdAt,
    }
  }
}

export const stardustShapingEngine = new StardustShapingEngine()
