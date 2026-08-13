import { axisResultsToTraits, calculateAxisResults, getCompletedAxisCount } from '../calibration/calibrationEngine'
import { DEFAULT_PLANET_APPEARANCE, mapAxesToPlanetAppearance } from '../calibration/planetAppearance'
import { calculateResonanceComparisons } from '../zodiac/resonanceEngine'
import type { CelestialEvent, UniverseSnapshot } from '../models/universe'
import type { UniverseBackupPayload } from './backupFormat'
import { BACKUP_FORMAT_VERSION } from './backupFormat'

function removeEventRewards(snapshot: UniverseSnapshot, events: CelestialEvent[]): void {
  const eventIds = new Set(events.map((event) => event.id))
  for (const event of events) {
    if (event.status === 'recovered') {
      snapshot.universe.stardust = Math.max(0, snapshot.universe.stardust - (event.residualClaimedAt ? event.residualStardust ?? 0 : 0) - (event.type === 'stardust' ? event.stardustAmount ?? 0 : 0))
    }
    if (event.type === 'artifact') {
      snapshot.universe.discoveredStars = snapshot.universe.discoveredStars.filter((id) => id !== `artifact:${event.contentId}`)
    }
  }
  snapshot.collections.artifacts = snapshot.collections.artifacts.filter((item) => !eventIds.has(item.eventId))
  snapshot.collections.giftTokens = snapshot.collections.giftTokens.filter((item) => !eventIds.has(item.eventId))
}

