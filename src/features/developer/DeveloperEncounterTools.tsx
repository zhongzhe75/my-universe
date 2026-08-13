import { useEffect, useState } from 'react'
import { DateService } from '../../services/date/DateService'
import { MemoryStorage } from '../../services/storage/StorageAdapter'
import { UniverseRepository } from '../../core/repository/UniverseRepository'
import { universeRepository } from '../../core/repository'
import { SimulatedProximityTransport } from '../../core/proximity/SimulatedProximityTransport'
import { universeEncounterNative } from '../../services/encounter/UniverseEncounterNative'
import {
  diagnosticSucceeded, encounterDiagnosticSteps, formatEncounterDiagnostics,
  type EncounterDiagnostics,
} from '../../core/proximity/EncounterDiagnostics'

let simulatedRemote: UniverseRepository | undefined
const simulator = new SimulatedProximityTransport()
function remote(): UniverseRepository {
  if (!simulatedRemote) {
    simulatedRemote = new UniverseRepository(new MemoryStorage(), new DateService())
    simulatedRemote.completeOwnerSetup({ displayName: 'Remote Universe', birthDate: { month: 3, day: 12 }, gender: 'prefer_not_to_say' })
  }
  return simulatedRemote
}

const rowLabels: Array<[typeof encounterDiagnosticSteps[number], string]> = [
  ['NFC_READER_ENABLED', 'Reader Mode'], ['NFC_TAG_DISCOVERED', 'NFC Tag'], ['ISODEP_CONNECTED', 'ISO-DEP'],
  ['AID_VALIDATED', 'SELECT AID'], ['BOOTSTRAP_VALIDATED', 'Bootstrap'], ['BLE_SCAN_STARTED', 'BLE Scan'],
  ['BLE_GATT_CONNECTED', 'GATT'], ['SECURE_CHANNEL_ESTABLISHED', 'Secure Channel'], ['PUBLIC_PROFILE_RECEIVED', 'Remote Profile'],
]

export function DeveloperEncounterTools() {
  const [result, setResult] = useState('')
  const [diagnostics, setDiagnostics] = useState<EncounterDiagnostics>()
  const refreshDiagnostics = async () => setDiagnostics(await universeEncounterNative.diagnostics())
  useEffect(() => {
    void refreshDiagnostics()
    let active = true
    let handle: { remove(): Promise<void> } | undefined
    void universeEncounterNative.addListener('encounterDiagnosticsChanged', (event) => { if (active) setDiagnostics(event as EncounterDiagnostics) }).then((value) => { handle = value })
    return () => { active = false; void handle?.remove() }
  }, [])
  const run = async (action: () => Promise<unknown>) => { try { const value = await action(); setResult(JSON.stringify(value, (_key, item) => _key === 'relationshipSecret' ? '[REDACTED]' : item, 2)); await refreshDiagnostics() } catch (error) { setResult(error instanceof Error ? error.message : String(error)) } }
  const copy = async () => {
    if (!diagnostics) return
    const text = formatEncounterDiagnostics(diagnostics)
    try { await navigator.clipboard.writeText(text); setResult('Encounter Diagnostics 已复制。') } catch { setResult(text) }
  }
  const status = (name: typeof encounterDiagnosticSteps[number]) => {
    const step = diagnostics?.steps.find((item) => item.name === name)
    return step?.status === 'success' ? '✓' : step?.status === 'error' ? '✕' : diagnostics?.session === 'ACTIVE' ? '…' : '—'
  }
  const nativeRows: Array<[string, boolean | undefined]> = [
    ['Reader Mode', diagnostics?.nativeState?.readerMode], ['HCE Session', diagnostics?.nativeState?.hceSession],
    ['BLE Advertise', diagnostics?.nativeState?.bleAdvertise], ['BLE Scan', diagnostics?.nativeState?.bleScan],
    ['GATT Server', diagnostics?.nativeState?.gattServer], ['GATT Client', diagnostics?.nativeState?.gattClient],
  ]
  return <section className="developer-encounter"><label>ENCOUNTER DIAGNOSTICS <output>{diagnostics?.transport ?? '—'}</output></label>{diagnostics && <div className="encounter-diagnostics" data-transport={diagnostics.transport}><div className="encounter-diagnostics-role"><small>ROLE</small><strong>{diagnostics.role ?? '—'}</strong></div><dl>{nativeRows.map(([label, enabled]) => <div key={label}><dt>{label}</dt><dd>{enabled ? 'ON' : 'OFF'}</dd></div>)}<div><dt>Session</dt><dd>{diagnostics.session}</dd></div><div><dt>Activity</dt><dd>{diagnostics.activityLifecycleState ?? 'UNKNOWN'}</dd></div><div><dt>Reader callback</dt><dd>{diagnostics.readerCallbackReceived ? `YES · ${diagnostics.readerCallbackCount ?? 1}` : 'NO'}</dd></div><div><dt>Reader before pause</dt><dd>{diagnostics.readerModeBeforePause === undefined ? '—' : diagnostics.readerModeBeforePause ? 'ON' : 'OFF'}</dd></div>{rowLabels.map(([name, label]) => <div key={name}><dt>{label}</dt><dd data-status={diagnosticSucceeded(diagnostics, name) ? 'success' : undefined}>{status(name)}</dd></div>)}</dl><div className="encounter-aid-selfcheck"><small>AID SELF-CHECK</small><code>Configured {diagnostics.aid.configuredAid}</code><code>Reader {diagnostics.aid.readerAid}</code><code>HCE {diagnostics.aid.hceAid}</code><strong>MATCH {diagnostics.aid.match ? '✓' : '✕'}</strong></div><div className="encounter-last-error"><small>LAST ERROR</small><code>{diagnostics.lastError?.code ?? '—'}</code>{diagnostics.lastError?.message && <p>{diagnostics.lastError.message}</p>}</div></div>}<div className="developer-actions developer-actions--stacked"><button type="button" onClick={() => void run(() => universeEncounterNative.getCapabilities())}>Inspect Native Capabilities</button><button type="button" onClick={() => void refreshDiagnostics()}>Refresh Encounter Diagnostics</button><button type="button" onClick={() => void copy()}>复制 Encounter Diagnostics</button><button type="button" onClick={() => void run(async () => { await universeEncounterNative.cancel(); return { cancelled: true } })}>Cancel Native Encounter</button><button type="button" onClick={() => void run(() => simulator.encounter({ repository: universeRepository }, { repository: remote() }, { relationship: { kind: 'friend' } }))}>Simulate Accepted Encounter</button><button type="button" onClick={() => void run(() => simulator.encounter({ repository: universeRepository }, { repository: remote() }, { relationship: { kind: 'friend' }, accept: false }))}>Simulate Decline</button><button type="button" onClick={() => void run(() => simulator.encounter({ repository: universeRepository }, { repository: remote() }, { relationship: { kind: 'friend' }, failure: 'commit_interrupted' }))}>Simulate Commit Interruption</button><button type="button" onClick={() => setResult(JSON.stringify({ resumed: simulator.resumePendingCommit({ repository: universeRepository }, { repository: remote() }) }, null, 2))}>Resume Pending Commit</button></div>{result && <pre>{result}</pre>}</section>
}
