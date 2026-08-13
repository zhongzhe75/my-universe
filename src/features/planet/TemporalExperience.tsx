import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type {
  HiddenSignal,
  HistoricalPlanetSnapshot,
  UniverseEcho,
  UniverseMoment,
} from '../../core/models/universe'
import { composePlanetVisualState, type ComposedPlanetVisualState } from '../../core/daily/planetVisualComposition'
import { Planet } from './Planet'

const motionDuration = (milliseconds: number): number => {
  const scale = Math.max(.02, Number(import.meta.env.VITE_MOTION_SCALE ?? '1'))
  return Math.max(48, milliseconds * scale)
}

const displayDate = (localDate: string): string => localDate.replaceAll('-', '.')

export function historicalPlanetVisual(snapshot: HistoricalPlanetSnapshot): ComposedPlanetVisualState {
  return composePlanetVisualState(
    snapshot.appearanceSnapshot,
    undefined,
    undefined,
    { signatureEstablished: Boolean(snapshot.signatureChecksum), starWishInitialized: false },
    {
      state: {
        status: snapshot.surfaceVisualSummary.initialized ? 'surface_anchored' : snapshot.spectrum ? 'spectrum_stable' : 'not_initialized',
        ...(snapshot.spectrum ? { spectrum: { spectrum: snapshot.spectrum, source: 'candidate', algorithmVersion: 'palette-v1', selectedAt: snapshot.generatedAt } } : {}),
        surfaceMotifs: snapshot.surfaceVisualSummary.motifs.map((item) => ({
          motifId: item.motifId,
          coordinate: item.coordinate,
          visual: item.visual,
          algorithmVersion: 'surface-v1',
          selectedAt: snapshot.generatedAt,
        })),
        ...(snapshot.spectrum ? { spectrumStabilizedAt: snapshot.generatedAt, initializedAt: snapshot.generatedAt } : {}),
        ...(snapshot.surfaceVisualSummary.initialized ? { surfaceAnchoredAt: snapshot.generatedAt } : {}),
        version: 1,
      },
    },
    { disableDaily: true, disableEvent: true, disableTemporal: true },
  )
}