export function createFormalBackupPayload(source: UniverseSnapshot, exportedAt: string): UniverseBackupPayload {
  const snapshot = structuredClone(source)
  const debugObservationIds = new Set(snapshot.dailyObservations.filter((item) => item.debugGenerated).map((item) => item.id))
  const debugEvents = snapshot.celestialEvents.filter((item) => item.debugGenerated || debugObservationIds.has(item.observationId))
  removeEventRewards(snapshot, debugEvents)
  snapshot.dailyObservations = snapshot.dailyObservations.filter((item) => !item.debugGenerated).map(({ debugGenerated: _, ...item }) => item)
  snapshot.celestialEvents = snapshot.celestialEvents
    .filter((item) => !item.debugGenerated && !debugObservationIds.has(item.observationId))
    .map(({ debugGenerated: _, ...item }) => item)

  if (snapshot.calibration.debugGenerated) {
    snapshot.calibration = { status: 'not_started', currentNodeIndex: 0, answers: [], axisResults: [], resultVersion: 1 }
    snapshot.profile.traits = {}
    snapshot.universe.planetState.appearance = { ...DEFAULT_PLANET_APPEARANCE }
    snapshot.universe.planetState.mood = 'quiet'
    snapshot.universe.planetState.lightLevel = 0.42
    removeEventRewards(snapshot, snapshot.celestialEvents)
    snapshot.dailyObservations = []
    snapshot.celestialEvents = []
    snapshot.signatures = []
    snapshot.resonanceComparisons = []
    snapshot.starWishState = { wishes: [] }
    snapshot.planetPersonalization = { status: 'not_initialized', surfaceMotifs: [], version: 1 }
    snapshot.resonanceEvents = []
    snapshot.resonanceTraces = []
    snapshot.resonanceEngine = { status: 'not_initialized', version: 1 }
    snapshot.futureBeacons = []
    snapshot.futureLayer = { status: 'not_initialized', beaconIds: [], version: 1 }
    snapshot.universeCoreSnapshots = []
    snapshot.universeCore = { status: 'not_initialized', version: 1 }
    snapshot.unknownCoordinates = []
    snapshot.planetLocations = snapshot.planetLocations.filter((item) => item.kind !== 'surface_anchor')
    snapshot.milestones.achieved = snapshot.milestones.achieved.filter((item) => !['CALIBRATION_ESTABLISHED', 'DAILY_CELESTIAL_ESTABLISHED', 'ZODIAC_RESONANCE_ESTABLISHED', 'STAR_WISH_FIELD_ESTABLISHED', 'PLANET_SPECTRUM_ESTABLISHED', 'PLANET_SURFACE_ESTABLISHED', 'TEMPORAL_LAYER_ESTABLISHED', 'HIDDEN_SIGNAL_DECODED', 'RESONANCE_LAYER_ESTABLISHED', 'FUTURE_LAYER_ESTABLISHED'].includes(item.id))
    snapshot.milestones.pending = snapshot.milestones.pending.filter((item) => !['CALIBRATION_ESTABLISHED', 'DAILY_CELESTIAL_ESTABLISHED', 'ZODIAC_RESONANCE_ESTABLISHED', 'STAR_WISH_FIELD_ESTABLISHED', 'PLANET_SPECTRUM_ESTABLISHED', 'PLANET_SURFACE_ESTABLISHED', 'TEMPORAL_LAYER_ESTABLISHED', 'HIDDEN_SIGNAL_DECODED', 'RESONANCE_LAYER_ESTABLISHED', 'FUTURE_LAYER_ESTABLISHED'].includes(item))
  } else {
    const answers = snapshot.calibration.answers
    snapshot.calibration.axisResults = calculateAxisResults(answers)
    delete snapshot.calibration.debugGenerated
    const completedAxes = getCompletedAxisCount(answers)
    snapshot.profile.traits = axisResultsToTraits(snapshot.calibration.axisResults)
    snapshot.universe.planetState.appearance = mapAxesToPlanetAppearance(snapshot.calibration.axisResults, completedAxes)
  }

  snapshot.signatures = snapshot.signatures.filter((item) => !item.debugGenerated).map(({ debugGenerated: _, ...item }) => item)
  snapshot.starWishState.wishes = snapshot.starWishState.wishes.filter((item) => !item.debugGenerated).map(({ debugGenerated: _, ...item }) => item)
  if (snapshot.starWishState.debugInitialized) {
    snapshot.starWishState = { wishes: [] }
    snapshot.milestones.achieved = snapshot.milestones.achieved.filter((item) => item.id !== 'STAR_WISH_FIELD_ESTABLISHED')
    snapshot.milestones.pending = snapshot.milestones.pending.filter((item) => item !== 'STAR_WISH_FIELD_ESTABLISHED')
  } else {
    delete snapshot.starWishState.debugInitialized
  }
  const formalSignature = [...snapshot.signatures].reverse().find((item) => item.status !== 'archived')
  if (formalSignature) {
    snapshot.resonanceComparisons = calculateResonanceComparisons(formalSignature.traitSnapshot, formalSignature.zodiacId ?? snapshot.owner?.zodiacId ?? 'virgo', formalSignature.id)
  } else {
    snapshot.resonanceComparisons = []
    snapshot.starWishState = { wishes: [] }
    snapshot.milestones.achieved = snapshot.milestones.achieved.filter((item) => item.id !== 'ZODIAC_RESONANCE_ESTABLISHED' && item.id !== 'STAR_WISH_FIELD_ESTABLISHED')
    snapshot.milestones.pending = snapshot.milestones.pending.filter((item) => item !== 'ZODIAC_RESONANCE_ESTABLISHED' && item !== 'STAR_WISH_FIELD_ESTABLISHED')
  }

  const hasRealCycle = snapshot.dailyObservations.some((item) => item.completedAt)
  if (!hasRealCycle) {
    snapshot.milestones.achieved = snapshot.milestones.achieved.filter((item) => item.id !== 'DAILY_CELESTIAL_ESTABLISHED')
    snapshot.milestones.pending = snapshot.milestones.pending.filter((item) => item !== 'DAILY_CELESTIAL_ESTABLISHED')
  }

  const debugMomentIds = new Set(snapshot.universeMoments.filter((item) => item.debugGenerated).map((item) => item.id))
  const removedEchoIds = new Set(snapshot.universeEchoes.filter((item) => debugMomentIds.has(item.momentId)).map((item) => item.id))
  snapshot.universeMoments = snapshot.universeMoments.filter((item) => !item.debugGenerated).map(({ debugGenerated: _, ...item }) => item)
  snapshot.universeEchoes = snapshot.universeEchoes.filter((item) => !removedEchoIds.has(item.id) && snapshot.universeMoments.some((moment) => moment.id === item.momentId))
  snapshot.hiddenSignals = snapshot.hiddenSignals.filter((signal) => !signal.sourceEchoIds.some((id) => removedEchoIds.has(id)))
  const signalIds = new Set(snapshot.hiddenSignals.map((signal) => signal.id))
  snapshot.temporalLayer.glyphs = snapshot.temporalLayer.glyphs.filter((glyph) => signalIds.has(glyph.signalId))
  snapshot.echoScheduler.activeEchoIds = snapshot.echoScheduler.activeEchoIds.filter((id) => snapshot.universeEchoes.some((echo) => echo.id === id))
  if (snapshot.echoScheduler.primaryEchoId && !snapshot.universeEchoes.some((echo) => echo.id === snapshot.echoScheduler.primaryEchoId)) delete snapshot.echoScheduler.primaryEchoId
  if (!snapshot.universeEchoes.some((echo) => echo.state === 'revealed')) {
    snapshot.milestones.achieved = snapshot.milestones.achieved.filter((item) => item.id !== 'TEMPORAL_LAYER_ESTABLISHED' && item.id !== 'HIDDEN_SIGNAL_DECODED')
    snapshot.milestones.pending = snapshot.milestones.pending.filter((item) => item !== 'TEMPORAL_LAYER_ESTABLISHED' && item !== 'HIDDEN_SIGNAL_DECODED')
    snapshot.hiddenSignals = []
    snapshot.temporalLayer.glyphs = []
    snapshot.temporalLayer.echoDensityLevel = 0
  } else if (!snapshot.hiddenSignals.some((signal) => signal.state === 'decoded')) {
    snapshot.milestones.achieved = snapshot.milestones.achieved.filter((item) => item.id !== 'HIDDEN_SIGNAL_DECODED')
    snapshot.milestones.pending = snapshot.milestones.pending.filter((item) => item !== 'HIDDEN_SIGNAL_DECODED')
    snapshot.temporalLayer.echoDensityLevel = 1
  }
  const retainedEchoFragmentIds = new Set(snapshot.hiddenSignals.map((signal) => signal.fragment.id))
  snapshot.planetLocations.forEach((location) => {
    location.memoryFragmentIds = location.memoryFragmentIds.filter((id) => !id.startsWith('fragment:') || retainedEchoFragmentIds.has(id))
  })

  const debugResonanceIds = new Set(snapshot.resonanceEvents.filter((event) => event.debugGenerated).map((event) => event.id))
  snapshot.resonanceEvents = snapshot.resonanceEvents
    .filter((event) => !event.debugGenerated)
    .map(({ debugGenerated: _, ...event }) => event)
  snapshot.resonanceTraces = snapshot.resonanceTraces.filter((trace) => !debugResonanceIds.has(trace.resonanceEventId))
  if (snapshot.resonanceEngine.primaryEventId && debugResonanceIds.has(snapshot.resonanceEngine.primaryEventId)) {
    snapshot.resonanceEngine = { status: 'not_initialized', version: 1 }
  }
  if (!snapshot.resonanceEvents.some((event) => event.state === 'stabilized')) {
    snapshot.milestones.achieved = snapshot.milestones.achieved.filter((item) => item.id !== 'RESONANCE_LAYER_ESTABLISHED' && item.id !== 'FUTURE_LAYER_ESTABLISHED')
    snapshot.milestones.pending = snapshot.milestones.pending.filter((item) => item !== 'RESONANCE_LAYER_ESTABLISHED' && item !== 'FUTURE_LAYER_ESTABLISHED')
    snapshot.futureBeacons = []
  }

  snapshot.futureBeacons = snapshot.futureBeacons
    .filter((beacon) => !beacon.debugGenerated)
    .map(({ debugGenerated: _, ...beacon }) => beacon)
  const retainedWishIds = new Set(snapshot.starWishState.wishes.map((wish) => wish.id))
  snapshot.futureBeacons.forEach((beacon) => {
    if (beacon.linkedStarWishId && !retainedWishIds.has(beacon.linkedStarWishId)) delete beacon.linkedStarWishId
  })
  snapshot.futureLayer.beaconIds = snapshot.futureBeacons.map((beacon) => beacon.id)
  snapshot.futureLayer.status = snapshot.futureBeacons.length ? 'established' : 'not_initialized'
  if (!snapshot.futureBeacons.length) {
    delete snapshot.futureLayer.establishedAt
    snapshot.milestones.achieved = snapshot.milestones.achieved.filter((item) => item.id !== 'FUTURE_LAYER_ESTABLISHED')
    snapshot.milestones.pending = snapshot.milestones.pending.filter((item) => item !== 'FUTURE_LAYER_ESTABLISHED')
    snapshot.universeCoreSnapshots = []
    snapshot.universeCore = { status: 'not_initialized', version: 1 }
    snapshot.unknownCoordinates = []
    snapshot.milestones.achieved = snapshot.milestones.achieved.filter((item) => item.id !== 'UNIVERSE_CORE_ESTABLISHED' && item.id !== 'UNKNOWN_COORDINATE_ESTABLISHED')
    snapshot.milestones.pending = snapshot.milestones.pending.filter((item) => item !== 'UNIVERSE_CORE_ESTABLISHED' && item !== 'UNKNOWN_COORDINATE_ESTABLISHED')
  }

  const debugCoreIds = new Set(snapshot.universeCoreSnapshots.filter((item) => item.debugGenerated).map((item) => item.id))
  snapshot.universeCoreSnapshots = snapshot.universeCoreSnapshots
    .filter((item) => !item.debugGenerated)
    .map(({ debugGenerated: _, ...item }) => item)
  if (snapshot.universeCore.primaryCoreId && debugCoreIds.has(snapshot.universeCore.primaryCoreId)) {
    snapshot.universeCore = { status: 'not_initialized', version: 1 }
    snapshot.unknownCoordinates = []
    snapshot.milestones.achieved = snapshot.milestones.achieved.filter((item) => item.id !== 'UNIVERSE_CORE_ESTABLISHED' && item.id !== 'UNKNOWN_COORDINATE_ESTABLISHED')
    snapshot.milestones.pending = snapshot.milestones.pending.filter((item) => item !== 'UNIVERSE_CORE_ESTABLISHED' && item !== 'UNKNOWN_COORDINATE_ESTABLISHED')
  }
  const removedDebugCoordinateIds = new Set(snapshot.unknownCoordinates.filter((coordinate) => coordinate.debugGenerated).map((coordinate) => coordinate.id))
  snapshot.unknownCoordinates = snapshot.unknownCoordinates
    .filter((coordinate) => !coordinate.debugGenerated)
    .map(({ debugGenerated: _, ...coordinate }) => coordinate)
  if (removedDebugCoordinateIds.size && !snapshot.unknownCoordinates.length) {
    snapshot.milestones.achieved = snapshot.milestones.achieved.filter((item) => item.id !== 'UNKNOWN_COORDINATE_ESTABLISHED')
    snapshot.milestones.pending = snapshot.milestones.pending.filter((item) => item !== 'UNKNOWN_COORDINATE_ESTABLISHED')
  }

  return {
    owner: snapshot.owner,
    profile: snapshot.profile,
    universe: snapshot.universe,
    calibration: snapshot.calibration,
    dailyObservations: snapshot.dailyObservations,
    celestialEvents: snapshot.celestialEvents,
    collections: snapshot.collections,
    milestones: snapshot.milestones,
    signatures: snapshot.signatures,
    resonanceComparisons: snapshot.resonanceComparisons,
    starWishState: snapshot.starWishState,
    planetPersonalization: snapshot.planetPersonalization,
    stardustShaping: snapshot.stardustShaping,
    universeMoments: snapshot.universeMoments,
    universeEchoes: snapshot.universeEchoes,
    hiddenSignals: snapshot.hiddenSignals,
    temporalLayer: snapshot.temporalLayer,
    echoScheduler: snapshot.echoScheduler,
    resonanceEvents: snapshot.resonanceEvents,
    resonanceTraces: snapshot.resonanceTraces,
    resonanceEngine: snapshot.resonanceEngine,
    futureBeacons: snapshot.futureBeacons,
    futureLayer: snapshot.futureLayer,
    universeCoreSnapshots: snapshot.universeCoreSnapshots,
    universeCore: snapshot.universeCore,
    unknownCoordinates: snapshot.unknownCoordinates,
    publicProfileSettings: snapshot.publicProfileSettings,
    peers: snapshot.peers,
    galaxy: snapshot.galaxy,
    encounters: snapshot.encounters,
    memoryFragments: snapshot.memoryFragments,
    planetLocations: snapshot.planetLocations,
    preferences: snapshot.preferences,
    app: {
      hasCompletedIntro: snapshot.app.hasCompletedIntro,
      installDate: snapshot.app.installDate,
      lastOpenDate: snapshot.app.lastOpenDate,
      openCount: snapshot.app.openCount,
    },
    backup: {
      formatVersion: BACKUP_FORMAT_VERSION,
      lastBackupExportAt: exportedAt,
      lastBackupImportAt: snapshot.backup.lastBackupImportAt,
      safetyBackupCount: 0,
    },
  }
}
