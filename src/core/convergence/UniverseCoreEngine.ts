import { canonicalSerialize } from '../backup/canonicalSerialize'
import { hashSeed, SeededRandom } from '../daily/seededRandom'
import type {
  CoreFutureSummary,
  CoreHistorySummary,
  CoreResonanceSummary,
  CoreTemporalSummary,
  UniverseCoreGeometry,
  UniverseCoreSnapshot,
  UniverseSnapshot,
} from '../models/universe'
import { createHistoricalPlanetSnapshot } from '../temporal/historicalPlanetSnapshot'
import { zodiacRegistry, zodiacService } from '../zodiac/ZodiacService'

export const UNIVERSE_CORE_ALGORITHM_VERSION = 'universe-core-v1' as const

const round = (value: number, precision = 1_000): number => Math.round(value * precision) / precision
const checksumFor = (value: unknown, namespace: string): string =>
  hashSeed(`${canonicalSerialize(value)}|${namespace}`).toString(16).padStart(8, '0')

function temporalSummary(snapshot: UniverseSnapshot): CoreTemporalSummary {
  const unsigned = {
    echoesRevealed: snapshot.universeEchoes.filter((item) => item.state === 'revealed').length,
    signalsDecoded: snapshot.hiddenSignals.filter((item) => item.state === 'decoded').length,
    glyphsFormed: snapshot.temporalLayer.glyphs.length,
    echoDensityLevel: snapshot.temporalLayer.echoDensityLevel,
  }
  return { ...unsigned, checksum: checksumFor({ ...unsigned, temporalGlowSeed: snapshot.temporalLayer.temporalGlowSeed }, 'core-temporal-v1') }
}

function resonanceSummary(snapshot: UniverseSnapshot): CoreResonanceSummary {
  const stabilized = snapshot.resonanceEvents.filter((item) => item.state === 'stabilized')
  const primary = snapshot.resonanceEngine.primaryEventId
    ? snapshot.resonanceEvents.find((item) => item.id === snapshot.resonanceEngine.primaryEventId)
    : stabilized[0]
  const unsigned: Omit<CoreResonanceSummary, 'checksum'> = {
    stabilizedEvents: stabilized.length,
    traceCount: snapshot.resonanceTraces.length,
    ...(primary ? { primaryKind: primary.resonanceKind } : {}),
    pulseMode: snapshot.resonanceTraces.length > 1 ? 'layered' : snapshot.resonanceTraces.length ? 'steady' : 'quiet',
  }
  return { ...unsigned, checksum: checksumFor(unsigned, 'core-resonance-v1') }
}

function futureSummary(snapshot: UniverseSnapshot): CoreFutureSummary {
  const unsigned = {
    layerEstablished: snapshot.futureLayer.status === 'established',
    beaconCount: snapshot.futureBeacons.length,
    directionAngles: snapshot.futureBeacons.map((item) => round(item.coordinate.angle)),
  }
  return { ...unsigned, checksum: checksumFor(unsigned, 'core-future-v1') }
}

function historySummary(snapshot: UniverseSnapshot): CoreHistorySummary {
  return {
    dailyObservations: snapshot.dailyObservations.length,
    celestialEvents: snapshot.celestialEvents.filter((item) => item.status !== 'undiscovered').length,
    echoesRevealed: snapshot.universeEchoes.filter((item) => item.state === 'revealed').length,
    artifactsDiscovered: snapshot.collections.artifacts.length,
    futureBeacons: snapshot.futureBeacons.length,
    significantMoments: snapshot.universeMoments.filter((item) => item.planetSnapshot).length,
  }
}

interface GeometryInput {
  universeId: string
  signatureChecksum: string
  signatureSymmetry: number
  signatureNodeCount: number
  planetSnapshotChecksum: string
  temporal: CoreTemporalSummary
  resonance: CoreResonanceSummary
  future: CoreFutureSummary
  zodiacSymbol: string
  zodiacIndex: number
  spectrum: { primaryHue: number; secondaryHue: number; saturation: number; luminosity: number }
}

