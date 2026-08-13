import { describe, expect, it, vi } from 'vitest'
import {
  canShowEncounterProposal, formatEncounterDiagnostics, NativeLifecycleSimulation, remoteEncounterIdentityFromTransport,
} from './EncounterDiagnostics'

describe('native encounter lifecycle policy', () => {
  it('does not report receiver ready before Reader Mode is enabled', () => {
    const machine = new NativeLifecycleSimulation(vi.fn())
    machine.mark('SESSION_CREATED'); machine.mark('NFC_READER_REQUESTED')
    expect(machine.receiverReady()).toBe(false)
    machine.mark('NFC_READER_ENABLED')
    expect(machine.receiverReady()).toBe(true)
  })

  it('does not start BLE when a detected tag has no valid bootstrap', () => {
    const scan = vi.fn(); const machine = new NativeLifecycleSimulation(scan)
    machine.mark('NFC_READER_ENABLED'); machine.mark('NFC_TAG_DISCOVERED'); machine.mark('ISODEP_CONNECTED')
    expect(scan).not.toHaveBeenCalled()
    expect(machine.has('BLE_SCAN_STARTED')).toBe(false)
  })

  it('starts BLE exactly once and only after bootstrap validation', () => {
    const scan = vi.fn(); const machine = new NativeLifecycleSimulation(scan)
    expect(() => machine.mark('BLE_SCAN_STARTED')).toThrow('BOOTSTRAP_INVALID')
    machine.mark('BOOTSTRAP_RECEIVED'); machine.mark('BOOTSTRAP_VALIDATED')
    expect(scan).toHaveBeenCalledTimes(1)
  })

  it('never constructs a remote identity from missing transport data', () => {
    expect(remoteEncounterIdentityFromTransport(undefined, 'nfc_bootstrap')).toBeUndefined()
    expect(remoteEncounterIdentityFromTransport({ displayName: '张臭蛋', zodiacId: 'aries' }, 'nfc_bootstrap')).toBeUndefined()
    expect(canShowEncounterProposal({ bootstrapValidated: true, remoteHintReceived: true, secureChannelEstablished: true, proposalReceived: true })).toBe(false)
  })

  it('keeps Alice remote on Bob receiver and gates proposal on every native confirmation', () => {
    const alice = remoteEncounterIdentityFromTransport({ universeId: 'alice-id', universeFingerprint: 'AAAA-1111', displayName: 'Alice', zodiacId: 'aries' }, 'nfc_bootstrap')
    expect(alice).toMatchObject({ universeId: 'alice-id', displayName: 'Alice', zodiacId: 'aries' })
    expect(alice?.displayName).not.toBe('Bob')
    expect(canShowEncounterProposal({ bootstrapValidated: true, remoteHintReceived: true, secureChannelEstablished: true, proposalReceived: true, remoteIdentity: alice })).toBe(true)
    expect(canShowEncounterProposal({ bootstrapValidated: true, remoteHintReceived: true, secureChannelEstablished: false, proposalReceived: true, remoteIdentity: alice })).toBe(false)
  })

  it('exports role routing, lifecycle and Reader callback evidence without secrets', () => {
    const text = formatEncounterDiagnostics({
      transport: 'NATIVE', role: 'INITIATOR', session: 'ACTIVE', steps: [],
      nativeState: { readerMode: false, hceSession: true, bleAdvertise: true, bleScan: false, gattServer: true, gattClient: false },
      activityLifecycleState: 'RESUMED', readerCallbackReceived: false, readerCallbackCount: 0,
      aid: { configuredAid: 'F04D', readerAid: 'F04D', hceAid: 'F04D', match: true },
    })
    expect(text).toContain('Device role: INITIATOR')
    expect(text).toContain('Reader Mode: OFF')
    expect(text).toContain('HCE Session: ON')
    expect(text).toContain('BLE Advertise: ON')
    expect(text).toContain('GATT Server: ON')
    expect(text).toContain('Reader callback: no')
    expect(text).not.toMatch(/secret|private key/i)
  })
})
