import type { UniverseSnapshot } from '../../core/models/universe'
import { worldCapabilityResolver } from '../../core/capabilities/WorldCapabilityResolver'
import { universeRepository } from '../../core/repository'

export function DeveloperConvergenceTools({ snapshot, onReplayCore, onOpenUnknownCoordinate }: { snapshot: UniverseSnapshot; onReplayCore: () => void; onOpenUnknownCoordinate: () => void }) {
  const core = snapshot.universeCore.primaryCoreId
    ? snapshot.universeCoreSnapshots.find((item) => item.id === snapshot.universeCore.primaryCoreId)
    : snapshot.universeCoreSnapshots[0]
  const coordinate = snapshot.unknownCoordinates[0]
  const capabilities = worldCapabilityResolver.resolve(snapshot)
  const comparison = core ? universeRepository.compareCurrentToCoreSnapshot() : undefined
  const issues = worldCapabilityResolver.validate(snapshot)
  return <>
    <section>
      <label>WORLD CAPABILITIES <output>{Object.values(capabilities).filter(Boolean).length}</output></label>
      <details><summary>Inspect Capabilities</summary><pre>{JSON.stringify(capabilities, null, 2)}</pre></details>
      <details><summary>Validate Capability Consistency</summary><pre>{JSON.stringify(issues.length ? issues : ['consistent'], null, 2)}</pre></details>
      <div className="developer-actions developer-actions--stacked"><button type="button" onClick={() => universeRepository.clearCapabilityPreviewForDevelopment()}>Reset Capability Preview</button></div>
    </section>
    <section>
      <label>UNIVERSE CORE <output>{snapshot.universeCore.status.toUpperCase()}</output></label>
      <div className="developer-actions developer-actions--stacked">
        <button type="button" disabled={!capabilities.futureLayerEstablished || Boolean(core)} onClick={() => universeRepository.generateUniverseCoreForDevelopment()}>Generate Core</button>
        <button type="button" disabled={!core} onClick={onReplayCore}>Replay Core Formation</button>
        <button type="button" onClick={() => universeRepository.resetUniverseCoreForDevelopment()}>Reset Core</button>
      </div>
      <details><summary>Inspect Core Snapshot</summary><pre>{JSON.stringify(core ?? null, null, 2)}</pre></details>
      <details><summary>Compare Current vs Core Snapshot</summary><pre>{JSON.stringify(comparison ?? null, null, 2)}</pre></details>
    </section>
    <section>
      <label>UNKNOWN COORDINATES <output>{coordinate?.state.toUpperCase() ?? 'NONE'}</output></label>
      <div className="developer-actions developer-actions--stacked">
        <button type="button" disabled={!core} onClick={() => universeRepository.generateUnknownCoordinateForDevelopment()}>Generate</button>
        <button type="button" disabled={!core} onClick={() => universeRepository.detectUnknownCoordinateForDevelopment()}>Detect</button>
        <button type="button" disabled={!core} onClick={() => universeRepository.trackUnknownCoordinateForDevelopment()}>Track</button>
        <button type="button" disabled={!core} onClick={() => universeRepository.stabilizeUnknownCoordinateForDevelopment()}>Stabilize</button>
        <button type="button" disabled={!coordinate || coordinate.state !== 'stabilized'} onClick={() => universeRepository.reactivateUnknownCoordinateForDevelopment()}>Reactivate</button>
        <button type="button" disabled={!coordinate} onClick={onOpenUnknownCoordinate}>Inspect Experience</button>
        <button type="button" onClick={() => universeRepository.resetUnknownCoordinatesForDevelopment()}>Reset</button>
      </div>
      <details><summary>Inspect Unknown Coordinate</summary><pre>{JSON.stringify(coordinate ?? null, null, 2)}</pre></details>
    </section>
    <section>
      <label>LEGACY COMPLETION <output>{snapshot.universe.legacyCompletion?.toFixed(2) ?? 'NONE'}</output></label>
      <p>LEGACY · migration inspection only. WorldCapabilities ignore this value.</p>
    </section>
  </>
}
