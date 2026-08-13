import { surfaceMotifObservation, surfaceObservationTemplates } from '../../content/planetObservations'
import { hashSeed } from '../daily/seededRandom'
import type {
  DailySkyState,
  PlanetCoordinate,
  PlanetLocation,
  ResonanceTrace,
  StardustAllocation,
  SurfaceMotifSelection,
  SurfaceObservationType,
  UniverseEcho,
} from '../models/universe'
import { normalizeLongitude, projectSphericalFeature, type SphereViewRotation } from './sphericalProjection'

export type PlanetObservationContext =
  | 'echo'
  | 'resonance_trace'
  | 'surface_anchor'
  | 'surface_motif'
  | 'stardust_node'
  | 'unknown_surface'

export interface ObservationCell { id: string; latitudeBand: number; longitudeBand: number }

export interface PlanetObservationResult {
  context: PlanetObservationContext
  coordinate: PlanetCoordinate
  cell: ObservationCell
  type: SurfaceObservationType
  title?: string
  text: string
  targetId?: string
  enterable: boolean
}

export interface ObservationResolveInput {
  universeId: string
  localDate: string
  coordinate: PlanetCoordinate
  rotation: SphereViewRotation
  dailySky?: DailySkyState
  lightingState: number
  echoes: UniverseEcho[]
  traces: ResonanceTrace[]
  locations: PlanetLocation[]
  motifs: SurfaceMotifSelection[]
  allocations: StardustAllocation[]
  forcedType?: SurfaceObservationType | null
}

export interface ScreenPointOnPlanet {
  /** 0..1 within the Planet shell. */
  x: number
  y: number
}

const radians = (degrees: number): number => degrees * Math.PI / 180
const degrees = (value: number): number => value * 180 / Math.PI
const angularDistance = (left: PlanetCoordinate, right: PlanetCoordinate): number => {
  const lat1 = radians(left.latitude); const lat2 = radians(right.latitude)
  const delta = radians(normalizeLongitude(left.longitude - right.longitude))
  return degrees(Math.acos(Math.max(-1, Math.min(1, Math.sin(lat1) * Math.sin(lat2) + Math.cos(lat1) * Math.cos(lat2) * Math.cos(delta)))))
}

/** Inverse of the orthographic surface projection used by Planet.tsx. */
export function screenPointToPlanetCoordinate(point: ScreenPointOnPlanet, rotation: SphereViewRotation): PlanetCoordinate | null {
  const bodyInset = .15
  const bodySize = .7
  const normalizedX = ((point.x - bodyInset) / bodySize - .5) / .488
  const normalizedY = (.5 - (point.y - bodyInset) / bodySize) / .488
  const radialSquared = normalizedX * normalizedX + normalizedY * normalizedY
  if (radialSquared > 1) return null
  const depth = Math.sqrt(Math.max(0, 1 - radialSquared))
  const pitch = radians(rotation.pitch)
  const unpitchedY = normalizedY * Math.cos(pitch) + depth * Math.sin(pitch)
  const unpitchedDepth = -normalizedY * Math.sin(pitch) + depth * Math.cos(pitch)
  return {
    latitude: Math.round(degrees(Math.asin(Math.max(-1, Math.min(1, unpitchedY)))) * 1000) / 1000,
    longitude: Math.round(normalizeLongitude(degrees(Math.atan2(normalizedX, unpitchedDepth)) + rotation.longitude) * 1000) / 1000,
  }
}

export function observationCell(coordinate: PlanetCoordinate): ObservationCell {
  const latitudeBand = Math.max(0, Math.min(11, Math.floor((coordinate.latitude + 90) / 15)))
  const longitudeBand = Math.max(0, Math.min(23, Math.floor((normalizeLongitude(coordinate.longitude) + 180) / 15)))
  return { id: `cell:${latitudeBand}:${longitudeBand}`, latitudeBand, longitudeBand }
}

function nearest<T extends { coordinate: PlanetCoordinate }>(items: T[], coordinate: PlanetCoordinate, radius: number): T | undefined {
  return items
    .map((item) => ({ item, distance: angularDistance(item.coordinate, coordinate) }))
    .filter(({ distance }) => distance <= radius)
    .sort((a, b) => a.distance - b.distance)[0]?.item
}

