import type { PeerAuthentication, PeerUniverse, PublicUniverseProfile, RelationshipState } from '../models/universe'

export function peerDisplayName(peer: PeerUniverse): string {
  return peer.localMetadata.localRemark?.trim() || peer.remoteProfile.displayName || peer.remoteProfile.universeFingerprint
}

export function syncPeerProfile(peer: PeerUniverse, remoteProfile: PublicUniverseProfile, syncedAt: string): PeerUniverse {
  if (remoteProfile.universeId !== peer.peerUniverseId) throw new Error('Peer universe identity mismatch')
  if (remoteProfile.profileRevision < peer.lastReceivedRevision) return peer
  if (remoteProfile.profileRevision === peer.lastReceivedRevision) return { ...peer, lastSyncedAt: syncedAt }
  // The remote snapshot is intentionally replaced wholesale. Missing public fields are privacy withdrawals.
  const cleanProfile = structuredClone(remoteProfile) as PublicUniverseProfile & { universeCompletion?: number }
  delete cleanProfile.universeCompletion
  return { ...peer, remoteProfile: cleanProfile, lastReceivedRevision: remoteProfile.profileRevision, lastSyncedAt: syncedAt }
}

export function createPeer(remoteProfile: PublicUniverseProfile, metAt: string): PeerUniverse {
  const cleanProfile = structuredClone(remoteProfile) as PublicUniverseProfile & { universeCompletion?: number }
  delete cleanProfile.universeCompletion
  return { peerUniverseId: remoteProfile.universeId, remoteProfile: cleanProfile, localMetadata: { addedAt: metAt }, authState: 'legacy_unverified', firstMetAt: metAt, lastSyncedAt: metAt, lastReceivedRevision: remoteProfile.profileRevision }
}

export function createVerifiedPeer(
  remoteProfile: PublicUniverseProfile,
  relationship: RelationshipState,
  authentication: PeerAuthentication,
  metAt: string,
  existing?: PeerUniverse,
): PeerUniverse {
  if (authentication.remoteUniverseId !== remoteProfile.universeId || authentication.relationshipId !== relationship.relationshipId) throw new Error('Relationship authentication identity mismatch')
  return {
    peerUniverseId: remoteProfile.universeId,
    remoteProfile: (() => { const profile = structuredClone(remoteProfile) as PublicUniverseProfile & { universeCompletion?: number }; delete profile.universeCompletion; return profile })(),
    localMetadata: structuredClone(existing?.localMetadata ?? { addedAt: metAt }),
    relationship: structuredClone(relationship),
    authState: 'verified',
    authentication: structuredClone(authentication),
    firstMetAt: existing?.firstMetAt ?? metAt,
    lastSyncedAt: metAt,
    lastReceivedRevision: remoteProfile.profileRevision,
  }
}

export function updateLocalRemark(peer: PeerUniverse, value: string | undefined): PeerUniverse {
  return { ...peer, localMetadata: { ...peer.localMetadata, ...(value?.trim() ? { localRemark: Array.from(value.trim()).slice(0, 30).join('') } : { localRemark: undefined }) } }
}

export function setRelationship(peer: PeerUniverse, relationship: RelationshipState | undefined): PeerUniverse {
  return { ...peer, ...(relationship ? { relationship: structuredClone(relationship) } : { relationship: undefined }) }
}
