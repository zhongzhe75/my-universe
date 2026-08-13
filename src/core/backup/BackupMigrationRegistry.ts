import { identityService } from '../identity/IdentityService'
import { legacyIdentityDefaults } from '../identity/legacyIdentity'
import type { UniverseSignature } from '../models/universe'
import { createInitialSnapshot } from '../state/initialState'
import { migrateFinalCoordinate, migrateMilestoneState, normalizeUnknownCoordinate } from '../migrations/worldificationV12'
import type { UniverseBackupPayload } from './backupFormat'
import { BACKUP_FORMAT_VERSION, CURRENT_SCHEMA_VERSION } from './backupFormat'

type UnknownRecord = Record<string, unknown>
const isRecord = (value: unknown): value is UnknownRecord => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
function record(parent: UnknownRecord, key: string): UnknownRecord { const value = parent[key]; if (!isRecord(value)) throw new BackupValidationError('missing-field', `Missing ${key}`); return value }
function array(parent: UnknownRecord, key: string): unknown[] { const value = parent[key]; if (!Array.isArray(value)) throw new BackupValidationError('missing-field', `Missing ${key}`); return value }

export type BackupValidationCode = 'unrecognized-file' | 'damaged-json' | 'missing-field' | 'wrong-universe' | 'checksum-mismatch' | 'future-version' | 'unsupported-version'
export class BackupValidationError extends Error { constructor(public readonly code: BackupValidationCode, message: string) { super(message); this.name = 'BackupValidationError' } }

