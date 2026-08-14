import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { audioService } from '../../services/audio/AudioService'
import { platformService } from '../../services/platform/PlatformService'
import type { CelestialEvent, FutureBeacon, PlanetCoordinate, PlanetResonanceEvent, UnknownCoordinate, UniverseCoreState, UniverseMilestoneId, UniverseSnapshot, WorldCapabilities } from '../../core/models/universe'
import { WORLD_STATE_TRANSITIONS } from '../../core/milestones/worldStateTransitions'
import type { ComposedPlanetVisualState } from '../../core/daily/planetVisualComposition'
import { Planet } from './Planet'
import { planetObservationEngine, type PlanetObservationResult } from '../../core/planet/PlanetObservationEngine'
import { freeStardust } from '../../core/planet/StardustShapingEngine'
import { dateService } from '../../services/date/DateService'

function syncDuration(milliseconds: number): number {
  const scale = Math.max(0.02, Number(import.meta.env.VITE_MOTION_SCALE ?? '1'))
  return Math.max(48, milliseconds * scale)
}

export function PlanetView({
  capabilities,
  snapshot,
  visualState,
  todayEvent,
  hapticsEnabled,
  pendingMilestone,
  onAcknowledgeMilestone,
  onOpenPhenomena,
  onOpenProfile,
  onOpenGalaxy,
  onOpenSpectrum,
  onOpenSurface,
  onOpenAnchors,
  onOpenAnchor,
  onOpenEcho,
  onOpenHiddenSignal,
  onOpenResonance,
  onCreateFutureBeacon,
  onOpenFutureBeacon,
  onOpenEchoArchive,
  onOpenUniverseCore,
  onOpenUnknownCoordinate,
  onOpenStardustShaping,
  onAllocateSurfaceGlow,
  onReleaseAllocation,
  spectrumStabilized,
  surfaceAnchored,
  surfaceMotifCount,
  showAnchorCoordinates,
  showEchoCoordinates,
  revealedEchoCount,
  resonanceEvent,
  futureBeacons,
  futureLayerVisible,
  universeCoreStatus,
  unknownCoordinate,
  designation,
  surfaceSeed,
  zodiacSymbol,
}: {
  capabilities: WorldCapabilities
  snapshot: UniverseSnapshot
  visualState: ComposedPlanetVisualState
  todayEvent?: CelestialEvent
  hapticsEnabled: boolean
  pendingMilestone?: UniverseMilestoneId
  onAcknowledgeMilestone: (id: UniverseMilestoneId) => void
  onOpenPhenomena: () => void
  onOpenProfile: () => void
  onOpenGalaxy: () => void
  onOpenSpectrum: () => void
  onOpenSurface: () => void
  onOpenAnchors: () => void
  onOpenAnchor: (locationId: string) => void
  onOpenEcho: (echoId: string) => void
  onOpenHiddenSignal: (signalId: string) => void
  onOpenResonance: (eventId: string) => void
  onCreateFutureBeacon: () => void
  onOpenFutureBeacon: (beaconId: string) => void
  onOpenEchoArchive: () => void
  onOpenUniverseCore: () => void
  onOpenUnknownCoordinate: () => void
  onOpenStardustShaping: () => void
  onAllocateSurfaceGlow: (coordinate: PlanetCoordinate, amount: number) => void
  onReleaseAllocation: (allocationId: string) => void
  spectrumStabilized: boolean
  surfaceAnchored: boolean
  surfaceMotifCount: number
  showAnchorCoordinates?: boolean
  showEchoCoordinates?: boolean
  revealedEchoCount: number
  resonanceEvent?: PlanetResonanceEvent
  futureBeacons: FutureBeacon[]
  futureLayerVisible: boolean
  universeCoreStatus: UniverseCoreState['status']
  unknownCoordinate?: UnknownCoordinate
  designation: string
  surfaceSeed: string
  zodiacSymbol: string
}) {
  const [observation, setObservation] = useState<(PlanetObservationResult & { screen: { x: number; y: number } }) | null>(null)
  const [shapingCoordinate, setShapingCoordinate] = useState<{ coordinate: PlanetCoordinate; screen: { x: number; y: number } } | null>(null)
  const [milestoneMessage, setMilestoneMessage] = useState(false)
  const timerRef = useRef<number | null>(null)
  const syncTimersRef = useRef<number[]>([])

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    syncTimersRef.current.forEach(window.clearTimeout)
  }, [])

  useEffect(() => {
    setMilestoneMessage(false)
    syncTimersRef.current.forEach(window.clearTimeout)
    if (!pendingMilestone) return
    syncTimersRef.current.push(
      window.setTimeout(() => {
        setMilestoneMessage(true)
        void platformService.calibrationImpact(hapticsEnabled, 'complete')
      }, syncDuration(450)),
      window.setTimeout(() => onAcknowledgeMilestone(pendingMilestone), syncDuration(2600)),
    )
    return () => syncTimersRef.current.forEach(window.clearTimeout)
  }, [hapticsEnabled, onAcknowledgeMilestone, pendingMilestone])

  const showObservation = (coordinate: PlanetCoordinate, screen: { x: number; y: number }) => {
    audioService.unlockAfterInteraction()
    void platformService.lightImpact(hapticsEnabled)
    if (capabilities.starWishFieldEstablished && !spectrumStabilized) { onOpenSpectrum(); return }
    if (spectrumStabilized && !surfaceAnchored) { onOpenSurface(); return }
    const result = planetObservationEngine.resolve({
      universeId: snapshot.owner!.universeId,
      localDate: dateService.toLocalDateString(),
      coordinate,
      rotation: { longitude: coordinate.longitude, pitch: coordinate.latitude },
      dailySky: snapshot.dailyObservations.find((item) => item.localDate === dateService.toLocalDateString())?.skyState,
      lightingState: snapshot.universe.planetState.lightLevel,
      echoes: snapshot.universeEchoes,
      traces: snapshot.resonanceTraces,
      locations: snapshot.planetLocations,
      motifs: snapshot.planetPersonalization.surfaceMotifs,
      allocations: snapshot.stardustShaping.allocations,
      forcedType: snapshot.app.planetLayerDebug.previewObservationType,
    })
    setObservation({ ...result, screen })
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => setObservation(null), result.enterable ? 5200 : 3200)
  }

  const enterObservation = () => {
    if (!observation?.targetId) return
    if (observation.context === 'echo') onOpenEcho(observation.targetId)
    if (observation.context === 'resonance_trace') onOpenResonance(observation.targetId)
    if (observation.context === 'surface_anchor') onOpenAnchor(observation.targetId)
    if (observation.context === 'stardust_node') onReleaseAllocation(observation.targetId)
  }

  const availableStardust = freeStardust(snapshot.universe.stardust, snapshot.stardustShaping)
  const detectedEcho = snapshot.universeEchoes.find((item) => item.state === 'detected')
  const activeSignal = snapshot.hiddenSignals.find((item) => item.state === 'detected' || item.state === 'tracking')
  const worldStatus = todayEvent?.status === 'undiscovered'
    ? { label: '今天有新的异常轨迹', detail: '前往今日天象', action: onOpenPhenomena }
    : todayEvent?.status === 'detected'
      ? { label: '今日异常已锁定', detail: '继续追踪并回收信号', action: onOpenPhenomena }
      : activeSignal
        ? { label: '远处存在未知信号', detail: '继续追踪这条信号', action: () => onOpenHiddenSignal(activeSignal.id) }
        : detectedEcho
          ? { label: '附近存在一段旧回声', detail: '进入历史重放', action: () => onOpenEcho(detectedEcho.id) }
          : availableStardust > 0
            ? { label: `可用星尘 · ${availableStardust}`, detail: '长按地表，或查看星尘分布', action: onOpenStardustShaping }
            : todayEvent?.status === 'recovered'
              ? { label: '今日天象已记录', detail: '新的天象将在明日形成', action: onOpenPhenomena }
              : { label: '当前世界没有待处理信号', detail: '轻触不同地表继续观测', action: undefined }

  return (
    <section className="planet-view" data-testid="planet-view" data-daily-sky={visualState.dailyStarDensity.toFixed(3)}>
      <header className="planet-telemetry">
        <button className="planet-owner-entry" type="button" onClick={onOpenProfile} aria-label="打开观测者档案">
          <span><small>OWNER PLANET</small><strong>{designation}</strong></span>
          <i aria-hidden="true" />
          <span><small>BIRTH FIELD</small><strong>{zodiacSymbol} · {snapshot.owner?.displayName}</strong></span>
          <em aria-hidden="true">›</em>
        </button>
      </header>
      <div className="planet-stage">
        <div className="coordinate coordinate--left" aria-hidden="true">OBJECT&nbsp; {designation.replace('Planet ', '')}</div>
        <div className="coordinate coordinate--right" aria-hidden="true">FIELD&nbsp; {zodiacSymbol}</div>
        <Planet
          onObserve={showObservation}
          onLongPress={(coordinate, screen) => { if (availableStardust > 0) { setObservation(null); setShapingCoordinate({ coordinate, screen }); void platformService.lightImpact(hapticsEnabled) } }}
          onHiddenSignalObserve={onOpenHiddenSignal}
          onResonanceObserve={onOpenResonance}
          onEchoObserve={onOpenEcho}
          onAnchorObserve={onOpenAnchor}
          showAnchorCoordinates={showAnchorCoordinates}
          showEchoCoordinates={showEchoCoordinates}
          stabilizing={pendingMilestone === 'PLANET_SPECTRUM_ESTABLISHED'}
          anchoring={pendingMilestone === 'PLANET_SURFACE_ESTABLISHED'}
          visualState={visualState}
          designation={designation}
          surfaceSeed={surfaceSeed}
          zodiacSymbol={zodiacSymbol}
          stardustShaping={snapshot.stardustShaping}
        />
        {observation && <div className="planet-observation-callout" role="status" style={{ '--observe-x': `${observation.screen.x * 100}%`, '--observe-y': `${observation.screen.y * 100}%` } as CSSProperties} data-observation-cell={observation.cell.id} data-observation-context={observation.context}>
          <i aria-hidden="true" />
          <div>{observation.title && <strong>{observation.title}</strong>}<span>{observation.text}</span>{observation.enterable && <button type="button" onClick={enterObservation}>{observation.context === 'stardust_node' ? '解聚这里' : '查看这里'}</button>}</div>
        </div>}
        {shapingCoordinate && <div className="planet-context-actions" style={{ '--observe-x': `${shapingCoordinate.screen.x * 100}%`, '--observe-y': `${shapingCoordinate.screen.y * 100}%` } as CSSProperties}>
          <small>可用星尘 · {availableStardust}</small><strong>在这里聚集星尘</strong>
          <div>{[12, 24, 48].filter((amount) => amount <= availableStardust).map((amount) => <button type="button" key={amount} onClick={() => { onAllocateSurfaceGlow(shapingCoordinate.coordinate, amount); setShapingCoordinate(null) }}>{amount}</button>)}</div>
          <button className="planet-context-cancel" type="button" onClick={() => setShapingCoordinate(null)}>保持原样</button>
        </div>}
        {todayEvent?.status === 'detected' && (
          <button className="planet-event-signal" type="button" onClick={onOpenPhenomena} aria-label="追踪已锁定的异常星体">
            <i /><span>异常轨迹已锁定</span>
          </button>
        )}
        <div className="planet-label">
          <span>PRIMARY OBJECT</span>
          <h2>{designation}</h2>
          <i />
        </div>
        {capabilities.starWishFieldEstablished && !spectrumStabilized && <button className="planet-shaping-signal" type="button" onClick={onOpenSpectrum}><i /><span>检测到星体色谱尚未稳定。</span></button>}
        {spectrumStabilized && !surfaceAnchored && <button className="planet-shaping-signal planet-shaping-signal--surface" type="button" onClick={onOpenSurface}><i /><span>尚未定义的地表区域。</span></button>}
        {resonanceEvent && resonanceEvent.state !== 'stabilized' && <p className="planet-resonance-detected" aria-live="polite">检测到同步波动。</p>}
        {futureLayerVisible && capabilities.resonanceLayerEstablished && !pendingMilestone && !futureBeacons.length && <button className="future-beacon-unfixed" type="button" onClick={onCreateFutureBeacon} aria-label="建立尚未确定的未来坐标"><i /><span>检测到尚未确定时间坐标。</span></button>}
        {futureLayerVisible && futureBeacons.map((beacon) => <button
          key={beacon.id}
          type="button"
          className={`future-beacon-star future-beacon-star--${beacon.state}`}
          style={{ '--beacon-x': `${beacon.coordinate.x}%`, '--beacon-y': `${beacon.coordinate.y}%` } as CSSProperties}
          onClick={() => onOpenFutureBeacon(beacon.id)}
          aria-label={beacon.state === 'arrived' ? '未来坐标已抵达' : '观测 Future Beacon'}
        ><i /></button>)}
        {capabilities.futureLayerEstablished && universeCoreStatus !== 'stabilized' && !pendingMilestone && <button
          className={`planet-core-signal planet-core-signal--${universeCoreStatus}`}
          type="button"
          onClick={onOpenUniverseCore}
          aria-label="进入 Planet Core"
        ><i /><span>{universeCoreStatus === 'forming' ? '内部同步仍在继续。' : '检测到内部同步信号。'}</span><small>信号来源：Planet Core</small></button>}
        {universeCoreStatus === 'stabilized' && !pendingMilestone && <button
          className={`unknown-coordinate-entry unknown-coordinate-entry--${unknownCoordinate?.state ?? 'uninitialized'}`}
          type="button"
          onClick={onOpenUnknownCoordinate}
          aria-label="观测未知坐标"
        ><i /><span>{unknownCoordinate?.state === 'stabilized' ? `${unknownCoordinate.designation} · 安静` : unknownCoordinate ? '外围深空信号。' : '检测到未知区域。'}</span></button>}
      </div>
      <div className="planet-bottom-guidance" aria-label="宇宙当前状态">
        {worldStatus.action ? (
          <button className="planet-world-status" type="button" onClick={worldStatus.action}>
            <span><strong>{worldStatus.label}</strong><small>{worldStatus.detail}</small></span><i aria-hidden="true">›</i>
          </button>
        ) : (
          <div className="planet-world-status is-quiet"><span><strong>{worldStatus.label}</strong><small>{worldStatus.detail}</small></span></div>
        )}
        {availableStardust > 0 && worldStatus.action !== onOpenStardustShaping && (
          <button className="planet-stardust-access" type="button" onClick={onOpenStardustShaping} aria-label="打开星尘分布">可用星尘 · {availableStardust}<i aria-hidden="true">›</i></button>
        )}
        <p className="drag-hint">轻触观测 · {snapshot.universe.stardust > 0 ? '长按塑形 · ' : ''}拖动星体</p>
      </div>
      {pendingMilestone && (
        <div className="sync-milestone world-transition" data-testid={pendingMilestone === 'DAILY_CELESTIAL_ESTABLISHED' ? 'celestial-sync-milestone' : 'world-transition'} aria-live="polite">
          <div className="world-transition-glyph" aria-hidden="true"><i /><i /><i /></div>
          <small>WORLD STATE TRANSITION</small>
          <p className={milestoneMessage ? 'is-visible' : ''}>{WORLD_STATE_TRANSITIONS[pendingMilestone].message}</p>
        </div>
      )}
      <button className="galaxy-orbit-entry" type="button" onClick={onOpenGalaxy} aria-label="进入我的星系">
        <i aria-hidden="true" /><span><b>我的星系</b><small>{snapshot.peers.length ? `${snapshot.peers.length} 个已连接宇宙` : '等待新的相遇'}</small></span><em aria-hidden="true">›</em>
      </button>
      {revealedEchoCount > 0 && <button className="echo-archive-entry" type="button" onClick={onOpenEchoArchive} aria-label="打开已确认回声"><i /><span>已确认回声 · {revealedEchoCount}</span></button>}
      {spectrumStabilized && <div className="planet-detail-entry"><button type="button" onClick={onOpenSpectrum}>重新观测色谱</button>{surfaceAnchored && <button type="button" onClick={onOpenAnchors}>{surfaceMotifCount ? `已确认地表 · ${surfaceMotifCount}` : '当前地表保持未知'}</button>}{universeCoreStatus === 'stabilized' && <button type="button" onClick={onOpenUniverseCore}>Core I</button>}</div>}
    </section>
  )
}
