import type { DateService } from '../../services/date/DateService'
import type { BackupFileGateway, SavedBackupFile } from '../../services/backup/BackupFileGateway'
import { backupFileName } from '../../services/backup/BackupFileGateway'
import type { StorageAdapter } from '../../services/storage/StorageAdapter'
import type { UniverseRepository } from '../repository/UniverseRepository'
import type { UniverseSnapshot } from '../models/universe'
import { createFormalBackupPayload } from './backupSanitizer'
import { BackupMigrationRegistry, BackupValidationError } from './BackupMigrationRegistry'
import {
  BACKUP_FORMAT,
  BACKUP_FORMAT_VERSION,
  BACKUP_MIME_TYPE,
  CURRENT_APP_VERSION,
  CURRENT_SCHEMA_VERSION,
  payloadToSnapshot,
  LEGACY_UNIVERSE_ID,
  type BackupPreview,
  type UniverseBackupFile,
  type UniverseBackupPayload,
} from './backupFormat'
import { sha256, verifyPayloadChecksum } from './checksum'
import { worldCapabilityResolver } from '../capabilities/WorldCapabilityResolver'

export const PRE_IMPORT_BACKUP_KEY = 'my-universe.pre-import-backups.v1'

interface SafetyBackup {
  createdAt: string
  snapshot: UniverseSnapshot
}

export interface ValidatedBackup {
  file: UniverseBackupFile
  payload: UniverseBackupPayload
  preview: BackupPreview
  raw: string
}

export interface RestoreOptions {
  simulateFailureAfterCommit?: boolean
}

export function backupErrorMessage(error: unknown): string {
  if (!(error instanceof BackupValidationError)) return '无法恢复这个存档。'
  if (error.code === 'future-version') return '这个存档来自更新版本的《我的宇宙》。'
  if (error.code === 'checksum-mismatch') return '存档似乎已经损坏或不完整。'
  if (error.code === 'damaged-json' || error.code === 'missing-field') return '文件似乎不完整。'
  if (error.code === 'wrong-universe') return '这个存档不属于当前宇宙。'
  return '这不是可识别的《我的宇宙》存档。'
}

export class UniverseBackupService {
  constructor(
    private readonly repository: UniverseRepository,
    private readonly storage: StorageAdapter,
    private readonly dates: DateService,
    private readonly gateway: BackupFileGateway,
    private readonly migrations = new BackupMigrationRegistry(),
  ) {}

  async generateFormalBackup(): Promise<{ file: UniverseBackupFile; text: string; fileName: string }> {
    const exportedAt = this.dates.now().toISOString()
    const payload = createFormalBackupPayload(this.repository.getSnapshot(), exportedAt)
    const universeId = payload.owner?.universeId
    if (!universeId) throw new Error('Owner profile must be completed before export')
    const file: UniverseBackupFile = {
      format: BACKUP_FORMAT,
      formatVersion: BACKUP_FORMAT_VERSION,
      universeId,
      appVersion: CURRENT_APP_VERSION,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt,
      checksumAlgorithm: 'SHA-256',
      checksum: await sha256(payload),
      payload,
    }
    return { file, text: JSON.stringify(file, null, 2), fileName: backupFileName(this.dates.toLocalDateString()) }
  }

  async exportToDevice(): Promise<SavedBackupFile> {
    const generated = await this.generateFormalBackup()
    const saved = await this.gateway.save(generated.fileName, generated.text, BACKUP_MIME_TYPE)
    this.repository.recordBackupExport(generated.file.exportedAt)
    return saved
  }

  async exportDebugJson(): Promise<SavedBackupFile> {
    const localDate = this.dates.toLocalDateString()
    return this.gateway.save(`my-universe-debug-${localDate}.json`, JSON.stringify(this.repository.getSnapshot(), null, 2), 'application/json')
  }

