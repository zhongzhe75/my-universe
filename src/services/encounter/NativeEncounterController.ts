import { publicProfileService } from '../../core/identity/PublicProfileService'
import { identityService } from '../../core/identity/IdentityService'
import type {
  EncounterPeerHint, EncounterSession, PendingEncounterCommit, PublicUniverseProfile,
  RelationshipProposalPreview, RelationshipState,
} from '../../core/models/universe'
import type { EncounterCapabilities } from '../../core/proximity/ProximityTransport'
import { universeRepository } from '../../core/repository'
import { relationshipProof, secureRandomToken } from '../../core/proximity/encounterCrypto'
import { universeEncounterNative } from './UniverseEncounterNative'

type EncounterRole = 'initiator' | 'receiver'
type ControllerPhase = 'idle' | 'checking' | 'ready' | 'waiting' | 'proposal' | 'connecting' | 'transferring' | 'complete' | 'declined' | 'error'
export interface EncounterControllerState {
  phase: ControllerPhase
  capabilities?: EncounterCapabilities
  session?: EncounterSession
  proposal?: RelationshipProposalPreview
  peerHint?: EncounterPeerHint
  transferProgress: number
  resultMessage?: string
  errorCode?: string
}

type Listener = () => void
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value)

class NativeEncounterController {
  private value: EncounterControllerState = { phase: 'idle', transferProgress: 0 }
  private readonly listeners = new Set<Listener>()
  private initialized = false
  private role?: EncounterRole
  private relationship?: RelationshipProposalPreview
  private targetPeerId?: string
  private localProfile?: PublicUniverseProfile
  private remoteProfile?: PublicUniverseProfile
  private relationshipId?: string
  private relationshipSecret?: string
  private commitId?: string
  private sentReady = false
  private initiatedCommit = false

  snapshot = (): EncounterControllerState => this.value
  subscribe = (listener: Listener): (() => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }

  async initialize(): Promise<void> {
    if (this.initialized || !universeEncounterNative.isAndroidNative) return
    this.initialized = true
    await Promise.all([
      universeEncounterNative.addListener('encounterStateChanged', (event) => void this.onNativeEvent(event)),
      universeEncounterNative.addListener('peerDetected', (event) => this.onPeerDetected(event)),
      universeEncounterNative.addListener('proposalReceived', (event) => this.onProposal(event)),
      universeEncounterNative.addListener('secureChannelEstablished', (event) => void this.onSecure(event)),
      universeEncounterNative.addListener('transferProgress', (event) => void this.onNativeEvent(event)),
      universeEncounterNative.addListener('relationshipAccepted', () => void this.onAccepted()),
      universeEncounterNative.addListener('relationshipDeclined', () => this.patch({ phase: 'declined', resultMessage: '对方没有接受这条轨道。' })),
      universeEncounterNative.addListener('syncCompleted', () => this.patch({ phase: 'complete', resultMessage: '轨道状态稳定。', transferProgress: 1 })),
      universeEncounterNative.addListener('encounterError', (event) => this.fail(isRecord(event) && typeof event.code === 'string' ? event.code : 'encounter_failed')),
    ])
  }

  async refreshCapabilities(): Promise<EncounterCapabilities> {
    this.patch({ phase: 'checking' })
    const capabilities = await universeEncounterNative.getCapabilities()
    this.patch({ capabilities, phase: 'ready' })
    return capabilities
  }

  async requestPermissions(role: EncounterRole): Promise<void> { this.patch({ capabilities: await universeEncounterNative.requestPermissions(role) }) }

