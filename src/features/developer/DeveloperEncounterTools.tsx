import { useState } from 'react'
import { DateService } from '../../services/date/DateService'
import { MemoryStorage } from '../../services/storage/StorageAdapter'
import { UniverseRepository } from '../../core/repository/UniverseRepository'
import { universeRepository } from '../../core/repository'
import { SimulatedProximityTransport } from '../../core/proximity/SimulatedProximityTransport'
import { universeEncounterNative } from '../../services/encounter/UniverseEncounterNative'

let simulatedRemote: UniverseRepository | undefined
const simulator = new SimulatedProximityTransport()
function remote(): UniverseRepository {
  if (!simulatedRemote) {
    simulatedRemote = new UniverseRepository(new MemoryStorage(), new DateService())
    simulatedRemote.completeOwnerSetup({ displayName: 'Remote Universe', birthDate: { month: 3, day: 12 }, gender: 'prefer_not_to_say' })
  }
  return simulatedRemote
}

export function DeveloperEncounterTools() {
  const [result, setResult] = useState('')
  const run = async (action: () => Promise<unknown>) => { try { const value = await action(); setResult(JSON.stringify(value, (_key, item) => _key === 'relationshipSecret' ? '[REDACTED]' : item, 2)) } catch (error) { setResult(error instanceof Error ? error.message : String(error)) } }
  return <section className="developer-encounter"><label>UNIVERSE ENCOUNTER <output>PROTOCOL 1</output></label><div className="developer-actions developer-actions--stacked"><button type="button" onClick={() => void run(() => universeEncounterNative.getCapabilities())}>Inspect Native Capabilities</button><button type="button" onClick={() => void run(() => universeEncounterNative.state())}>Inspect Active Session</button><button type="button" onClick={() => void run(async () => { await universeEncounterNative.cancel(); return { cancelled: true } })}>Cancel Native Encounter</button><button type="button" onClick={() => void run(() => simulator.encounter({ repository: universeRepository }, { repository: remote() }, { relationship: { kind: 'friend' } }))}>Simulate Accepted Encounter</button><button type="button" onClick={() => void run(() => simulator.encounter({ repository: universeRepository }, { repository: remote() }, { relationship: { kind: 'friend' }, accept: false }))}>Simulate Decline</button><button type="button" onClick={() => void run(() => simulator.encounter({ repository: universeRepository }, { repository: remote() }, { relationship: { kind: 'friend' }, failure: 'commit_interrupted' }))}>Simulate Commit Interruption</button><button type="button" onClick={() => setResult(JSON.stringify({ resumed: simulator.resumePendingCommit({ repository: universeRepository }, { repository: remote() }) }, null, 2))}>Resume Pending Commit</button></div>{result && <pre>{result}</pre>}</section>
}
