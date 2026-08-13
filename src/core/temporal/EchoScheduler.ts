import { hashSeed, SeededRandom } from '../daily/seededRandom'
import type { PlanetCoordinate, PlanetLocation, UniverseEcho, UniverseMoment, UniverseMomentSource, UniverseSnapshot } from '../models/universe'
import { worldCapabilityResolver } from '../capabilities/WorldCapabilityResolver'

export const ECHO_ALGORITHM_VERSION = 'echo-v1' as const

const round = (value: number): number => Math.round(value * 1_000) / 1_000
const clamp = (value: number, minimum: number, maximum: number): number => Math.max(minimum, Math.min(maximum, value))
const PRIMARY_PRIORITY: Partial<Record<UniverseMomentSource, number>> = {
  calibration_complete: 0,
  zodiac_resonance: 1,
  star_wish_initialized: 2,
  first_celestial_cycle: 3,
  spectrum_stabilized: 4,
}

export function echoIdFor(universeId: string, momentId: string): string {
  return `echo:${hashSeed(`${universeId}|${momentId}|${ECHO_ALGORITHM_VERSION}`).toString(16).padStart(8, '0')}`
}

export function selectPrimaryMoment(moments: UniverseMoment[]): UniverseMoment | undefined {
  return [...moments].sort((a, b) => {
    const priority = (PRIMARY_PRIORITY[a.sourceType] ?? 100) - (PRIMARY_PRIORITY[b.sourceType] ?? 100)
    return priority || a.occurredAt.localeCompare(b.occurredAt) || a.id.localeCompare(b.id)
  })[0]
}

function surfaceAnchors(snapshot: UniverseSnapshot): PlanetLocation[] {
  return snapshot.planetLocations
    .filter((item) => item.kind === 'surface_anchor')
    .sort((a, b) => a.id.localeCompare(b.id))
}

export function deterministicEchoCoordinate(
  universeId: string,
  momentId: string,
  anchors: PlanetLocation[],
): { coordinate: PlanetCoordinate; anchorId?: string } {
  const seed = `${universeId}|${momentId}|${ECHO_ALGORITHM_VERSION}`
  const random = new SeededRandom(seed)
  const stableAnchors = [...anchors].sort((a, b) => a.id.localeCompare(b.id))
  if (stableAnchors.length) {
    const anchor = stableAnchors[Math.floor(random.next() * stableAnchors.length)]
    return {
      coordinate: {
        latitude: round(clamp(anchor.latitude + random.between(-5.2, 5.2), -82, 82)),
        longitude: round(clamp(anchor.longitude + random.between(-7.5, 7.5), -175, 175)),
      },
      anchorId: anchor.id,
    }
  }
  return {
    coordinate: {
      latitude: round(random.between(-54, 54)),
      longitude: round(random.between(-148, 148)),
    },
  }
}

export function createUniverseEcho(snapshot: UniverseSnapshot, moment: UniverseMoment): UniverseEcho {
  const universeId = snapshot.owner?.universeId ?? snapshot.profile.id
  const placement = deterministicEchoCoordinate(universeId, moment.id, surfaceAnchors(snapshot))
  return {
    id: echoIdFor(universeId, moment.id),
    momentId: moment.id,
    ...(placement.anchorId ? { anchorId: placement.anchorId } : {}),
    coordinate: placement.coordinate,
    state: 'latent',
    glyphSeed: `${universeId}|${moment.id}|${ECHO_ALGORITHM_VERSION}`,
    privacy: 'private',
    version: 1,
  }
}

export class EchoScheduler {
  reconcile(snapshot: UniverseSnapshot, scheduledAt: string): number {
    if (!snapshot.owner || !worldCapabilityResolver.resolve(snapshot).planetSurfaceEstablished || !snapshot.universeMoments.length) return 0
    const eligibleMoments = snapshot.universeMoments.filter((moment) =>
      moment.sourceType !== 'first_planet_resonance'
      && moment.sourceType !== 'first_future_beacon'
      && moment.sourceType !== 'future_beacon_opened')
    const primaryMoment = selectPrimaryMoment(eligibleMoments)
    if (!primaryMoment) return 0
    const remaining = [...eligibleMoments]
      .filter((item) => item.id !== primaryMoment.id)
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || a.id.localeCompare(b.id))
    const selected = [primaryMoment, ...remaining].slice(0, Math.max(1, snapshot.echoScheduler.maxVisibleEchoes))
    let created = 0
    for (const moment of selected) {
      if (snapshot.universeEchoes.some((echo) => echo.momentId === moment.id)) continue
      snapshot.universeEchoes.push(createUniverseEcho(snapshot, moment))
      created += 1
    }
    const primaryEcho = snapshot.universeEchoes.find((echo) => echo.momentId === primaryMoment.id)
    if (primaryEcho) snapshot.echoScheduler.primaryEchoId = primaryEcho.id
    snapshot.echoScheduler.activeEchoIds = selected
      .map((moment) => snapshot.universeEchoes.find((echo) => echo.momentId === moment.id)?.id)
      .filter((id): id is string => Boolean(id))
    if (created || !snapshot.echoScheduler.lastScheduledAt) snapshot.echoScheduler.lastScheduledAt = scheduledAt
    return created
  }
}

export const echoScheduler = new EchoScheduler()
