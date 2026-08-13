import { hashSeed, SeededRandom } from '../daily/seededRandom'
import type {
  CollectedArtifact,
  DailySkyState,
  PlanetCoordinate,
  PlanetLocation,
  PlanetResonanceEvent,
  ResonanceKind,
  ResonanceTrace,
  ResonanceVisualState,
  UniverseSnapshot,
} from '../models/universe'
import { worldCapabilityResolver } from '../capabilities/WorldCapabilityResolver'

export const PLANET_RESONANCE_ALGORITHM_VERSION = 'resonance-v1' as const
export const OCCASIONAL_RESONANCE_SCHEDULE_VERSION = 'resonance-schedule-v1' as const

export function shouldScheduleOccasionalResonance(universeId: string, localDate: string): boolean {
  return hashSeed(`${universeId}|${localDate}|${OCCASIONAL_RESONANCE_SCHEDULE_VERSION}`) % 5 === 0
}

const NEUTRAL_DAILY_SKY: DailySkyState = {
  starDensityModifier: 1,
  dustActivityModifier: 1,
  auroraModifier: 1,
  cloudDriftModifier: 1,
  distantLightModifier: 1,
  meteorActivityModifier: 1,
  atmospherePulseModifier: 1,
}

const round = (value: number): number => Math.round(value * 1_000) / 1_000
const clamp = (value: number, minimum = 0, maximum = 1): number => Math.max(minimum, Math.min(maximum, value))

function primaryAnchor(snapshot: UniverseSnapshot): PlanetLocation | undefined {
  return snapshot.planetLocations
    .filter((item) => item.kind === 'surface_anchor')
    .sort((left, right) => left.id.localeCompare(right.id))[0]
}

function temporalEchoId(snapshot: UniverseSnapshot): string | undefined {
  const decodedSource = snapshot.hiddenSignals
    .filter((signal) => signal.state === 'decoded')
    .flatMap((signal) => signal.sourceEchoIds)
    .sort()[0]
  if (decodedSource) return decodedSource
  return snapshot.universeEchoes
    .filter((echo) => echo.state === 'revealed')
    .sort((left, right) => left.id.localeCompare(right.id))[0]?.id
}

function temporalState(snapshot: UniverseSnapshot, echoId?: string): string {
  const glyphs = snapshot.temporalLayer.glyphs.map((glyph) => glyph.seed).sort().join(',') || 'glyph:none'
  return `${snapshot.temporalLayer.echoDensityLevel}|${echoId ?? 'echo:none'}|${glyphs}`
}

function selectArtifact(
  artifacts: CollectedArtifact[],
  seed: string,
  kind: ResonanceKind,
): CollectedArtifact | undefined {
  return [...artifacts].sort((left, right) => {
    const rightScore = hashSeed(`${seed}|${right.id}|${kind}|artifact-response-v1`)
    const leftScore = hashSeed(`${seed}|${left.id}|${kind}|artifact-response-v1`)
    return rightScore - leftScore || left.id.localeCompare(right.id)
  })[0]
}

function selectKind(
  snapshot: UniverseSnapshot,
  sky: DailySkyState,
  random: SeededRandom,
  hasAnchor: boolean,
  hasEcho: boolean,
  hasArtifact: boolean,
): ResonanceKind {
  const scores: Record<ResonanceKind, number> = {
    light: sky.auroraModifier * .72 + sky.distantLightModifier * .38 + (hasArtifact ? .18 : 0),
    atmosphere: sky.dustActivityModifier * .42 + sky.cloudDriftModifier * .36 + sky.atmospherePulseModifier * .48,
    surface: (hasAnchor ? 1.05 : .16) + snapshot.universe.planetState.appearance.surfaceDetail * .45,
    temporal: (hasEcho ? 1.08 : .12) + snapshot.temporalLayer.echoDensityLevel * .2,
  }
  const kinds: ResonanceKind[] = ['light', 'atmosphere', 'surface', 'temporal']
  return kinds
    .map((kind) => ({ kind, score: scores[kind] + random.between(0, .28) }))
    .sort((left, right) => right.score - left.score || left.kind.localeCompare(right.kind))[0].kind
}