  async startInitiator(relationship: RelationshipProposalPreview, peerUniverseId?: string): Promise<void> {
    await this.initialize()
    this.resetRuntime()
    this.role = 'initiator'; this.relationship = relationship; this.targetPeerId = peerUniverseId
    const snapshot = universeRepository.getSnapshot(); const owner = snapshot.owner!
    this.localProfile = await publicProfileService.generate(snapshot, new Date().toISOString())
    const hint: EncounterPeerHint = { universeFingerprint: identityService.fingerprintFor(owner.universeId), ...(snapshot.publicProfileSettings.displayName ? { displayName: owner.displayName } : {}), ...(owner.zodiacId ? { zodiacId: owner.zodiacId } : {}), ...(snapshot.publicProfileSettings.planet ? { planetDesignation: snapshot.universe.planetState.designation } : {}) }
    const mode = peerUniverseId ? 'relationship_update' : 'new_relationship'
    const session = peerUniverseId
      ? await universeEncounterNative.updateRelationship(peerUniverseId, relationship as unknown as Record<string, unknown>, hint as unknown as Record<string, unknown>)
      : await universeEncounterNative.startInitiator({ mode, relationship, peerUniverseId, peerHint: hint })
    this.patch({ session, phase: 'waiting', proposal: relationship, peerHint: hint, transferProgress: 0, errorCode: undefined, resultMessage: undefined })
  }

  async startSync(peerUniverseId: string): Promise<void> {
    await this.initialize(); this.resetRuntime(); this.role = 'initiator'; this.targetPeerId = peerUniverseId
    const snapshot = universeRepository.getSnapshot(); const owner = snapshot.owner!; const peer = snapshot.peers.find((item) => item.peerUniverseId === peerUniverseId); const pending = snapshot.encounters.pendingCommits.find((item) => item.peerUniverseId === peerUniverseId)
    if ((!peer?.authentication || peer.authState !== 'verified') && !pending?.authentication) throw new Error('relationship_not_verified')
    this.localProfile = await publicProfileService.generate(snapshot, new Date().toISOString())
    const hint: EncounterPeerHint = { universeFingerprint: identityService.fingerprintFor(owner.universeId), ...(snapshot.publicProfileSettings.displayName ? { displayName: owner.displayName } : {}), ...(owner.zodiacId ? { zodiacId: owner.zodiacId } : {}), planetDesignation: snapshot.universe.planetState.designation }
    const session = await universeEncounterNative.startInitiator({ mode: 'existing_peer_sync', peerUniverseId, peerHint: hint })
    this.patch({ session, phase: 'waiting', peerHint: hint, transferProgress: 0, errorCode: undefined, resultMessage: undefined })
  }

  async startReceiver(): Promise<void> {
    await this.initialize(); this.resetRuntime(); this.role = 'receiver'
    this.localProfile = await publicProfileService.generate(universeRepository.getSnapshot(), new Date().toISOString())
    const session = await universeEncounterNative.startReceiver()
    this.patch({ session, phase: 'waiting', transferProgress: 0, errorCode: undefined, resultMessage: undefined })
  }

  async respond(accept: boolean): Promise<void> {
    await universeEncounterNative.respondToProposal(accept)
    if (!accept) { this.patch({ phase: 'declined', resultMessage: '没有建立新的轨道。' }); return }
    this.patch({ phase: 'transferring', transferProgress: .2 })
    if (this.localProfile) await universeEncounterNative.sendSecureMessage('PUBLIC_PROFILE', { profile: this.localProfile as unknown as Record<string, unknown> })
  }

  async cancel(): Promise<void> { await universeEncounterNative.cancel(); this.resetRuntime(); this.patch({ phase: 'idle', session: undefined, proposal: undefined, peerHint: undefined, transferProgress: 0 }) }
  async openSettings(kind: 'nfc' | 'bluetooth'): Promise<void> { await universeEncounterNative.openSystemSettings(kind) }

  private async onSecure(event: unknown): Promise<void> {
    const session = isRecord(event) ? event as unknown as EncounterSession : this.value.session
    this.patch({ session, phase: 'connecting' })
    if ((session?.mode === 'existing_peer_sync' || session?.mode === 'relationship_update') && this.role === 'initiator') await this.sendSyncHello(false)
  }

  private onPeerDetected(event: unknown): void {
    if (!isRecord(event)) return
    const hint = isRecord(event.peerHint) ? event.peerHint as unknown as EncounterPeerHint : undefined
    const session = isRecord(event.session) ? event.session as unknown as EncounterSession : this.value.session
    if (session?.mode === 'relationship_update' && isRecord(session.relationshipProposal)) this.relationship = session.relationshipProposal as unknown as RelationshipProposalPreview
    this.patch({ peerHint: hint, session, phase: 'connecting' })
    if (hint?.universeFingerprint) {
      const peer = universeRepository.getSnapshot().peers.find((item) => item.remoteProfile.universeFingerprint === hint.universeFingerprint)
      const pending = universeRepository.getSnapshot().encounters.pendingCommits.find((item) => item.remoteProfile.universeFingerprint === hint.universeFingerprint)
      if (peer) this.targetPeerId = peer.peerUniverseId
      else if (pending) this.targetPeerId = pending.peerUniverseId
    }
  }

