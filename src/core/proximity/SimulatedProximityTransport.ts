import type { UniverseRepository } from '../repository/UniverseRepository'
import type {
  EncounterBootstrap, EncounterSession, PendingEncounterCommit, RelationshipKind,
  RelationshipProposalPreview, RelationshipState,
} from '../models/universe'
import { identityService } from '../identity/IdentityService'
import { publicProfileService } from '../identity/PublicProfileService'
import { BleFrameCodec } from './BleFrameCodec'
import { decryptJson, deriveEncounterKey, encryptJson, generateEphemeralKeyPair, relationshipProof, secureRandomToken } from './encounterCrypto'
import {
  ENCOUNTER_SERVICE_UUID, proximityProtocolVersion, validateBootstrap,
  type EncounterMessageType, type SecureEncounterEnvelope,
} from './protocol'

export type SimulatedFailure =
  | 'nfc_disconnected'
  | 'ble_not_found'
  | 'ble_disconnected'
  | 'wrong_session_token'
  | 'authentication_failed'
  | 'commit_interrupted'
  | 'commit_ack_lost'
  | 'protocol_version_mismatch'

export interface SimulatedDevice { repository: UniverseRepository; label?: string }
export interface SimulatedEncounterOptions {
  relationship?: RelationshipProposalPreview
  accept?: boolean
  failure?: SimulatedFailure
  now?: string
  relationshipUpdate?: RelationshipProposalPreview
}
export interface SimulatedEncounterResult {
  status: 'completed' | 'declined' | 'interrupted' | 'rejected' | 'stable' | 'updated'
  mode: EncounterBootstrap['mode']
  initiatorSession: EncounterSession
  receiverSession: EncounterSession
  wire: SecureEncounterEnvelope[]
  errorCode?: string
}

function state(session: EncounterSession, next: EncounterSession['state'], transportState = session.transportState): EncounterSession {
  session.state = next
  session.transportState = transportState
  return session
}

function assertDevice(device: SimulatedDevice): NonNullable<ReturnType<UniverseRepository['getSnapshot']>['owner']> {
  const owner = device.repository.getSnapshot().owner
  if (!owner?.setupCompleted) throw new Error('Owner setup is required')
  return owner
}

export class SimulatedProximityTransport {
  private readonly frames = new BleFrameCodec(96)

