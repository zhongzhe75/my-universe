import type {
  EncounterBootstrap, EncounterPeerHint, PublicUniverseProfile, RelationshipKind,
  RelationshipProposalPreview,
} from '../models/universe'

export const proximityProtocolVersion = 1
export const ENCOUNTER_SERVICE_UUID = '6f1f5d3e-9a2c-4b71-8d64-3c7e1a9f5101'
export const ENCOUNTER_AID = 'F04D59554E4956'

export type EncounterMessageType =
  | 'HELLO'
  | 'PROPOSAL'
  | 'PROPOSAL_ACCEPT'
  | 'PROPOSAL_DECLINE'
  | 'PUBLIC_PROFILE'
  | 'RELATIONSHIP_SECRET'
  | 'COMMIT_READY'
  | 'COMMIT'
  | 'COMMIT_ACK'
  | 'SYNC_HELLO'
  | 'SYNC_PROFILE'
  | 'SYNC_COMPLETE'
  | 'ERROR'

export interface SecureEncounterEnvelope {
  protocolVersion: number
  sessionId: string
  messageId: string
  messageType: EncounterMessageType
  sequence: number
  iv: string
  ciphertext: string
}

export interface BleFrame {
  protocolVersion: number
  sessionId: string
  messageId: string
  chunkIndex: number
  totalChunks: number
  totalLength: number
  payloadHash: string
  payload: string
}

export interface EncounterHelloPayload {
  universeId: string
  receiverNonce: string
  receiverEphemeralPublicKey: string
  peerHint: EncounterPeerHint
}
export interface EncounterProposalPayload {
  proposalId: string
  fromUniverseId: string
  relationship: RelationshipProposalPreview
  requestedAt: string
}
export interface RelationshipSecretPayload {
  commitId: string
  relationshipId: string
  relationshipSecret: string
  localUniverseId: string
  remoteUniverseId: string
}
export interface SyncHelloPayload {
  relationshipId: string
  profileRevision: number
  challenge: string
  proof: string
}
export interface PublicProfilePayload { profile: PublicUniverseProfile }
export interface CommitPayload { commitId: string; relationshipId: string }
export interface ProtocolFailurePayload { code: ProtocolErrorCode; message: string }

export type ProtocolErrorCode =
  | 'version_mismatch'
  | 'invalid_payload'
  | 'identity_mismatch'
  | 'same_universe'
  | 'session_expired'
  | 'session_token_mismatch'
  | 'authentication_failed'
  | 'relationship_conflict'
  | 'transport_disconnected'

export interface RelationshipProposal {
  type: 'relationship_proposal'
  protocolVersion: number
  proposalId: string
  fromUniverseId: string
  toUniverseId: string
  kind: RelationshipKind
  customLabel?: string
  requestedAt: string
}
export interface RelationshipResponse { type: 'relationship_response'; protocolVersion: number; proposalId: string; accepted: boolean; respondedAt: string }
export interface PeerHello { type: 'peer_hello'; protocolVersion: number; universeId: string; installationId: string; nonce: string }
export interface PublicProfileExchange { type: 'public_profile'; protocolVersion: number; profile: PublicUniverseProfile }
export interface SyncEnvelope { type: 'sync'; protocolVersion: number; sessionId: string; sequence: number; payload: PeerHello | PublicProfileExchange | RelationshipProposal | RelationshipResponse; checksum: string }
export interface ProtocolError { type: 'protocol_error'; protocolVersion: number; code: ProtocolErrorCode; message: string }
export type ProximityMessage = PeerHello | PublicProfileExchange | RelationshipProposal | RelationshipResponse | SyncEnvelope | ProtocolError | SecureEncounterEnvelope

export function validateBootstrap(value: EncounterBootstrap, now = Date.now()): void {
  if (value.protocolVersion !== proximityProtocolVersion) throw new Error('version_mismatch')
  if (!value.sessionId || !value.initiatorUniverseId || !value.initiatorNonce || !value.initiatorEphemeralPublicKey || !value.bleSessionToken) throw new Error('invalid_payload')
  if (value.bleServiceId !== ENCOUNTER_SERVICE_UUID) throw new Error('invalid_payload')
  if (Date.parse(value.expiresAt) <= now) throw new Error('session_expired')
}

export function proposalLabel(proposal: RelationshipProposalPreview): string {
  if (proposal.kind === 'custom') return proposal.customLabel?.trim() || '自定义'
  return { partner: '伴侣', bestie: '闺蜜', brother: '兄弟', family: '亲人', friend: '好友' }[proposal.kind]
}
