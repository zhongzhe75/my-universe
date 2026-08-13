import { surfaceMotifConfig } from '../../content/planetPersonalization'
import { hashSeed, SeededRandom } from '../daily/seededRandom'
import type { PlanetLocation, SurfaceMotifId, SurfaceMotifSelection } from '../models/universe'

export const SURFACE_ALGORITHM_VERSION = 'surface-v1' as const
export const MAX_SURFACE_MOTIFS = 3

const round = (value: number): number => Math.round(value * 1_000) / 1_000
const MOTIF_COORDINATE_ORDER: SurfaceMotifId[] = ['ocean', 'rain', 'forest', 'city_lights', 'mountain', 'snow', 'morning_mist', 'flower_field']

export function assertSurfaceMotifSelection(ids: SurfaceMotifId[], maximum = MAX_SURFACE_MOTIFS): void {
  if (ids.length > maximum) throw new Error(`A maximum of ${maximum} surface motifs is allowed`)
  if (new Set(ids).size !== ids.length) throw new Error('Surface motifs must be unique')
}

export function generateSurfaceMotifSelection(
  universeId: string,
  motifId: SurfaceMotifId,
  selectedAt: string,
): SurfaceMotifSelection {
  const seed = `${universeId}|${motifId}|${SURFACE_ALGORITHM_VERSION}`
  const random = new SeededRandom(seed)
  const motifIndex = MOTIF_COORDINATE_ORDER.indexOf(motifId)
  const angle = (motifIndex * 137.508 + random.between(-11, 11)) * Math.PI / 180
  const radius = random.between(24, 43)
  return {
    motifId,
    coordinate: {
      latitude: round(Math.sin(angle) * radius * .86),
      longitude: round(Math.cos(angle) * radius * 1.28),
    },
    visual: {
      scale: round(random.between(0.82, 1.16)),
      rotation: round(random.between(-28, 28)),
      intensity: round(random.between(0.62, 0.88)),
      hueShift: round(random.between(-12, 12)),
    },
    algorithmVersion: SURFACE_ALGORITHM_VERSION,
    selectedAt,
  }
}

export function surfaceAnchorId(universeId: string, motifId: SurfaceMotifId): string {
  const shortHash = hashSeed(`${universeId}|${motifId}|anchor|${SURFACE_ALGORITHM_VERSION}`).toString(16).padStart(8, '0')
  return `surface-anchor:${motifId}:${shortHash}`
}

export function createSurfaceAnchor(
  universeId: string,
  selection: SurfaceMotifSelection,
  createdAt: string,
  existing?: PlanetLocation,
): PlanetLocation {
  const config = surfaceMotifConfig(selection.motifId)
  return {
    id: existing?.id ?? surfaceAnchorId(universeId, selection.motifId),
    label: existing?.label || config.defaultLocationLabel,
    latitude: selection.coordinate.latitude,
    longitude: selection.coordinate.longitude,
    kind: 'surface_anchor',
    status: 'unlocked',
    memoryFragmentIds: existing?.memoryFragmentIds ?? [],
    motifId: selection.motifId,
    ...(existing?.localName ? { localName: existing.localName } : {}),
    isPublic: false,
    createdAt: existing?.createdAt ?? createdAt,
  }
}

export function surfacePosition(coordinate: SurfaceMotifSelection['coordinate']): { x: number; y: number } {
  return {
    x: round(50 + coordinate.longitude * 0.58),
    y: round(50 - coordinate.latitude * 0.58),
  }
}