  private onProposal(event: unknown): void {
    if (!isRecord(event) || !isRecord(event.proposal)) return
    this.relationship = event.proposal as unknown as RelationshipProposalPreview
    this.patch({ proposal: this.relationship, peerHint: isRecord(event.peerHint) ? event.peerHint as unknown as EncounterPeerHint : this.value.peerHint, phase: 'proposal' })
  }

  private async onAccepted(): Promise<void> {
    if (this.role !== 'initiator') return
    const existing = this.targetPeerId ? universeRepository.getSnapshot().peers.find((item) => item.peerUniverseId === this.targetPeerId) : undefined
    this.relationshipId = existing?.authentication?.relationshipId ?? crypto.randomUUID()
    this.relationshipSecret = existing?.authentication?.relationshipSecret ?? secureRandomToken(32)
    this.commitId = crypto.randomUUID()
    await universeEncounterNative.sendSecureMessage('RELATIONSHIP_SECRET', {
      commitId: this.commitId,
      relationshipId: this.relationshipId,
      relationshipSecret: this.relationshipSecret,
    })
    if (this.localProfile) await universeEncounterNative.sendSecureMessage('PUBLIC_PROFILE', { profile: this.localProfile as unknown as Record<string, unknown> })
    this.patch({ phase: 'transferring', transferProgress: .35 })
  }

  private async onNativeEvent(event: unknown): Promise<void> {
    if (!isRecord(event) || typeof event.messageType !== 'string') {
      if (isRecord(event) && typeof event.state === 'string') this.patch({ session: event as unknown as EncounterSession })
      return
    }
    const payload = isRecord(event.payload) ? event.payload : {}
    switch (event.messageType) {
      case 'PROPOSAL_ACCEPT': await this.onAccepted(); break
      case 'PROPOSAL_DECLINE': this.patch({ phase: 'declined', resultMessage: '对方没有接受这条轨道。' }); break
      case 'RELATIONSHIP_SECRET':
        if (typeof payload.commitId === 'string' && typeof payload.relationshipId === 'string' && typeof payload.relationshipSecret === 'string') {
          this.commitId = payload.commitId
          this.relationshipId = payload.relationshipId
          this.relationshipSecret = payload.relationshipSecret
          await this.maybeStageCommit()
        }
        break
      case 'PUBLIC_PROFILE':
        if (isRecord(payload.profile)) { this.remoteProfile = payload.profile as unknown as PublicUniverseProfile; this.patch({ transferProgress: .62 }); if (this.value.session?.mode === 'existing_peer_sync') await this.applySync(); else await this.maybeStageCommit() }
        break
      case 'SYNC_HELLO': await this.handleSyncHello(payload); break
      case 'SYNC_PROFILE':
        if (isRecord(payload.profile)) { this.remoteProfile = payload.profile as unknown as PublicUniverseProfile; await this.applySync() }
        break
      case 'COMMIT_READY': await this.handleCommitReady(payload); break
      case 'COMMIT': await this.handleCommit(payload); break
      case 'COMMIT_ACK': await this.handleCommitAck(payload); break
      case 'SYNC_COMPLETE': this.patch({ phase: 'complete', transferProgress: 1, resultMessage: '轨道状态稳定。' }); break
    }
  }

