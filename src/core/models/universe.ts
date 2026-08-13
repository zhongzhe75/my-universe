export type IsoDateTime = string

export type ZodiacId =
  | 'capricorn'
  | 'aquarius'
  | 'pisces'
  | 'aries'
  | 'taurus'
  | 'gemini'
  | 'cancer'
  | 'leo'
  | 'virgo'
  | 'libra'
  | 'scorpio'
  | 'sagittarius'

export type ZodiacElement = 'fire' | 'earth' | 'air' | 'water'
export type ZodiacModality = 'cardinal' | 'fixed' | 'mutable'
export type Gender = 'female' | 'male' | 'custom' | 'prefer_not_to_say'

export interface OwnerBirthDate {
  year?: number
  month: number
  day: number
}

export interface OwnerProfile {
  universeId: string
  displayName: string
  birthDate: OwnerBirthDate
  gender: Gender
  customGenderLabel?: string
  zodiacId: ZodiacId | null
  profileRevision: number
  createdAt: IsoDateTime
  updatedAt: IsoDateTime
  setupCompleted: boolean
}

export interface ExternalObservation {
  id: string
  note: string
  observedAt: IsoDateTime
  source: 'observer' | 'universe'
}

/** What this universe has learned; owner identity deliberately lives elsewhere. */
export interface UniverseProfile {
  id: string
  traits: Partial<CalibrationTraits>
  preferences: Record<string, string | string[] | boolean | number>
  externalObservations: ExternalObservation[]
  createdAt: IsoDateTime
  updatedAt: IsoDateTime
}

export type PlanetMood = 'dormant' | 'quiet' | 'awakening' | 'luminous'

export interface PlanetState {
  planetId: string
  designation: string
  zodiacId: ZodiacId | null
  mood: PlanetMood
  rotationOffset: number
  lightLevel: number
  appearance: PlanetAppearanceState
}

export interface PlanetAppearanceState {
  orbitStability: number
  outerActivity: number
  surfaceDetail: number
  auraExpression: number
  companionPresence: number
  flowPredictability: number
  calibratedAxisCount: number
}

export interface UniverseSpectrum {
  id: string
  primaryHue: number
  secondaryHue: number
  saturationRange: [number, number]
  luminosityRange: [number, number]
  atmosphereTemperature: number
  auroraBias: number
  surfaceGlowBias: number
  dustTintBias: number
  label: string
}

export type UniverseSpectrumSelectionSource = 'candidate' | 'neutral'
export interface UniverseSpectrumSelection {
  spectrum: UniverseSpectrum
  source: UniverseSpectrumSelectionSource
  candidateIndex?: number
  algorithmVersion: 'palette-v1'
  selectedAt: IsoDateTime
}

export type SurfaceMotifId =
  | 'ocean'
  | 'rain'
  | 'forest'
  | 'city_lights'
  | 'mountain'
  | 'snow'
  | 'morning_mist'
  | 'flower_field'

export interface SurfaceAnchorCoordinate {
  latitude: number
  longitude: number
}

/** Stable spherical coordinate used by private temporal features. */
export interface PlanetCoordinate {
  latitude: number
  longitude: number
}

export type StardustAllocationTargetType =
  | 'constellation_star'
  | 'surface_glow'
  | 'dust_ring'
  | 'micro_satellite'

export interface StardustAllocation {
  id: string
  targetType: StardustAllocationTargetType
  targetId?: string
  coordinate?: PlanetCoordinate
  amount: number
  visualSeed: string
  isPublic: boolean
  createdAt: IsoDateTime
  updatedAt: IsoDateTime
}

export interface MicroSatellite {
  id: string
  allocationId: string
  orbitIndex: number
  orbitRadius: number
  inclination: number
  phase: number
  visualSeed: string
  formedAt: IsoDateTime
}

export interface StardustShapingState {
  allocations: StardustAllocation[]
  microSatellites: MicroSatellite[]
  firstShapedAt?: IsoDateTime
  version: number
}

export interface SurfaceMotifVisualState {
  scale: number
  rotation: number
  intensity: number
  hueShift: number
}

export interface SurfaceMotifSelection {
  motifId: SurfaceMotifId
  coordinate: SurfaceAnchorCoordinate
  visual: SurfaceMotifVisualState
  algorithmVersion: 'surface-v1'
  selectedAt: IsoDateTime
}