function visualState(
  snapshot: UniverseSnapshot,
  sky: DailySkyState,
  kind: ResonanceKind,
  random: SeededRandom,
  artifactBoost: number,
  hasAnchor: boolean,
  hasEcho: boolean,
): ResonanceVisualState {
  const spectrumHue = snapshot.planetPersonalization.spectrum?.spectrum.primaryHue ?? 212
  const kindBoost = (target: ResonanceKind): number => kind === target ? .22 : 0
  return {
    entryAngle: round(random.between(0, 360)),
    pathHue: round((spectrumHue + random.between(-18, 18) + 360) % 360),
    pathIntensity: round(clamp(.42 + sky.distantLightModifier * .18 + kindBoost('light') + artifactBoost)),
    pathWidth: round(clamp(.28 + sky.starDensityModifier * .12 + artifactBoost * .45, .22, .76)),
    dustDensity: round(clamp(.18 + sky.dustActivityModifier * .34 + kindBoost('atmosphere'))),
    auroraResponse: round(clamp(.12 + sky.auroraModifier * .35 + kindBoost('light'))),
    atmospherePulse: round(clamp(.24 + sky.atmospherePulseModifier * .32 + kindBoost('atmosphere'))),
    surfaceResponse: round(clamp((hasAnchor ? .44 : .2) + snapshot.universe.planetState.appearance.surfaceDetail * .24 + kindBoost('surface'))),
    temporalResponse: round(clamp((hasEcho ? .43 : .14) + snapshot.temporalLayer.echoDensityLevel * .1 + kindBoost('temporal'))),
    artifactBoost: round(artifactBoost),
  }
}

function traceCoordinate(event: PlanetResonanceEvent, anchor?: PlanetLocation): PlanetCoordinate {
  const random = new SeededRandom(`${event.seed}|resonance-trace-v1`)
  if (anchor) {
    return {
      latitude: round(clamp(anchor.latitude + random.between(-2.2, 2.2), -86, 86)),
      longitude: round(clamp(anchor.longitude + random.between(-3.5, 3.5), -178, 178)),
    }
  }
  return {
    latitude: round(random.between(-61, 61)),
    longitude: round(random.between(-166, 166)),
  }
}

export interface PrimaryResonanceOptions {
  localDate: string
  createdAt: string
  forceKind?: ResonanceKind
  includeArtifact?: boolean
  debugGenerated?: boolean
}

function createResonanceEvent(
  snapshot: UniverseSnapshot,
  options: PrimaryResonanceOptions,
  state: 'latent' | 'detected',
): PlanetResonanceEvent {
  const observation = snapshot.dailyObservations.find((item) => item.localDate === options.localDate)
  const sky = observation?.skyState ?? NEUTRAL_DAILY_SKY
  const anchor = primaryAnchor(snapshot)
  const echoId = temporalEchoId(snapshot)
  const temporalKey = temporalState(snapshot, echoId)
  const seed = `${snapshot.owner!.universeId}|${options.localDate}|${anchor?.id ?? 'anchor:none'}|${temporalKey}|${PLANET_RESONANCE_ALGORITHM_VERSION}`
  const random = new SeededRandom(seed)
  const kind = options.forceKind ?? selectKind(
    snapshot,
    sky,
    random,
    Boolean(anchor),
    Boolean(echoId),
    Boolean(snapshot.collections.artifacts.length),
  )
  const artifact = options.includeArtifact === false
    ? undefined
    : selectArtifact(snapshot.collections.artifacts, seed, kind)
  const artifactBoost = artifact ? round(.12 + random.between(0, .1)) : 0
  return {
    id: `planet-resonance:${hashSeed(seed).toString(16).padStart(8, '0')}`,
    seed,
    version: 1,
    localDate: options.localDate,
    ...(observation ? { dailyObservationId: observation.id } : {}),
    ...(anchor ? { anchorId: anchor.id } : {}),
    ...(echoId ? { echoId } : {}),
    ...(artifact ? { artifactId: artifact.id } : {}),
    resonanceKind: kind,
    visualState: visualState(snapshot, sky, kind, random, artifactBoost, Boolean(anchor), Boolean(echoId)),
    state,
    createdAt: options.createdAt,
    ...(options.debugGenerated ? { debugGenerated: true } : {}),
  }
}

