import { beforeEach, describe, expect, it } from 'vitest'
import { DateService } from '../../services/date/DateService'
import { MemoryStorage } from '../../services/storage/StorageAdapter'
import { UniverseRepository, UNIVERSE_STORAGE_KEY } from '../repository/UniverseRepository'
import { SimulatedProximityTransport, type SimulatedDevice } from './SimulatedProximityTransport'
import { ENCOUNTER_AID, ENCOUNTER_SERVICE_UUID } from './protocol'

const clock = () => new Date(2026, 7, 25, 18, 30)
function device(name: string, month: number, day: number): SimulatedDevice {
  const repository = new UniverseRepository(new MemoryStorage(), new DateService(clock))
  repository.completeOwnerSetup({ displayName: name, birthDate: { month, day }, gender: 'prefer_not_to_say' })
  return { repository, label: name }
}

describe('simulated dual-device universe encounter', () => {
  let transport: SimulatedProximityTransport
  let a: SimulatedDevice
  let b: SimulatedDevice
  beforeEach(() => { transport = new SimulatedProximityTransport(); a = device('Aster', 8, 25); b = device('Blue', 3, 12) })

  it('freezes the first-public-preview radio identifiers for protocol v1', () => {
    expect(ENCOUNTER_AID).toBe('F04D59554E4956')
    expect(ENCOUNTER_SERVICE_UUID).toBe('6f1f5d3e-9a2c-4b71-8d64-3c7e1a9f5101')
  })

  it('runs NFC bootstrap, secure profile exchange and two-phase commit before creating both peers', async () => {
    const result = await transport.encounter(a, b, { relationship: { kind: 'partner' } })
    expect(result.status).toBe('completed')
    const peerA = a.repository.getSnapshot().peers[0]; const peerB = b.repository.getSnapshot().peers[0]
    expect(peerA.relationship).toMatchObject({ kind: 'partner', status: 'accepted' })
    expect(peerB.relationship).toMatchObject({ kind: 'partner', status: 'accepted' })
    expect(peerA.authentication?.relationshipSecret).toBe(peerB.authentication?.relationshipSecret)
    expect(peerA.authState).toBe('verified')
    expect(a.repository.getSnapshot().universe.legacyCompletion).toBeUndefined()
    expect(peerA.remoteProfile).not.toHaveProperty('universeCompletion')
  })

  it('keeps both repositories clean when the receiver declines', async () => {
    const result = await transport.encounter(a, b, { relationship: { kind: 'friend' }, accept: false })
    expect(result.status).toBe('declined')
    expect(a.repository.getSnapshot().peers).toEqual([])
    expect(b.repository.getSnapshot().peers).toEqual([])
    expect(a.repository.getSnapshot().encounters.pendingCommits).toEqual([])
  })

  it('preserves a unilateral local remark across authenticated profile refresh', async () => {
    await transport.encounter(a, b, { relationship: { kind: 'bestie' } })
    const peerId = b.repository.getSnapshot().owner!.universeId
    a.repository.setPeerLocalRemark(peerId, '825')
    b.repository.updateDisplayName('Blue II')
    const result = await transport.encounter(a, b)
    expect(result.status).toBe('updated')
    expect(a.repository.peerDisplayName(peerId)).toBe('825')
    expect(a.repository.getSnapshot().peers[0].remoteProfile.displayName).toBe('Blue II')
    expect(b.repository.getSnapshot().peers[0].remoteProfile).not.toHaveProperty('localRemark')
    expect(b.repository.getSnapshot().peers[0].localMetadata.localRemark).toBeUndefined()
  })

  it('uses full snapshot replacement to remove a withdrawn public birthday', async () => {
    await transport.encounter(a, b, { relationship: { kind: 'family' } })
    expect(a.repository.getSnapshot().peers[0].remoteProfile.birthday).toEqual({ month: 3, day: 12 })
    b.repository.setPublicProfileSetting('birthday', false)
    await transport.encounter(a, b)
    expect(a.repository.getSnapshot().peers[0].remoteProfile.birthday).toBeUndefined()
  })

  it('authenticates an existing relationship and sends no profile when both revisions are stable', async () => {
    await transport.encounter(a, b, { relationship: { kind: 'friend' } })
    const result = await transport.encounter(a, b)
    expect(result.status).toBe('stable')
    expect(result.wire.filter((message) => message.messageType === 'PUBLIC_PROFILE' || message.messageType === 'SYNC_PROFILE')).toHaveLength(0)
    expect(a.repository.getSnapshot().encounters.history.filter((item) => item.kind === 'profile_synced')).toHaveLength(0)
  })

  it('rejects an existing peer when the shared relationship secret is wrong', async () => {
    await transport.encounter(a, b, { relationship: { kind: 'friend' } })
    const result = await transport.encounter(a, b, { failure: 'authentication_failed' })
    expect(result).toMatchObject({ status: 'rejected', errorCode: 'authentication_failed' })
    expect(a.repository.getSnapshot().peers).toHaveLength(1)
  })

  it('updates a relationship only after the receiver accepts', async () => {
    await transport.encounter(a, b, { relationship: { kind: 'friend' } })
    const declined = await transport.encounter(a, b, { relationshipUpdate: { kind: 'partner' }, accept: false })
    expect(declined.status).toBe('declined')
    expect(a.repository.getSnapshot().peers[0].relationship?.kind).toBe('friend')
    await transport.encounter(a, b, { relationshipUpdate: { kind: 'partner' } })
    expect(a.repository.getSnapshot().peers[0].relationship).toMatchObject({ kind: 'partner', revision: 2 })
    expect(b.repository.getSnapshot().peers[0].relationship?.kind).toBe('partner')
  })

  it('keeps an interrupted commit pending and resumes without duplicate peers', async () => {
    const interrupted = await transport.encounter(a, b, { relationship: { kind: 'custom', customLabel: '搭子' }, failure: 'commit_interrupted' })
    expect(interrupted.status).toBe('interrupted')
    expect(a.repository.getSnapshot().peers).toEqual([])
    expect(a.repository.getSnapshot().encounters.pendingCommits).toHaveLength(1)
    expect(transport.resumePendingCommit(a, b)).toBe(true)
    expect(a.repository.getSnapshot().peers).toHaveLength(1)
    expect(b.repository.getSnapshot().peers).toHaveLength(1)
    expect(transport.resumePendingCommit(a, b)).toBe(false)
  })

  it('does not add the same universe copied to another installation', async () => {
    const storage = new MemoryStorage()
    const clone = structuredClone(a.repository.getSnapshot())
    clone.app.installationId = crypto.randomUUID()
    storage.setItem(UNIVERSE_STORAGE_KEY, JSON.stringify(clone))
    const secondInstall: SimulatedDevice = { repository: new UniverseRepository(storage, new DateService(clock)) }
    const result = await transport.encounter(a, secondInstall, { relationship: { kind: 'friend' } })
    expect(result).toMatchObject({ status: 'rejected', errorCode: 'same_universe' })
    expect(a.repository.getSnapshot().peers).toEqual([])
  })

  it.each([
    ['nfc_disconnected', 'nfc_disconnected'], ['ble_not_found', 'ble_not_found'], ['wrong_session_token', 'session_token_mismatch'],
    ['ble_disconnected', 'transport_disconnected'], ['protocol_version_mismatch', 'version_mismatch'],
  ] as const)('terminates safely for %s', async (failure, errorCode) => {
    const result = await transport.encounter(a, b, { relationship: { kind: 'friend' }, failure })
    expect(result).toMatchObject({ status: 'rejected', errorCode })
    expect(a.repository.getSnapshot().peers).toEqual([])
  })

  it('wire captures contain encrypted envelopes and no private repository fields', async () => {
    const result = await transport.encounter(a, b, { relationship: { kind: 'friend' } })
    const wire = JSON.stringify(result.wire)
    expect(wire).not.toContain('answers')
    expect(wire).not.toContain('totalStardust')
    expect(wire).not.toContain('freeStardust')
    expect(wire).not.toContain('allocations')
    expect(wire).not.toContain('localRemark')
    expect(wire).not.toContain('installationId')
    expect(wire).not.toContain('debugDateOverride')
  })
})
