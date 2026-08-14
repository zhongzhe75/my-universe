import type {
  BackupMetadataState, CalibrationState, CelestialEvent, DailyObservation, EchoSchedulerState, EncounterProtocolState, FutureBeacon, FutureLayerState, GalaxyState, HiddenSignal, MemoryFragment,
  OwnerProfile, PeerUniverse, PlanetLocation, PlanetPersonalizationState, PublicProfileSettings, ResonanceComparison, StarWishState,
  PlanetResonanceEvent, ResonanceEngineState, ResonanceTrace, TemporalLayerState, UniverseCollections, UniverseCoreSnapshot, UniverseCoreState, UniverseEcho, UniverseMilestoneState, UniverseMoment, UniverseProfile, UniverseSignature, UniverseSnapshot,
  StardustShapingState, UnknownCoordinate, UniverseState, UserPreference,
} from '../models/universe'

export const BACKUP_FORMAT = 'my-universe-backup' as const
export const BACKUP_FORMAT_VERSION = 1
export const BACKUP_EXTENSION = '.myuniverse'
export const BACKUP_MIME_TYPE = 'application/vnd.my-universe.backup+json'
export const CURRENT_APP_VERSION = '0.11.1'
export const CURRENT_SCHEMA_VERSION = 13
export const LEGACY_UNIVERSE_ID = 'Universe-0825'

export interface BackupAppState { hasCompletedIntro: boolean; installDate: string; lastOpenDate: string; openCount: number }
export interface UniverseBackupPayload {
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
  app: BackupAppState
  backup: BackupMetadataState
}
export interface UniverseBackupFile { format: typeof BACKUP_FORMAT; formatVersion: number; universeId: string; appVersion: string; schemaVersion: number; exportedAt: string; checksumAlgorithm: 'SHA-256'; checksum: string; encryption?: { algorithm: string; [key: string]: unknown }; payload: UniverseBackupPayload }
export interface BackupPreview { exportedAt: string; appVersion: string; universeId: string; worldStructureCount: number; calibrationEstablished: boolean; dailyObservationCount: number; echoCount: number; futureBeaconCount: number; unknownCoordinateCount: number; discoveredArtifactCount: number; giftTokenCount: number; discoveredCelestialCount: number; establishedTrackCount: number }

export function payloadToSnapshot(payload: UniverseBackupPayload, importedAt: string, installationId: string): UniverseSnapshot {
  return {
    schemaVersion: 13, owner: structuredClone(payload.owner), profile: structuredClone(payload.profile), universe: structuredClone(payload.universe), calibration: structuredClone(payload.calibration), dailyObservations: structuredClone(payload.dailyObservations), celestialEvents: structuredClone(payload.celestialEvents), collections: structuredClone(payload.collections), milestones: structuredClone(payload.milestones), signatures: structuredClone(payload.signatures), resonanceComparisons: structuredClone(payload.resonanceComparisons), starWishState: structuredClone(payload.starWishState), planetPersonalization: structuredClone(payload.planetPersonalization), stardustShaping: structuredClone(payload.stardustShaping), universeMoments: structuredClone(payload.universeMoments), universeEchoes: structuredClone(payload.universeEchoes), hiddenSignals: structuredClone(payload.hiddenSignals), temporalLayer: structuredClone(payload.temporalLayer), echoScheduler: structuredClone(payload.echoScheduler), resonanceEvents: structuredClone(payload.resonanceEvents), resonanceTraces: structuredClone(payload.resonanceTraces), resonanceEngine: structuredClone(payload.resonanceEngine), futureBeacons: structuredClone(payload.futureBeacons), futureLayer: structuredClone(payload.futureLayer), universeCoreSnapshots: structuredClone(payload.universeCoreSnapshots), universeCore: structuredClone(payload.universeCore), unknownCoordinates: structuredClone(payload.unknownCoordinates), publicProfileSettings: structuredClone(payload.publicProfileSettings), peers: structuredClone(payload.peers), galaxy: structuredClone(payload.galaxy), encounters: structuredClone(payload.encounters), memoryFragments: structuredClone(payload.memoryFragments), planetLocations: structuredClone(payload.planetLocations), preferences: structuredClone(payload.preferences),
    app: { ...structuredClone(payload.app), installationId, developerMode: false, debugDateOverride: null, pendingRestoreConnection: true, capabilityPreview: {}, planetLayerDebug: { disableTraitLayer: false, disablePersonalization: false, disableDaily: false, disableEvent: false, disableTemporal: false, disableResonance: false, showFutureLayer: true, showAnchorCoordinates: false, showAllEchoCoordinates: false, previewTransitions: false, previewEchoDensity: null, previewHistoricalGlow: false, showObservationGrid: false, showCurrentObservationCell: false, hitTestOverlay: false, previewObservationType: null, worldSceneShowCandidates: false, worldSceneShowScores: false, worldSceneDensity: 4 } },
    backup: { ...structuredClone(payload.backup), formatVersion: BACKUP_FORMAT_VERSION, lastBackupImportAt: importedAt },
  }
}