export type PlanetPersonalizationStatus = 'not_initialized' | 'spectrum_stable' | 'surface_anchored'
export interface PlanetPersonalizationState {
  status: PlanetPersonalizationStatus
  spectrum?: UniverseSpectrumSelection
  surfaceMotifs: SurfaceMotifSelection[]
  initializedAt?: IsoDateTime
  spectrumStabilizedAt?: IsoDateTime
  surfaceAnchoredAt?: IsoDateTime
  version: number
}

export interface SkyState {
  density: number
  aurora: number
  meteorActivity: number
}

export interface UniverseState {
  /**
   * Read-only compatibility value imported from Schema V1-V11.
   * Current product logic must never derive world state from this number.
   */
  legacyCompletion?: number
  planetState: PlanetState
  skyState: SkyState
  unlockedLocations: string[]
  discoveredStars: string[]
  stardust: number
  lastUpdatedAt: IsoDateTime
}

export type CalibrationAxisId =
  | 'structure'
  | 'exploration'
  | 'detail'
  | 'expression'
  | 'connection'
  | 'intuition'

export type CalibrationStatus = 'not_started' | 'in_progress' | 'completed'
export type CalibrationTraits = Record<CalibrationAxisId, number>

export interface CalibrationAnswer {
  nodeId: string
  optionId: string
  value: number
  answeredAt: IsoDateTime
}

export interface CalibrationAxisResult {
  axisId: CalibrationAxisId
  value: number
}

export interface CalibrationState {
  status: CalibrationStatus
  currentNodeIndex: number
  answers: CalibrationAnswer[]
  axisResults: CalibrationAxisResult[]
  startedAt?: IsoDateTime
  completedAt?: IsoDateTime
  resultVersion: number
  debugGenerated?: boolean
}

export interface DailyObservation {
  id: string
  localDate: string
  seed: string
  engineVersion: number
  skyState: DailySkyState
  primarySignalId: string
  primarySignal: string
  secondarySignalId?: string
  secondarySignal?: string
  goodFor: DailyGuidance[]
  avoid?: DailyGuidance
  luckyElement?: DailyLuckyElement
  sourceTraitIds: CalibrationAxisId[]
  usedTemplateIds: string[]
  specialDateKind?: SpecialDateKind
  generatedAt: IsoDateTime
  firstViewedAt?: IsoDateTime
  completedAt?: IsoDateTime
  debugGenerated?: boolean
}

export interface DailySkyState {
  starDensityModifier: number
  dustActivityModifier: number
  auroraModifier: number
  cloudDriftModifier: number
  distantLightModifier: number
  meteorActivityModifier: number
  atmospherePulseModifier: number
}

export interface DailyGuidance { id: string; text: string }
export interface DailyLuckyElement {
  type: 'color' | 'weather' | 'direction' | 'food' | 'time' | 'gesture'
  value: string
}

export type SpecialDateKind = 'birthday'
export type CelestialEventType = 'stardust' | 'message' | 'micro_mission' | 'gift_token' | 'artifact'
export type CelestialSignalLevel = 'I' | 'II' | 'III' | 'OMEGA'
export type CelestialEventStatus = 'undiscovered' | 'detected' | 'recovered'

export interface CelestialEvent {
  id: string
  observationId: string
  localDate: string
  seed: string
  type: CelestialEventType
  level: CelestialSignalLevel
  status: CelestialEventStatus
  contentId: string
  title: string
  description: string
  stardustAmount?: number
  /** Frozen deterministic material left by every formal daily event. */
  residualStardust?: number
  /** Presence makes residual settlement idempotent across resume and restore. */
  residualClaimedAt?: IsoDateTime
  redeemable?: boolean
  generatedAt: IsoDateTime
  detectedAt?: IsoDateTime
  recoveredAt?: IsoDateTime
  missionDisposition?: 'accepted' | 'kept'
  redeemedAt?: IsoDateTime
  debugGenerated?: boolean
}

export interface CollectedArtifact {
  id: string; eventId: string; title: string; description: string; obtainedAt: IsoDateTime
  attachedLocationId?: string
}
export interface GiftTokenRecord {
  id: string; eventId: string; title: string; description: string; redeemable: boolean
  obtainedAt: IsoDateTime; redeemedAt?: IsoDateTime
}
export interface UniverseCollections { artifacts: CollectedArtifact[]; giftTokens: GiftTokenRecord[] }

