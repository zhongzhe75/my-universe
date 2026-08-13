import { SeededRandom } from '../daily/seededRandom'
import type { UnknownCoordinate, UniverseCoreSnapshot, UniverseSnapshot } from '../models/universe'

export const UNKNOWN_COORDINATE_ALGORITHM_VERSION = 'unknown-coordinate-v1' as const

const round = (value: number): number => Math.round(value * 1_000) / 1_000
const serial = (sequence: number): string => `${sequence}`.padStart(3, '0')

export function unknownCoordinateSeed(universeId: string, coreChecksum: string, sequence: number): string {
  return `${universeId}|${coreChecksum}|${serial(sequence)}|${UNKNOWN_COORDINATE_ALGORITHM_VERSION}`
}

export function createUnknownCoordinate(
  source: UniverseSnapshot,
  core: UniverseCoreSnapshot,
  createdAt: string,
  debugGenerated = false,
): UnknownCoordinate {
  if (!source.owner) throw new Error('Owner identity is required before unknown-coordinate detection')
  const sequence = source.unknownCoordinates.length + 1
  const seed = unknownCoordinateSeed(source.owner.universeId, core.checksum, sequence)
  const random = new SeededRandom(seed)
  const angle = round(random.between(0, 360))
  const distance = round(random.between(1.65, 1.92))
  const radians = angle * Math.PI / 180
  return {
    id: `unknown-coordinate:${source.owner.universeId}:${serial(sequence)}`,
    designation: `Unknown Coordinate ${serial(sequence)}`,
    universeId: source.owner.universeId,
    seed,
    sourceCoreChecksum: core.checksum,
    coordinate: {
      angle,
      distance,
      x: round(50 + Math.cos(radians) * distance * 24),
      y: round(50 + Math.sin(radians) * distance * 24),
    },
    state: 'latent',
    activity: 'active',
    trackingProgress: 0,
    createdAt,
    privacy: 'private',
    version: 1,
    ...(debugGenerated ? { debugGenerated: true } : {}),
  }
}

export class UnknownCoordinateEngine {
  ensure(source: UniverseSnapshot, createdAt: string, debugGenerated = false): UnknownCoordinate | undefined {
    if (source.unknownCoordinates.length) return source.unknownCoordinates[0]
    const core = source.universeCore.primaryCoreId
      ? source.universeCoreSnapshots.find((item) => item.id === source.universeCore.primaryCoreId)
      : source.universeCoreSnapshots[0]
    if (!core || source.universeCore.status !== 'stabilized') return undefined
    const coordinate = createUnknownCoordinate(source, core, createdAt, debugGenerated)
    source.unknownCoordinates.push(coordinate)
    return coordinate
  }

  detect(coordinate: UnknownCoordinate, detectedAt: string): boolean {
    if (coordinate.state !== 'latent') return false
    coordinate.state = 'detected'
    coordinate.activity = 'active'
    coordinate.detectedAt = detectedAt
    coordinate.version += 1
    return true
  }

  advance(coordinate: UnknownCoordinate, observedAt: string): number {
    if (coordinate.state === 'stabilized') return coordinate.trackingProgress
    coordinate.detectedAt ??= observedAt
    coordinate.state = 'tracking'
    coordinate.activity = 'active'
    coordinate.trackingProgress = Math.min(3, coordinate.trackingProgress + 1)
    coordinate.version += 1
    return coordinate.trackingProgress
  }

  stabilize(coordinate: UnknownCoordinate, stabilizedAt: string): boolean {
    if (coordinate.state === 'stabilized' || coordinate.trackingProgress < 3) return false
    coordinate.state = 'stabilized'
    coordinate.activity = 'quiet'
    coordinate.stabilizedAt = stabilizedAt
    coordinate.version += 1
    return true
  }

  reactivate(coordinate: UnknownCoordinate, reactivatedAt: string): boolean {
    if (coordinate.state !== 'stabilized' || coordinate.activity === 'active') return false
    coordinate.activity = 'active'
    coordinate.reactivatedAt = reactivatedAt
    coordinate.version += 1
    return true
  }
}

export const unknownCoordinateEngine = new UnknownCoordinateEngine()