export function generateUniverseCoreGeometry(input: GeometryInput): UniverseCoreGeometry {
  const seed = [
    input.universeId,
    input.signatureChecksum,
    input.planetSnapshotChecksum,
    canonicalSerialize(input.temporal),
    canonicalSerialize(input.future),
    UNIVERSE_CORE_ALGORITHM_VERSION,
  ].join('|')
  const random = new SeededRandom(seed)
  const symmetryOrder = Math.max(3, Math.min(12, Math.round(input.signatureSymmetry || 6)))
  const rotation = round(random.between(0, 360))
  const orbitRadii: [number, number, number] = [
    round(random.between(42, 49)),
    round(random.between(67, 76)),
    round(random.between(91, 102)),
  ]
  const ringNodeCount = Math.max(symmetryOrder, Math.min(12, input.signatureNodeCount || symmetryOrder))
  const nodes = [{ id: 'core-center', x: 160, y: 160, radius: round(random.between(4.2, 6.4)), luminosity: .94 }]
  for (let index = 0; index < ringNodeCount; index += 1) {
    const angle = (rotation + index * (360 / ringNodeCount) + random.between(-3.5, 3.5)) * Math.PI / 180
    const radius = orbitRadii[index % 2]
    nodes.push({
      id: `core-node-${index + 1}`,
      x: round(160 + Math.cos(angle) * radius),
      y: round(160 + Math.sin(angle) * radius),
      radius: round(random.between(1.5, 3.4)),
      luminosity: round(random.between(.42, .88)),
    })
  }
  const connections = nodes.slice(1).flatMap((node, index) => [
    { id: `core-spoke-${index + 1}`, from: 'core-center', to: node.id, opacity: round(random.between(.18, .42)) },
    { id: `core-ring-${index + 1}`, from: node.id, to: nodes[1 + ((index + 1) % (nodes.length - 1))].id, opacity: round(random.between(.12, .3)) },
  ])
  const futureAngle = input.future.directionAngles[0] ?? round(random.between(0, 360))
  const unsigned: Omit<UniverseCoreGeometry, 'checksum'> = {
    algorithmVersion: UNIVERSE_CORE_ALGORITHM_VERSION,
    seed,
    viewBox: 320,
    center: { x: 160, y: 160 },
    symmetryOrder,
    rotation,
    orbitRadii,
    nodes,
    connections,
    spectrum: input.spectrum,
    temporalTexture: {
      bands: Math.max(1, Math.min(6, input.temporal.echoDensityLevel + input.temporal.glyphsFormed)),
      rotation: round(random.between(0, 180)),
      opacity: round(.12 + Math.min(.28, input.temporal.echoDensityLevel * .06)),
    },
    pulse: {
      durationSeconds: round(input.resonance.pulseMode === 'layered' ? random.between(3.8, 4.8) : random.between(5.2, 7.2)),
      amplitude: round(input.resonance.pulseMode === 'quiet' ? .18 : .3 + Math.min(.32, input.resonance.traceCount * .07)),
      phase: round(random.between(0, 1)),
    },
    futureVector: { angle: futureAngle, length: round(random.between(104, 126)) },
    zodiacRing: { symbol: input.zodiacSymbol, highlightedIndex: input.zodiacIndex, rotation: round(random.between(0, 360)) },
  }
  return { ...unsigned, checksum: checksumFor(unsigned, 'core-geometry-v1') }
}