export class BackupMigrationRegistry {
  readonly supportedSchemaVersions = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] as const

  migrate(payloadValue: unknown, schemaVersion: number, preferredLegacyUniverseId?: string): UniverseBackupPayload {
    if (schemaVersion > CURRENT_SCHEMA_VERSION) throw new BackupValidationError('future-version', 'Backup was created by a newer app')
    if (!this.supportedSchemaVersions.includes(schemaVersion as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13)) throw new BackupValidationError('unsupported-version', 'Unsupported backup schema')
    if (!isRecord(payloadValue)) throw new BackupValidationError('missing-field', 'Missing payload')
    const payload = structuredClone(payloadValue)
    const profile = record(payload, 'profile'); const universe = record(payload, 'universe'); const app = record(payload, 'app'); const calibration = record(payload, 'calibration')
    array(payload, 'dailyObservations'); array(payload, 'celestialEvents'); array(payload, 'memoryFragments'); array(payload, 'planetLocations'); record(payload, 'preferences')
    if ((schemaVersion <= 11 && typeof universe.completion !== 'number' && typeof universe.legacyCompletion !== 'number') || typeof app.hasCompletedIntro !== 'boolean' || typeof app.installDate !== 'string') throw new BackupValidationError('missing-field', 'Invalid core payload')
    const fresh = createInitialSnapshot(new Date())
    const locations = payload.planetLocations as unknown[]
    locations.forEach((item) => {
      if (!isRecord(item)) throw new BackupValidationError('missing-field', 'Invalid PlanetLocation')
      item.kind ??= item.status === 'hidden' ? 'hidden' : 'memory'
      item.isPublic ??= false
      item.memoryFragmentIds ??= []
    })

    if (schemaVersion >= 6) {
      const owner = record(payload, 'owner'); if (typeof owner.universeId !== 'string' || typeof owner.displayName !== 'string' || !isRecord(owner.birthDate)) throw new BackupValidationError('missing-field', 'Invalid OwnerProfile')
      array(payload, 'signatures'); array(payload, 'resonanceComparisons'); const wishState = record(payload, 'starWishState'); array(wishState, 'wishes'); record(payload, 'publicProfileSettings'); array(payload, 'peers'); record(payload, 'galaxy')
      if (profile.id !== owner.universeId) throw new BackupValidationError('wrong-universe', 'Payload identity mismatch')
      const peers = payload.peers as UnknownRecord[]
      peers.forEach((peer) => {
        if (!isRecord(peer)) throw new BackupValidationError('missing-field', 'Invalid peer')
        peer.authState ??= isRecord(peer.authentication) ? 'verified' : 'legacy_unverified'
      })
      const galaxy = payload.galaxy as UnknownRecord
      galaxy.orbitMetadata ??= []
      if (schemaVersion >= 8) {
        const personalization = record(payload, 'planetPersonalization')
        array(personalization, 'surfaceMotifs')
        if (typeof personalization.status !== 'string' || typeof personalization.version !== 'number') throw new BackupValidationError('missing-field', 'Invalid PlanetPersonalizationState')
      } else {
        payload.planetPersonalization = structuredClone(fresh.planetPersonalization)
      }
      if (schemaVersion >= 9) {
        array(payload, 'universeMoments'); array(payload, 'universeEchoes'); array(payload, 'hiddenSignals')
        const temporalLayer = record(payload, 'temporalLayer'); array(temporalLayer, 'glyphs')
        const echoScheduler = record(payload, 'echoScheduler'); array(echoScheduler, 'activeEchoIds')
      } else {
        payload.universeMoments = []
        payload.universeEchoes = []
        payload.hiddenSignals = []
        payload.temporalLayer = structuredClone(fresh.temporalLayer)
        payload.echoScheduler = structuredClone(fresh.echoScheduler)
      }
      if (schemaVersion >= 10) {
        array(payload, 'resonanceEvents'); array(payload, 'resonanceTraces'); array(payload, 'futureBeacons')
        const resonanceState = record(payload, 'resonanceEngine')
        const futureLayer = record(payload, 'futureLayer'); array(futureLayer, 'beaconIds')
        if (typeof resonanceState.status !== 'string' || typeof resonanceState.version !== 'number') throw new BackupValidationError('missing-field', 'Invalid ResonanceEngineState')
        if (typeof futureLayer.status !== 'string' || typeof futureLayer.version !== 'number') throw new BackupValidationError('missing-field', 'Invalid FutureLayerState')
      } else {
        payload.resonanceEvents = []
        payload.resonanceTraces = []
        payload.resonanceEngine = structuredClone(fresh.resonanceEngine)
        payload.futureBeacons = []
        payload.futureLayer = structuredClone(fresh.futureLayer)
      }
      if (schemaVersion >= 11) {
        array(payload, 'universeCoreSnapshots')
        const coreState = record(payload, 'universeCore')
        if (typeof coreState.status !== 'string' || typeof coreState.version !== 'number') throw new BackupValidationError('missing-field', 'Invalid UniverseCoreState')
        const finalCoordinate = payload.finalCoordinate
        if (schemaVersion === 11 && finalCoordinate !== null) {
          if (!isRecord(finalCoordinate) || typeof finalCoordinate.seed !== 'string' || typeof finalCoordinate.sourceCoreChecksum !== 'string' || !isRecord(finalCoordinate.coordinate) || !isRecord(finalCoordinate.unlockRule)) {
            throw new BackupValidationError('missing-field', 'Invalid FinalCoordinate')
          }
        }
      } else {
        payload.universeCoreSnapshots = []
        payload.universeCore = structuredClone(fresh.universeCore)
      }
      if (schemaVersion >= 12) array(payload, 'unknownCoordinates')
      if (schemaVersion >= 13) {
        const shaping = record(payload, 'stardustShaping')
        array(shaping, 'allocations'); array(shaping, 'microSatellites')
        for (const event of payload.celestialEvents as UnknownRecord[]) {
          if (!isRecord(event) || typeof event.residualStardust !== 'number') throw new BackupValidationError('missing-field', 'Invalid residual stardust snapshot')
        }
      } else {
        payload.stardustShaping = structuredClone(fresh.stardustShaping)
        for (const event of payload.celestialEvents as UnknownRecord[]) if (isRecord(event)) event.residualStardust = 0
      }
      const legacyCompletion = typeof universe.legacyCompletion === 'number' ? universe.legacyCompletion : universe.completion
      delete universe.completion
      if (typeof legacyCompletion === 'number') universe.legacyCompletion = Math.min(99, Math.max(0, legacyCompletion))
      payload.milestones = migrateMilestoneState(payload.milestones, new Date().toISOString())
      const unknownCoordinates = (Array.isArray(payload.unknownCoordinates) ? payload.unknownCoordinates : [])
        .map((coordinate, index) => normalizeUnknownCoordinate(coordinate, index + 1))
        .filter(Boolean)
      if (!unknownCoordinates.length && schemaVersion === 11) {
        const migrated = migrateFinalCoordinate(payload.finalCoordinate, String(owner.universeId))
        if (migrated) unknownCoordinates.push(migrated)
      }
      payload.unknownCoordinates = unknownCoordinates
      delete payload.finalCoordinate
      const settings = record(payload, 'publicProfileSettings')
      delete settings.completion
      for (const peerValue of payload.peers as unknown[]) {
        if (!isRecord(peerValue) || !isRecord(peerValue.remoteProfile)) continue
        delete peerValue.remoteProfile.universeCompletion
      }
      if (schemaVersion === 6) payload.encounters = structuredClone(fresh.encounters)
      else {
        const encounters = record(payload, 'encounters')
        array(encounters, 'pendingCommits'); array(encounters, 'history')
        encounters.protocolVersion ??= 1
      }
      return payload as unknown as UniverseBackupPayload
    }

    if (calibration.status === 'not-started') calibration.status = 'not_started'; if (calibration.status === 'observing') calibration.status = 'in_progress'; if (calibration.status === 'calibrated') calibration.status = 'completed'
    calibration.currentNodeIndex ??= Math.max(0, Math.min(11, Number(calibration.progress ?? 0))); calibration.answers ??= []; calibration.axisResults ??= []; calibration.resultVersion ??= 1
    const universeId = preferredLegacyUniverseId ?? identityService.createUniverseId(); const now = new Date().toISOString()
    const legacyIdentity = legacyIdentityDefaults(profile)
    const owner = identityService.createOwner({ displayName: '', birthDate: legacyIdentity.birthDate, gender: 'prefer_not_to_say', now, universeId, setupCompleted: false })
    const planetState = isRecord(universe.planetState) ? universe.planetState : {}
    const collections = isRecord(payload.collections) ? payload.collections : fresh.collections; const milestones = isRecord(payload.milestones) ? payload.milestones : fresh.milestones; const backup = isRecord(payload.backup) ? payload.backup : fresh.backup; const starWishState = isRecord(payload.starWishState) ? payload.starWishState : fresh.starWishState
    const signatures = (Array.isArray(payload.signatures) ? structuredClone(payload.signatures) : []) as UniverseSignature[]
    signatures.forEach((signature) => { signature.algorithmVersion ??= 1; signature.zodiacId ??= legacyIdentity.zodiacId; signature.birthDateSnapshot ??= legacyIdentity.birthDate; signature.status ??= 'current' })
    return {
      owner,
      profile: { id: universeId, traits: Array.isArray(profile.traits) ? {} : (profile.traits as UniverseBackupPayload['profile']['traits'] ?? {}), preferences: isRecord(profile.preferences) ? profile.preferences as UniverseBackupPayload['profile']['preferences'] : {}, externalObservations: Array.isArray(profile.externalObservations) ? profile.externalObservations as UniverseBackupPayload['profile']['externalObservations'] : [], createdAt: String(profile.createdAt ?? now), updatedAt: String(profile.updatedAt ?? now) },
      universe: { ...fresh.universe, ...universe as unknown as UniverseBackupPayload['universe'], planetState: { ...fresh.universe.planetState, ...planetState as unknown as UniverseBackupPayload['universe']['planetState'], planetId: `planet:${universeId}`, designation: legacyIdentity.designation, zodiacId: legacyIdentity.zodiacId, appearance: isRecord(planetState.appearance) ? planetState.appearance as unknown as UniverseBackupPayload['universe']['planetState']['appearance'] : fresh.universe.planetState.appearance } },
      calibration: calibration as unknown as UniverseBackupPayload['calibration'], dailyObservations: payload.dailyObservations as UniverseBackupPayload['dailyObservations'], celestialEvents: payload.celestialEvents as UniverseBackupPayload['celestialEvents'],
      collections: { artifacts: Array.isArray(collections.artifacts) ? collections.artifacts as UniverseBackupPayload['collections']['artifacts'] : [], giftTokens: Array.isArray(collections.giftTokens) ? collections.giftTokens as UniverseBackupPayload['collections']['giftTokens'] : [] }, milestones: isRecord(payload.milestones) ? migrateMilestoneState(milestones, now) : calibration.status === 'completed' ? { achieved: [{ id: 'CALIBRATION_ESTABLISHED', establishedAt: String(calibration.completedAt ?? now), legacyId: 'CALIBRATION_COMPLETE', legacyValue: 8.25 }], pending: [] } : fresh.milestones,
      signatures, resonanceComparisons: Array.isArray(payload.resonanceComparisons) ? (payload.resonanceComparisons as UniverseBackupPayload['resonanceComparisons']).map((item) => ({ ...item, zodiacId: item.zodiacId ?? legacyIdentity.zodiacId })) : [], starWishState: { ...(typeof starWishState.initializedAt === 'string' ? { initializedAt: starWishState.initializedAt } : {}), ...(typeof starWishState.initializedLocalDate === 'string' ? { initializedLocalDate: starWishState.initializedLocalDate } : {}), ...(typeof starWishState.skippedAt === 'string' ? { skippedAt: starWishState.skippedAt } : {}), wishes: Array.isArray(starWishState.wishes) ? starWishState.wishes as UniverseBackupPayload['starWishState']['wishes'] : [] },
      planetPersonalization: fresh.planetPersonalization, stardustShaping: fresh.stardustShaping, universeMoments: [], universeEchoes: [], hiddenSignals: [], temporalLayer: fresh.temporalLayer, echoScheduler: fresh.echoScheduler, resonanceEvents: [], resonanceTraces: [], resonanceEngine: fresh.resonanceEngine, futureBeacons: [], futureLayer: fresh.futureLayer, universeCoreSnapshots: [], universeCore: fresh.universeCore, unknownCoordinates: [], publicProfileSettings: fresh.publicProfileSettings, peers: [], galaxy: fresh.galaxy, encounters: fresh.encounters,
      memoryFragments: payload.memoryFragments as UniverseBackupPayload['memoryFragments'], planetLocations: payload.planetLocations as UniverseBackupPayload['planetLocations'], preferences: payload.preferences as unknown as UniverseBackupPayload['preferences'], app: { hasCompletedIntro: Boolean(app.hasCompletedIntro), installDate: String(app.installDate), lastOpenDate: typeof app.lastOpenDate === 'string' ? app.lastOpenDate : String(app.installDate), openCount: typeof app.openCount === 'number' ? app.openCount : 0 }, backup: { formatVersion: BACKUP_FORMAT_VERSION, lastBackupExportAt: typeof backup.lastBackupExportAt === 'string' ? backup.lastBackupExportAt : null, lastBackupImportAt: typeof backup.lastBackupImportAt === 'string' ? backup.lastBackupImportAt : null, safetyBackupCount: typeof backup.safetyBackupCount === 'number' ? backup.safetyBackupCount : 0 },
    }
  }
}
