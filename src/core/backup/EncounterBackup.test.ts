import { describe, expect, it } from 'vitest'
import { DateService } from '../../services/date/DateService'
import type { BackupFileGateway } from '../../services/backup/BackupFileGateway'
import { MemoryStorage } from '../../services/storage/StorageAdapter'
import { SimulatedProximityTransport } from '../proximity/SimulatedProximityTransport'
import { UniverseRepository } from '../repository/UniverseRepository'
import { UniverseBackupService } from './UniverseBackupService'

const clock = () => new Date(2026, 7, 25, 20)
const gateway: BackupFileGateway = { async save(fileName) { return { fileName, shared: false } } }
function repository(name: string, month: number, day: number) {
  const value = new UniverseRepository(new MemoryStorage(), new DateService(clock))
  value.completeOwnerSetup({ displayName: name, birthDate: { month, day }, gender: 'prefer_not_to_say' })
  return value
}

describe('Schema V11 encounter backup', () => {
  it('round trips peer, local remark, relationship secret, galaxy and sync metadata with a new installation ID', async () => {
    const a = repository('A', 8, 25); const b = repository('B', 3, 12)
    await new SimulatedProximityTransport().encounter({ repository: a }, { repository: b }, { relationship: { kind: 'partner' } })
    const peerId = b.getSnapshot().owner!.universeId
    a.setPeerLocalRemark(peerId, '825')
    const before = structuredClone(a.getSnapshot())
    const sourceStorage = new MemoryStorage(); const dates = new DateService(clock)
    const source = new UniverseRepository(sourceStorage, dates)
    source.replaceSnapshotForRestore(before)
    const service = new UniverseBackupService(source, sourceStorage, dates, gateway)
    const generated = await service.generateFormalBackup()
    expect(JSON.stringify(generated.file.payload)).toContain(before.peers[0].authentication!.relationshipSecret)
    expect(generated.file.payload.app).not.toHaveProperty('installationId')
    expect(generated.file.payload.peers[0].localMetadata.localRemark).toBe('825')

    const targetStorage = new MemoryStorage(); const target = new UniverseRepository(targetStorage, dates)
    const targetInstallation = target.getSnapshot().app.installationId
    const restore = new UniverseBackupService(target, targetStorage, dates, gateway)
    await restore.restore(await restore.validate(generated.text))
    const after = target.getSnapshot()
    expect(after.app.installationId).toBe(targetInstallation)
    expect(after.app.installationId).not.toBe(before.app.installationId)
    expect(after.peers[0]).toMatchObject({ peerUniverseId: peerId, authState: 'verified', lastReceivedRevision: before.peers[0].lastReceivedRevision })
    expect(after.peers[0].authentication).toEqual(before.peers[0].authentication)
    expect(after.peers[0].localMetadata.localRemark).toBe('825')
    expect(after.galaxy).toEqual(before.galaxy)
  })

  it('round trips an interrupted pending commit without exposing it as an accepted peer', async () => {
    const a = repository('A', 8, 25); const b = repository('B', 3, 12)
    await new SimulatedProximityTransport().encounter({ repository: a }, { repository: b }, { relationship: { kind: 'friend' }, failure: 'commit_ack_lost' })
    expect(a.getSnapshot().peers).toEqual([])
    const storage = new MemoryStorage(); const dates = new DateService(clock); const source = new UniverseRepository(storage, dates)
    source.replaceSnapshotForRestore(a.getSnapshot())
    const service = new UniverseBackupService(source, storage, dates, gateway)
    const generated = await service.generateFormalBackup()
    const target = new UniverseRepository(new MemoryStorage(), dates)
    const targetStorage = new MemoryStorage(); const actualTarget = new UniverseRepository(targetStorage, dates)
    const targetService = new UniverseBackupService(actualTarget, targetStorage, dates, gateway)
    await targetService.restore(await targetService.validate(generated.text))
    expect(actualTarget.getSnapshot().encounters.pendingCommits).toHaveLength(1)
    expect(actualTarget.getSnapshot().peers).toEqual([])
    void target
  })
})
