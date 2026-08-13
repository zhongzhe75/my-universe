import type {
  CelestialEvent,
  DailyObservation,
  DailySkyState,
  PlanetAppearanceState,
  PlanetLocation,
  PlanetPersonalizationState,
  SurfaceMotifId,
  SurfaceMotifVisualState,
  TemporalLayerState,
  HiddenSignal,
  PlanetResonanceEvent,
  ResonanceEngineState,
  ResonanceTrace,
  UniverseEcho,
  UniverseSpectrum,
} from '../models/universe'
import { NEUTRAL_UNIVERSE_SPECTRUM } from '../planet/spectrumEngine'

export interface BasePlanetState {
  moodLight: number
  spectrum: UniverseSpectrum
}

export interface TraitAppearanceState extends PlanetAppearanceState {}

export interface RenderedSurfaceMotif {
  id: SurfaceMotifId
  locationId?: string
  latitude: number
  longitude: number
  visual: SurfaceMotifVisualState
}

export interface PersonalizationVisualState {
  spectrum: UniverseSpectrum
  surfaceMotifs: RenderedSurfaceMotif[]
  surfaceInitialized: boolean
}

export interface CurrentEventState {
  eventState: 'none' | 'distant' | 'locked' | 'recovered'
  recoveredStardustGlow: number
}

export interface RenderedTemporalMark {
  id: string
  x: number
  y: number
  state: 'latent' | 'detected' | 'revealed' | 'glyph'
  seed: string
  coordinateLabel: string
  latitude: number
  longitude: number
}

export interface RenderedHiddenSignal {
  id: string
  state: HiddenSignal['state']
  originX: number
  originY: number
  targetX: number
  targetY: number
  progress: number
  artifactEnhanced: boolean
}

export interface TemporalVisualState {
  enabled: boolean
  echoDensityLevel: number
  temporalGlowSeed: string
  echoes: RenderedTemporalMark[]
  glyphs: RenderedTemporalMark[]
  signal?: RenderedHiddenSignal
}

export interface RenderedResonanceEvent {
  id: string
  x: number
  y: number
  state: PlanetResonanceEvent['state']
  kind: PlanetResonanceEvent['resonanceKind']
  visualState: PlanetResonanceEvent['visualState']
  artifactEnhanced: boolean
}

export interface RenderedResonanceTrace {
  id: string
  x: number
  y: number
  seed: string
  strength: number
}

export interface ResonanceLayerVisualState {
  enabled: boolean
  event?: RenderedResonanceEvent
  traces: RenderedResonanceTrace[]
}

export interface PlanetLayerDebugState {
  disableTraitLayer?: boolean
  disablePersonalization?: boolean
  disableDaily?: boolean
  disableEvent?: boolean
  disableTemporal?: boolean
  disableResonance?: boolean
  previewEchoDensity?: number | null
  previewHistoricalGlow?: boolean
}

export interface ComposedPlanetVisualState extends PlanetAppearanceState {
  spectrum: UniverseSpectrum
  surfaceMotifs: RenderedSurfaceMotif[]
  surfaceInitialized: boolean
  dailyStarDensity: number
  dailyDustActivity: number
  dailyAurora: number
  dailyCloudDrift: number
  dailyDistantLight: number
  dailyMeteorActivity: number
  dailyAtmospherePulse: number
  eventState: CurrentEventState['eventState']
  recoveredStardustGlow: number
  zodiacFieldConnection: number
  starWishPresence: number
  temporal: TemporalVisualState
  resonance: ResonanceLayerVisualState
  layers: {
    base: BasePlanetState
    traits: TraitAppearanceState
    personalization: PersonalizationVisualState
    temporal: TemporalVisualState
    daily: DailySkyState
    resonance: ResonanceLayerVisualState
    event: CurrentEventState
  }
}

export interface ZodiacVisualLayer {
  signatureEstablished: boolean
  starWishInitialized: boolean
}

export interface PlanetPersonalizationLayerInput {
  state: PlanetPersonalizationState
  locations?: PlanetLocation[]
}