export function EchoExperience({
  echo,
  moment,
  currentVisual,
  designation,
  zodiacSymbol,
  onDetect,
  onReveal,
  onFinish,
}: {
  echo: UniverseEcho
  moment: UniverseMoment
  currentVisual: ComposedPlanetVisualState
  designation: string
  zodiacSymbol: string
  onDetect: () => void
  onReveal: () => boolean
  onFinish: () => void
}) {
  const revisiting = echo.state === 'revealed'
  const [phase, setPhase] = useState<'detected' | 'origin' | 'focus' | 'replay' | 'confirmed'>(() => revisiting ? 'focus' : 'detected')
  const timers = useRef<number[]>([])
  const oldVisual = useMemo(() => moment.planetSnapshot ? historicalPlanetVisual(moment.planetSnapshot) : undefined, [moment.planetSnapshot])

  useEffect(() => {
    if (!revisiting) onDetect()
    return () => timers.current.forEach(window.clearTimeout)
  }, []) // discovery is intentionally a once-per-open transition

  const completeReveal = () => {
    const changed = onReveal()
    if (!changed) { setPhase('focus'); return }
    setPhase('confirmed')
  }

  const startReplay = () => {
    if (!oldVisual) { completeReveal(); return }
    setPhase('replay')
    timers.current.push(window.setTimeout(completeReveal, motionDuration(3_800)))
  }

  return (
    <aside className={`temporal-experience echo-experience temporal-phase--${phase}`} data-testid="echo-experience" aria-label="宇宙回声">
      <button className="temporal-close" type="button" onClick={onFinish} aria-label="关闭时间回声">×</button>
      {(phase === 'detected' || phase === 'origin') && <div className="temporal-detection" aria-live="polite">
        <i />
        <small>OLD SIGNAL / {echo.coordinate.latitude.toFixed(2)} · {echo.coordinate.longitude.toFixed(2)}</small>
        <h2>{phase === 'detected' ? '检测到旧信号。' : '信号似乎来自这颗星球本身。'}</h2>
        <button type="button" onClick={() => setPhase(phase === 'detected' ? 'origin' : 'focus')}>{phase === 'detected' ? '继续定位' : '接近坐标'}</button>
      </div>}
      {(phase === 'focus' || phase === 'replay') && <div className="echo-focus-stage">
        <small className="temporal-mode-label">{phase === 'replay' ? '旧观测回声 · HISTORICAL REPLAY' : 'TEMPORAL COORDINATE'}</small>
        <div className="echo-planet-frame">
          <Planet compact interactive={false} visualState={phase === 'replay' && oldVisual ? oldVisual : currentVisual} designation={phase === 'replay' ? `${designation} · 过去` : designation} zodiacSymbol={zodiacSymbol} />
          <i className="echo-focus-reticle" />
        </div>
        <div className="echo-fact" aria-live="polite">
          <time>{displayDate(moment.localDate)}</time>
          <h2>{moment.title}</h2>
          <p>{moment.summary}</p>
          {moment.planetSnapshot && <small>当时的 Planet 状态已作为视觉快照保留。</small>}
          {moment.backfilled && <em>由既有观测记录恢复 · 未补造时间</em>}
        </div>
        {phase === 'focus' && <button className="temporal-primary-action" type="button" onClick={revisiting && !oldVisual ? onFinish : startReplay}>{oldVisual ? '重放旧观测回声' : revisiting ? '回到现在' : '确认这段回声'}</button>}
        {phase === 'replay' && <div className="echo-replay-progress"><i /></div>}
      </div>}
      {phase === 'confirmed' && <div className="temporal-state-change" aria-live="polite">
        <div className="echo-returning-light"><i /><i /><i /></div>
        <small>TEMPORAL STATE</small>
        <strong className="state-glyph">◌</strong>
        <p className="is-visible">第一段时间回声已确认。</p>
        <button type="button" onClick={onFinish}>返回现在</button>
      </div>}
    </aside>
  )
}

