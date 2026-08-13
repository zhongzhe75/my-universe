import { useMemo, useState } from 'react'
import { surfaceMotifs } from '../../content/planetPersonalization'
import { composePlanetVisualState } from '../../core/daily/planetVisualComposition'
import type { UniverseSnapshot } from '../../core/models/universe'
import { universeRepository } from '../../core/repository'
import { freeStardust } from '../../core/planet/StardustShapingEngine'

export function DeveloperPlanetTools({ snapshot }: { snapshot: UniverseSnapshot }) {
  const candidates = useMemo(() => {
    try { return universeRepository.getSpectrumCandidates() } catch { return [] }
  }, [snapshot.owner?.universeId, snapshot.owner?.zodiacId, snapshot.signatures])
  const [anchorNames, setAnchorNames] = useState<Record<string, string>>({})
  const free = freeStardust(snapshot.universe.stardust, snapshot.stardustShaping)
  const layers = composePlanetVisualState(
    snapshot.universe.planetState.appearance,
    snapshot.dailyObservations.at(-1),
    snapshot.celestialEvents.at(-1),
    { signatureEstablished: snapshot.signatures.length > 0, starWishInitialized: Boolean(snapshot.starWishState.initializedAt) },
    { state: snapshot.planetPersonalization, locations: snapshot.planetLocations },
    snapshot.app.planetLayerDebug,
    { state: snapshot.temporalLayer, echoes: snapshot.universeEchoes, activeEchoIds: snapshot.echoScheduler.activeEchoIds, signals: snapshot.hiddenSignals },
    { state: snapshot.resonanceEngine, events: snapshot.resonanceEvents, traces: snapshot.resonanceTraces, locations: snapshot.planetLocations },
  ).layers

  return (
    <>
      <section>
        <label>SPECTRUM <output>{snapshot.planetPersonalization.spectrum?.spectrum.label ?? 'NOT STABLE'}</output></label>
        <details><summary>Preview Candidate Spectra</summary><pre>{JSON.stringify(candidates, null, 2)}</pre></details>
        <div className="developer-actions developer-actions--stacked">
          {candidates.map((candidate, index) => <button type="button" key={candidate.id} onClick={() => universeRepository.stabilizeSpectrum(candidate, index)}>Force Candidate {index + 1} · {candidate.label}</button>)}
          <button type="button" onClick={() => universeRepository.resetSpectrumForDevelopment()}>Reset Spectrum</button>
          <button type="button" onClick={() => universeRepository.setPlanetLayerDebug('previewTransitions', !snapshot.app.planetLayerDebug.previewTransitions)}>Preview Transitions · {snapshot.app.planetLayerDebug.previewTransitions ? 'ON' : 'OFF'}</button>
        </div>
      </section>
      <section>
        <label>PLANET OBSERVATION <output>{snapshot.app.planetLayerDebug.previewObservationType?.toUpperCase() ?? 'AUTO'}</output></label>
        <div className="developer-actions developer-actions--stacked">
          <button type="button" onClick={() => universeRepository.setPlanetLayerDebug('showObservationGrid', !snapshot.app.planetLayerDebug.showObservationGrid)}>Show Coordinate Grid · {snapshot.app.planetLayerDebug.showObservationGrid ? 'ON' : 'OFF'}</button>
          <button type="button" onClick={() => universeRepository.setPlanetLayerDebug('showCurrentObservationCell', !snapshot.app.planetLayerDebug.showCurrentObservationCell)}>Show Current Cell · {snapshot.app.planetLayerDebug.showCurrentObservationCell ? 'ON' : 'OFF'}</button>
          <button type="button" onClick={() => universeRepository.setPlanetLayerDebug('hitTestOverlay', !snapshot.app.planetLayerDebug.hitTestOverlay)}>Hit Test Overlay · {snapshot.app.planetLayerDebug.hitTestOverlay ? 'ON' : 'OFF'}</button>
        </div>
        <select value={snapshot.app.planetLayerDebug.previewObservationType ?? ''} onChange={(event) => universeRepository.setPlanetLayerDebug('previewObservationType', (event.target.value || null) as UniverseSnapshot['app']['planetLayerDebug']['previewObservationType'])}><option value="">Auto Observation</option>{['surface', 'light', 'atmosphere', 'dust', 'quiet', 'unknown'].map((type) => <option key={type} value={type}>{type}</option>)}</select>
      </section>
      <section>
        <label>STARDUST <output>{free} FREE / {snapshot.universe.stardust} TOTAL</output></label>
        <div className="developer-actions developer-actions--stacked">
          <button type="button" onClick={() => universeRepository.addStardustForDevelopment(100)}>Add Stardust +100</button>
          <button type="button" onClick={() => universeRepository.addStardustForDevelopment(-25)}>Remove Stardust -25</button>
          <button type="button" disabled={free < 24} onClick={() => universeRepository.allocateStardust({ targetType: 'dust_ring', amount: 24 })}>Preview Dust Ring</button>
          <button type="button" disabled={free < 60} onClick={() => universeRepository.allocateStardust({ targetType: 'micro_satellite', amount: 60 })}>Preview Micro Satellite</button>
          <button type="button" onClick={() => universeRepository.resetStardustShapingForDevelopment()}>Reset Shaping</button>
        </div>
        <details><summary>Allocations</summary><pre>{JSON.stringify(snapshot.stardustShaping, null, 2)}</pre></details>
      </section>
      <section>
        <label>WORLD SCENE <output>DENSITY {snapshot.app.planetLayerDebug.worldSceneDensity}</output></label>
        <div className="developer-actions developer-actions--stacked">
          <button type="button" onClick={() => universeRepository.setPlanetLayerDebug('worldSceneShowCandidates', !snapshot.app.planetLayerDebug.worldSceneShowCandidates)}>Show All Candidates · {snapshot.app.planetLayerDebug.worldSceneShowCandidates ? 'ON' : 'OFF'}</button>
          <button type="button" onClick={() => universeRepository.setPlanetLayerDebug('worldSceneShowScores', !snapshot.app.planetLayerDebug.worldSceneShowScores)}>Show Priority Scores · {snapshot.app.planetLayerDebug.worldSceneShowScores ? 'ON' : 'OFF'}</button>
          {([1, 2, 3, 4] as const).map((density) => <button type="button" key={density} onClick={() => universeRepository.setPlanetLayerDebug('worldSceneDensity', density)}>Force Density {density}</button>)}
        </div>
      </section>
      <section>
        <label>SURFACE <output>{snapshot.planetPersonalization.surfaceMotifs.length}</output></label>
        <div className="developer-motif-actions">
          {surfaceMotifs.map((motif) => {
            const active = snapshot.planetPersonalization.surfaceMotifs.some((item) => item.motifId === motif.id)
            return <button type="button" className={active ? 'is-active' : ''} key={motif.id} onClick={() => active ? universeRepository.removeSurfaceMotifForDevelopment(motif.id) : universeRepository.addSurfaceMotifForDevelopment(motif.id)}>{active ? 'Remove' : 'Add'} {motif.label}</button>
          })}
        </div>
        <div className="developer-actions developer-actions--stacked">
          <button type="button" onClick={() => universeRepository.generateAllSurfaceMotifsForDevelopment()}>Generate All Motifs</button>
          <button type="button" onClick={() => universeRepository.setPlanetLayerDebug('showAnchorCoordinates', !snapshot.app.planetLayerDebug.showAnchorCoordinates)}>Show Anchor Coordinates · {snapshot.app.planetLayerDebug.showAnchorCoordinates ? 'ON' : 'OFF'}</button>
          <button type="button" onClick={() => universeRepository.resetSurfaceForDevelopment()}>Reset Surface</button>
        </div>
        {snapshot.planetLocations.filter((item) => item.kind === 'surface_anchor').map((anchor) => <div className="developer-anchor-rename" key={anchor.id}><input value={anchorNames[anchor.id] ?? anchor.localName ?? ''} onChange={(event) => setAnchorNames((state) => ({ ...state, [anchor.id]: event.target.value }))} placeholder={anchor.label} maxLength={30} /><button type="button" onClick={() => universeRepository.renameSurfaceAnchor(anchor.id, anchorNames[anchor.id] ?? anchor.localName ?? '')}>Rename Anchor</button></div>)}
      </section>
      <section>
        <label>PLANET COMPOSITION <output>7 LAYERS</output></label>
        <details><summary>Inspect Every Layer</summary><pre>{JSON.stringify(layers, null, 2)}</pre></details>
        <div className="developer-layer-toggles">
          {([
            ['disableTraitLayer', 'Disable Trait Layer'],
            ['disablePersonalization', 'Disable Personalization'],
            ['disableDaily', 'Disable Daily'],
            ['disableEvent', 'Disable Event'],
          ] as const).map(([field, label]) => <label key={field}><span>{label}</span><input type="checkbox" checked={snapshot.app.planetLayerDebug[field]} onChange={(event) => universeRepository.setPlanetLayerDebug(field, event.target.checked)} /></label>)}
        </div>
      </section>
      <section>
        <label>PLANET STRUCTURE <output>{snapshot.planetPersonalization.status.toUpperCase()}</output></label>
        <div className="developer-actions developer-actions--stacked"><button type="button" onClick={() => universeRepository.resetPlanetMilestoneForDevelopment('PLANET_SPECTRUM_ESTABLISHED')}>Reset Spectrum Transition</button><button type="button" onClick={() => universeRepository.resetPlanetMilestoneForDevelopment('PLANET_SURFACE_ESTABLISHED')}>Reset Surface Transition</button></div>
      </section>
    </>
  )
}