export class ResonanceEngine {
  ensurePrimary(snapshot: UniverseSnapshot, options: PrimaryResonanceOptions): PlanetResonanceEvent | undefined {
    const capabilities = worldCapabilityResolver.resolve(snapshot)
    if (!snapshot.owner
      || !capabilities.planetSurfaceEstablished
      || !capabilities.temporalLayerEstablished
      || !snapshot.hiddenSignals.some((signal) => signal.state === 'decoded')) return undefined
    const existing = snapshot.resonanceEngine.primaryEventId
      ? snapshot.resonanceEvents.find((event) => event.id === snapshot.resonanceEngine.primaryEventId)
      : snapshot.resonanceEvents[0]
    if (existing) return existing
    const event = createResonanceEvent(snapshot, options, 'detected')
    snapshot.resonanceEvents.push(event)
    snapshot.resonanceEngine = {
      status: 'detected',
      primaryEventId: event.id,
      lastGeneratedLocalDate: options.localDate,
      version: snapshot.resonanceEngine.version + 1,
    }
    return event
  }

  ensureOccasional(snapshot: UniverseSnapshot, options: PrimaryResonanceOptions): PlanetResonanceEvent | undefined {
    if (!snapshot.owner || !worldCapabilityResolver.resolve(snapshot).resonanceLayerEstablished) return undefined
    const primary = snapshot.resonanceEngine.primaryEventId
      ? snapshot.resonanceEvents.find((event) => event.id === snapshot.resonanceEngine.primaryEventId)
      : snapshot.resonanceEvents[0]
    if (!primary || primary.state !== 'stabilized') return undefined
    const existing = snapshot.resonanceEvents.find((event) => event.localDate === options.localDate)
    if (existing) return existing.state === 'stabilized' ? undefined : existing
    if (!snapshot.dailyObservations.some((observation) => observation.localDate === options.localDate)) return undefined
    if (!shouldScheduleOccasionalResonance(snapshot.owner.universeId, options.localDate)) return undefined

    const event = createResonanceEvent(snapshot, options, 'latent')
    snapshot.resonanceEvents.push(event)
    snapshot.resonanceEngine.lastGeneratedLocalDate = options.localDate
    snapshot.resonanceEngine.version += 1
    return event
  }

  beginStabilizing(snapshot: UniverseSnapshot, eventId: string): boolean {
    const event = snapshot.resonanceEvents.find((item) => item.id === eventId)
    if (!event || event.state === 'stabilized' || event.state === 'stabilizing') return false
    event.state = 'stabilizing'
    snapshot.resonanceEngine.status = 'stabilizing'
    snapshot.resonanceEngine.version += 1
    return true
  }

  stabilize(snapshot: UniverseSnapshot, eventId: string, stabilizedAt: string): { trace?: ResonanceTrace; changed: boolean } {
    const event = snapshot.resonanceEvents.find((item) => item.id === eventId)
    if (!event) return { changed: false }
    const existingTrace = snapshot.resonanceTraces.find((trace) => trace.resonanceEventId === eventId)
    if (event.state === 'stabilized') return { trace: existingTrace, changed: false }
    const anchor = event.anchorId
      ? snapshot.planetLocations.find((item) => item.id === event.anchorId && item.kind === 'surface_anchor')
      : undefined
    const response = event.visualState
    const trace: ResonanceTrace = existingTrace ?? {
      id: `resonance-trace:${hashSeed(`${event.seed}|trace-v1`).toString(16).padStart(8, '0')}`,
      resonanceEventId: event.id,
      coordinate: traceCoordinate(event, anchor),
      glyphSeed: `${event.seed}|trace-glyph-v1`,
      visualStrength: round(clamp((response.pathIntensity + response.surfaceResponse + response.temporalResponse) / 3)),
      createdAt: stabilizedAt,
    }
    if (!existingTrace) snapshot.resonanceTraces.push(trace)
    event.state = 'stabilized'
    event.stabilizedAt = stabilizedAt
    snapshot.resonanceEngine.status = 'stabilized'
    snapshot.resonanceEngine.version += 1
    return { trace, changed: true }
  }
}

export const resonanceEngine = new ResonanceEngine()