export function createUniverseCoreSnapshot(
  source: UniverseSnapshot,
  createdAt: string,
  debugGenerated = false,
): UniverseCoreSnapshot {
  if (!source.owner?.zodiacId) throw new Error('Owner identity is required before Universe Core convergence')
  const signature = [...source.signatures].reverse().find((item) => item.status !== 'archived') ?? source.signatures.at(-1)
  if (!signature) throw new Error('Signature is required before Universe Core convergence')
  if (!source.resonanceEvents.some((item) => item.state === 'stabilized')) throw new Error('Present resonance is required before Universe Core convergence')
  if (source.futureLayer.status !== 'established' || !source.futureBeacons.length) throw new Error('Future Layer is required before Universe Core convergence')

  const zodiac = zodiacService.get(source.owner.zodiacId)
  const planetSnapshot = createHistoricalPlanetSnapshot(source, { generatedAt: createdAt, signature })
  const planetSnapshotChecksum = checksumFor(planetSnapshot, 'core-planet-snapshot-v1')
  const temporal = temporalSummary(source)
  const resonance = resonanceSummary(source)
  const future = futureSummary(source)
  const spectrum = planetSnapshot.spectrum
  const geometry = generateUniverseCoreGeometry({
    universeId: source.owner.universeId,
    signatureChecksum: signature.checksum,
    signatureSymmetry: signature.geometry.symmetryOrder ?? 6,
    signatureNodeCount: (signature.geometry.foundationNodes?.length ?? 0) + (signature.geometry.outerNodes?.length ?? 0),
    planetSnapshotChecksum,
    temporal,
    resonance,
    future,
    zodiacSymbol: zodiac.symbol,
    zodiacIndex: zodiacRegistry.findIndex((item) => item.id === zodiac.id),
    spectrum: {
      primaryHue: spectrum?.primaryHue ?? 210,
      secondaryHue: spectrum?.secondaryHue ?? 238,
      saturation: round(spectrum ? (spectrum.saturationRange[0] + spectrum.saturationRange[1]) / 2 : 38),
      luminosity: round(spectrum ? (spectrum.luminosityRange[0] + spectrum.luminosityRange[1]) / 2 : 54),
    },
  })
  const version = source.universeCoreSnapshots.length + 1
  const unsigned: Omit<UniverseCoreSnapshot, 'checksum'> = {
    id: `universe-core:${source.owner.universeId}:${version}`,
    universeId: source.owner.universeId,
    createdAt,
    ownerSnapshot: { universeId: source.owner.universeId, profileRevision: source.owner.profileRevision },
    zodiacSnapshot: { id: zodiac.id, nameZh: zodiac.nameZh, nameEn: zodiac.nameEn, symbol: zodiac.symbol },
    signatureSnapshot: {
      id: signature.id,
      version: signature.version,
      algorithmVersion: signature.algorithmVersion ?? 1,
      checksum: signature.checksum,
      symmetryOrder: signature.geometry.symmetryOrder ?? 6,
    },
    planetSnapshot,
    planetSnapshotChecksum,
    temporalSummary: temporal,
    resonanceSummary: resonance,
    futureSummary: future,
    historySummary: historySummary(source),
    geometry,
    privacy: 'private',
    version,
    ...(debugGenerated ? { debugGenerated: true } : {}),
  }
  return { ...unsigned, checksum: checksumFor(unsigned, 'universe-core-snapshot-v1') }
}

export interface UniverseCoreComparison {
  signatureChanged: boolean
  spectrumChanged: boolean
  dailyObservationDelta: number
  echoDelta: number
  futureBeaconDelta: number
  currentProfileRevision: number
  frozenProfileRevision: number
}

export function compareCurrentToUniverseCore(source: UniverseSnapshot, core: UniverseCoreSnapshot): UniverseCoreComparison {
  const signature = [...source.signatures].reverse().find((item) => item.status !== 'archived') ?? source.signatures.at(-1)
  return {
    signatureChanged: signature?.checksum !== core.signatureSnapshot.checksum,
    spectrumChanged: canonicalSerialize(source.planetPersonalization.spectrum?.spectrum) !== canonicalSerialize(core.planetSnapshot.spectrum),
    dailyObservationDelta: source.dailyObservations.length - core.historySummary.dailyObservations,
    echoDelta: source.universeEchoes.filter((item) => item.state === 'revealed').length - core.historySummary.echoesRevealed,
    futureBeaconDelta: source.futureBeacons.length - core.historySummary.futureBeacons,
    currentProfileRevision: source.owner?.profileRevision ?? 0,
    frozenProfileRevision: core.ownerSnapshot.profileRevision,
  }
}