export function HiddenSignalExperience({
  signal,
  currentVisual,
  designation,
  zodiacSymbol,
  artifactTitle,
  onDetect,
  onAdvance,
  onDecode,
  onFinish,
}: {
  signal: HiddenSignal
  currentVisual: ComposedPlanetVisualState
  designation: string
  zodiacSymbol: string
  artifactTitle?: string
  onDetect: () => void
  onAdvance: () => number
  onDecode: () => boolean
  onFinish: () => void
}) {
  const [wasDecodedAtOpen] = useState(signal.state === 'decoded')
  const [phase, setPhase] = useState<'detected' | 'origin' | 'tracking' | 'fragment' | 'complete'>(() => wasDecodedAtOpen ? 'fragment' : 'detected')
  const timers = useRef<number[]>([])

  useEffect(() => {
    if (!wasDecodedAtOpen) onDetect()
    return () => timers.current.forEach(window.clearTimeout)
  }, [])

  const track = () => {
    const progress = onAdvance()
    if (progress >= 3) setPhase('tracking')
  }
  const decode = () => {
    onDecode()
    setPhase('fragment')
  }
  const complete = () => {
    if (wasDecodedAtOpen) { onFinish(); return }
    setPhase('complete')
  }

  return (
    <aside className={`temporal-experience hidden-signal-experience temporal-phase--${phase}`} data-testid="hidden-signal-experience" aria-label="隐藏信号">
      <button className="temporal-close" type="button" onClick={onFinish} aria-label="关闭隐藏信号">×</button>
      {(phase === 'detected' || phase === 'origin') && <div className="temporal-detection signal-detection" aria-live="polite">
        <i />
        <small>PERSISTENT SIGNAL</small>
        <h2>{phase === 'detected' ? '检测到持续信号。' : '信号来源似乎不是今天。'}</h2>
        <button type="button" onClick={() => setPhase(phase === 'detected' ? 'origin' : 'tracking')}>{phase === 'detected' ? '确认来源' : '开始追踪'}</button>
      </div>}
      {phase === 'tracking' && <div className="signal-tracking-stage">
        <small>PAST ECHO → CURRENT PLANET</small>
        <div className="signal-planet-frame"><Planet compact interactive={false} visualState={currentVisual} designation={designation} zodiacSymbol={zodiacSymbol} /></div>
        <div className="signal-route" style={{ '--signal-progress': signal.trackingProgress / 3 } as CSSProperties}><i /><b /></div>
        <p>{signal.trackingProgress < 3 ? `微光正在沿地表移动 · ${signal.trackingProgress} / 3` : '信号已抵达稳定坐标。'}</p>
        {artifactTitle && <em>{artifactTitle} 对这条信号产生微弱响应；未被消耗。</em>}
        {signal.trackingProgress < 3
          ? <button className="temporal-primary-action" type="button" onClick={track}>跟随信号</button>
          : <button className="temporal-primary-action" type="button" onClick={decode}>解析信号</button>}
      </div>}
      {phase === 'fragment' && <div className="echo-fragment" data-testid="echo-fragment">
        <i className="fragment-glyph" style={{ '--glyph-rotation': `${signal.fragment.glyphSeed.length * 17 % 180}deg` } as CSSProperties} />
        <small>ECHO FRAGMENT / PRIVATE</small>
        <dl>
          <div><dt>SOURCE</dt><dd>{signal.fragment.sourceLabel}</dd></div>
          <div><dt>FIRST OBSERVED</dt><dd>{displayDate(signal.fragment.firstObserved)}</dd></div>
          <div><dt>CURRENT STATE</dt><dd>已固定在时间层</dd></div>
        </dl>
        <p>{signal.fragment.statement}</p>
        <button className="temporal-primary-action" type="button" onClick={complete}>{wasDecodedAtOpen ? '返回 Planet' : '固定 Echo Fragment'}</button>
      </div>}
      {phase === 'complete' && <div className="temporal-state-change signal-state-change" aria-live="polite">
        <div className="signal-orbit-light"><i /></div>
        <small>TEMPORAL LAYER</small>
        <strong className="state-glyph">◎</strong>
        <p className="is-visible">时间层已建立。</p>
        <button type="button" onClick={onFinish}>返回 Planet</button>
      </div>}
    </aside>
  )
}

export function EchoArchive({
  echoes,
  moments,
  onSelect,
  onClose,
}: {
  echoes: UniverseEcho[]
  moments: UniverseMoment[]
  onSelect: (echoId: string) => void
  onClose: () => void
}) {
  const revealed = echoes.filter((echo) => echo.state === 'revealed').sort((a, b) => {
    const left = moments.find((moment) => moment.id === a.momentId)?.occurredAt ?? ''
    const right = moments.find((moment) => moment.id === b.momentId)?.occurredAt ?? ''
    return left.localeCompare(right)
  })
  return <aside className="echo-archive" data-testid="echo-archive" aria-label="已确认回声">
    <header><div><small>TEMPORAL TRAJECTORY</small><h2>已确认回声</h2></div><button type="button" onClick={onClose} aria-label="关闭已确认回声">×</button></header>
    <p>这些星点是 Planet 已确认的历史坐标。内容仅保存在当前宇宙。</p>
    <div className="echo-trajectory">
      <i className="echo-trajectory-line" />
      {revealed.map((echo, index) => {
        const moment = moments.find((item) => item.id === echo.momentId)
        const x = revealed.length === 1 ? 50 : 14 + index / (revealed.length - 1) * 72
        const y = 52 + Math.sin(index * 1.8) * 24
        return <button
          type="button"
          key={echo.id}
          style={{ '--trajectory-x': `${x}%`, '--trajectory-y': `${y}%` } as CSSProperties}
          onClick={() => onSelect(echo.id)}
          aria-label={`重访 ${moment?.title ?? '时间回声'}`}
        ><i /><time>{moment ? displayDate(moment.localDate) : '—'}</time></button>
      })}
    </div>
    <small className="echo-archive-private">PRIVATE · 不进入好友档案或 Encounter Payload</small>
  </aside>
}
