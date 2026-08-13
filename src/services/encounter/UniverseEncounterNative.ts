import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import type { EncounterPeerHint, EncounterSession } from '../../core/models/universe'
import type {
  EncounterCapabilities, EncounterNativeEventName, EncounterStartOptions, NativePluginListener, ProximityTransport,
} from '../../core/proximity/ProximityTransport'
import type { SecureEncounterEnvelope } from '../../core/proximity/protocol'
import { ENCOUNTER_AID } from '../../core/proximity/protocol'
import type { EncounterDiagnostics } from '../../core/proximity/EncounterDiagnostics'

interface UniverseEncounterPluginApi {
  getCapabilities(): Promise<EncounterCapabilities>
  requestEncounterPermissions(options: { role: 'initiator' | 'receiver' }): Promise<EncounterCapabilities>
  startInitiator(options: EncounterStartOptions & { peerHint?: EncounterPeerHint }): Promise<EncounterSession>
  startReceiver(options: { localUniverseId: string }): Promise<EncounterSession>
  respondToProposal(options: { accept: boolean }): Promise<EncounterSession>
  cancelEncounter(): Promise<void>
  getEncounterState(): Promise<{ session?: EncounterSession }>
  getEncounterDiagnostics(): Promise<EncounterDiagnostics>
  updateRelationship(options: { peerId: string; relationship: Record<string, unknown>; peerHint?: Record<string, unknown>; initiatorUniverseId: string }): Promise<EncounterSession>
  sendSecureMessage(options: { messageType: string; payload: Record<string, unknown> }): Promise<void>
  openSystemSettings(options: { kind: 'nfc' | 'bluetooth' }): Promise<void>
  addListener(eventName: EncounterNativeEventName, listener: (event: unknown) => void): Promise<PluginListenerHandle>
}

const nativePlugin = registerPlugin<UniverseEncounterPluginApi>('UniverseEncounter')
const unavailable: EncounterCapabilities = {
  nfcAvailable: false,
  nfcEnabled: false,
  hceSupported: false,
  bluetoothAvailable: false,
  bluetoothEnabled: false,
  bleAdvertisingSupported: false,
  permissionsGranted: false,
  missingPermissions: [],
  initiatorPermissionsGranted: false,
  receiverPermissionsGranted: false,
  missingInitiatorPermissions: [],
  missingReceiverPermissions: [],
}
const browserDiagnostics: EncounterDiagnostics = {
  transport: 'SIMULATED', session: 'INACTIVE', steps: [],
  aid: { configuredAid: ENCOUNTER_AID, readerAid: ENCOUNTER_AID, hceAid: ENCOUNTER_AID, match: true },
}

export class UniverseEncounterNativeTransport implements ProximityTransport {
  readonly isAndroidNative = Capacitor.getPlatform() === 'android'

  async getCapabilities(): Promise<EncounterCapabilities> { return this.isAndroidNative ? nativePlugin.getCapabilities() : unavailable }
  async requestPermissions(role: 'initiator' | 'receiver'): Promise<EncounterCapabilities> { return this.isAndroidNative ? nativePlugin.requestEncounterPermissions({ role }) : unavailable }
  async startInitiator(options: EncounterStartOptions): Promise<EncounterSession> {
    if (!this.isAndroidNative) throw new Error('native_transport_unavailable')
    return nativePlugin.startInitiator(options)
  }
  async startReceiver(localUniverseId: string): Promise<EncounterSession> {
    if (!this.isAndroidNative) throw new Error('native_transport_unavailable')
    return nativePlugin.startReceiver({ localUniverseId })
  }
  async respondToProposal(accept: boolean): Promise<EncounterSession> {
    if (!this.isAndroidNative) throw new Error('native_transport_unavailable')
    return nativePlugin.respondToProposal({ accept })
  }
  async cancel(): Promise<void> { if (this.isAndroidNative) await nativePlugin.cancelEncounter() }
  async state(): Promise<EncounterSession | null> { return this.isAndroidNative ? (await nativePlugin.getEncounterState()).session ?? null : null }
  async diagnostics(): Promise<EncounterDiagnostics> { return this.isAndroidNative ? nativePlugin.getEncounterDiagnostics() : browserDiagnostics }
  async sendEnvelope(envelope: SecureEncounterEnvelope): Promise<void> {
    if (!this.isAndroidNative) throw new Error('native_transport_unavailable')
    await nativePlugin.sendSecureMessage({ messageType: envelope.messageType, payload: envelope as unknown as Record<string, unknown> })
  }
  async sendSecureMessage(messageType: string, payload: Record<string, unknown>): Promise<void> {
    if (!this.isAndroidNative) throw new Error('native_transport_unavailable')
    await nativePlugin.sendSecureMessage({ messageType, payload })
  }
  async updateRelationship(peerId: string, relationship: Record<string, unknown>, peerHint: Record<string, unknown> | undefined, initiatorUniverseId: string): Promise<EncounterSession> {
    if (!this.isAndroidNative) throw new Error('native_transport_unavailable')
    return nativePlugin.updateRelationship({ peerId, relationship, peerHint, initiatorUniverseId })
  }
  async openSystemSettings(kind: 'nfc' | 'bluetooth'): Promise<void> { if (this.isAndroidNative) await nativePlugin.openSystemSettings({ kind }) }
  async addListener(eventName: EncounterNativeEventName, listener: (event: unknown) => void): Promise<NativePluginListener> { return nativePlugin.addListener(eventName, listener) }
}

export const universeEncounterNative = new UniverseEncounterNativeTransport()
