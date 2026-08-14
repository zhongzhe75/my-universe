import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { OrbitNavigation, type UniverseView } from '../components/navigation/OrbitNavigation'
import { useUniverse } from '../core/state/useUniverse'
import { universeRepository } from '../core/repository'
import { CalibrationView } from '../features/calibration/CalibrationView'
import { PlanetView } from '../features/planet/PlanetView'
import { platformService } from '../services/platform/PlatformService'
import { dateService } from '../services/date/DateService'
import { composePlanetVisualState } from '../core/daily/planetVisualComposition'
import { RestoreConnection } from '../features/backup/RestoreConnection'
import { zodiacService } from '../core/zodiac/ZodiacService'
import { identityService } from '../core/identity/IdentityService'
import type { PlanetShapingScreen } from '../features/planet/PlanetShapingPanel'
import { worldCapabilityResolver } from '../core/capabilities/WorldCapabilityResolver'
import { worldSceneOrchestrator, type WorldSceneElement } from '../core/world/WorldSceneOrchestrator'
import { WorldSceneLayer } from '../features/planet/WorldSceneLayer'
import { resolveWorldSceneFocusMode } from './WorldSceneFocusMode'

const AboutPanel = lazy(() => import('../features/developer/AboutPanel').then((module) => ({ default: module.AboutPanel })))
const ObserverProfileView = lazy(() => import('../features/identity/ObserverProfileView').then((module) => ({ default: module.ObserverProfileView })))
const DeveloperPanel = lazy(() => import('../features/developer/DeveloperPanel').then((module) => ({ default: module.DeveloperPanel })))
const DailyPhenomenaView = lazy(() => import('../features/phenomena/DailyPhenomenaView').then((module) => ({ default: module.DailyPhenomenaView })))
const ObservationRecordsView = lazy(() => import('../features/records/ObservationRecordsView').then((module) => ({ default: module.ObservationRecordsView })))
const GalaxyView = lazy(() => import('../features/galaxy/GalaxyView').then((module) => ({ default: module.GalaxyView })))
const PlanetShapingPanel = lazy(() => import('../features/planet/PlanetShapingPanel').then((module) => ({ default: module.PlanetShapingPanel })))
const EchoArchive = lazy(() => import('../features/planet/TemporalExperience').then((module) => ({ default: module.EchoArchive })))
const EchoExperience = lazy(() => import('../features/planet/TemporalExperience').then((module) => ({ default: module.EchoExperience })))
const HiddenSignalExperience = lazy(() => import('../features/planet/TemporalExperience').then((module) => ({ default: module.HiddenSignalExperience })))
const ResonanceExperience = lazy(() => import('../features/planet/ResonanceExperience').then((module) => ({ default: module.ResonanceExperience })))
const FutureBeaconCreator = lazy(() => import('../features/planet/FutureBeaconExperience').then((module) => ({ default: module.FutureBeaconCreator })))
const FutureBeaconViewer = lazy(() => import('../features/planet/FutureBeaconExperience').then((module) => ({ default: module.FutureBeaconViewer })))
const UniverseCoreExperience = lazy(() => import('../features/core/UniverseCoreExperience').then((module) => ({ default: module.UniverseCoreExperience })))
const UnknownCoordinateExperience = lazy(() => import('../features/core/UnknownCoordinateExperience').then((module) => ({ default: module.UnknownCoordinateExperience })))
const StardustShapingExperience = lazy(() => import('../features/planet/StardustShapingExperience').then((module) => ({ default: module.StardustShapingExperience })))