export interface SignaturePoint { id: string; x: number; y: number; radius: number; luminosity: number }
export interface SignatureLine { id: string; from: string; to: string; opacity: number }
export interface SignatureCurve {
  id: string; start: SignaturePoint; control: SignaturePoint; end: SignaturePoint; opacity: number
}

export interface SignatureGeometry {
  viewBox: 320
  center: { x: 160; y: 160 }
  symmetryOrder: number
  rotation: number
  orbitRadii: [number, number, number]
  apertureAngle: number
  glowIntensity: number
  /** Constant visual skeleton introduced by signature-v2. */
  foundationNodes?: SignaturePoint[]
  /** Birth-month encoding in v2; the original eight nodes in legacy v1. */
  outerNodes: SignaturePoint[]
  /** Birth-day encoding in v2; the original twenty-five lights in legacy v1. */
  microNodes: SignaturePoint[]
  connections: SignatureLine[]
  extensions: SignatureLine[]
  curves: SignatureCurve[]
}

export interface UniverseSignature {
  id: string
  version: number
  algorithmVersion?: 1 | 2
  generatedAt: IsoDateTime
  seed: string
  traitSnapshot: CalibrationTraits
  geometry: SignatureGeometry
  checksum: string
  zodiacId?: ZodiacId
  birthDateSnapshot?: Pick<OwnerBirthDate, 'month' | 'day'>
  profileRevision?: number
  status?: 'current' | 'archived'
  debugGenerated?: boolean
}

export type ZodiacResonanceKind = 'resonant' | 'neutral' | 'divergent'
export interface ResonanceComparison {
  themeId: string
  traditionalAffinity: number
  observedAffinity: number
  delta: number
  kind: ZodiacResonanceKind
  zodiacId?: ZodiacId
  signatureId?: string
}

export interface StarCoordinate { x: number; y: number; angle: number; distance: number }
export interface StarWishRevealRule {
  kind: 'next_birthday'; sealedAt: IsoDateTime; revealOnLocalDate: string
}
export interface StarWish {
  id: string; createdAt: IsoDateTime; localDate: string; content: string
  status: 'active' | 'sealed' | 'revealed'; revealRule?: StarWishRevealRule
  starCoordinate: StarCoordinate; debugGenerated?: boolean
}
export interface StarWishState {
  initializedAt?: IsoDateTime; initializedLocalDate?: string; skippedAt?: IsoDateTime
  debugInitialized?: boolean; wishes: StarWish[]
}

export type UniverseMomentSource =
  | 'calibration_complete'
  | 'first_celestial_cycle'
  | 'zodiac_resonance'
  | 'star_wish_initialized'
  | 'star_wish_created'
  | 'celestial_event'
  | 'artifact_discovered'
  | 'spectrum_stabilized'
  | 'surface_anchored'
  | 'first_planet_resonance'
  | 'first_future_beacon'
  | 'future_beacon_opened'
  | 'universe_core_stabilized'
  | 'unknown_coordinate_stabilized'
  | 'first_stardust_shaping'
  | 'first_micro_satellite'
  /** Schema V11 timeline compatibility only. */
  | 'final_coordinate_stabilized'
  | 'milestone'
  | 'encounter'

export interface HistoricalSurfaceVisualSummary {
  initialized: boolean
  motifs: Array<{
    motifId: SurfaceMotifId
    coordinate: SurfaceAnchorCoordinate
    visual: SurfaceMotifVisualState
  }>
}

/** Immutable visual facts captured when a significant moment is first recorded. */
export interface HistoricalPlanetSnapshot {
  snapshotVersion: 1
  zodiacId: ZodiacId | null
  signatureChecksum?: string
  spectrum?: UniverseSpectrum
  surfaceVisualSummary: HistoricalSurfaceVisualSummary
  appearanceSnapshot: PlanetAppearanceState
  mood: PlanetMood
  lightLevel: number
  /** Schema V9-V11 historical metadata. New snapshots do not write it. */
  completion?: number
  generatedAt: string
  backfilled?: boolean
}

