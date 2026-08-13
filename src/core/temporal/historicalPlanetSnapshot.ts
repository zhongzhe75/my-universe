import type {
  HistoricalPlanetSnapshot,
  UniverseSignature,
  UniverseSnapshot,
} from '../models/universe'
import { worldCapabilityResolver } from '../capabilities/WorldCapabilityResolver'

export interface HistoricalPlanetSnapshotOptions {
  generatedAt: string
  signature?: UniverseSignature
  layers?: Partial<Record<'signature' | 'spectrum' | 'surface', boolean>>
  /** Only backup/migration interpretation may write the old percentage metadata. */
  legacyCompletion?: number
  backfilled?: boolean
}

/** Captures immutable visual facts. It never keeps live references to the current Planet. */
export function createHistoricalPlanetSnapshot(
  source: UniverseSnapshot,
  options: HistoricalPlanetSnapshotOptions,
): HistoricalPlanetSnapshot {
  const capabilities = worldCapabilityResolver.resolve(source)
  const currentSignature = options.signature
    ?? [...source.signatures].reverse().find((item) => item.status !== 'archived')
    ?? source.signatures.at(-1)
  const includeSpectrum = options.layers?.spectrum ?? capabilities.planetSpectrumEstablished
  const includeSurface = options.layers?.surface ?? capabilities.planetSurfaceEstablished
  const includeSignature = options.layers?.signature ?? capabilities.signatureEstablished

  return {
    snapshotVersion: 1,
    zodiacId: options.signature?.zodiacId ?? source.owner?.zodiacId ?? source.universe.planetState.zodiacId,
    ...(includeSignature && currentSignature ? { signatureChecksum: currentSignature.checksum } : {}),
    ...(includeSpectrum && source.planetPersonalization.spectrum
      ? { spectrum: structuredClone(source.planetPersonalization.spectrum.spectrum) }
      : {}),
    surfaceVisualSummary: {
      initialized: includeSurface && Boolean(source.planetPersonalization.surfaceAnchoredAt),
      motifs: includeSurface ? source.planetPersonalization.surfaceMotifs.map((item) => ({
        motifId: item.motifId,
        coordinate: structuredClone(item.coordinate),
        visual: structuredClone(item.visual),
      })) : [],
    },
    appearanceSnapshot: structuredClone(source.universe.planetState.appearance),
    mood: source.universe.planetState.mood,
    lightLevel: source.universe.planetState.lightLevel,
    ...(options.legacyCompletion !== undefined ? { completion: options.legacyCompletion } : {}),
    generatedAt: options.generatedAt,
    ...(options.backfilled ? { backfilled: true } : {}),
  }
}