  private async maybeStageCommit(): Promise<void> {
    if (this.sentReady || !this.remoteProfile || !this.relationshipId || !this.relationshipSecret || !this.relationship) return
    const owner = universeRepository.getSnapshot().owner!
    if (this.remoteProfile.universeId === owner.universeId) return this.fail('same_universe')
    const existing = universeRepository.getSnapshot().peers.find((item) => item.peerUniverseId === this.remoteProfile!.universeId)
    if (!this.commitId) return this.fail('commit_id_missing')
    const now = new Date().toISOString()
    const revision = (existing?.authentication?.relationshipRevision ?? 0) + 1
    const relationship: RelationshipState = { relationshipId: this.relationshipId, kind: this.relationship.kind, ...(this.relationship.customLabel ? { customLabel: this.relationship.customLabel } : {}), status: 'accepted', revision, requestedByUniverseId: this.role === 'initiator' ? owner.universeId : this.remoteProfile.universeId, requestedAt: now, respondedAt: now }
    const commit: PendingEncounterCommit = { commitId: this.commitId, sessionId: this.value.session!.sessionId, peerUniverseId: this.remoteProfile.universeId, remoteProfile: this.remoteProfile, relationship, authentication: { relationshipId: this.relationshipId, relationshipSecret: this.relationshipSecret, authState: 'pending', localUniverseId: owner.universeId, remoteUniverseId: this.remoteProfile.universeId, relationshipRevision: revision, establishedAt: existing?.authentication?.establishedAt ?? now }, phase: 'ready', createdAt: now, updatedAt: now }
    universeRepository.stageEncounterCommit(commit); this.sentReady = true
    await universeEncounterNative.sendSecureMessage('COMMIT_READY', { commitId: this.commitId, relationshipId: this.relationshipId })
    this.patch({ phase: 'transferring', transferProgress: .78 })
  }

  private async handleCommitReady(payload: Record<string, unknown>): Promise<void> {
    if (payload.commitId !== this.commitId || typeof payload.relationshipId !== 'string' || payload.relationshipId !== this.relationshipId) return this.fail('relationship_conflict')
    if (this.role === 'initiator' && this.commitId && !this.initiatedCommit) {
      this.initiatedCommit = true; universeRepository.setEncounterCommitPhase(this.commitId, 'committed')
      await universeEncounterNative.sendSecureMessage('COMMIT', { commitId: this.commitId, relationshipId: this.relationshipId! })
    }
  }

  private async handleCommit(payload: Record<string, unknown>): Promise<void> {
    if (!this.commitId || payload.commitId !== this.commitId || payload.relationshipId !== this.relationshipId) return this.fail('relationship_conflict')
    universeRepository.setEncounterCommitPhase(this.commitId, 'committed')
    await universeEncounterNative.sendSecureMessage('COMMIT_ACK', { commitId: this.commitId, relationshipId: this.relationshipId!, final: false })
  }

  private async handleCommitAck(payload: Record<string, unknown>): Promise<void> {
    if (!this.commitId || payload.commitId !== this.commitId || payload.relationshipId !== this.relationshipId) return this.fail('relationship_conflict')
    if (this.role === 'initiator' && payload.final !== true) {
      universeRepository.setEncounterCommitPhase(this.commitId, 'acknowledged'); universeRepository.finalizeEncounterCommit(this.commitId)
      await universeEncounterNative.sendSecureMessage('COMMIT_ACK', { commitId: this.commitId, relationshipId: this.relationshipId!, final: true })
      this.patch({ phase: 'complete', transferProgress: 1, resultMessage: '新的轨道已建立。' })
    } else if (this.role === 'receiver' && payload.final === true) {
      universeRepository.setEncounterCommitPhase(this.commitId, 'acknowledged'); universeRepository.finalizeEncounterCommit(this.commitId)
      this.patch({ phase: 'complete', transferProgress: 1, resultMessage: '新的轨道已建立。' })
    }
  }

  private async sendSyncHello(reply: boolean, challenge = secureRandomToken(24)): Promise<void> {
    const snapshot = universeRepository.getSnapshot()
    const peer = this.targetPeerId ? snapshot.peers.find((item) => item.peerUniverseId === this.targetPeerId) : undefined
    const pending = this.targetPeerId ? snapshot.encounters.pendingCommits.find((item) => item.peerUniverseId === this.targetPeerId) : undefined
    const authentication = peer?.authentication ?? pending?.authentication
    if (!authentication || !this.localProfile) return this.fail('relationship_not_verified')
    const proof = await relationshipProof(authentication.relationshipSecret, authentication.relationshipId, challenge)
    await universeEncounterNative.sendSecureMessage('SYNC_HELLO', { relationshipId: authentication.relationshipId, challenge, proof, reply, profileRevision: this.localProfile.profileRevision, lastReceivedRevision: peer?.lastReceivedRevision ?? pending?.remoteProfile.profileRevision ?? 0 })
  }