export interface UniverseMoment {
  id: string
  sourceType: UniverseMomentSource
  sourceId?: string
  occurredAt: string
  localDate: string
  datePrecision: 'date' | 'instant'
  title: string
  summary: string
  planetSnapshot?: HistoricalPlanetSnapshot
  privacy: 'private'
  createdAt: IsoDateTime
  version: number
  backfilled?: boolean
  debugGenerated?: boolean
}

export interface UniverseEcho {
  id: string
  momentId: string
  anchorId?: string
  coordinate: PlanetCoordinate
  state: 'latent' | 'detected' | 'revealed'
  glyphSeed: string
  detectedAt?: IsoDateTime
  revealedAt?: IsoDateTime
  privacy: 'private'
  version: number
}

export interface EchoFragmentSnapshot {
  id: string
  sourceType: UniverseMomentSource
  sourceLabel: string
  firstObserved: string
  /** Schema V9-V11 historical metadata. New fragments do not write it. */
  originCompletion?: number
  /** Schema V9-V11 historical metadata. New fragments do not write it. */
  echoCompletion?: number
  statement: string
  glyphSeed: string
  createdAt: IsoDateTime
  privacy: 'private'
  version: number
}

export interface HiddenSignal {
  id: string
  seed: string
  version: number
  sourceEchoIds: string[]
  originCoordinate: PlanetCoordinate
  targetCoordinate: PlanetCoordinate
  attachedAnchorId?: string
  state: 'latent' | 'detected' | 'tracking' | 'decoded'
  trackingProgress: number
  fragment: EchoFragmentSnapshot
  responsiveArtifactId?: string
  privacy: 'private'
  createdAt: IsoDateTime
  detectedAt?: IsoDateTime
  decodedAt?: IsoDateTime
}

export interface TemporalGlyph {
  id: string
  signalId: string
  seed: string
  coordinate: PlanetCoordinate
  attachedAnchorId?: string
  formedAt: IsoDateTime
}

export interface TemporalLayerState {
  enabled: boolean
  echoDensityLevel: number
  temporalGlowSeed: string
  glyphs: TemporalGlyph[]
  formedAt?: IsoDateTime
  version: number
}

export type ResonanceKind = 'light' | 'atmosphere' | 'surface' | 'temporal'

/** Frozen render parameters derived from the source layers when a resonance is created. */
export interface ResonanceVisualState {
  entryAngle: number
  pathHue: number
  pathIntensity: number
  pathWidth: number
  dustDensity: number
  auroraResponse: number
  atmospherePulse: number
  surfaceResponse: number
  temporalResponse: number
  artifactBoost: number
}

export interface PlanetResonanceEvent {
  id: string
  seed: string
  version: number
  localDate: string
  dailyObservationId?: string
  anchorId?: string
  echoId?: string
  artifactId?: string
  resonanceKind: ResonanceKind
  visualState: ResonanceVisualState
  state: 'latent' | 'detected' | 'stabilizing' | 'stabilized'
  createdAt: IsoDateTime
  stabilizedAt?: IsoDateTime
  debugGenerated?: boolean
}

export interface ResonanceTrace {
  id: string
  resonanceEventId: string
  coordinate: PlanetCoordinate
  glyphSeed: string
  visualStrength: number
  createdAt: IsoDateTime
}

export interface ResonanceEngineState {
  status: 'not_initialized' | 'detected' | 'stabilizing' | 'stabilized'
  primaryEventId?: string
  lastGeneratedLocalDate?: string
  version: number
}

export interface FutureBeacon {
  id: string
  createdAt: IsoDateTime
  createdLocalDate: string
  revealAt: IsoDateTime
  sourceSignatureChecksum: string
  sourcePlanetSnapshot: HistoricalPlanetSnapshot
  linkedStarWishId?: string
  note?: string
  coordinate: StarCoordinate
  state: 'active' | 'approaching' | 'arrived' | 'opened'
  openedAt?: IsoDateTime
  version: number
  debugGenerated?: boolean
}

export interface FutureLayerState {
  status: 'not_initialized' | 'established'
  beaconIds: string[]
  establishedAt?: IsoDateTime
  lastReconciledAt?: IsoDateTime
  version: number
}

export interface CoreOwnerSnapshot {
  universeId: string
  profileRevision: number
}

