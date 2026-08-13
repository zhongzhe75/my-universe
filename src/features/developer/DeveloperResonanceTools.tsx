import type { ResonanceKind, UniverseSnapshot } from '../../core/models/universe'
import { universeRepository } from '../../core/repository'

export function DeveloperResonanceTools({ snapshot }: { snapshot: UniverseSnapshot }) {
  const primary = snapshot.resonanceEvents.find((event) => event.id === snapshot.resonanceEngine.primaryEventId)
    ?? snapshot.resonanceEvents[0]
  const beacon = snapshot.futureBeacons[0]

  return <>
    <section>
      <label>PLANET RESONANCE <output>{primary?.state ?? 'NOT INITIALIZED'}</output></label>
      <details><summary>Inspect Primary Resonance</summary><pre>{JSON.stringify(primary ?? null, null, 2)}</pre></details>
      <div className="developer-actions developer-actions--stacked">
        <button type="button" onClick={() => universeRepository.ensurePrimaryPlanetResonance({ debugGenerated: true })}>Generate Primary Resonance</button>
        {(['light', 'atmosphere', 'surface', 'temporal'] as ResonanceKind[]).map((kind) => <button type="button" key={kind} onClick={() => universeRepository.forcePlanetResonanceKindForDevelopment(kind)}>Force Resonance Kind · {kind}</button>)}
        <button type="button" onClick={() => universeRepository.previewPlanetResonanceArtifactForDevelopment(true)}>Preview With Artifact</button>
        <button type="button" onClick={() => universeRepository.previewPlanetResonanceArtifactForDevelopment(false)}>Preview Without Artifact</button>
        <button type="button" disabled={!primary} onClick={() => primary && universeRepository.stabilizePlanetResonance(primary.id)}>Stabilize</button>
        <button type="button" onClick={() => universeRepository.resetPlanetResonanceForDevelopment()}>Reset Resonance</button>
      </div>
      <details><summary>Show Trace Coordinate</summary><pre>{JSON.stringify(snapshot.resonanceTraces.map((trace) => ({ id: trace.id, eventId: trace.resonanceEventId, coordinate: trace.coordinate, strength: trace.visualStrength })), null, 2)}</pre></details>
    </section>
    <section>
      <label>FUTURE BEACON <output>{beacon?.state ?? 'NOT INITIALIZED'}</output></label>
      <details><summary>Inspect Future Layer</summary><pre>{JSON.stringify({ state: snapshot.futureLayer, beacons: snapshot.futureBeacons }, null, 2)}</pre></details>
      <div className="developer-actions developer-actions--stacked">
        <button type="button" disabled={!snapshot.resonanceEvents.some((event) => event.state === 'stabilized')} onClick={() => universeRepository.createMockFutureBeaconForDevelopment()}>Create Mock Beacon</button>
        <button type="button" disabled={!beacon} onClick={() => beacon && universeRepository.setFutureBeaconTomorrowForDevelopment(beacon.id)}>Set Tomorrow</button>
        <button type="button" disabled={!beacon} onClick={() => beacon && universeRepository.setFutureBeaconNextBirthdayForDevelopment(beacon.id)}>Set Next Birthday</button>
        <button type="button" disabled={!beacon} onClick={() => beacon && universeRepository.forceFutureBeaconArrivedForDevelopment(beacon.id)}>Force Arrived</button>
        <button type="button" disabled={!beacon || beacon.state !== 'arrived'} onClick={() => beacon && universeRepository.openFutureBeacon(beacon.id)}>Open</button>
        <button type="button" onClick={() => universeRepository.resetFutureBeaconForDevelopment()}>Reset Future Beacon</button>
      </div>
    </section>
    <section>
      <label>RESONANCE / FUTURE LAYERS</label>
      <div className="developer-actions developer-actions--stacked">
        <button type="button" onClick={() => universeRepository.setPlanetLayerDebug('disableResonance', !snapshot.app.planetLayerDebug.disableResonance)}>Toggle Resonance Layer · {snapshot.app.planetLayerDebug.disableResonance ? 'OFF' : 'ON'}</button>
        <button type="button" onClick={() => universeRepository.setPlanetLayerDebug('showFutureLayer', !snapshot.app.planetLayerDebug.showFutureLayer)}>Show Future Layer · {snapshot.app.planetLayerDebug.showFutureLayer ? 'ON' : 'OFF'}</button>
      </div>
    </section>
    <section>
      <label>RESONANCE STRUCTURE <output>{snapshot.resonanceEngine.status.toUpperCase()}</output></label>
      <div className="developer-actions developer-actions--stacked">
        <button type="button" onClick={() => universeRepository.resetResonanceMilestoneForDevelopment('RESONANCE_LAYER_ESTABLISHED')}>Reset Resonance Transition</button>
        <button type="button" onClick={() => universeRepository.resetResonanceMilestoneForDevelopment('FUTURE_LAYER_ESTABLISHED')}>Reset Future Transition</button>
      </div>
    </section>
  </>
}
