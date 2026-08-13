import type { RemoteEncounterIdentity, ZodiacId } from '../models/universe'

export const encounterDiagnosticSteps = [
  'SESSION_CREATED', 'ROLE_READY',
  'NFC_READER_REQUESTED', 'NFC_READER_ENABLED', 'HCE_SERVICE_READY', 'HCE_READY',
  'NFC_TAG_DISCOVERED', 'ISODEP_AVAILABLE', 'ISODEP_CONNECTED',
  'SELECT_AID_SENT', 'SELECT_AID_RESPONSE_RECEIVED', 'AID_VALIDATED',
  'BOOTSTRAP_RECEIVED', 'BOOTSTRAP_VALIDATED',
  'BLE_ADVERTISER_READY', 'GATT_SERVER_READY', 'BLE_SCAN_STARTED', 'BLE_ADVERTISEMENT_FOUND', 'BLE_GATT_CONNECTING',
  'BLE_GATT_CONNECTED', 'BLE_SERVICES_DISCOVERED', 'BLE_NOTIFICATIONS_READY',
  'ECDH_STARTED', 'SECURE_CHANNEL_ESTABLISHED',
  'REMOTE_HINT_RECEIVED', 'PROPOSAL_RECEIVED', 'PUBLIC_PROFILE_RECEIVED',
  'COMMIT_STARTED', 'COMMIT_COMPLETED',
] as const

export type EncounterDiagnosticStepName = typeof encounterDiagnosticSteps[number]
export type EncounterDiagnosticStatus = 'pending' | 'success' | 'error'
export type EncounterTransportKind = 'NATIVE' | 'SIMULATED'

export interface EncounterDiagnosticStep {
  name: EncounterDiagnosticStepName
  status: EncounterDiagnosticStatus
  timestamp: string
  errorCode?: string
  errorMessage?: string
}

export interface EncounterDiagnosticError {
  code: string
  message?: string
  timestamp: string
}

export interface EncounterAidDiagnostics {
  configuredAid: string
  readerAid: string
  hceAid: string
  match: boolean
}

export interface EncounterNativeTransportState {
  readerMode: boolean
  hceSession: boolean
  bleAdvertise: boolean
  bleScan: boolean
  gattServer: boolean
  gattClient: boolean
}

export interface EncounterDiagnostics {
  transport: EncounterTransportKind
  role?: 'INITIATOR' | 'RECEIVER'
  session: 'INACTIVE' | 'ACTIVE' | 'COMPLETED' | 'ERROR'
  sessionId?: string
  androidVersion?: string
  nativeState?: EncounterNativeTransportState
  activityLifecycleState?: 'UNKNOWN' | 'RESUMED' | 'PAUSED'
  readerCallbackReceived?: boolean
  readerCallbackCount?: number
  readerModeBeforePause?: boolean
  steps: EncounterDiagnosticStep[]
  lastError?: EncounterDiagnosticError
  aid: EncounterAidDiagnostics
}

export const standardizedEncounterErrorCodes = [
  'NFC_UNAVAILABLE', 'NFC_DISABLED', 'READER_MODE_ENABLE_FAILED', 'NFC_HANDOFF_FAILED',
  'TAG_NOT_ISODEP', 'ISODEP_CONNECT_FAILED', 'SELECT_AID_FAILED', 'SELECT_AID_REJECTED',
  'BOOTSTRAP_INVALID', 'BOOTSTRAP_EXPIRED', 'BLE_SCAN_FAILED', 'BLE_SESSION_NOT_FOUND',
  'GATT_CONNECT_FAILED', 'GATT_SERVICE_NOT_FOUND', 'SECURE_CHANNEL_FAILED',
  'REMOTE_IDENTITY_MISSING', 'SAME_UNIVERSE', 'ROLE_INVARIANT_VIOLATION', 'SESSION_TIMEOUT',
] as const

export type StandardizedEncounterErrorCode = typeof standardizedEncounterErrorCodes[number]

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const optionalText = (value: unknown): string | undefined => typeof value === 'string' && value.trim() ? value.trim() : undefined

/** The only constructor for UI-visible remote identity. It accepts transport data, never OwnerProfile. */
export function remoteEncounterIdentityFromTransport(value: unknown, source: RemoteEncounterIdentity['source']): RemoteEncounterIdentity | undefined {
  if (!isRecord(value)) return undefined
  const universeId = optionalText(value.universeId)
  const fingerprint = optionalText(value.fingerprint) ?? optionalText(value.universeFingerprint)
  if (!universeId || !fingerprint) return undefined
  const zodiacId = optionalText(value.zodiacId) as ZodiacId | undefined
  return {
    universeId,
    fingerprint,
    ...(optionalText(value.displayName) ? { displayName: optionalText(value.displayName) } : {}),
    ...(zodiacId ? { zodiacId } : {}),
    ...(optionalText(value.planetDesignation) ? { planetDesignation: optionalText(value.planetDesignation) } : {}),
    source,
  }
}