export interface CoreZodiacSnapshot {
  id: ZodiacId
  nameZh: string
  nameEn: string
  symbol: string
}

export interface CoreSignatureSnapshot {
  id: string
  version: number
  algorithmVersion: number
  checksum: string
  symmetryOrder: number
}

export interface CoreTemporalSummary {
  echoesRevealed: number
  signalsDecoded: number
  glyphsFormed: number
  echoDensityLevel: number
  checksum: string
}

export interface CoreResonanceSummary {
  stabilizedEvents: number
  traceCount: number
  primaryKind?: ResonanceKind
  pulseMode: 'quiet' | 'steady' | 'layered'
  checksum: string
}

export interface CoreFutureSummary {
  layerEstablished: boolean
  beaconCount: number
  directionAngles: number[]
  checksum: string
}

export interface CoreHistorySummary {
  dailyObservations: number
  celestialEvents: number
  echoesRevealed: number
  artifactsDiscovered: number
  futureBeacons: number
  significantMoments: number
}

export interface UniverseCoreGeometryNode {
  id: string
  x: number
  y: number
  radius: number
  luminosity: number
}

export interface UniverseCoreGeometryLine {
  id: string
  from: string
  to: string
  opacity: number
}

export interface UniverseCoreGeometry {
  algorithmVersion: 'universe-core-v1'
  seed: string
  viewBox: 320
  center: { x: 160; y: 160 }
  symmetryOrder: number
  rotation: number
  orbitRadii: [number, number, number]
  nodes: UniverseCoreGeometryNode[]
  connections: UniverseCoreGeometryLine[]
  spectrum: {
    primaryHue: number
    secondaryHue: number
    saturation: number
    luminosity: number
  }
  temporalTexture: {
    bands: number
    rotation: number
    opacity: number
  }
  pulse: {
    durationSeconds: number
    amplitude: number
    phase: number
  }
  futureVector: {
    angle: number
    length: number
  }
  zodiacRing: {
    symbol: string
    highlightedIndex: number
    rotation: number
  }
  checksum: string
}

/** Immutable private facts captured at the first convergence. No source body text is copied. */
export interface UniverseCoreSnapshot {
  id: string
  universeId: string
  createdAt: IsoDateTime
  ownerSnapshot: CoreOwnerSnapshot
  zodiacSnapshot: CoreZodiacSnapshot
  signatureSnapshot: CoreSignatureSnapshot
  planetSnapshot: HistoricalPlanetSnapshot
  planetSnapshotChecksum: string
  temporalSummary: CoreTemporalSummary
  resonanceSummary: CoreResonanceSummary
  futureSummary: CoreFutureSummary
  historySummary: CoreHistorySummary
  geometry: UniverseCoreGeometry
  checksum: string
  privacy: 'private'
  version: number
  debugGenerated?: boolean
}

export interface UniverseCoreState {
  status: 'not_initialized' | 'forming' | 'stabilized'
  primaryCoreId?: string
  detectedAt?: IsoDateTime
  stabilizedAt?: IsoDateTime
  version: number
}

export interface UnknownCoordinateLegacyMetadata {
  sourceType: 'final_coordinate_v11'
  sourceId: string
  state?: 'latent' | 'detected' | 'tracking' | 'stabilized' | 'ready'
  archivedUnlockRule?: { type: 'owner_birthday' }
}

export interface UnknownCoordinate {
  id: string
  designation: string
  universeId: string
  seed: string
  sourceCoreChecksum: string
  coordinate: StarCoordinate
  state: 'latent' | 'detected' | 'tracking' | 'stabilized'
  activity: 'active' | 'quiet'
  trackingProgress: number
  createdAt: IsoDateTime
  detectedAt?: IsoDateTime
  stabilizedAt?: IsoDateTime
  reactivatedAt?: IsoDateTime
  privacy: 'private'
  version: number
  legacy?: UnknownCoordinateLegacyMetadata
  debugGenerated?: boolean
}

export interface EchoSchedulerState {
  primaryEchoId?: string
  activeEchoIds: string[]
  maxVisibleEchoes: number
  lastScheduledAt?: IsoDateTime
  version: number
}

