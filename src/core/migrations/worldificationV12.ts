import type {
  UnknownCoordinate,
  UniverseMilestoneId,
  UniverseMilestoneRecord,
  UniverseMilestoneState,
} from '../models/universe'

type UnknownRecord = Record<string, unknown>
const isRecord = (value: unknown): value is UnknownRecord => Boolean(value) && typeof value === 'object' && !Array.isArray(value)

export const LEGACY_TRANSITION_MAP: Record<string, UniverseMilestoneId> = {
  CALIBRATION_COMPLETE: 'CALIBRATION_ESTABLISHED',
  FIRST_CELESTIAL_CYCLE: 'DAILY_CELESTIAL_ESTABLISHED',
  VIRGO_RESONANCE_COMPLETE: 'ZODIAC_RESONANCE_ESTABLISHED',
  ZODIAC_RESONANCE_COMPLETE: 'ZODIAC_RESONANCE_ESTABLISHED',
  FIRST_STAR_WISH_NODE: 'STAR_WISH_FIELD_ESTABLISHED',
  PLANET_SPECTRUM_STABILIZED: 'PLANET_SPECTRUM_ESTABLISHED',
  PLANET_SURFACE_ANCHORED: 'PLANET_SURFACE_ESTABLISHED',
  FIRST_UNIVERSE_ECHO: 'TEMPORAL_LAYER_ESTABLISHED',
  FIRST_HIDDEN_SIGNAL_DECODED: 'HIDDEN_SIGNAL_DECODED',
  FIRST_PLANET_RESONANCE: 'RESONANCE_LAYER_ESTABLISHED',
  FIRST_FUTURE_BEACON: 'FUTURE_LAYER_ESTABLISHED',
  UNIVERSE_CORE_STABILIZED: 'UNIVERSE_CORE_ESTABLISHED',
  FINAL_COORDINATE_STABILIZED: 'UNKNOWN_COORDINATE_ESTABLISHED',
}

const CURRENT_TRANSITIONS = new Set<UniverseMilestoneId>([
  'CALIBRATION_ESTABLISHED',
  'DAILY_CELESTIAL_ESTABLISHED',
  'ZODIAC_RESONANCE_ESTABLISHED',
  'STAR_WISH_FIELD_ESTABLISHED',
  'PLANET_SPECTRUM_ESTABLISHED',
  'PLANET_SURFACE_ESTABLISHED',
  'TEMPORAL_LAYER_ESTABLISHED',
  'HIDDEN_SIGNAL_DECODED',
  'RESONANCE_LAYER_ESTABLISHED',
  'FUTURE_LAYER_ESTABLISHED',
  'UNIVERSE_CORE_ESTABLISHED',
  'UNKNOWN_COORDINATE_ESTABLISHED',
])

export function migrateMilestoneState(value: unknown, fallbackAt: string): UniverseMilestoneState {
  const source = isRecord(value) ? value : {}
  const records = Array.isArray(source.achieved) ? source.achieved : []
  const achieved: UniverseMilestoneRecord[] = []
  for (const item of records) {
    if (!isRecord(item) || typeof item.id !== 'string') continue
    const mapped = CURRENT_TRANSITIONS.has(item.id as UniverseMilestoneId)
      ? item.id as UniverseMilestoneId
      : LEGACY_TRANSITION_MAP[item.id]
    if (!mapped || achieved.some((record) => record.id === mapped)) continue
    const establishedAt = typeof item.establishedAt === 'string'
      ? item.establishedAt
      : typeof item.achievedAt === 'string'
        ? item.achievedAt
        : fallbackAt
    const legacyValue = typeof item.legacyValue === 'number'
      ? item.legacyValue
      : typeof item.value === 'number'
        ? item.value
        : undefined
    achieved.push({
      id: mapped,
      establishedAt,
      ...(mapped !== item.id ? { legacyId: item.id } : typeof item.legacyId === 'string' ? { legacyId: item.legacyId } : {}),
      ...(legacyValue !== undefined ? { legacyValue } : {}),
    })
  }
  const pendingSource = Array.isArray(source.pending) ? source.pending : []
  const pending = pendingSource
    .map((id) => typeof id === 'string' ? (CURRENT_TRANSITIONS.has(id as UniverseMilestoneId) ? id as UniverseMilestoneId : LEGACY_TRANSITION_MAP[id]) : undefined)
    .filter((id): id is UniverseMilestoneId => Boolean(id && achieved.some((record) => record.id === id)))
    .filter((id, index, all) => all.indexOf(id) === index)
  return { achieved, pending }
}

export function migrateFinalCoordinate(value: unknown, universeId: string): UnknownCoordinate | undefined {
  if (!isRecord(value) || typeof value.seed !== 'string' || typeof value.sourceCoreChecksum !== 'string' || !isRecord(value.coordinate)) return undefined
  const legacyState = typeof value.state === 'string' ? value.state : 'latent'
  const state: UnknownCoordinate['state'] = legacyState === 'ready' ? 'stabilized'
    : legacyState === 'stabilized' || legacyState === 'tracking' || legacyState === 'detected'
      ? legacyState
      : 'latent'
  const sourceId = typeof value.id === 'string' ? value.id : `final-coordinate:${universeId}`
  return {
    ...(value as unknown as UnknownCoordinate),
    id: `unknown-coordinate:${universeId}:001`,
    designation: 'Unknown Coordinate 001',
    universeId,
    seed: value.seed,
    sourceCoreChecksum: value.sourceCoreChecksum,
    coordinate: value.coordinate as unknown as UnknownCoordinate['coordinate'],
    state,
    activity: state === 'stabilized' ? 'quiet' : 'active',
    trackingProgress: Math.max(0, Math.min(3, Number(value.trackingProgress ?? 0))),
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : new Date(0).toISOString(),
    privacy: 'private',
    version: Math.max(1, Number(value.version ?? 1)),
    legacy: {
      sourceType: 'final_coordinate_v11',
      sourceId,
      ...(legacyState === 'latent' || legacyState === 'detected' || legacyState === 'tracking' || legacyState === 'stabilized' || legacyState === 'ready' ? { state: legacyState } : {}),
      ...(isRecord(value.unlockRule) && value.unlockRule.type === 'owner_birthday' ? { archivedUnlockRule: { type: 'owner_birthday' } } : {}),
    },
  }
}

export function normalizeUnknownCoordinate(value: unknown, sequence: number): UnknownCoordinate | undefined {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.seed !== 'string' || typeof value.sourceCoreChecksum !== 'string' || !isRecord(value.coordinate) || typeof value.universeId !== 'string') return undefined
  const state = value.state === 'detected' || value.state === 'tracking' || value.state === 'stabilized' ? value.state : 'latent'
  return {
    ...(value as unknown as UnknownCoordinate),
    designation: typeof value.designation === 'string' ? value.designation : `Unknown Coordinate ${`${sequence}`.padStart(3, '0')}`,
    state,
    activity: value.activity === 'quiet' ? 'quiet' : 'active',
    trackingProgress: Math.max(0, Math.min(3, Number(value.trackingProgress ?? 0))),
    privacy: 'private',
    version: Math.max(1, Number(value.version ?? 1)),
  }
}
