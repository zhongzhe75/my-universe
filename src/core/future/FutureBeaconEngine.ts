import { hashSeed, SeededRandom } from '../daily/seededRandom'
import type {
  FutureBeacon,
  OwnerBirthDate,
  StarCoordinate,
  UniverseSnapshot,
} from '../models/universe'
import { createHistoricalPlanetSnapshot } from '../temporal/historicalPlanetSnapshot'

export const FUTURE_BEACON_ALGORITHM_VERSION = 'future-beacon-v1' as const
export type FutureBeaconDateKind = 'next_birthday' | 'one_month' | 'one_year' | 'custom'

const round = (value: number): number => Math.round(value * 1_000) / 1_000

export function localDateString(date: Date): string {
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseLocalDate(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) throw new Error('Invalid future beacon date')
  const year = Number(match[1]); const month = Number(match[2]); const day = Number(match[3])
  const date = new Date(year, month - 1, day, 12, 0, 0, 0)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    throw new Error('Invalid future beacon date')
  }
  return date
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate()
}

function shiftedMonth(now: Date, months: number): Date {
  const absoluteMonth = now.getFullYear() * 12 + now.getMonth() + months
  const year = Math.floor(absoluteMonth / 12)
  const month = absoluteMonth % 12
  const day = Math.min(now.getDate(), daysInMonth(year, month))
  return new Date(year, month, day, 12, 0, 0, 0)
}

function nextBirthday(now: Date, birthDate: Pick<OwnerBirthDate, 'month' | 'day'>): Date {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0)
  const forYear = (year: number) => {
    const month = birthDate.month - 1
    const day = Math.min(birthDate.day, daysInMonth(year, month))
    return new Date(year, month, day, 12, 0, 0, 0)
  }
  const candidate = forYear(start.getFullYear())
  return candidate > start ? candidate : forYear(start.getFullYear() + 1)
}

export function resolveFutureBeaconDate(
  kind: FutureBeaconDateKind,
  now: Date,
  birthDate: Pick<OwnerBirthDate, 'month' | 'day'>,
  customLocalDate?: string,
): Date {
  if (kind === 'next_birthday') return nextBirthday(now, birthDate)
  if (kind === 'one_month') return shiftedMonth(now, 1)
  if (kind === 'one_year') return shiftedMonth(now, 12)
  if (!customLocalDate) throw new Error('A custom future date is required')
  const custom = parseLocalDate(customLocalDate)
  if (localDateString(custom) <= localDateString(now)) throw new Error('Future beacon date must be in the future')
  return custom
}

export function daysUntilReveal(beacon: FutureBeacon, now: Date): number {
  const current = parseLocalDate(localDateString(now))
  const reveal = parseLocalDate(localDateString(new Date(beacon.revealAt)))
  return Math.max(0, Math.ceil((reveal.getTime() - current.getTime()) / 86_400_000))
}

function coordinateFor(universeId: string, beaconId: string, checksum: string): StarCoordinate {
  const seed = `${universeId}|${beaconId}|${checksum}|${FUTURE_BEACON_ALGORITHM_VERSION}`
  const random = new SeededRandom(seed)
  const angle = round(random.between(0, 360))
  const distance = round(random.between(1.08, 1.42))
  const radians = angle * Math.PI / 180
  return {
    angle,
    distance,
    x: round(50 + Math.cos(radians) * distance * 34),
    y: round(50 + Math.sin(radians) * distance * 34),
  }
}

export interface CreateFutureBeaconOptions {
  revealAt: Date
  createdAt: string
  createdLocalDate: string
  linkedStarWishId?: string
  note?: string
  debugGenerated?: boolean
}

export class FutureBeaconEngine {
  create(snapshot: UniverseSnapshot, options: CreateFutureBeaconOptions): FutureBeacon {
    if (!snapshot.owner) throw new Error('Owner identity is required before creating a Future Beacon')
    if (options.createdLocalDate >= localDateString(options.revealAt)) throw new Error('Future beacon date must be in the future')
    const signature = [...snapshot.signatures].reverse().find((item) => item.status !== 'archived')
      ?? snapshot.signatures.at(-1)
    if (!signature) throw new Error('Universe signature is required before creating a Future Beacon')
    if (options.linkedStarWishId && !snapshot.starWishState.wishes.some((wish) => wish.id === options.linkedStarWishId)) {
      throw new Error('Linked Star Wish was not found')
    }
    const normalizedNote = options.note?.trim()
    if (normalizedNote && Array.from(normalizedNote).length > 1_000) throw new Error('Future beacon note is too long')
    const sequence = snapshot.futureBeacons.length + 1
    const idSeed = `${snapshot.owner.universeId}|${options.createdAt}|${sequence}|future-beacon-id-v1`
    const id = `future-beacon:${hashSeed(idSeed).toString(16).padStart(8, '0')}`
    const beacon: FutureBeacon = {
      id,
      createdAt: options.createdAt,
      createdLocalDate: options.createdLocalDate,
      revealAt: options.revealAt.toISOString(),
      sourceSignatureChecksum: signature.checksum,
      sourcePlanetSnapshot: createHistoricalPlanetSnapshot(snapshot, {
        generatedAt: options.createdAt,
        signature,
      }),
      ...(options.linkedStarWishId ? { linkedStarWishId: options.linkedStarWishId } : {}),
      ...(normalizedNote ? { note: normalizedNote } : {}),
      coordinate: coordinateFor(snapshot.owner.universeId, id, signature.checksum),
      state: 'active',
      version: 1,
      ...(options.debugGenerated ? { debugGenerated: true } : {}),
    }
    snapshot.futureBeacons.push(beacon)
    snapshot.futureLayer.status = 'established'
    snapshot.futureLayer.establishedAt ??= options.createdAt
    snapshot.futureLayer.beaconIds.push(beacon.id)
    snapshot.futureLayer.version += 1
    return beacon
  }

  reconcile(snapshot: UniverseSnapshot, now: Date): number {
    let changed = 0
    for (const beacon of snapshot.futureBeacons) {
      if (beacon.state === 'opened') continue
      const next = now.getTime() >= new Date(beacon.revealAt).getTime()
        ? 'arrived'
        : daysUntilReveal(beacon, now) <= 30
          ? 'approaching'
          : 'active'
      if (beacon.state !== next) {
        beacon.state = next
        changed += 1
      }
    }
    const expectedIds = snapshot.futureBeacons.map((beacon) => beacon.id)
    if (JSON.stringify(snapshot.futureLayer.beaconIds) !== JSON.stringify(expectedIds)) {
      snapshot.futureLayer.beaconIds = expectedIds
      changed += 1
    }
    const expectedStatus = expectedIds.length ? 'established' : 'not_initialized'
    if (snapshot.futureLayer.status !== expectedStatus) {
      snapshot.futureLayer.status = expectedStatus
      changed += 1
    }
    if (changed) {
      snapshot.futureLayer.version += 1
      snapshot.futureLayer.lastReconciledAt = now.toISOString()
    }
    return changed
  }

  open(snapshot: UniverseSnapshot, beaconId: string, openedAt: string): boolean {
    const beacon = snapshot.futureBeacons.find((item) => item.id === beaconId)
    if (!beacon || beacon.state === 'opened') return false
    if (beacon.state !== 'arrived') return false
    beacon.state = 'opened'
    beacon.openedAt = openedAt
    snapshot.futureLayer.version += 1
    return true
  }
}

export const futureBeaconEngine = new FutureBeaconEngine()
