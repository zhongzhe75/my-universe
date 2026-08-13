import type { UniverseSnapshot } from '../../core/models/universe'
import { universeRepository } from '../../core/repository'

export function DeveloperTemporalTools({ snapshot, onReplayEcho }: { snapshot: UniverseSnapshot; onReplayEcho: (echoId: string) => void }) {
  const primary = snapshot.universeEchoes.find((item) => item.id === snapshot.echoScheduler.primaryEchoId)
  const signal = snapshot.hiddenSignals[0]
  return <>
    <section>
      <label>MOMENTS <output>{snapshot.universeMoments.length}</output></label>
      <details><summary>Inspect Moments</summary><pre>{JSON.stringify(snapshot.universeMoments, null, 2)}</pre></details>
      <div className="developer-actions developer-actions--stacked">
        <button type="button" onClick={() => universeRepository.rebuildMomentsFromHistoryForDevelopment()}>Rebuild Moments From History</button>
        <button type="button" onClick={() => universeRepository.createMockMomentForDevelopment()}>Create Mock Moment</button>
        <button type="button" onClick={() => universeRepository.deleteMockMomentsForDevelopment()}>Delete Mock Moment</button>
      </div>
    </section>
    <section>
      <label>ECHO <output>{primary?.state ?? 'NONE'}</output></label>
      <details><summary>Show All Echo Coordinates</summary><pre>{JSON.stringify(snapshot.universeEchoes.map((echo) => ({ id: echo.id, momentId: echo.momentId, anchorId: echo.anchorId, coordinate: echo.coordinate, state: echo.state })), null, 2)}</pre></details>
      <div className="developer-actions developer-actions--stacked">
        <button type="button" onClick={() => universeRepository.revealPrimaryEchoForDevelopment()}>Reveal Primary Echo</button>
        <button type="button" onClick={() => universeRepository.hideEchoForDevelopment()}>Hide Echo</button>
        <button type="button" onClick={() => universeRepository.setPlanetLayerDebug('showAllEchoCoordinates', !snapshot.app.planetLayerDebug.showAllEchoCoordinates)}>Show All Echo Coordinates · {snapshot.app.planetLayerDebug.showAllEchoCoordinates ? 'ON' : 'OFF'}</button>
        <button type="button" disabled={!primary} onClick={() => primary && onReplayEcho(primary.id)}>Replay Historical Planet</button>
        <button type="button" onClick={() => universeRepository.resetFirstEchoForDevelopment()}>Reset First Echo</button>
      </div>
    </section>
    <section>
      <label>HIDDEN SIGNAL <output>{signal?.state ?? 'NONE'}</output></label>
      <details><summary>Inspect Signal</summary><pre>{JSON.stringify(signal ?? null, null, 2)}</pre></details>
      <div className="developer-actions developer-actions--stacked">
        <button type="button" onClick={() => universeRepository.generateHiddenSignalForDevelopment()}>Generate Signal</button>
        <button type="button" disabled={!signal} onClick={() => signal && universeRepository.detectHiddenSignal(signal.id)}>Detect Signal</button>
        <button type="button" disabled={!signal} onClick={() => signal && universeRepository.skipHiddenSignalToTargetForDevelopment(signal.id)}>Skip To Target</button>
        <button type="button" disabled={!signal} onClick={() => { if (signal) { universeRepository.skipHiddenSignalToTargetForDevelopment(signal.id); universeRepository.decodeHiddenSignal(signal.id) } }}>Decode</button>
        <button type="button" onClick={() => universeRepository.resetHiddenSignalForDevelopment()}>Reset Signal</button>
      </div>
    </section>
    <section>
      <label>TEMPORAL LAYER <output>{snapshot.temporalLayer.echoDensityLevel}</output></label>
      <details><summary>Inspect Temporal Layer</summary><pre>{JSON.stringify(snapshot.temporalLayer, null, 2)}</pre></details>
      <div className="developer-actions developer-actions--stacked">
        <button type="button" onClick={() => universeRepository.toggleTemporalLayerForDevelopment()}>Toggle Temporal Layer · {snapshot.app.planetLayerDebug.disableTemporal ? 'OFF' : 'ON'}</button>
        <button type="button" onClick={() => universeRepository.previewEchoDensityForDevelopment(snapshot.app.planetLayerDebug.previewEchoDensity === null ? 3 : null)}>Preview Echo Density · {snapshot.app.planetLayerDebug.previewEchoDensity ?? 'LIVE'}</button>
        <button type="button" onClick={() => universeRepository.previewHistoricalGlowForDevelopment(!snapshot.app.planetLayerDebug.previewHistoricalGlow)}>Preview Historical Glow · {snapshot.app.planetLayerDebug.previewHistoricalGlow ? 'ON' : 'OFF'}</button>
      </div>
    </section>
    <section>
      <label>TEMPORAL LAYER <output>{snapshot.temporalLayer.formedAt ? 'ESTABLISHED' : 'QUIET'}</output></label>
      <div className="developer-actions developer-actions--stacked">
        <button type="button" onClick={() => universeRepository.resetFirstEchoForDevelopment()}>Reset Temporal Layer</button>
        <button type="button" onClick={() => universeRepository.resetHiddenSignalForDevelopment()}>Reset Hidden Signal</button>
      </div>
    </section>
  </>
}
