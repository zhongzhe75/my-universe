import { publicProfileService } from '../../core/identity/PublicProfileService'
import { identityService } from '../../core/identity/IdentityService'
import type {
  EncounterPeerHint, EncounterSession, PendingEncounterCommit, PublicUniverseProfile,
  RelationshipProposalPreview, RelationshipState, RemoteEncounterIdentity,
} from '../../core/models/universe'
import type { EncounterCapabilities } from '../../core/proximity/ProximityTransport'
import { universeRepository } from '../../core/repository'
import { relationshipProof, secureRandomToken } from '../../core/proximity/encounterCrypto'
import { universeEncounterNative } from './UniverseEncounterNative'
import {
  canShowEncounterProposal, diagnosticSucceeded, remoteEncounterIdentityFromTransport,
  type EncounterDiagnostics,
} from '../../core/proximity/EncounterDiagnostics'

export type EncounterRole = 'initiator' | 'receiver'
type ControllerPhase = 'idle' | 'checking' | 'ready' | 'preparing_initiator' | 'preparing_nfc' | 'waiting' | 'confirming_remote' | 'proposal' | 'connecting' | 'transferring' | 'complete' | 'declined' | 'error'
export interface EncounterControllerState {
  phase: ControllerPhase
  role?: EncounterRole
  capabilities?: EncounterCapabilities
  session?: EncounterSession
  proposal?: RelationshipProposalPreview
  remoteIdentity?: RemoteEncounterIdentity
  diagnostics?: EncounterDiagnostics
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
  private bootstrapValidated = false
  private secureChannelEstablished = false
  private proposalReceived = false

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
      universeEncounterNative.addListener('encounterDiagnosticsChanged', (event) => this.onDiagnostics(event)),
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
    this.patch({ role: 'initiator', phase: 'preparing_initiator', session: undefined, proposal: relationship, remoteIdentity: undefined, transferProgress: 0, errorCode: undefined, resultMessage: undefined })
    const snapshot = universeRepository.getSnapshot(); const owner = snapshot.owner!
    this.localProfile = await publicProfileService.generate(snapshot, new Date().toISOString())
    const hint: EncounterPeerHint = { universeFingerprint: identityService.fingerprintFor(owner.universeId), ...(snapshot.publicProfileSettings.displayName ? { displayName: owner.displayName } : {}), ...(owner.zodiacId ? { zodiacId: owner.zodiacId } : {}), ...(snapshot.publicProfileSettings.planet ? { planetDesignation: snapshot.universe.planetState.designation } : {}) }
    const mode = peerUniverseId ? 'relationship_update' : 'new_relationship'
    const session = peerUniverseId
      ? await universeEncounterNative.updateRelationship(peerUniverseId, relationship as unknown as Record<string, unknown>, hint as unknown as Record<string, unknown>, owner.universeId)
      : await universeEncounterNative.startInitiator({ mode, relationship, peerUniverseId, peerHint: hint, initiatorUniverseId: owner.universeId })
    if (!this.acceptSession(session, 'initiator')) return
    this.patch({ session, phase: 'waiting', proposal: relationship, remoteIdentity: undefined, transferProgress: 0, errorCode: undefined, resultMessage: undefined })
  }

  async startSync(peerUniverseId: string): Promise<void> {
    await this.initialize(); this.resetRuntime(); this.role = 'initiator'; this.targetPeerId = peerUniverseId
    this.patch({ role: 'initiator', phase: 'preparing_initiator', session: undefined, remoteIdentity: undefined, transferProgress: 0, errorCode: undefined, resultMessage: undefined })
    const snapshot = universeRepository.getSnapshot(); const owner = snapshot.owner!; const peer = snapshot.peers.find((item) => item.peerUniverseId === peerUniverseId); const pending = snapshot.encounters.pendingCommits.find((item) => item.peerUniverseId === peerUniverseId)
    if ((!peer?.authentication || peer.authState !== 'verified') && !pending?.authentication) throw new Error('relationship_not_verified')
    this.localProfile = await publicProfileService.generate(snapshot, new Date().toISOString())
    const hint: EncounterPeerHint = { universeFingerprint: identityService.fingerprintFor(owner.universeId), ...(snapshot.publicProfileSettings.displayName ? { displayName: owner.displayName } : {}), ...(owner.zodiacId ? { zodiacId: owner.zodiacId } : {}), planetDesignation: snapshot.universe.planetState.designation }
    const session = await universeEncounterNative.startInitiator({ mode: 'existing_peer_sync', peerUniverseId, peerHint: hint, initiatorUniverseId: owner.universeId })
    if (!this.acceptSession(session, 'initiator')) return
    this.patch({ session, phase: 'waiting', remoteIdentity: undefined, transferProgress: 0, errorCode: undefined, resultMessage: undefined })
  }

  async startReceiver(): Promise<void> {
    await this.initialize(); this.resetRuntime(); this.role = 'receiver'
    const snapshot = universeRepository.getSnapshot()
    this.localProfile = await publicProfileService.generate(snapshot, new Date().toISOString())
    this.patch({ role: 'receiver', phase: 'preparing_nfc', session: undefined, remoteIdentity: undefined, transferProgress: 0, errorCode: undefined, resultMessage: undefined })
    const session = await universeEncounterNative.startReceiver(snapshot.owner!.universeId)
    if (!this.acceptSession(session, 'receiver')) return
    const diagnostics = await universeEncounterNative.diagnostics()
    if (!diagnosticSucceeded(diagnostics, 'NFC_READER_ENABLED')) return this.fail('READER_MODE_ENABLE_FAILED')
    this.patch({ session, diagnostics, phase: 'waiting' })
  }

  async respond(accept: boolean): Promise<void> {
    await universeEncounterNative.respondToProposal(accept)
    if (!accept) { this.patch({ phase: 'declined', resultMessage: '没有建立新的轨道。' }); return }
    this.patch({ phase: 'transferring', transferProgress: .2 })
    if (this.localProfile) await universeEncounterNative.sendSecureMessage('PUBLIC_PROFILE', { profile: this.localProfile as unknown as Record<string, unknown> })
  }

  async cancel(): Promise<void> { await universeEncounterNative.cancel(); this.resetRuntime(); this.patch({ phase: 'idle', role: undefined, session: undefined, proposal: undefined, remoteIdentity: undefined, transferProgress: 0 }) }
  async openSettings(kind: 'nfc' | 'bluetooth'): Promise<void> { await universeEncounterNative.openSystemSettings(kind) }

  private async onSecure(event: unknown): Promise<void> {
    const session = isRecord(event) ? event as unknown as EncounterSession : this.value.session
    if (session && !this.acceptSessionEvent(session)) return
    this.secureChannelEstablished = true
    this.patch({ session, phase: 'connecting' })
    this.maybeShowProposal()
    if ((session?.mode === 'existing_peer_sync' || session?.mode === 'relationship_update') && this.role === 'initiator') await this.sendSyncHello(false)
  }

  private onPeerDetected(event: unknown): void {
    if (!isRecord(event)) return
    const session = isRecord(event.session) ? event.session as unknown as EncounterSession : this.value.session
    if (!session || !this.acceptSessionEvent(session)) return
    if (this.role !== 'receiver') return this.abortRoleInvariant('Initiator received a Reader peerDetected event')
    const remoteIdentity = remoteEncounterIdentityFromTransport(event.remoteIdentity, 'nfc_bootstrap')
    if (!remoteIdentity) return this.fail('REMOTE_IDENTITY_MISSING')
    const localUniverseId = universeRepository.getSnapshot().owner?.universeId
    if (remoteIdentity.universeId === localUniverseId) return this.fail('SAME_UNIVERSE')
    this.patch({ remoteIdentity, session, phase: 'confirming_remote' })
    if (remoteIdentity.fingerprint) {
      const peer = universeRepository.getSnapshot().peers.find((item) => item.remoteProfile.universeFingerprint === remoteIdentity.fingerprint)
      const pending = universeRepository.getSnapshot().encounters.pendingCommits.find((item) => item.remoteProfile.universeFingerprint === remoteIdentity.fingerprint)
      if (peer) this.targetPeerId = peer.peerUniverseId
      else if (pending) this.targetPeerId = pending.peerUniverseId
    }
  }

  private onProposal(event: unknown): void {
    if (!isRecord(event) || !isRecord(event.proposal)) return
    if (this.role !== 'receiver') return this.abortRoleInvariant('Initiator received a Receiver proposal event')
    this.relationship = event.proposal as unknown as RelationshipProposalPreview
    this.proposalReceived = true
    this.patch({ proposal: this.relationship })
    this.maybeShowProposal()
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
      if (isRecord(event) && typeof event.state === 'string' && this.acceptSessionEvent(event as unknown as EncounterSession)) this.patch({ session: event as unknown as EncounterSession })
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
        if (isRecord(payload.profile)) { this.remoteProfile = payload.profile as unknown as PublicUniverseProfile; const identity = remoteEncounterIdentityFromTransport({ ...payload.profile, fingerprint: payload.profile.universeFingerprint }, 'secure_public_profile'); if (!identity) return this.fail('REMOTE_IDENTITY_MISSING'); if (identity.universeId === universeRepository.getSnapshot().owner?.universeId) return this.fail('SAME_UNIVERSE'); if (this.value.remoteIdentity && this.value.remoteIdentity.universeId !== identity.universeId) return this.fail('identity_mismatch'); this.patch({ remoteIdentity: identity, transferProgress: .62 }); if (this.value.session?.mode === 'existing_peer_sync') await this.applySync(); else await this.maybeStageCommit() }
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
      if (this.role === 'receiver' && this.relationship) this.maybeShowProposal()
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

  private onDiagnostics(event: unknown): void {
    if (!isRecord(event) || !Array.isArray(event.steps)) return
    const diagnostics = event as unknown as EncounterDiagnostics
    if (this.value.session?.sessionId && diagnostics.sessionId && diagnostics.sessionId !== this.value.session.sessionId) return
    const diagnosticRole = diagnostics.role?.toLowerCase() as EncounterRole | undefined
    if (diagnosticRole && this.role && diagnosticRole !== this.role) {
      if (this.value.session?.sessionId === diagnostics.sessionId) this.abortRoleInvariant(`Diagnostics role ${diagnosticRole} did not match ${this.role}`)
      return
    }
    if (diagnostics.lastError?.code === 'ROLE_INVARIANT_VIOLATION') return this.fail('ROLE_INVARIANT_VIOLATION')
    this.bootstrapValidated = diagnosticSucceeded(diagnostics, 'BOOTSTRAP_VALIDATED')
    this.secureChannelEstablished = diagnosticSucceeded(diagnostics, 'SECURE_CHANNEL_ESTABLISHED')
    const readerEnabled = diagnostics.nativeState?.readerMode ?? diagnosticSucceeded(diagnostics, 'NFC_READER_ENABLED')
    const lifecyclePhase = this.role === 'receiver' && this.value.phase === 'waiting' && !readerEnabled
      ? 'preparing_nfc'
      : this.role === 'receiver' && this.value.phase === 'preparing_nfc' && readerEnabled
        ? 'waiting'
        : undefined
    this.patch({ diagnostics, ...(lifecyclePhase ? { phase: lifecyclePhase } : {}) })
  }
  private maybeShowProposal(): void {
    if (this.role !== 'receiver') return
    if (canShowEncounterProposal({ bootstrapValidated: this.bootstrapValidated, remoteHintReceived: Boolean(this.value.remoteIdentity), secureChannelEstablished: this.secureChannelEstablished, proposalReceived: this.proposalReceived, remoteIdentity: this.value.remoteIdentity })) this.patch({ phase: 'proposal' })
  }
  private acceptSession(session: EncounterSession, expected: EncounterRole): boolean {
    if (session.role === expected) return true
    this.abortRoleInvariant(`start${expected} returned ${session.role}`)
    return false
  }
  private acceptSessionEvent(session: EncounterSession): boolean {
    if (!this.role || session.role !== this.role) {
      if (this.value.session?.sessionId === session.sessionId) this.abortRoleInvariant(`Session event role ${session.role} did not match ${this.role ?? 'NONE'}`)
      return false
    }
    if (this.value.session?.sessionId && this.value.session.sessionId !== session.sessionId) return false
    return true
  }
  private abortRoleInvariant(message: string): void { void universeEncounterNative.cancel(); this.fail('ROLE_INVARIANT_VIOLATION'); console.error(`[Encounter role invariant] ${message}`) }
  private fail(errorCode: string): void { const normalized = errorCode.toUpperCase(); this.patch({ phase: 'error', errorCode: normalized, resultMessage: encounterErrorText(normalized) }) }
  private resetRuntime(): void { this.role = undefined; this.remoteProfile = undefined; this.relationshipId = undefined; this.relationshipSecret = undefined; this.commitId = undefined; this.sentReady = false; this.initiatedCommit = false; this.relationship = undefined; this.targetPeerId = undefined; this.bootstrapValidated = false; this.secureChannelEstablished = false; this.proposalReceived = false; this.value = { ...this.value, role: undefined, session: undefined, proposal: undefined, remoteIdentity: undefined } }
  private patch(next: Partial<EncounterControllerState>): void { this.value = { ...this.value, ...next }; this.listeners.forEach((listener) => listener()) }
}