  async validate(raw: string, preferredLegacyUniverseId?: string): Promise<ValidatedBackup> {
    let value: unknown
    try {
      value = JSON.parse(raw)
    } catch {
      throw new BackupValidationError('damaged-json', 'Invalid JSON')
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new BackupValidationError('unrecognized-file', 'Not a backup object')
    }
    const candidate = value as Partial<UniverseBackupFile>
    if (candidate.format !== BACKUP_FORMAT || candidate.checksumAlgorithm !== 'SHA-256') {
      throw new BackupValidationError('unrecognized-file', 'Unknown backup format')
    }
    if (typeof candidate.formatVersion !== 'number' || candidate.formatVersion > BACKUP_FORMAT_VERSION) {
      throw new BackupValidationError('future-version', 'Newer backup format')
    }
    if (candidate.formatVersion !== BACKUP_FORMAT_VERSION) {
      throw new BackupValidationError('unsupported-version', 'Unsupported backup format')
    }
    if (typeof candidate.universeId !== 'string' || !candidate.universeId) throw new BackupValidationError('missing-field', 'Missing universe id')
    if (typeof candidate.schemaVersion !== 'number' || typeof candidate.checksum !== 'string' || typeof candidate.exportedAt !== 'string') {
      throw new BackupValidationError('missing-field', 'Missing backup metadata')
    }
    if (!await verifyPayloadChecksum(candidate.payload, candidate.checksum)) {
      throw new BackupValidationError('checksum-mismatch', 'Checksum mismatch')
    }
    const payload = this.migrations.migrate(candidate.payload, candidate.schemaVersion, preferredLegacyUniverseId)
    if (candidate.schemaVersion >= 6 && payload.owner?.universeId !== candidate.universeId) throw new BackupValidationError('wrong-universe', 'Header and payload identity differ')
    if (candidate.schemaVersion <= 5 && candidate.universeId !== LEGACY_UNIVERSE_ID) throw new BackupValidationError('wrong-universe', 'Unrecognized legacy universe')
    const file = candidate as UniverseBackupFile
    const recoveredEvents = payload.celestialEvents.filter((event) => event.status === 'recovered')
    const previewSnapshot = payloadToSnapshot(payload, file.exportedAt, 'backup-preview')
    const capabilities = worldCapabilityResolver.resolve(previewSnapshot)
    return {
      file,
      payload,
      raw,
      preview: {
        exportedAt: file.exportedAt,
        appVersion: file.appVersion,
        universeId: file.universeId,
        worldStructureCount: Object.values(capabilities).filter(Boolean).length,
        calibrationEstablished: capabilities.calibrationEstablished,
        dailyObservationCount: payload.dailyObservations.length,
        echoCount: payload.universeEchoes.filter((echo) => echo.state === 'revealed').length,
        futureBeaconCount: payload.futureBeacons.length,
        unknownCoordinateCount: payload.unknownCoordinates.length,
        discoveredArtifactCount: payload.collections.artifacts.length,
        giftTokenCount: payload.collections.giftTokens.length,
        discoveredCelestialCount: recoveredEvents.length,
        establishedTrackCount: payload.peers.filter((peer) => peer.relationship?.status === 'accepted').length,
      },
    }
  }

  async restore(validated: ValidatedBackup, options: RestoreOptions = {}): Promise<void> {
    const checked = await this.validate(validated.raw, validated.payload.owner?.universeId)
    const original = structuredClone(this.repository.getSnapshot())
    const safetyCount = this.createSafetyBackup(original)
    const importedAt = this.dates.now().toISOString()
    const candidate = payloadToSnapshot(checked.payload, importedAt, original.app.installationId)
    candidate.backup.safetyBackupCount = safetyCount
    try {
      this.repository.replaceSnapshotForRestore(candidate)
      if (options.simulateFailureAfterCommit) throw new Error('Simulated post-commit failure')
      const stored = this.repository.getSnapshot()
      if (!stored.owner || stored.profile.id !== stored.owner.universeId || stored.schemaVersion !== 13) {
        throw new Error('Restore verification failed')
      }
    } catch (error) {
      this.repository.replaceSnapshotForRestore(original)
      throw error
    }
  }

  inspectSafetyBackups(): ReadonlyArray<SafetyBackup> {
    const raw = this.storage.getItem(PRE_IMPORT_BACKUP_KEY)
    if (!raw) return []
    try {
      const value = JSON.parse(raw) as unknown
      if (!Array.isArray(value)) return []
      return value.filter((item): item is SafetyBackup => Boolean(item && typeof item === 'object' && 'snapshot' in item)).slice(0, 3)
    } catch {
      return []
    }
  }

  private createSafetyBackup(snapshot: UniverseSnapshot): number {
    const backups = [{ createdAt: this.dates.now().toISOString(), snapshot: structuredClone(snapshot) }, ...this.inspectSafetyBackups()].slice(0, 3)
    this.storage.setItem(PRE_IMPORT_BACKUP_KEY, JSON.stringify(backups))
    return backups.length
  }
}