export type WorldTransitionId =
  | 'CALIBRATION_ESTABLISHED'
  | 'DAILY_CELESTIAL_ESTABLISHED'
  | 'ZODIAC_RESONANCE_ESTABLISHED'
  | 'STAR_WISH_FIELD_ESTABLISHED'
  | 'PLANET_SPECTRUM_ESTABLISHED'
  | 'PLANET_SURFACE_ESTABLISHED'
  | 'TEMPORAL_LAYER_ESTABLISHED'
  | 'HIDDEN_SIGNAL_DECODED'
  | 'RESONANCE_LAYER_ESTABLISHED'
  | 'FUTURE_LAYER_ESTABLISHED'
  | 'UNIVERSE_CORE_ESTABLISHED'
  | 'UNKNOWN_COORDINATE_ESTABLISHED'

/**
 * UniverseMilestone is retained as the persisted first-formation log, but its
 * records now describe world-state transitions rather than completion rewards.
 */
export type UniverseMilestoneId = WorldTransitionId
export interface UniverseMilestoneRecord {
  id: UniverseMilestoneId
  establishedAt: IsoDateTime
  /** Original Schema V1-V11 identifier, retained only for migration audit. */
  legacyId?: string
  /** Original Schema V1-V11 percentage, retained only for migration audit. */
  legacyValue?: number
}
export interface UniverseMilestoneState { achieved: UniverseMilestoneRecord[]; pending: UniverseMilestoneId[] }

export interface PublicProfileSettings {
  displayName: boolean
  birthday: boolean
  zodiac: boolean
  planet: boolean
  signature: boolean
  gender: boolean
  birthYear: boolean
}

export interface ZodiacPublicInfo { id: ZodiacId; nameZh: string; nameEn: string; symbol: string }
export interface PublicSignatureSnapshot {
  id: string; version: number; checksum: string; zodiacId: ZodiacId; geometry: SignatureGeometry
}
export interface PublicPlanetSnapshot {
  snapshotVersion?: 1 | 2 | 3
  planetDesignation: string
  zodiacId: ZodiacId
  appearanceSnapshot: PlanetAppearanceState
  currentVisualStateSummary: { mood: PlanetMood; lightLevel: number; skyDensity: number; aurora: number }
  spectrum?: UniverseSpectrum
  surfaceVisualSummary?: {
    initialized: boolean
    motifs: Array<{
      motifId: SurfaceMotifId
      coordinate: SurfaceAnchorCoordinate
      visual: SurfaceMotifVisualState
    }>
  }
  temporalVisualSummary?: {
    echoDensityLevel: number
    temporalGlowSeed: string
  }
  stardustVisualSummary?: StardustVisualSummary
  signatureChecksum?: string
  snapshotRevision: number
  snapshotGeneratedAt: IsoDateTime
}


/** Public appearance-only shaping data. Resource amounts and private names never cross this boundary. */
export interface StardustVisualSummary {
  version: 1
  birthStarFocus: Array<{ starId: string; emphasis: number; visualSeed: string }>
  surfaceGlows: Array<{ coordinate: PlanetCoordinate; intensity: number; complexity: number; visualSeed: string }>
  dustRing?: { density: number; width: number; visualSeed: string }
  microSatellites: Array<{ orbitRadius: number; inclination: number; phase: number; visualSeed: string }>
}
export interface PublicUniverseProfile {
  protocolVersion: number
  universeId: string
  universeFingerprint: string
  displayName?: string
  birthday?: { month: number; day: number; year?: number }
  zodiac?: ZodiacPublicInfo
  gender?: Gender | string
  planet?: PublicPlanetSnapshot
  signature?: PublicSignatureSnapshot
  profileRevision: number
  generatedAt: IsoDateTime
  checksum: string
}

