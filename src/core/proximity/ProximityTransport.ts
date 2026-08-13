import type { EncounterBootstrap, EncounterPeerHint, EncounterSession, RelationshipProposalPreview } from '../models/universe'
import type { SecureEncounterEnvelope } from './protocol'

export interface EncounterCapabilities {
  nfcAvailable: boolean
  nfcEnabled: boolean
  hceSupported: boolean
  bluetoothAvailable: boolean
  bluetoothEnabled: boolean
  bleAdvertisingSupported: boolean
  permissionsGranted: boolean
  missingPermissions: string[]
  initiatorPermissionsGranted: boolean
  receiverPermissionsGranted: boolean
  missingInitiatorPermissions: string[]
  missingReceiverPermissions: string[]
}
export interface EncounterStartOptions { relationship?: RelationshipProposalPreview; mode?: EncounterBootstrap['mode']; peerUniverseId?: string; peerHint?: EncounterPeerHint }
export interface NativePluginListener { remove(): Promise<void> }
export type EncounterNativeEventName =
  | 'encounterStateChanged' | 'peerDetected' | 'proposalReceived' | 'secureChannelEstablished'
  | 'transferProgress' | 'relationshipAccepted' | 'relationshipDeclined' | 'syncCompleted' | 'encounterError'

export interface ProximityTransport {
  getCapabilities(): Promise<EncounterCapabilities>
  requestPermissions(role: 'initiator' | 'receiver'): Promise<EncounterCapabilities>
  startInitiator(options: EncounterStartOptions): Promise<EncounterSession>
  startReceiver(): Promise<EncounterSession>
  respondToProposal(accept: boolean): Promise<EncounterSession>
  cancel(): Promise<void>
  state(): Promise<EncounterSession | null>
  sendEnvelope(envelope: SecureEncounterEnvelope): Promise<void>
  addListener(eventName: EncounterNativeEventName, listener: (event: unknown) => void): Promise<NativePluginListener>
}
