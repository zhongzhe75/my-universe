import type { SurfaceMotifId, SurfaceMotifVisualState } from '../models/universe'
import { SeededRandom } from '../daily/seededRandom'

export type SphericalFeatureType =
  | 'terrain_mass'
  | 'terrain_ridge'
  | 'terrain_veil'
  | 'micro_structure'
  | 'cloud'
  | SurfaceMotifId

export interface SphericalFeatureVisualParameters {
  aspect: number
  intensity: number
  hueShift: number
  rotation: number
  variant: number
}

/** Runtime-only surface datum. Persisted motifs already provide stable spherical coordinates. */
export interface SphericalSurfaceFeature {
  id: string
  type: SphericalFeatureType
  latitude: number
  longitude: number
  size: number
  visual: SphericalFeatureVisualParameters
}

export interface SphereViewRotation {
  longitude: number
  pitch: number
}

export interface ProjectedSphereFeature {
  x: number
  y: number
  depth: number
  opacity: number
  scaleX: number
  scaleY: number
  visible: boolean
}

export interface SphereProjectionOptions {
  layerRotationRatio?: number
  radius?: number
}

const degreesToRadians = (value: number): number => value * Math.PI / 180
const round = (value: number): number => Math.round(value * 10_000) / 10_000
const smoothstep = (minimum: number, maximum: number, value: number): number => {
  const normalized = Math.max(0, Math.min(1, (value - minimum) / (maximum - minimum)))
  return normalized * normalized * (3 - 2 * normalized)
}

export function normalizeLongitude(longitude: number): number {
  return ((longitude + 180) % 360 + 360) % 360 - 180
}

/**
 * Orthographic sphere projection. `depth` is the camera-facing surface normal:
 * positive is visible, zero is the limb, and negative is the far side.
 */
export function projectSphericalFeature(
  feature: Pick<SphericalSurfaceFeature, 'latitude' | 'longitude'>,
  rotation: SphereViewRotation,
  options: SphereProjectionOptions = {},
): ProjectedSphereFeature {
  const layerRotationRatio = options.layerRotationRatio ?? 1
  const radius = options.radius ?? 48.8
  const latitude = degreesToRadians(Math.max(-89.5, Math.min(89.5, feature.latitude)))
  const relativeLongitude = degreesToRadians(normalizeLongitude(feature.longitude - rotation.longitude * layerRotationRatio))
  const pitch = degreesToRadians(rotation.pitch)

  const cosLatitude = Math.cos(latitude)
  const x = cosLatitude * Math.sin(relativeLongitude)
  const unpitchedY = Math.sin(latitude)
  const unpitchedDepth = cosLatitude * Math.cos(relativeLongitude)
  const y = unpitchedY * Math.cos(pitch) - unpitchedDepth * Math.sin(pitch)
  const depth = unpitchedY * Math.sin(pitch) + unpitchedDepth * Math.cos(pitch)
  const visible = depth > .008
  const limbPresence = visible ? smoothstep(.008, .3, depth) : 0

  return {
    x: round(50 + x * radius),
    y: round(50 - y * radius),
    depth: round(depth),
    opacity: round(limbPresence * (.58 + Math.max(0, depth) * .42)),
    scaleX: round(visible ? Math.max(.025, depth) : 0),
    scaleY: round(visible ? .7 + Math.max(0, depth) * .3 : 0),
    visible,
  }
}

function feature(
  id: string,
  type: SphericalFeatureType,
  latitude: number,
  longitude: number,
  size: number,
  visual: Partial<SphericalFeatureVisualParameters> = {},
): SphericalSurfaceFeature {
  return {
    id,
    type,
    latitude,
    longitude: normalizeLongitude(longitude),
    size,
    visual: {
      aspect: visual.aspect ?? 1,
      intensity: visual.intensity ?? .5,
      hueShift: visual.hueShift ?? 0,
      rotation: visual.rotation ?? 0,
      variant: visual.variant ?? 0,
    },
  }
}

/** Low-frequency, irregular material regions; deliberately avoids a field of circular craters. */
export function createDefaultSurfaceFeatures(seed: string, reduced = false): SphericalSurfaceFeature[] {
  const random = new SeededRandom(`${seed}|default-spherical-surface-v2`)
  const longitudeOffset = random.between(-18, 18)
  const broad: SphericalSurfaceFeature[] = [
    feature('terrain-prime', 'terrain_mass', random.between(-9, 10), longitudeOffset, random.between(42, 50), { aspect: random.between(1.35, 1.65), intensity: .54, rotation: random.between(-18, 15), variant: 0 }),
    feature('terrain-secondary', 'terrain_mass', random.between(20, 43), longitudeOffset + random.between(82, 118), random.between(31, 39), { aspect: random.between(1.1, 1.45), intensity: .37, rotation: random.between(-35, 34), hueShift: -8, variant: 1 }),
    feature('terrain-deep', 'terrain_veil', random.between(-45, -20), longitudeOffset - random.between(80, 128), random.between(38, 47), { aspect: random.between(1.4, 1.9), intensity: .42, rotation: random.between(-24, 24), hueShift: 7, variant: 2 }),
    feature('terrain-ridge', 'terrain_ridge', random.between(-22, 27), longitudeOffset + random.between(140, 190), random.between(25, 33), { aspect: random.between(1.7, 2.25), intensity: .42, rotation: random.between(-52, 52), variant: 0 }),
  ]
  if (reduced) return broad.slice(0, 3)
  return broad.concat(Array.from({ length: 4 }, (_, index) => feature(
    `micro-structure-${index + 1}`,
    'micro_structure',
    random.between(-58, 58),
    longitudeOffset + random.between(-176, 176),
    random.between(3.2, 6.4),
    { aspect: random.between(1.25, 2.5), intensity: random.between(.2, .38), rotation: random.between(-80, 80), variant: index % 3 },
  )))
}

export function createCloudFeatures(seed: string, reduced = false): SphericalSurfaceFeature[] {
  const random = new SeededRandom(`${seed}|spherical-clouds-v2`)
  const count = reduced ? 2 : 5
  return Array.from({ length: count }, (_, index) => feature(
    `cloud-${index + 1}`,
    'cloud',
    random.between(-52, 52),
    random.between(-180, 180),
    random.between(20, 38),
    { aspect: random.between(1.8, 3.1), intensity: random.between(.2, .38), rotation: random.between(-28, 28), variant: index % 3 },
  ))
}

export function motifSurfaceFeature(
  id: SurfaceMotifId,
  coordinate: { latitude: number; longitude: number },
  visual: SurfaceMotifVisualState,
): SphericalSurfaceFeature {
  const motifSizes: Record<SurfaceMotifId, readonly [number, number]> = {
    ocean: [40, 1.48],
    rain: [32, 1.2],
    forest: [35, 1.35],
    city_lights: [28, 1.42],
    mountain: [34, 1.7],
    snow: [31, 1.28],
    morning_mist: [38, 2.2],
    flower_field: [29, 1.38],
  }
  const [size, aspect] = motifSizes[id]
  return feature(`motif-${id}`, id, coordinate.latitude, coordinate.longitude, size * visual.scale, {
    aspect,
    intensity: visual.intensity,
    hueShift: visual.hueShift,
    rotation: visual.rotation,
  })
}
