import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { PlanetResonanceEvent } from '../../core/models/universe'
import type { ComposedPlanetVisualState } from '../../core/daily/planetVisualComposition'
import { Planet } from './Planet'

const motionDuration = (milliseconds: number): number => {
  const scale = Math.max(.02, Number(import.meta.env.VITE_MOTION_SCALE ?? '1'))
  return Math.max(48, milliseconds * scale)
}

const kindCopy: Record<PlanetResonanceEvent['resonanceKind'], string> = {
  light: '光路共振',
  atmosphere: '大气共振',
  surface: '地表共振',
  temporal: '时间共振',
}

export function ResonanceExperience({
  event,
  currentVisual,
  designation,
  zodiacSymbol,
  anchorLabel,
  artifactTitle,
  hasTemporalSource,
  onBegin,
  onStabilize,
  onFinish,
}: {
  event: PlanetResonanceEvent
  currentVisual: ComposedPlanetVisualState
  designation: string
  zodiacSymbol: string
  anchorLabel?: string
  artifactTitle?: string
  hasTemporalSource: boolean
  onBegin: () => void
  onStabilize: () => void
  onFinish: () => void
}) {
  const [phase, setPhase] = useState<'converging' | 'responding' | 'traveling' | 'stable'>(() =>
    event.state === 'stabilized' ? 'stable' : 'converging')
  const timers = useRef<number[]>([])

  useEffect(() => {
    if (event.state === 'stabilized') return
    onBegin()
    timers.current.push(
      window.setTimeout(() => setPhase('responding'), motionDuration(850)),
      window.setTimeout(() => setPhase('traveling'), motionDuration(1_700)),
      window.setTimeout(() => {
        onStabilize()
        setPhase('stable')
      }, motionDuration(2_850)),
    )
    return () => timers.current.forEach(window.clearTimeout)
  }, [])

  const visual = event.visualState
  return <aside
    className={`resonance-experience resonance-phase--${phase} resonance-kind--${event.resonanceKind}`}
    data-testid="resonance-experience"
    aria-label="Planet Resonance"
    style={{
      '--resonance-entry-angle': `${visual.entryAngle}deg`,
      '--resonance-hue': visual.pathHue,
      '--resonance-intensity': visual.pathIntensity,
      '--resonance-width': visual.pathWidth,
      '--resonance-dust': visual.dustDensity,
      '--resonance-aurora': visual.auroraResponse,
      '--resonance-atmosphere': visual.atmospherePulse,
      '--resonance-surface': visual.surfaceResponse,
      '--resonance-temporal': visual.temporalResponse,
    } as CSSProperties}
  >
    <button className="temporal-close" type="button" onClick={onFinish} aria-label="关闭共振观测">×</button>
    <small className="resonance-mode-label">PRIMARY PLANET RESONANCE · PRIVATE</small>
    <div className="resonance-planet-frame">
      <Planet compact interactive={false} visualState={currentVisual} designation={designation} zodiacSymbol={zodiacSymbol} />
      <i className="resonance-incoming-light" />
      <i className="resonance-surface-route" />
    </div>
    <div className="resonance-status" aria-live="polite">
      <small>{kindCopy[event.resonanceKind]}</small>
      <h2>{phase === 'converging'
        ? '今日天空正在收束。'
        : phase === 'responding'
          ? '地表与旧痕迹产生响应。'
          : phase === 'traveling'
            ? '光路正在沿 Planet 移动。'
            : '星体共振已稳定。'}</h2>
      <div className="resonance-sources" aria-label="共振来源">
        <span>DAILY SKY</span>
        <span>{anchorLabel ?? 'UNKNOWN SURFACE'}</span>
        {hasTemporalSource && <span>TEMPORAL ECHO</span>}
        {artifactTitle && <span>{artifactTitle} · 响应但未消耗</span>}
      </div>
    </div>
    {phase === 'stable' && <button className="temporal-primary-action" type="button" onClick={onFinish}>返回 Planet</button>}
  </aside>
}