export type RelationshipKind = 'partner' | 'bestie' | 'brother' | 'family' | 'friend' | 'custom'
export type RelationshipAuthState = 'verified' | 'pending' | 'legacy_unverified'
export interface RelationshipState {
  relationshipId?: string
  kind: RelationshipKind
  customLabel?: string
  status: 'pending' | 'accepted' | 'declined' | 'cancelled'
  revision?: number
  requestedByUniverseId: string
  requestedAt: IsoDateTime
  respondedAt?: IsoDateTime
}
export interface PeerAuthentication {
  relationshipId: string
  /** Shared 256-bit secret, base64 encoded. Never public or logged. */
  relationshipSecret: string
  authState: RelationshipAuthState
  localUniverseId: string
  remoteUniverseId: string
  relationshipRevision: number
  establishedAt: IsoDateTime
  lastVerifiedAt?: IsoDateTime
}
export interface PeerLocalMetadata {
  localRemark?: string
  favorite?: boolean
  localNotes?: string
  addedAt: IsoDateTime
}
export interface PeerUniverse {
  peerUniverseId: string
  remoteProfile: PublicUniverseProfile
  localMetadata: PeerLocalMetadata
  relationship?: RelationshipState
  authState?: RelationshipAuthState
  authentication?: PeerAuthentication
  firstMetAt: IsoDateTime
  lastSyncedAt: IsoDateTime
  lastReceivedRevision: number
}

export interface GalaxyOrbitMetadata {
  peerUniverseId: string
  orbitIndex: number
  phase: number
  inclination: number
}
export interface GalaxyState {
  peerOrbitOrder: string[]
  orbitMetadata: GalaxyOrbitMetadata[]
  updatedAt: IsoDateTime
}

export type EncounterMode = 'new_relationship' | 'existing_peer_sync' | 'relationship_update'
export type EncounterRole = 'initiator' | 'receiver'
export type EncounterSessionState =
  | 'preparing'
  | 'waiting_for_nfc'
  | 'bootstrap_received'
  | 'connecting_secure_channel'
  | 'awaiting_proposal_response'
  | 'exchanging_profiles'
  | 'commit_pending'
  | 'committing'
  | 'completed'
  | 'declined'
  | 'cancelled'
  | 'expired'
  | 'error'
export type EncounterTransportState =
  | 'idle'
  | 'nfc_active'
  | 'bootstrap_complete'
  | 'ble_advertising'
  | 'ble_scanning'
  | 'ble_connected'
  | 'secure'
  | 'closed'

export interface EncounterPeerHint {
  universeFingerprint: string
  displayName?: string
  zodiacId?: ZodiacId
  planetDesignation?: string
}
/** Runtime-only identity received from the remote transport. Never build this from the local OwnerProfile. */
export interface RemoteEncounterIdentity {
  universeId: string
  fingerprint: string
  displayName?: string
  zodiacId?: ZodiacId
  planetDesignation?: string
  source: 'nfc_bootstrap' | 'secure_public_profile'
}
export interface RelationshipProposalPreview {
  kind: RelationshipKind
  customLabel?: string
}
export interface EncounterBootstrap {
  protocolVersion: number
  sessionId: string
  mode: EncounterMode
  initiatorUniverseId: string
  initiatorNonce: string
  initiatorEphemeralPublicKey: string
  initiatorHint: EncounterPeerHint
  bleServiceId: string
  bleSessionToken: string
  expiresAt: IsoDateTime
}
/** Runtime-only view of an encounter. Ephemeral keys are held by native memory. */
export interface EncounterSession {
  sessionId: string
  role: EncounterRole
  mode: EncounterMode
  state: EncounterSessionState
  createdAt: IsoDateTime
  expiresAt: IsoDateTime
  localNonce: string
  remoteNonce?: string
  relationshipProposal?: RelationshipProposalPreview
  transportState: EncounterTransportState
  peerHint?: EncounterPeerHint
  transferProgress?: number
  errorCode?: string
}

export type EncounterCommitPhase = 'prepared' | 'ready' | 'committed' | 'acknowledged'
export interface PendingEncounterCommit {
  commitId: string
  sessionId: string
  peerUniverseId: string
  remoteProfile: PublicUniverseProfile
  relationship: RelationshipState
  authentication: PeerAuthentication
  phase: EncounterCommitPhase
  createdAt: IsoDateTime
  updatedAt: IsoDateTime
}
export interface EncounterHistoryRecord {
  id: string
  kind: 'relationship_established' | 'relationship_updated' | 'profile_synced'
  peerUniverseId: string
  relationshipKind?: RelationshipKind
  occurredAt: IsoDateTime
}
export interface EncounterProtocolState {
  protocolVersion: number
  pendingCommits: PendingEncounterCommit[]
  history: EncounterHistoryRecord[]
}

