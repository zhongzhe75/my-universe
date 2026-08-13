import { useEffect, useState, type CSSProperties } from 'react'
import type { UnknownCoordinate } from '../../core/models/universe'

function motionDuration(milliseconds: number): number {
  const scale = Math.max(.02, Number(import.meta.env.VITE_MOTION_SCALE ?? '1'))
  return Math.max(60, milliseconds * scale)
}

export function UnknownCoordinateExperience({
  coordinate,
  onEnsure,
  onDetect,
  onAdvance,
  onStabilize,
  onClose,
}: {
  coordinate?: UnknownCoordinate
  onEnsure: () => void
  onDetect: () => void
  onAdvance: () => number
  onStabilize: () => void
  onClose: () => void
}) {
  const [signalVisible, setSignalVisible] = useState(false)
  useEffect(() => { if (!coordinate) onEnsure() }, [coordinate, onEnsure])
  useEffect(() => {
    const timer = window.setTimeout(() => setSignalVisible(true), motionDuration(900))
    return () => window.clearTimeout(timer)
  }, [])

  const state = coordinate?.state ?? 'latent'
  const resultVisible = state === 'stabilized'
  const trackingVisible = state === 'detected' || state === 'tracking'
  const progress = coordinate?.trackingProgress ?? 0
  const style = {
    '--tracking-progress': progress / 3,
  } as CSSProperties
  const advance = () => { if (onAdvance() >= 3) onStabilize() }

  return <section className="unknown-coordinate-experience" style={style} data-testid="unknown-coordinate-experience">
    <button className="temporal-close" type="button" onClick={onClose} aria-label="关闭未知坐标观测">×</button>
    {!trackingVisible && !resultVisible && <div className="unknown-coordinate-detection">
      <small>DEEP FIELD OBSERVATION</small>
      <h2>外围深空出现微弱信号。</h2>
      <div className="unknown-coordinate-field" aria-hidden="true"><i /><i /><i /><b /></div>
      <p>这个区域尚未进入当前星图。现有观测只能确认它的位置。</p>
      <button className={`unknown-coordinate-signal${signalVisible ? ' is-detected' : ''}`} type="button" disabled={!signalVisible} onClick={onDetect} aria-label="追踪未知坐标">
        <i /><span>{coordinate?.designation ?? 'Unknown Coordinate 001'}</span><small>当前没有更多可解析信息。</small>
      </button>
    </div>}
    {trackingVisible && <div className="unknown-coordinate-tracking">
      <small>COORDINATE OBSERVATION / {progress} OF 3</small>
      <div className="tracking-space" aria-label="多条观测光迹正在确认未知区域">
        <div className="tracking-core"><i /></div>
        <div className="tracking-line tracking-line--past"><span>HISTORY</span><i /></div>
        <div className="tracking-line tracking-line--present"><span>PLANET</span><i /></div>
        <div className="tracking-line tracking-line--future"><span>DEEP FIELD</span><i /></div>
        <div className="tracking-target"><i /></div>
      </div>
      <h2>{progress < 3 ? '观测光迹正在收束。' : '坐标已保持稳定。'}</h2>
      <p>稳定只意味着可以再次找到它，并不意味着它已经被解释。</p>
      <button className="temporal-primary-action" type="button" onClick={advance}>继续观测 {Math.min(3, progress + 1)} / 3</button>
    </div>}
    {resultVisible && <div className="unknown-coordinate-result">
      <div className={`unknown-coordinate-mark unknown-coordinate-mark--${coordinate?.activity ?? 'quiet'}`}><i /><i /><i /></div>
      <small>UNKNOWN COORDINATE / STABLE</small>
      <h2>{coordinate?.designation ?? '未知坐标'} 已稳定。</h2>
      <dl><div><dt>来源</dt><dd>未知</dd></div><div><dt>信号</dt><dd>{coordinate?.activity === 'active' ? '活跃' : '安静'}</dd></div></dl>
      <p>当前没有更多可解析信息。未来的天象或世界变化可能让这里再次活跃。</p>
      <button className="temporal-primary-action" type="button" onClick={onClose}>返回 Planet</button>
    </div>}
  </section>
}