function visible(coordinate: PlanetCoordinate, rotation: SphereViewRotation): boolean {
  return projectSphericalFeature(coordinate, rotation).visible
}

export class PlanetObservationEngine {
  resolve(input: ObservationResolveInput): PlanetObservationResult {
    if (!visible(input.coordinate, input.rotation)) throw new Error('Back-facing coordinates cannot be observed')
    const cell = observationCell(input.coordinate)

    const echo = nearest(input.echoes.map((item) => ({ ...item, coordinate: item.coordinate })), input.coordinate, 8)
    if (echo) return { context: 'echo', coordinate: input.coordinate, cell, type: 'unknown', title: '检测到旧信号。', text: '这里保留着一段可以重新观测的记录。', targetId: echo.id, enterable: true }

    const trace = nearest(input.traces.map((item) => ({ ...item, coordinate: item.coordinate })), input.coordinate, 7)
    if (trace) return { context: 'resonance_trace', coordinate: input.coordinate, cell, type: 'light', title: '这里曾发生过一次共振。', text: '一条稳定的共振痕迹仍留在这里。', targetId: trace.resonanceEventId, enterable: true }

    const anchor = nearest(input.locations.filter((item) => item.kind === 'surface_anchor').map((item) => ({ ...item, coordinate: { latitude: item.latitude, longitude: item.longitude } })), input.coordinate, 10)
    if (anchor) {
      const motif = anchor.motifId ? input.motifs.find((item) => item.motifId === anchor.motifId) : undefined
      const lines = surfaceMotifObservation[anchor.motifId ?? ''] ?? ['当前区域保持稳定。']
      const index = hashSeed(`${input.universeId}|${input.localDate}|${anchor.id}|anchor-observation-v1`) % lines.length
      return { context: 'surface_anchor', coordinate: input.coordinate, cell, type: motif ? 'surface' : 'unknown', title: anchor.localName || anchor.label, text: lines[index], targetId: anchor.id, enterable: true }
    }

    const motif = nearest(input.motifs.map((item) => ({ ...item, coordinate: item.coordinate })), input.coordinate, 14)
    if (motif) {
      const lines = surfaceMotifObservation[motif.motifId] ?? ['当前区域保持稳定。']
      const index = hashSeed(`${input.universeId}|${input.localDate}|${motif.motifId}|motif-observation-v1`) % lines.length
      return { context: 'surface_motif', coordinate: input.coordinate, cell, type: 'surface', text: lines[index], enterable: false }
    }

    const glow = nearest(input.allocations.filter((item): item is StardustAllocation & { coordinate: PlanetCoordinate } => item.targetType === 'surface_glow' && Boolean(item.coordinate)), input.coordinate, 7)
    if (glow) return { context: 'stardust_node', coordinate: input.coordinate, cell, type: 'dust', title: '星尘聚集点', text: '这里的星尘已经形成稳定微光。', targetId: glow.id, enterable: true }

    const type = input.forcedType ?? this.typeFor(input, cell)
    const candidates = surfaceObservationTemplates.filter((item) => item.type === type)
    const selected = candidates[hashSeed(`${input.universeId}|${input.localDate}|${cell.id}|${input.dailySky?.dustActivityModifier ?? 1}|${input.lightingState}|observation-v1`) % candidates.length]
    return { context: 'unknown_surface', coordinate: input.coordinate, cell, type, text: selected.text, enterable: false }
  }

  private typeFor(input: ObservationResolveInput, cell: ObservationCell): SurfaceObservationType {
    const sky = input.dailySky
    const seed = `${input.universeId}|${input.localDate}|${cell.id}|${sky?.cloudDriftModifier ?? 1}|${sky?.dustActivityModifier ?? 1}|${input.lightingState}|observation-type-v1`
    const weighted: SurfaceObservationType[] = ['surface', 'light', 'atmosphere', 'dust', 'quiet', 'unknown']
    if ((sky?.dustActivityModifier ?? 1) > 1.03) weighted.push('dust', 'dust')
    if ((sky?.cloudDriftModifier ?? 1) > 1.03) weighted.push('atmosphere', 'atmosphere')
    if (input.lightingState > .58) weighted.push('light')
    return weighted[hashSeed(seed) % weighted.length]
  }
}

export const planetObservationEngine = new PlanetObservationEngine()