export interface EncounterProposalGate {
  bootstrapValidated: boolean
  remoteHintReceived: boolean
  secureChannelEstablished: boolean
  proposalReceived: boolean
  remoteIdentity?: RemoteEncounterIdentity
}

export function canShowEncounterProposal(value: EncounterProposalGate): boolean {
  return value.bootstrapValidated
    && value.remoteHintReceived
    && value.secureChannelEstablished
    && value.proposalReceived
    && Boolean(value.remoteIdentity)
}

export function diagnosticSucceeded(diagnostics: EncounterDiagnostics | undefined, name: EncounterDiagnosticStepName): boolean {
  return diagnostics?.steps.some((step) => step.name === name && step.status === 'success') === true
}

export function formatEncounterDiagnostics(value: EncounterDiagnostics): string {
  const yes = (name: EncounterDiagnosticStepName) => diagnosticSucceeded(value, name) ? 'yes' : 'no'
  const lines = [
    `Transport: ${value.transport}`,
    `Device role: ${value.role ?? 'NONE'}`,
    ...(value.androidVersion ? [`Android: ${value.androidVersion}`] : []),
    `Session: ${value.session}`,
    '',
    `Reader Mode: ${value.nativeState?.readerMode ? 'ON' : 'OFF'}`,
    `HCE Session: ${value.nativeState?.hceSession ? 'ON' : 'OFF'}`,
    `BLE Advertise: ${value.nativeState?.bleAdvertise ? 'ON' : 'OFF'}`,
    `BLE Scan: ${value.nativeState?.bleScan ? 'ON' : 'OFF'}`,
    `GATT Server: ${value.nativeState?.gattServer ? 'ON' : 'OFF'}`,
    `GATT Client: ${value.nativeState?.gattClient ? 'ON' : 'OFF'}`,
    `Activity lifecycle: ${value.activityLifecycleState ?? 'UNKNOWN'}`,
    `Reader before pause: ${value.readerModeBeforePause === undefined ? 'unknown' : value.readerModeBeforePause ? 'ON' : 'OFF'}`,
    `Reader callback: ${value.readerCallbackReceived ? `yes (${value.readerCallbackCount ?? 1})` : 'no'}`,
    '',
    `TagDiscovered: ${yes('NFC_TAG_DISCOVERED')}`,
    `IsoDep: ${yes('ISODEP_CONNECTED')}`,
    `AID: ${yes('AID_VALIDATED') ? 'ok' : 'pending/fail'}`,
    `Bootstrap: ${yes('BOOTSTRAP_VALIDATED') ? 'validated' : 'pending/fail'}`,
    `BLE Scan Gate: ${yes('BLE_SCAN_STARTED') ? 'started' : 'not started'}`,
    `Secure Channel: ${yes('SECURE_CHANNEL_ESTABLISHED') ? 'established' : 'not established'}`,
    `Remote Profile: ${yes('PUBLIC_PROFILE_RECEIVED') ? 'received' : 'not received'}`,
    '',
    `Configured AID: ${value.aid.configuredAid}`,
    `Reader AID: ${value.aid.readerAid}`,
    `HCE AID: ${value.aid.hceAid}`,
    `AID Match: ${value.aid.match ? 'yes' : 'no'}`,
  ]
  if (value.lastError) lines.push('', 'Error:', value.lastError.code, ...(value.lastError.message ? [value.lastError.message] : []))
  return lines.join('\n')
}

export class NativeLifecycleSimulation {
  private readonly completed = new Set<EncounterDiagnosticStepName>()
  constructor(private readonly startBleScan: () => void) {}
  mark(name: EncounterDiagnosticStepName): void {
    if (name === 'BLE_SCAN_STARTED' && !this.completed.has('BOOTSTRAP_VALIDATED')) throw new Error('BOOTSTRAP_INVALID')
    this.completed.add(name)
    if (name === 'BOOTSTRAP_VALIDATED' && !this.completed.has('BLE_SCAN_STARTED')) {
      this.completed.add('BLE_SCAN_STARTED')
      this.startBleScan()
    }
  }
  has(name: EncounterDiagnosticStepName): boolean { return this.completed.has(name) }
  receiverReady(): boolean { return this.completed.has('NFC_READER_ENABLED') }
}