export interface TemporalLayerInput {
  state: TemporalLayerState
  echoes: UniverseEcho[]
  activeEchoIds: string[]
  signals: HiddenSignal[]
}

export interface ResonanceLayerInput {
  state: ResonanceEngineState
  events: PlanetResonanceEvent[]
  traces: ResonanceTrace[]
  locations?: PlanetLocation[]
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

const NEUTRAL_TRAITS: PlanetAppearanceState = {
  orbitStability: .5,
  outerActivity: .5,
  surfaceDetail: .5,
  auraExpression: .5,
  companionPresence: .5,
  flowPredictability: .5,
  calibratedAxisCount: 0,
}

function eventLayer(event?: CelestialEvent): CurrentEventState {
  const eventState = event?.status === 'detected'
    ? 'locked'
    : event?.status === 'recovered'
      ? 'recovered'
      : event
        ? 'distant'
        : 'none'
  return {
    eventState,
    recoveredStardustGlow: event?.status === 'recovered' && event.type === 'stardust' ? 1 : 0,
  }
}

function personalizationLayer(input?: PlanetPersonalizationLayerInput): PersonalizationVisualState {
  const state = input?.state
  const locations = input?.locations ?? []
  return {
    spectrum: state?.spectrum?.spectrum ?? NEUTRAL_UNIVERSE_SPECTRUM,
    surfaceInitialized: Boolean(state?.surfaceAnchoredAt),
    surfaceMotifs: (state?.surfaceMotifs ?? []).map((motif) => {
      const location = locations.find((item) => item.kind === 'surface_anchor' && item.motifId === motif.motifId)
      return { id: motif.motifId, locationId: location?.id, ...motif.coordinate, visual: motif.visual }
    }),
  }
}

function temporalPosition(coordinate: { latitude: number; longitude: number }): { x: number; y: number } {
  const round = (value: number) => Math.round(value * 1_000) / 1_000
  return {
    x: round(Math.max(7, Math.min(93, 50 + coordinate.longitude / 180 * 42))),
    y: round(Math.max(8, Math.min(92, 50 - coordinate.latitude / 90 * 40))),
  }
}

function temporalLayer(input?: TemporalLayerInput, debug: PlanetLayerDebugState = {}): TemporalVisualState {
  if (!input || debug.disableTemporal || !input.state.enabled) {
    return { enabled: false, echoDensityLevel: 0, temporalGlowSeed: '', echoes: [], glyphs: [] }
  }
  const activeIds = new Set(input.activeEchoIds)
  const echoes = input.echoes.filter((echo) => activeIds.has(echo.id)).map((echo) => {
    const position = temporalPosition(echo.coordinate)
    return {
      id: echo.id, ...position, state: echo.state, seed: echo.glyphSeed,
      coordinateLabel: `${echo.coordinate.latitude.toFixed(1)} · ${echo.coordinate.longitude.toFixed(1)}`,
      latitude: echo.coordinate.latitude,
      longitude: echo.coordinate.longitude,
    }
  })
  const glyphs = input.state.glyphs.map((glyph) => {
    const position = temporalPosition(glyph.coordinate)
    return {
      id: glyph.id, ...position, state: 'glyph' as const, seed: glyph.seed,
      coordinateLabel: `${glyph.coordinate.latitude.toFixed(1)} · ${glyph.coordinate.longitude.toFixed(1)}`,
      latitude: glyph.coordinate.latitude,
      longitude: glyph.coordinate.longitude,
    }
  })
  const currentSignal = input.signals.find((signal) => signal.state !== 'decoded')
  const signal = currentSignal ? (() => {
    const origin = temporalPosition(currentSignal.originCoordinate)
    const target = temporalPosition(currentSignal.targetCoordinate)
    return {
      id: currentSignal.id,
      state: currentSignal.state,
      originX: origin.x,
      originY: origin.y,
      targetX: target.x,
      targetY: target.y,
      progress: currentSignal.trackingProgress,
      artifactEnhanced: Boolean(currentSignal.responsiveArtifactId),
    }
  })() : undefined
  return {
    enabled: true,
    echoDensityLevel: debug.previewEchoDensity ?? input.state.echoDensityLevel,
    temporalGlowSeed: debug.previewHistoricalGlow ? `${input.state.temporalGlowSeed}|preview` : input.state.temporalGlowSeed,
    echoes,
    glyphs,
    ...(signal ? { signal } : {}),
  }
}

function resonanceLayer(input?: ResonanceLayerInput, debug: PlanetLayerDebugState = {}, localDate?: string): ResonanceLayerVisualState {
  if (!input || debug.disableResonance) return { enabled: false, traces: [] }
  const primary = input.state.primaryEventId
    ? input.events.find((event) => event.id === input.state.primaryEventId)
    : input.events[0]
  const current = input.events.find((event) => event.state !== 'stabilized' && (!localDate || event.localDate === localDate))
    ?? primary
  const anchor = current?.anchorId
    ? input.locations?.find((location) => location.id === current.anchorId && location.kind === 'surface_anchor')
    : undefined
  const eventPosition = anchor
    ? temporalPosition({ latitude: anchor.latitude, longitude: anchor.longitude })
    : current
      ? { x: 18 + (current.seed.length * 17 % 65), y: 20 + (current.seed.length * 29 % 57) }
      : undefined
  const event = current && current.state !== 'stabilized' && eventPosition ? {
    id: current.id,
    ...eventPosition,
    state: current.state,
    kind: current.resonanceKind,
    visualState: current.visualState,
    artifactEnhanced: Boolean(current.artifactId),
  } : undefined
  const traces = input.traces.map((trace) => ({
    id: trace.id,
    ...temporalPosition(trace.coordinate),
    seed: trace.glyphSeed,
    strength: trace.visualStrength,
  }))
  return { enabled: true, ...(event ? { event } : {}), traces }
}

/**
 * BasePlanetState + TraitAppearanceState + PlanetPersonalizationState
 * + TemporalLayerState + DailySkyState + ResonanceLayerState + CurrentEventState = RenderedPlanetState.
 */
export function composePlanetVisualState(
  appearance: PlanetAppearanceState,
  observation?: DailyObservation,
  event?: CelestialEvent,
  zodiac?: ZodiacVisualLayer,
  personalization?: PlanetPersonalizationLayerInput,
  debug: PlanetLayerDebugState = {},
  temporal?: TemporalLayerInput,
  resonance?: ResonanceLayerInput,
): ComposedPlanetVisualState {
  const base: BasePlanetState = { moodLight: .42, spectrum: NEUTRAL_UNIVERSE_SPECTRUM }
  const traits = debug.disableTraitLayer ? NEUTRAL_TRAITS : appearance
  const personal = debug.disablePersonalization
    ? personalizationLayer()
    : personalizationLayer(personalization)
  const daily = debug.disableDaily ? NEUTRAL_DAILY_SKY : observation?.skyState ?? NEUTRAL_DAILY_SKY
  const currentEvent = debug.disableEvent ? eventLayer() : eventLayer(event)
  const historical = temporalLayer(temporal, debug)
  const currentResonance = resonanceLayer(resonance, debug, observation?.localDate)

  return {
    ...traits,
    spectrum: personal.spectrum,
    surfaceMotifs: personal.surfaceMotifs,
    surfaceInitialized: personal.surfaceInitialized,
    dailyStarDensity: daily.starDensityModifier,
    dailyDustActivity: daily.dustActivityModifier,
    dailyAurora: daily.auroraModifier,
    dailyCloudDrift: daily.cloudDriftModifier,
    dailyDistantLight: daily.distantLightModifier,
    dailyMeteorActivity: daily.meteorActivityModifier,
    dailyAtmospherePulse: daily.atmospherePulseModifier,
    eventState: currentEvent.eventState,
    recoveredStardustGlow: currentEvent.recoveredStardustGlow,
    zodiacFieldConnection: zodiac?.signatureEstablished ? 1 : 0,
    starWishPresence: zodiac?.starWishInitialized ? 1 : 0,
    temporal: historical,
    resonance: currentResonance,
    layers: { base, traits, personalization: personal, temporal: historical, daily, resonance: currentResonance, event: currentEvent },
  }
}