export function encounterErrorText(code: string): string {
  const normalized = code.toLowerCase()
  if (code === 'ROLE_INVARIANT_VIOLATION') return '相遇端角色发生冲突，本次连接已安全终止。'
  if (code === 'NFC_UNAVAILABLE') return '当前设备没有可用的 NFC。'
  if (code === 'NFC_DISABLED') return 'NFC 尚未开启，请开启后重试。'
  if (code === 'READER_MODE_ENABLE_FAILED') return '《我的宇宙》未能启用 NFC Reader，请保持应用在前台后重试。'
  if (code === 'NFC_HANDOFF_FAILED') return 'NFC 没有被《我的宇宙》正确接收，请返回后重试。'
  if (normalized.includes('isodep') || normalized.includes('aid') || normalized.includes('bootstrap') || code === 'TAG_NOT_ISODEP') return 'NFC 连接没有完成，请让两台设备重新靠近。'
  if (normalized.includes('bluetooth') || normalized.includes('ble') || normalized.includes('gatt')) return '未能建立附近传输，请确认蓝牙已开启。'
  if (normalized.includes('permission')) return '附近设备权限未开启，因此暂时无法使用碰一碰。'
  if (code === 'SAME_UNIVERSE') return '检测到同一宇宙的另一安装实例。'
  if (normalized.includes('version')) return '两个宇宙的通讯版本暂时不兼容。'
  if (normalized.includes('authentication') || normalized.includes('relationship')) return '原有轨道无法确认，本次同步已停止。'
  if (normalized.includes('expired') || normalized.includes('timeout')) return '本次相遇已结束。'
  return '本次相遇未能完成，当前宇宙数据没有改变。'
}

export const nativeEncounterController = new NativeEncounterController()