export interface MemoryFragment {
  id: string; title: string; body?: string; assetId?: string; locationId?: string; unlockedAt?: IsoDateTime
}
export type PlanetLocationKind = 'surface_anchor' | 'memory' | 'event' | 'hidden'
export interface PlanetLocation {
  id: string; label: string; latitude: number; longitude: number
  kind: PlanetLocationKind
  status: 'hidden' | 'detected' | 'unlocked'; memoryFragmentIds: string[]
  motifId?: SurfaceMotifId
  localName?: string
  isPublic: boolean
  createdAt?: IsoDateTime
}
export interface UserPreference {
  soundEnabled: boolean; hapticsEnabled: boolean; reducedMotion: 'system' | 'on' | 'off'
}
export interface AppState {
  installationId: string
  hasCompletedIntro: boolean
  installDate: IsoDateTime
  lastOpenDate: IsoDateTime
  openCount: number
  developerMode: boolean
  debugDateOverride: IsoDateTime | null
  pendingRestoreConnection: boolean
  /** Developer-only preview overrides. Formal capability resolution ignores them. */
  capabilityPreview: Partial<Record<keyof WorldCapabilities, boolean>>
  planetLayerDebug: {
    disableTraitLayer: boolean
    disablePersonalization: boolean
    disableDaily: boolean
    disableEvent: boolean
    disableTemporal: boolean
    disableResonance: boolean
    showFutureLayer: boolean
    showAnchorCoordinates: boolean
    showAllEchoCoordinates: boolean
    previewTransitions: boolean
    previewEchoDensity: number | null
    previewHistoricalGlow: boolean
    showObservationGrid: boolean
    showCurrentObservationCell: boolean
    hitTestOverlay: boolean
    previewObservationType: SurfaceObservationType | null
    worldSceneShowCandidates: boolean
    worldSceneShowScores: boolean
    worldSceneDensity: 1 | 2 | 3 | 4
  }
}
export interface BackupMetadataState {
  formatVersion: number; lastBackupExportAt: IsoDateTime | null
  lastBackupImportAt: IsoDateTime | null; safetyBackupCount: number
}

export interface UniverseSnapshot {
  schemaVersion: 13
  owner: OwnerProfile | null
  profile: UniverseProfile
  universe: UniverseState
  calibration: CalibrationState
  dailyObservations: DailyObservation[]
  celestialEvents: CelestialEvent[]
  collections: UniverseCollections
  milestones: UniverseMilestoneState
  signatures: UniverseSignature[]
  resonanceComparisons: ResonanceComparison[]
  starWishState: StarWishState
  planetPersonalization: PlanetPersonalizationState
  stardustShaping: StardustShapingState
  universeMoments: UniverseMoment[]
  universeEchoes: UniverseEcho[]
  hiddenSignals: HiddenSignal[]
  temporalLayer: TemporalLayerState
  echoScheduler: EchoSchedulerState
  resonanceEvents: PlanetResonanceEvent[]
  resonanceTraces: ResonanceTrace[]
  resonanceEngine: ResonanceEngineState
  futureBeacons: FutureBeacon[]
  futureLayer: FutureLayerState
  universeCoreSnapshots: UniverseCoreSnapshot[]
  universeCore: UniverseCoreState
  unknownCoordinates: UnknownCoordinate[]
  publicProfileSettings: PublicProfileSettings
  peers: PeerUniverse[]
  galaxy: GalaxyState
  encounters: EncounterProtocolState
  memoryFragments: MemoryFragment[]
  planetLocations: PlanetLocation[]
  preferences: UserPreference
  app: AppState
  backup: BackupMetadataState
}

export type SurfaceObservationType = 'surface' | 'light' | 'atmosphere' | 'dust' | 'quiet' | 'unknown'

export interface WorldCapabilities {
  observerEstablished: boolean
  calibrationEstablished: boolean
  zodiacResonanceEstablished: boolean
  signatureEstablished: boolean
  starWishFieldEstablished: boolean
  dailyCelestialEstablished: boolean
  planetSpectrumEstablished: boolean
  planetSurfaceEstablished: boolean
  temporalLayerEstablished: boolean
  resonanceLayerEstablished: boolean
  futureLayerEstablished: boolean
  universeCoreEstablished: boolean
  unknownCoordinatesAvailable: boolean
}