  private async handleSyncHello(payload: Record<string, unknown>): Promise<void> {
    if (typeof payload.relationshipId !== 'string' || typeof payload.challenge !== 'string' || typeof payload.proof !== 'string') return this.fail('authentication_failed')
    const snapshot = universeRepository.getSnapshot()
    const peer = snapshot.peers.find((item) => item.authentication?.relationshipId === payload.relationshipId)
    const pending = snapshot.encounters.pendingCommits.find((item) => item.authentication.relationshipId === payload.relationshipId)
    const authentication = peer?.authentication ?? pending?.authentication
    if (!authentication || (peer && peer.authState !== 'verified')) return this.fail('authentication_failed')
    const expected = await relationshipProof(authentication.relationshipSecret, authentication.relationshipId, payload.challenge)
    if (expected !== payload.proof) return this.fail('authentication_failed')
    this.targetPeerId = peer?.peerUniverseId ?? pending!.peerUniverseId
    if (payload.reply !== true) await this.sendSyncHello(true, payload.challenge)
    if (pending) {
      universeRepository.setEncounterCommitPhase(pending.commitId, 'acknowledged')
      universeRepository.finalizeEncounterCommit(pending.commitId)
    }
    if (this.value.session?.mode === 'relationship_update') {
      if (this.role === 'receiver' && this.relationship) this.patch({ phase: 'proposal', proposal: this.relationship, peerHint: this.value.peerHint })
      return
    }
    const remoteReceived = typeof payload.lastReceivedRevision === 'number' ? payload.lastReceivedRevision : -1
    if (this.localProfile && this.localProfile.profileRevision > remoteReceived) await universeEncounterNative.sendSecureMessage('SYNC_PROFILE', { profile: this.localProfile as unknown as Record<string, unknown> })
    else await universeEncounterNative.sendSecureMessage('SYNC_COMPLETE', { stable: true })
  }

  private async applySync(): Promise<void> {
    if (!this.remoteProfile) return
    const peer = universeRepository.getSnapshot().peers.find((item) => item.peerUniverseId === this.remoteProfile!.universeId)
    if (!peer?.authentication) return this.fail('authentication_failed')
    const result = universeRepository.syncAuthenticatedPeer(this.remoteProfile, peer.authentication.relationshipId)
    await universeEncounterNative.sendSecureMessage('SYNC_COMPLETE', { result })
    this.patch({ phase: 'complete', transferProgress: 1, resultMessage: result === 'updated' ? '轨道资料已更新。' : '轨道状态稳定。' })
  }

  private fail(errorCode: string): void { this.patch({ phase: 'error', errorCode, resultMessage: encounterErrorText(errorCode) }) }
  private resetRuntime(): void { this.remoteProfile = undefined; this.relationshipId = undefined; this.relationshipSecret = undefined; this.commitId = undefined; this.sentReady = false; this.initiatedCommit = false; this.relationship = undefined; this.targetPeerId = undefined }
  private patch(next: Partial<EncounterControllerState>): void { this.value = { ...this.value, ...next }; this.listeners.forEach((listener) => listener()) }
}

export function encounterErrorText(code: string): string {
  if (code.includes('nfc')) return 'NFC 连接没有完成，请让两台设备重新靠近。'
  if (code.includes('bluetooth') || code.includes('ble')) return '未能建立附近传输，请确认蓝牙已开启。'
  if (code.includes('permission')) return '附近设备权限未开启，因此暂时无法使用碰一碰。'
  if (code === 'same_universe') return '检测到同一宇宙的另一安装实例。'
  if (code.includes('version')) return '两个宇宙的通讯版本暂时不兼容。'
  if (code.includes('authentication') || code.includes('relationship')) return '原有轨道无法确认，本次同步已停止。'
  if (code.includes('expired')) return '本次相遇已结束。'
  return '本次相遇未能完成，当前宇宙数据没有改变。'
}

export const nativeEncounterController = new NativeEncounterController()