export function UniverseShell({ onReplayIntro, onClear }: { onReplayIntro: () => void; onClear: () => void }) {
  const snapshot = useUniverse()
  const owner = snapshot.owner!
  const zodiac = zodiacService.get(owner.zodiacId!)
  const [activeView, setActiveView] = useState<UniverseView>(() =>
    snapshot.calibration.status === 'completed' && snapshot.milestones.pending.includes('CALIBRATION_ESTABLISHED')
      ? 'map'
      : 'planet',
  )
  const [aboutVisible, setAboutVisible] = useState(false)
  const [profileVisible, setProfileVisible] = useState(false)
  const [profileScreen, setProfileScreen] = useState<'profile' | 'edit' | 'sharing'>('profile')
  const [calibrationReturnView, setCalibrationReturnView] = useState<UniverseView>('planet')
  const [developerVisible, setDeveloperVisible] = useState(false)
  const publicPreviewScene = import.meta.env.MODE === 'public-preview'
    ? new URLSearchParams(window.location.search).get('scene')
    : null
  const [galaxyVisible, setGalaxyVisible] = useState(publicPreviewScene === 'galaxy')
  const [planetShaping, setPlanetShaping] = useState<{ screen: PlanetShapingScreen; anchorId?: string } | null>(null)
  const [activeEchoId, setActiveEchoId] = useState<string | null>(null)
  const [activeSignalId, setActiveSignalId] = useState<string | null>(null)
  const [echoArchiveVisible, setEchoArchiveVisible] = useState(publicPreviewScene === 'echo')
  const [activeResonanceId, setActiveResonanceId] = useState<string | null>(null)
  const [beaconCreatorVisible, setBeaconCreatorVisible] = useState(false)
  const [activeBeaconId, setActiveBeaconId] = useState<string | null>(null)
  const [coreExperience, setCoreExperience] = useState<'observe' | 'replay' | null>(null)
  const [unknownCoordinateVisible, setUnknownCoordinateVisible] = useState(false)
  const [stardustShapingVisible, setStardustShapingVisible] = useState(publicPreviewScene === 'stardust')
  const tapsRef = useRef({ count: 0, lastAt: 0 })
  const localDate = dateService.toLocalDateString()
  const todayObservation = snapshot.dailyObservations.find((item) => item.localDate === localDate)
  const todayEvent = snapshot.celestialEvents.find((item) => item.localDate === localDate)
  const planetVisualState = useMemo(() => composePlanetVisualState(
    snapshot.universe.planetState.appearance,
    todayObservation,
    todayEvent,
    { signatureEstablished: snapshot.signatures.length > 0, starWishInitialized: Boolean(snapshot.starWishState.initializedAt) },
    { state: snapshot.planetPersonalization, locations: snapshot.planetLocations },
    snapshot.app.planetLayerDebug,
    { state: snapshot.temporalLayer, echoes: snapshot.universeEchoes, activeEchoIds: snapshot.echoScheduler.activeEchoIds, signals: snapshot.hiddenSignals },
    { state: snapshot.resonanceEngine, events: snapshot.resonanceEvents, traces: snapshot.resonanceTraces, locations: snapshot.planetLocations },
  ), [snapshot.universe.planetState.appearance, todayObservation, todayEvent, snapshot.signatures.length, snapshot.starWishState.initializedAt, snapshot.planetPersonalization, snapshot.planetLocations, snapshot.app.planetLayerDebug, snapshot.temporalLayer, snapshot.universeEchoes, snapshot.echoScheduler.activeEchoIds, snapshot.hiddenSignals, snapshot.resonanceEngine, snapshot.resonanceEvents, snapshot.resonanceTraces])
  const capabilities = useMemo(() => worldCapabilityResolver.resolve(snapshot), [snapshot])
  const worldScene = useMemo(() => snapshot.app.planetLayerDebug.worldSceneShowCandidates
    ? worldSceneOrchestrator.candidates(snapshot, localDate)
    : worldSceneOrchestrator.resolve(snapshot, localDate, snapshot.app.planetLayerDebug.worldSceneDensity), [snapshot, localDate])
  const worldSceneForDisplay = worldScene
  const focusMode = resolveWorldSceneFocusMode({
    stardust: stardustShapingVisible,
    planetShaping: Boolean(planetShaping),
    observerProfile: profileVisible,
    archive: aboutVisible || developerVisible,
    restore: Boolean(snapshot.app.pendingRestoreConnection),
  })
  const worldModeActive = focusMode.kind === 'world'

  useEffect(() => {
    if (snapshot.calibration.status === 'completed') universeRepository.ensureTodayCycle()
  }, [localDate, snapshot.app.debugDateOverride, snapshot.calibration.status])

  useEffect(() => {
    if (publicPreviewScene === 'map') setActiveView('map')
    else if (publicPreviewScene === 'celestial') setActiveView('phenomena')
    else if (publicPreviewScene === 'stardust') setStardustShapingVisible(true)
    else if (publicPreviewScene === 'echo') setEchoArchiveVisible(true)
    else if (publicPreviewScene === 'galaxy') setGalaxyVisible(true)
  }, [publicPreviewScene])

  useEffect(() => {
    if (activeView !== 'planet' || !capabilities.planetSurfaceEstablished || !capabilities.temporalLayerEstablished) return
    if (!snapshot.resonanceEvents.length) universeRepository.ensurePrimaryPlanetResonance()
    else if (capabilities.resonanceLayerEstablished) universeRepository.ensureOccasionalPlanetResonance()
  }, [activeView, localDate, snapshot.resonanceEvents.length, capabilities.planetSurfaceEstablished, capabilities.temporalLayerEstablished, capabilities.resonanceLayerEstablished])

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && universeRepository.getSnapshot().calibration.status === 'completed') {
        universeRepository.ensureTodayCycle()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [])

  useEffect(() => {
    const openMap = () => setActiveView('map')
    window.addEventListener('my-universe:open-map', openMap)
    return () => window.removeEventListener('my-universe:open-map', openMap)
  }, [])

  useEffect(() => {
    let dispose: () => void = () => undefined
    void platformService.initialize(() => {
      if (unknownCoordinateVisible) { setUnknownCoordinateVisible(false); return true }
      if (profileVisible) {
        if (profileScreen !== 'profile') setProfileScreen('profile')
        else setProfileVisible(false)
        return true
      }
      if (coreExperience) { setCoreExperience(null); return true }
      if (activeSignalId) { setActiveSignalId(null); return true }
      if (activeEchoId) { setActiveEchoId(null); return true }
      if (activeResonanceId) { setActiveResonanceId(null); return true }
      if (activeBeaconId) { setActiveBeaconId(null); return true }
      if (beaconCreatorVisible) { setBeaconCreatorVisible(false); return true }
      if (echoArchiveVisible) { setEchoArchiveVisible(false); return true }
      if (developerVisible) { setDeveloperVisible(false); return true }
      if (aboutVisible) { setAboutVisible(false); return true }
      if (planetShaping) { setPlanetShaping(null); return true }
      if (stardustShapingVisible) { setStardustShapingVisible(false); return true }
      if (galaxyVisible) { setGalaxyVisible(false); return true }
      if (activeView !== 'planet') { setActiveView('planet'); return true }
      return false
    }, () => {
      if (universeRepository.getSnapshot().calibration.status === 'completed') universeRepository.ensureTodayCycle()
    }).then((cleanup) => { dispose = cleanup })
    return () => dispose()
  }, [aboutVisible, profileVisible, profileScreen, developerVisible, galaxyVisible, planetShaping, stardustShapingVisible, activeView, activeEchoId, activeSignalId, activeResonanceId, activeBeaconId, beaconCreatorVisible, echoArchiveVisible, coreExperience, unknownCoordinateVisible])

  const activeEcho = activeEchoId ? snapshot.universeEchoes.find((item) => item.id === activeEchoId) : undefined
  const activeMoment = activeEcho ? snapshot.universeMoments.find((item) => item.id === activeEcho.momentId) : undefined
  const activeSignal = activeSignalId ? snapshot.hiddenSignals.find((item) => item.id === activeSignalId) : undefined
  const activeResonance = activeResonanceId ? snapshot.resonanceEvents.find((item) => item.id === activeResonanceId) : undefined
  const activeBeacon = activeBeaconId ? snapshot.futureBeacons.find((item) => item.id === activeBeaconId) : undefined
  const primaryResonance = snapshot.resonanceEvents.find((item) => item.id === snapshot.resonanceEngine.primaryEventId)
    ?? snapshot.resonanceEvents[0]
  const currentResonance = [...snapshot.resonanceEvents].reverse()
    .find((item) => item.localDate === localDate && item.state !== 'stabilized')
    ?? primaryResonance
  const immersiveExperienceOpen = Boolean(activeEcho || activeSignal || activeResonance || activeBeacon || beaconCreatorVisible || coreExperience || unknownCoordinateVisible)

  const openUnknownCoordinate = () => {
    universeRepository.ensureUnknownCoordinate()
    setUnknownCoordinateVisible(true)
  }

  const activateWorldElement = (element: WorldSceneElement) => {
    if (element.type === 'daily_celestial') setActiveView('phenomena')
    else if (element.type === 'hidden_signal') { universeRepository.detectHiddenSignal(element.targetId); setActiveSignalId(element.targetId) }
    else if (element.type === 'echo') { universeRepository.detectEcho(element.targetId); setActiveEchoId(element.targetId) }
    else if (element.type === 'future_beacon') setActiveBeaconId(element.targetId)
    else if (element.type === 'unknown_coordinate') openUnknownCoordinate()
    else if (element.type === 'peer_planet') setGalaxyVisible(true)
    else if (element.type === 'star_wish') setActiveView('map')
    else if (element.type === 'micro_satellite' || element.type === 'surface_signal') setStardustShapingVisible(true)
    else if (element.type === 'resonance_trace') {
      const trace = snapshot.resonanceTraces.find((item) => item.id === element.targetId)
      if (trace) setActiveResonanceId(trace.resonanceEventId)
    }
  }

  const finishTemporalExperience = (milestone: 'TEMPORAL_LAYER_ESTABLISHED' | 'HIDDEN_SIGNAL_DECODED') => {
    if (snapshot.milestones.pending.includes(milestone)) universeRepository.acknowledgeMilestone(milestone)
    setActiveEchoId(null)
    setActiveSignalId(null)
  }

  const handleVersionTap = () => {
    if (snapshot.app.developerMode) {
      setAboutVisible(false)
      setDeveloperVisible(true)
      return
    }
    const now = performance.now()
    tapsRef.current.count = now - tapsRef.current.lastAt > 1500 ? 1 : tapsRef.current.count + 1
    tapsRef.current.lastAt = now
    if (tapsRef.current.count >= 7) {
      universeRepository.setDeveloperMode(true)
      setAboutVisible(false)
      setDeveloperVisible(true)
      tapsRef.current.count = 0
    }
  }

  return (
    <div className="universe-shell" data-world-scene-mode={focusMode.kind} data-focus-context={focusMode.kind === 'focus' ? focusMode.context : undefined}>
      {worldModeActive && <button className="universe-id-trigger" type="button" onClick={() => setAboutVisible(true)} aria-label="打开宇宙档案">
        <span>U</span><i />{identityService.fingerprintFor(owner.universeId).slice(0, 4)}
      </button>}
      {activeView === 'planet' && (
        <div className="world-mode-scene" hidden={!worldModeActive} aria-hidden={!worldModeActive}>
        <WorldSceneLayer elements={worldSceneForDisplay} onActivate={activateWorldElement} showScores={snapshot.app.planetLayerDebug.worldSceneShowScores} />
        <PlanetView
          snapshot={snapshot}
          capabilities={capabilities}
          visualState={planetVisualState}
          todayEvent={todayEvent}
          hapticsEnabled={snapshot.preferences.hapticsEnabled}
          pendingMilestone={immersiveExperienceOpen ? undefined : snapshot.milestones.pending[0]}
          onAcknowledgeMilestone={(id) => universeRepository.acknowledgeMilestone(id)}
          onOpenPhenomena={() => setActiveView('phenomena')}
          onOpenProfile={() => { setProfileScreen('profile'); setProfileVisible(true) }}
          onOpenGalaxy={() => setGalaxyVisible(true)}
          onOpenSpectrum={() => setPlanetShaping({ screen: 'spectrum' })}
          onOpenSurface={() => setPlanetShaping({ screen: 'surface' })}
          onOpenAnchors={() => setPlanetShaping({ screen: 'anchors' })}
          onOpenAnchor={(anchorId) => setPlanetShaping({ screen: 'anchor', anchorId })}
          onOpenEcho={(echoId) => { universeRepository.detectEcho(echoId); setActiveEchoId(echoId) }}
          onOpenHiddenSignal={(signalId) => { universeRepository.detectHiddenSignal(signalId); setActiveSignalId(signalId) }}
          onOpenResonance={(eventId) => { universeRepository.detectPlanetResonance(eventId); setActiveResonanceId(eventId) }}
          onCreateFutureBeacon={() => setBeaconCreatorVisible(true)}
          onOpenFutureBeacon={(beaconId) => setActiveBeaconId(beaconId)}
          onOpenEchoArchive={() => setEchoArchiveVisible(true)}
          onOpenUniverseCore={() => setCoreExperience('observe')}
          onOpenUnknownCoordinate={openUnknownCoordinate}
          onAllocateSurfaceGlow={(coordinate, amount) => universeRepository.allocateStardust({ targetType: 'surface_glow', coordinate, amount, isPublic: true })}
          onReleaseAllocation={(allocationId) => universeRepository.releaseStardustAllocation(allocationId)}
          onOpenStardustShaping={() => setStardustShapingVisible(true)}
          spectrumStabilized={Boolean(snapshot.planetPersonalization.spectrumStabilizedAt)}
          surfaceAnchored={Boolean(snapshot.planetPersonalization.surfaceAnchoredAt)}
          surfaceMotifCount={snapshot.planetPersonalization.surfaceMotifs.length}
          showAnchorCoordinates={snapshot.app.planetLayerDebug.showAnchorCoordinates}
          showEchoCoordinates={snapshot.app.planetLayerDebug.showAllEchoCoordinates}
          revealedEchoCount={snapshot.universeEchoes.filter((item) => item.state === 'revealed').length}
          resonanceEvent={currentResonance}
          futureBeacons={snapshot.futureBeacons}
          futureLayerVisible={snapshot.app.planetLayerDebug.showFutureLayer}
          universeCoreStatus={snapshot.universeCore.status}
          unknownCoordinate={snapshot.unknownCoordinates[0]}
          designation={snapshot.universe.planetState.designation}
          surfaceSeed={owner.universeId}
          zodiacSymbol={zodiac.symbol}
        />
        </div>
      )}
      {activeView === 'map' && (
        <CalibrationView
          onReturnPlanet={() => setActiveView(calibrationReturnView)}
          returnLabel={calibrationReturnView === 'phenomena' ? '今日天象' : snapshot.universe.planetState.designation}
          resumePendingProfile={snapshot.calibration.status === 'completed' && snapshot.milestones.pending.includes('CALIBRATION_ESTABLISHED')}
        />
      )}
      {worldModeActive && <OrbitNavigation
        active={activeView}
        onChange={(view) => { if (view === 'map') setCalibrationReturnView('planet'); setActiveView(view) }}
        phenomenaSignal={Boolean(todayObservation && !todayObservation.firstViewedAt)}
      />}
      <Suspense fallback={<div className="lazy-observation-fallback">正在连接观测层…</div>}>
      {activeView === 'phenomena' && <DailyPhenomenaView onReturnPlanet={() => setActiveView('planet')} onOpenCalibration={() => { setCalibrationReturnView('phenomena'); setActiveView('map') }} />}
      {activeView === 'records' && <ObservationRecordsView onOpenEcho={(echoId) => { universeRepository.detectEcho(echoId); setActiveEchoId(echoId) }} />}
      {profileVisible && <ObserverProfileView
        snapshot={snapshot}
        visualState={planetVisualState}
        screen={profileScreen}
        onClose={() => { if (profileScreen === 'profile') setProfileVisible(false); else setProfileScreen('profile') }}
        onEdit={() => setProfileScreen('edit')}
        onOpenSharing={() => setProfileScreen('sharing')}
        onOpenMap={() => { setProfileVisible(false); setCalibrationReturnView('planet'); setActiveView('map') }}
        onOpenPlanet={() => { setProfileVisible(false); setActiveView('planet') }}
      />}
      {galaxyVisible && <GalaxyView snapshot={snapshot} onClose={() => setGalaxyVisible(false)} />}
      {planetShaping && (
        <PlanetShapingPanel
          snapshot={snapshot}
          visualState={planetVisualState}
          initialScreen={planetShaping.screen}
          initialAnchorId={planetShaping.anchorId}
          designation={snapshot.universe.planetState.designation}
          zodiacSymbol={zodiac.symbol}
          onClose={() => setPlanetShaping(null)}
        />
      )}
      {echoArchiveVisible && !activeEcho && <EchoArchive
        echoes={snapshot.universeEchoes}
        moments={snapshot.universeMoments}
        onSelect={(echoId) => { setEchoArchiveVisible(false); setActiveEchoId(echoId) }}
        onClose={() => setEchoArchiveVisible(false)}
      />}
      {activeEcho && activeMoment && <EchoExperience
        echo={activeEcho}
        moment={activeMoment}
        currentVisual={planetVisualState}
        designation={snapshot.universe.planetState.designation}
        zodiacSymbol={zodiac.symbol}
        onDetect={() => universeRepository.detectEcho(activeEcho.id)}
        onReveal={() => universeRepository.revealEcho(activeEcho.id)}
        onFinish={() => finishTemporalExperience('TEMPORAL_LAYER_ESTABLISHED')}
      />}
      {activeSignal && <HiddenSignalExperience
        signal={activeSignal}
        currentVisual={planetVisualState}
        designation={snapshot.universe.planetState.designation}
        zodiacSymbol={zodiac.symbol}
        artifactTitle={snapshot.collections.artifacts.find((item) => item.id === activeSignal.responsiveArtifactId)?.title}
        onDetect={() => universeRepository.detectHiddenSignal(activeSignal.id)}
        onAdvance={() => universeRepository.advanceHiddenSignal(activeSignal.id)}
        onDecode={() => universeRepository.decodeHiddenSignal(activeSignal.id)}
        onFinish={() => finishTemporalExperience('HIDDEN_SIGNAL_DECODED')}
      />}
      {activeResonance && <ResonanceExperience
        event={activeResonance}
        currentVisual={planetVisualState}
        designation={snapshot.universe.planetState.designation}
        zodiacSymbol={zodiac.symbol}
        anchorLabel={snapshot.planetLocations.find((item) => item.id === activeResonance.anchorId)?.label}
        artifactTitle={snapshot.collections.artifacts.find((item) => item.id === activeResonance.artifactId)?.title}
        hasTemporalSource={Boolean(activeResonance.echoId)}
        onBegin={() => universeRepository.beginPlanetResonance(activeResonance.id)}
        onStabilize={() => { universeRepository.stabilizePlanetResonance(activeResonance.id) }}
        onFinish={() => setActiveResonanceId(null)}
      />}
      {beaconCreatorVisible && <FutureBeaconCreator
        now={dateService.now()}
        birthDate={owner.birthDate}
        wishes={snapshot.starWishState.wishes}
        currentVisual={planetVisualState}
        designation={snapshot.universe.planetState.designation}
        zodiacSymbol={zodiac.symbol}
        onCreate={(draft) => { universeRepository.createFutureBeacon(draft) }}
        onFinish={() => setBeaconCreatorVisible(false)}
      />}
      {activeBeacon && <FutureBeaconViewer
        beacon={activeBeacon}
        wish={snapshot.starWishState.wishes.find((wish) => wish.id === activeBeacon.linkedStarWishId)}
        now={dateService.now()}
        currentLocalDate={localDate}
        designation={snapshot.universe.planetState.designation}
        zodiacSymbol={zodiac.symbol}
        onOpen={() => universeRepository.openFutureBeacon(activeBeacon.id)}
        onClose={() => setActiveBeaconId(null)}
      />}
      {coreExperience && <UniverseCoreExperience
        snapshot={snapshot}
        replay={coreExperience === 'replay'}
        onBegin={() => universeRepository.beginUniverseCoreFormation()}
        onStabilize={() => universeRepository.stabilizeUniverseCore()}
        onClose={() => setCoreExperience(null)}
      />}
      {unknownCoordinateVisible && <UnknownCoordinateExperience
        coordinate={snapshot.unknownCoordinates[0]}
        onEnsure={() => { universeRepository.ensureUnknownCoordinate() }}
        onDetect={() => { universeRepository.detectUnknownCoordinate() }}
        onAdvance={() => universeRepository.advanceUnknownCoordinateTracking()}
        onStabilize={() => { universeRepository.stabilizeUnknownCoordinate() }}
        onClose={() => setUnknownCoordinateVisible(false)}
      />}
      {stardustShapingVisible && <StardustShapingExperience snapshot={snapshot} visualState={planetVisualState} designation={snapshot.universe.planetState.designation} zodiacSymbol={zodiac.symbol} onClose={() => setStardustShapingVisible(false)} />}
      {aboutVisible && (
        <AboutPanel
          snapshot={snapshot}
          developerMode={snapshot.app.developerMode}
          onClose={() => setAboutVisible(false)}
          onVersionTap={handleVersionTap}
          onRestored={() => { setAboutVisible(false); setActiveView('planet') }}
          onOpenProfile={() => { setAboutVisible(false); setProfileScreen('profile'); setProfileVisible(true) }}
        />
      )}
      {developerVisible && (
        <DeveloperPanel
          snapshot={snapshot}
          onClose={() => setDeveloperVisible(false)}
          onReplayIntro={onReplayIntro}
          onClear={onClear}
          onReplayEcho={(echoId) => { setDeveloperVisible(false); setActiveEchoId(echoId) }}
          onReplayCore={() => { setDeveloperVisible(false); setCoreExperience('replay') }}
          onOpenUnknownCoordinate={() => { setDeveloperVisible(false); openUnknownCoordinate() }}
        />
      )}
      </Suspense>
      {snapshot.app.pendingRestoreConnection && <RestoreConnection />}
    </div>
  )
}