  async encounter(initiator: SimulatedDevice, receiver: SimulatedDevice, options: SimulatedEncounterOptions = {}): Promise<SimulatedEncounterResult> {
    const ownerA = assertDevice(initiator)
    const ownerB = assertDevice(receiver)
    const now = options.now ?? new Date().toISOString()
    const existingA = initiator.repository.getSnapshot().peers.find((peer) => peer.peerUniverseId === ownerB.universeId)
    const existingB = receiver.repository.getSnapshot().peers.find((peer) => peer.peerUniverseId === ownerA.universeId)
    const mode: EncounterBootstrap['mode'] = existingA || existingB
      ? options.relationshipUpdate ? 'relationship_update' : 'existing_peer_sync'
      : 'new_relationship'
    const sessionId = crypto.randomUUID()
    const expiresAt = new Date(Date.parse(now) + 105_000).toISOString()
    const nonceA = secureRandomToken(24)
    const nonceB = secureRandomToken(24)
    const token = secureRandomToken(12)
    const keysA = await generateEphemeralKeyPair()
    const keysB = await generateEphemeralKeyPair()
    const relationship = options.relationshipUpdate ?? options.relationship ?? { kind: 'friend' as RelationshipKind }
    const hintA = {
      universeFingerprint: identityService.fingerprintFor(ownerA.universeId),
      ...(initiator.repository.getSnapshot().publicProfileSettings.displayName ? { displayName: ownerA.displayName } : {}),
      ...(ownerA.zodiacId ? { zodiacId: ownerA.zodiacId } : {}),
      planetDesignation: initiator.repository.getSnapshot().universe.planetState.designation,
    }
    const bootstrap: EncounterBootstrap = {
      protocolVersion: options.failure === 'protocol_version_mismatch' ? 2 : proximityProtocolVersion,
      sessionId,
      mode,
      initiatorNonce: nonceA,
      initiatorEphemeralPublicKey: keysA.publicKey,
      relationshipProposal: mode === 'existing_peer_sync' ? undefined : relationship,
      initiatorHint: hintA,
      bleServiceId: ENCOUNTER_SERVICE_UUID,
      bleSessionToken: token,
      expiresAt,
    }
    const initiatorSession: EncounterSession = { sessionId, role: 'initiator', mode, state: 'waiting_for_nfc', createdAt: now, expiresAt, localNonce: nonceA, relationshipProposal: bootstrap.relationshipProposal, transportState: 'nfc_active' }
    const receiverSession: EncounterSession = { sessionId, role: 'receiver', mode, state: 'waiting_for_nfc', createdAt: now, expiresAt, localNonce: nonceB, relationshipProposal: bootstrap.relationshipProposal, transportState: 'nfc_active', peerHint: hintA }
    const wire: SecureEncounterEnvelope[] = []
    const stopped = (errorCode: string): SimulatedEncounterResult => {
      state(initiatorSession, 'error', 'closed').errorCode = errorCode
      state(receiverSession, 'error', 'closed').errorCode = errorCode
      return { status: 'rejected', mode, initiatorSession, receiverSession, wire, errorCode }
    }

    if (options.failure === 'nfc_disconnected') return stopped('nfc_disconnected')
    try { validateBootstrap(bootstrap, Date.parse(now)) } catch (error) { return stopped(error instanceof Error ? error.message : 'invalid_payload') }
    state(receiverSession, 'bootstrap_received', 'bootstrap_complete')
    state(initiatorSession, 'connecting_secure_channel', 'ble_advertising')
    state(receiverSession, 'connecting_secure_channel', 'ble_scanning')
    if (options.failure === 'wrong_session_token') return stopped('session_token_mismatch')
    if (options.failure === 'ble_not_found') return stopped('ble_not_found')
    if (options.failure === 'ble_disconnected') return stopped('transport_disconnected')

    const keyA = await deriveEncounterKey(keysA.privateKey, keysB.publicKey, sessionId, nonceA, nonceB, proximityProtocolVersion)
    const keyB = await deriveEncounterKey(keysB.privateKey, keysA.publicKey, sessionId, nonceA, nonceB, proximityProtocolVersion)
    state(initiatorSession, mode === 'existing_peer_sync' ? 'exchanging_profiles' : 'awaiting_proposal_response', 'secure')
    state(receiverSession, mode === 'existing_peer_sync' ? 'exchanging_profiles' : 'awaiting_proposal_response', 'secure')

    let sequence = 0
    const exchange = async <T>(messageType: EncounterMessageType, payload: T, senderKey: CryptoKey, receiverKey: CryptoKey): Promise<T> => {
      sequence += 1
      const messageId = crypto.randomUUID()
      const aad = `${sessionId}|${messageType}|${sequence}`
      const encrypted = await encryptJson(senderKey, payload, aad)
      const envelope: SecureEncounterEnvelope = { protocolVersion: proximityProtocolVersion, sessionId, messageId, messageType, sequence, ...encrypted }
      const decoded = await this.frames.decode(await this.frames.encode(envelope))
      wire.push(structuredClone(decoded))
      return decryptJson<T>(receiverKey, decoded.iv, decoded.ciphertext, aad)
    }

    await exchange('HELLO', { universeId: ownerB.universeId, receiverNonce: nonceB, receiverEphemeralPublicKey: keysB.publicKey }, keyB, keyA)
    if (ownerA.universeId === ownerB.universeId) return stopped('same_universe')

    if (mode === 'existing_peer_sync' || mode === 'relationship_update') {
      if (!existingA?.authentication || !existingB?.authentication || existingA.authState !== 'verified' || existingB.authState !== 'verified') return stopped('authentication_failed')
      if (existingA.authentication.relationshipId !== existingB.authentication.relationshipId || existingA.authentication.relationshipSecret !== existingB.authentication.relationshipSecret) return stopped('relationship_conflict')
      const challenge = secureRandomToken(24)
      const secret = options.failure === 'authentication_failed' ? secureRandomToken(32) : existingA.authentication.relationshipSecret
      const proofA = await relationshipProof(secret, existingA.authentication.relationshipId, challenge)
      const proofB = await relationshipProof(existingB.authentication.relationshipSecret, existingB.authentication.relationshipId, challenge)
      if (proofA !== proofB) return stopped('authentication_failed')
    }

    if (mode === 'new_relationship' || mode === 'relationship_update') {
      await exchange('PROPOSAL', { relationship }, keyA, keyB)
      if (options.accept === false) {
        await exchange('PROPOSAL_DECLINE', { accepted: false }, keyB, keyA)
        state(initiatorSession, 'declined', 'closed'); state(receiverSession, 'declined', 'closed')
        return { status: 'declined', mode, initiatorSession, receiverSession, wire }
      }
      await exchange('PROPOSAL_ACCEPT', { accepted: true }, keyB, keyA)
    }

    const profileA = await publicProfileService.generate(initiator.repository.getSnapshot(), now)
    const profileB = await publicProfileService.generate(receiver.repository.getSnapshot(), now)

    if (mode === 'existing_peer_sync') {
      const relationshipId = existingA!.authentication!.relationshipId
      let resultA: 'updated' | 'stable' = 'stable'; let resultB: 'updated' | 'stable' = 'stable'
      if (profileB.profileRevision > existingA!.lastReceivedRevision) {
        await exchange('SYNC_PROFILE', { profile: profileB }, keyB, keyA)
        resultA = initiator.repository.syncAuthenticatedPeer(profileB, relationshipId)
      }
      if (profileA.profileRevision > existingB!.lastReceivedRevision) {
        await exchange('SYNC_PROFILE', { profile: profileA }, keyA, keyB)
        resultB = receiver.repository.syncAuthenticatedPeer(profileA, relationshipId)
      }
      await exchange('SYNC_COMPLETE', { resultA, resultB }, keyA, keyB)
      state(initiatorSession, 'completed', 'closed'); state(receiverSession, 'completed', 'closed')
      const status = resultA === 'updated' || resultB === 'updated' ? 'updated' : 'stable'
      return { status, mode, initiatorSession, receiverSession, wire }
    }

    await exchange('PUBLIC_PROFILE', { profile: profileA }, keyA, keyB)
    await exchange('PUBLIC_PROFILE', { profile: profileB }, keyB, keyA)

    const relationshipId = existingA?.authentication?.relationshipId ?? crypto.randomUUID()
    const relationshipSecret = existingA?.authentication?.relationshipSecret ?? secureRandomToken(32)
    const relationshipRevision = (existingA?.authentication?.relationshipRevision ?? 0) + 1
    await exchange('RELATIONSHIP_SECRET', { relationshipId, relationshipSecret }, keyA, keyB)
    const relationshipState: RelationshipState = {
      relationshipId,
      kind: relationship.kind,
      ...(relationship.customLabel ? { customLabel: Array.from(relationship.customLabel).slice(0, 20).join('') } : {}),
      status: 'accepted',
      revision: relationshipRevision,
      requestedByUniverseId: ownerA.universeId,
      requestedAt: now,
      respondedAt: now,
    }
    const commitId = crypto.randomUUID()
    const base = { commitId, sessionId, relationship: relationshipState, phase: 'prepared' as const, createdAt: now, updatedAt: now }
    const commitA: PendingEncounterCommit = { ...base, peerUniverseId: ownerB.universeId, remoteProfile: profileB, authentication: { relationshipId, relationshipSecret, authState: 'pending', localUniverseId: ownerA.universeId, remoteUniverseId: ownerB.universeId, relationshipRevision, establishedAt: existingA?.authentication?.establishedAt ?? now } }
    const commitB: PendingEncounterCommit = { ...base, peerUniverseId: ownerA.universeId, remoteProfile: profileA, authentication: { relationshipId, relationshipSecret, authState: 'pending', localUniverseId: ownerB.universeId, remoteUniverseId: ownerA.universeId, relationshipRevision, establishedAt: existingB?.authentication?.establishedAt ?? now } }
    initiator.repository.stageEncounterCommit(commitA); receiver.repository.stageEncounterCommit(commitB)
    initiator.repository.setEncounterCommitPhase(commitId, 'ready'); receiver.repository.setEncounterCommitPhase(commitId, 'ready')
    state(initiatorSession, 'commit_pending', 'secure'); state(receiverSession, 'commit_pending', 'secure')
    await exchange('COMMIT_READY', { commitId, relationshipId }, keyB, keyA)
    if (options.failure === 'commit_interrupted') return { status: 'interrupted', mode, initiatorSession, receiverSession, wire, errorCode: 'commit_interrupted' }
    initiator.repository.setEncounterCommitPhase(commitId, 'committed'); receiver.repository.setEncounterCommitPhase(commitId, 'committed')
    await exchange('COMMIT', { commitId, relationshipId }, keyA, keyB)
    if (options.failure === 'commit_ack_lost') return { status: 'interrupted', mode, initiatorSession, receiverSession, wire, errorCode: 'commit_ack_lost' }
    initiator.repository.setEncounterCommitPhase(commitId, 'acknowledged'); receiver.repository.setEncounterCommitPhase(commitId, 'acknowledged')
    await exchange('COMMIT_ACK', { commitId, relationshipId }, keyB, keyA)
    initiator.repository.finalizeEncounterCommit(commitId); receiver.repository.finalizeEncounterCommit(commitId)
    state(initiatorSession, 'completed', 'closed'); state(receiverSession, 'completed', 'closed')
    return { status: 'completed', mode, initiatorSession, receiverSession, wire }
  }

  resumePendingCommit(initiator: SimulatedDevice, receiver: SimulatedDevice): boolean {
    const ownerA = assertDevice(initiator); const ownerB = assertDevice(receiver)
    const pendingA = initiator.repository.getSnapshot().encounters.pendingCommits.find((item) => item.peerUniverseId === ownerB.universeId)
    const pendingB = receiver.repository.getSnapshot().encounters.pendingCommits.find((item) => item.peerUniverseId === ownerA.universeId && item.commitId === pendingA?.commitId)
    if (!pendingA || !pendingB || pendingA.authentication.relationshipSecret !== pendingB.authentication.relationshipSecret) return false
    initiator.repository.setEncounterCommitPhase(pendingA.commitId, 'acknowledged')
    receiver.repository.setEncounterCommitPhase(pendingB.commitId, 'acknowledged')
    initiator.repository.finalizeEncounterCommit(pendingA.commitId)
    receiver.repository.finalizeEncounterCommit(pendingB.commitId)
    return true
  }
}
