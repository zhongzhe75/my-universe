import { withNeutralAxes } from '../calibration/calibrationEngine'
import { hashSeed, SeededRandom } from '../daily/seededRandom'
import type {
  CalibrationAxisResult,
  CalibrationTraits,
  OwnerBirthDate,
  OwnerProfile,
  SignatureCurve,
  SignatureGeometry,
  SignatureLine,
  SignaturePoint,
  UniverseSignature,
} from '../models/universe'

export const LEGACY_SIGNATURE_ALGORITHM_VERSION = 1
export const SIGNATURE_ALGORITHM_VERSION = 2
const round = (value: number): number => Math.round(value * 1_000) / 1_000
const radians = (degrees: number): number => degrees * Math.PI / 180

function point(id: string, angle: number, distance: number, radius: number, luminosity: number): SignaturePoint {
  return { id, x: round(160 + Math.cos(radians(angle)) * distance), y: round(160 + Math.sin(radians(angle)) * distance), radius: round(radius), luminosity: round(luminosity) }
}

function traitPart(traits: CalibrationTraits): string {
  return (Object.keys(traits) as Array<keyof CalibrationTraits>).sort().map((key) => `${key}:${traits[key].toFixed(4)}`).join('|')
}

/** Frozen V5 seed. Never use this function for a newly established V6 identity. */
export function createSignatureSeed(traits: CalibrationTraits): string {
  return `Universe-0825|08-25|Virgo|${traitPart(traits)}|signature-v1`
}

export function createSignatureV2Seed(owner: OwnerProfile, traits: CalibrationTraits): string {
  if (!owner.zodiacId) throw new Error('Owner zodiac is required for Signature V2')
  const birth = `${String(owner.birthDate.month).padStart(2, '0')}-${String(owner.birthDate.day).padStart(2, '0')}`
  return `${owner.universeId}|${birth}|${owner.zodiacId}|${traitPart(traits)}|signature-v2`
}

function geometryFor(traits: CalibrationTraits, seed: string, birth: Pick<OwnerBirthDate, 'month' | 'day'>, withFoundation: boolean): SignatureGeometry {
  const random = new SeededRandom(seed)
  const rotation = round(random.between(-18, 18))
  const symmetryOrder = 4 + Math.round(traits.structure * 4)
  const orbitRadii: [number, number, number] = [42, round(65 + traits.detail * 4), round(91 + traits.exploration * 5)]
  const apertureAngle = round(30 + traits.expression * 40)
  const glowIntensity = round(0.38 + traits.expression * 0.42)
  const foundationNodes = withFoundation ? Array.from({ length: 12 }, (_, index) => (
    point(`foundation-${index + 1}`, rotation + index * 30 + (1 - traits.structure) * random.between(-2.5, 2.5), 52 + (index % 2) * 11, 1.35, .44 + random.between(0, .16))
  )) : undefined
  const outerNodes = Array.from({ length: birth.month }, (_, index) => {
    const orderlyAngle = rotation + index * 360 / birth.month
    const drift = (1 - traits.structure) * random.between(-7, 7)
    return point(`outer-${index + 1}`, orderlyAngle + drift, orbitRadii[2] + (index % 2 ? 3 : -2) + traits.exploration * random.between(0, 8), 2.1 + random.between(0, .8), .7 + random.between(0, .25))
  })
  const microNodes = Array.from({ length: birth.day }, (_, index) => {
    const ring = index % 5
    return point(`micro-${index + 1}`, rotation + index * 137.508 + traits.intuition * random.between(-13, 13), 20 + ring * 10 + random.between(-3, 3) + traits.detail * 4, .65 + traits.detail * .75 + random.between(0, .35), .3 + traits.detail * .42 + random.between(0, .18))
  })
  const allNodes = [...(foundationNodes ?? []), ...outerNodes, ...microNodes]
  const connectionCount = 10 + Math.round(traits.connection * 8)
  const connections: SignatureLine[] = Array.from({ length: connectionCount }, (_, index) => {
    const fromIndex = Math.floor(random.next() * allNodes.length)
    let toIndex = Math.floor(random.next() * allNodes.length)
    if (toIndex === fromIndex) toIndex = (toIndex + index + 1) % allNodes.length
    return { id: `connection-${index + 1}`, from: allNodes[fromIndex].id, to: allNodes[toIndex].id, opacity: round(.2 + traits.connection * .25 + random.between(0, .12)) }
  })
  const extensionCount = 4 + Math.round(traits.exploration * 4)
  const extensionSources = outerNodes.length >= 4 ? outerNodes : (foundationNodes ?? allNodes)
  const extensions: SignatureLine[] = Array.from({ length: extensionCount }, (_, index) => ({ id: `extension-${index + 1}`, from: extensionSources[index % extensionSources.length].id, to: `extension-point-${index + 1}`, opacity: round(.2 + traits.exploration * .3) }))
  const curveSources = outerNodes.length >= 3 ? outerNodes : (foundationNodes ?? allNodes)
  const curves: SignatureCurve[] = Array.from({ length: 6 }, (_, index) => {
    const start = curveSources[index % curveSources.length]
    const end = curveSources[(index + 2) % curveSources.length]
    const control = point(`curve-control-${index + 1}`, rotation + (index + 1) * 45 + traits.intuition * random.between(-18, 18), 34 + traits.intuition * 18, 0, 0)
    return { id: `curve-${index + 1}`, start, control, end, opacity: round(.15 + traits.intuition * .27) }
  })
  return { viewBox: 320, center: { x: 160, y: 160 }, symmetryOrder, rotation, orbitRadii, apertureAngle, glowIntensity, ...(foundationNodes ? { foundationNodes } : {}), outerNodes, microNodes, connections, extensions, curves }
}

/** Frozen V5 geometry: eight outer nodes and twenty-five interior lights. */
export function generateSignatureGeometry(traits: CalibrationTraits): SignatureGeometry {
  return geometryFor(traits, createSignatureSeed(traits), { month: 8, day: 25 }, false)
}

export function generateUniverseSignature(results: CalibrationAxisResult[], generatedAt: string): UniverseSignature {
  const traits = withNeutralAxes(results)
  const seed = createSignatureSeed(traits)
  const geometry = generateSignatureGeometry(traits)
  return { id: 'signature-01', version: 1, algorithmVersion: 1, generatedAt, seed, traitSnapshot: structuredClone(traits), geometry, checksum: hashSeed(JSON.stringify(geometry)).toString(16).padStart(8, '0'), zodiacId: 'virgo', birthDateSnapshot: { month: 8, day: 25 }, status: 'current' }
}

export function generateUniverseSignatureV2(results: CalibrationAxisResult[], owner: OwnerProfile, generatedAt: string, version = 1): UniverseSignature {
  if (!owner.zodiacId) throw new Error('Owner zodiac is required for Signature V2')
  const traits = withNeutralAxes(results)
  const seed = createSignatureV2Seed(owner, traits)
  const geometry = geometryFor(traits, seed, owner.birthDate, true)
  return {
    id: `signature-${String(version).padStart(2, '0')}`, version, algorithmVersion: 2, generatedAt, seed,
    traitSnapshot: structuredClone(traits), geometry, checksum: hashSeed(JSON.stringify(geometry)).toString(16).padStart(8, '0'),
    zodiacId: owner.zodiacId, birthDateSnapshot: { month: owner.birthDate.month, day: owner.birthDate.day }, profileRevision: owner.profileRevision, status: 'current',
  }
}
