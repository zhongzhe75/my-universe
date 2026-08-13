import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { createUniverseCoreSnapshot } from '../../core/convergence/UniverseCoreEngine'
import type { UniverseCoreGeometry, UniverseCoreSnapshot, UniverseSnapshot } from '../../core/models/universe'

const formationSteps = [
  ['SIGNATURE', 'Signature 结构进入核心骨架。'],
  ['TEMPORAL', '时间光迹进入内部。'],
  ['RESONANCE', 'Resonance Trace 正在汇聚。'],
  ['FUTURE', 'Future Beacon 留下一条远端方向线。'],
  ['SPECTRUM', 'Planet 光谱正在稳定。'],
  ['CORE I', '现有结构已经收束。'],
] as const

function motionDuration(milliseconds: number): number {
  const scale = Math.max(.02, Number(import.meta.env.VITE_MOTION_SCALE ?? '1'))
  return Math.max(48, milliseconds * scale)
}

function CoreGeometryView({ geometry, activeStep = 5 }: { geometry: UniverseCoreGeometry; activeStep?: number }) {
  const nodeMap = new Map(geometry.nodes.map((node) => [node.id, node]))
  const radians = geometry.futureVector.angle * Math.PI / 180
  const vectorEnd = {
    x: geometry.center.x + Math.cos(radians) * geometry.futureVector.length,
    y: geometry.center.y + Math.sin(radians) * geometry.futureVector.length,
  }
  const style = {
    '--core-primary': geometry.spectrum.primaryHue,
    '--core-secondary': geometry.spectrum.secondaryHue,
    '--core-pulse-duration': `${geometry.pulse.durationSeconds}s`,
    '--core-pulse-amplitude': geometry.pulse.amplitude,
    '--core-rotation': `${geometry.rotation}deg`,
  } as CSSProperties
  return <div className="universe-core-geometry" style={style} data-step={activeStep} aria-label="Universe Core 几何结构">
    <svg viewBox="0 0 320 320" role="img" aria-label="由 Signature、时间层、共振与未来方向组成的几何核心">
      <g className="core-orbits">
        {geometry.orbitRadii.map((radius, index) => <circle key={radius} cx="160" cy="160" r={radius} data-orbit={index} />)}
      </g>
      <g className="core-temporal-texture">
        {Array.from({ length: geometry.temporalTexture.bands }, (_, index) => <ellipse
          key={index}
          cx="160"
          cy="160"
          rx={38 + index * 9}
          ry={14 + index * 4}
          transform={`rotate(${geometry.temporalTexture.rotation + index * 11} 160 160)`}
        />)}
      </g>
      <g className="core-connections">
        {geometry.connections.map((line) => {
          const from = nodeMap.get(line.from); const to = nodeMap.get(line.to)
          return from && to ? <line key={line.id} x1={from.x} y1={from.y} x2={to.x} y2={to.y} opacity={line.opacity} /> : null
        })}
      </g>
      <line className="core-future-vector" x1="160" y1="160" x2={vectorEnd.x} y2={vectorEnd.y} />
      <g className="core-nodes">
        {geometry.nodes.map((node) => <circle key={node.id} cx={node.x} cy={node.y} r={node.radius} opacity={node.luminosity} />)}
      </g>
      <circle className="core-heart" cx="160" cy="160" r="11" />
    </svg>
    <div className="core-zodiac-ring" aria-hidden="true">
      {Array.from({ length: 12 }, (_, index) => <i key={index} style={{ '--zodiac-index': index } as CSSProperties} />)}
      <b>{geometry.zodiacRing.symbol}</b>
    </div>
  </div>
}

function CoreFacts({ core, designation }: { core: UniverseCoreSnapshot; designation: string }) {
  return <div className="core-facts">
    <div><span>{designation}</span><strong>{core.zodiacSnapshot.nameEn} {core.zodiacSnapshot.symbol}</strong></div>
    <div><span>Signature I</span><strong>已建立</strong></div>
    <div><span>时间层</span><strong>已建立</strong></div>
    <div><span>坐标结构</span><strong>过去 · 现在 · 未来</strong></div>
  </div>
}

export function UniverseCoreExperience({
  snapshot,
  replay = false,
  onBegin,
  onStabilize,
  onClose,
}: {
  snapshot: UniverseSnapshot
  replay?: boolean
  onBegin: () => void
  onStabilize: () => UniverseCoreSnapshot
  onClose: () => void
}) {
  const frozenCore = snapshot.universeCore.primaryCoreId
    ? snapshot.universeCoreSnapshots.find((item) => item.id === snapshot.universeCore.primaryCoreId)
    : snapshot.universeCoreSnapshots[0]
  const [phase, setPhase] = useState<'detected' | 'forming' | 'stable'>(() =>
    replay ? 'forming' : frozenCore ? 'stable' : snapshot.universeCore.status === 'forming' ? 'forming' : 'detected')
  const [step, setStep] = useState(replay ? 0 : snapshot.universeCore.status === 'forming' ? 0 : 0)
  const preview = useMemo(() => frozenCore ?? createUniverseCoreSnapshot(snapshot, snapshot.universe.lastUpdatedAt), [frozenCore, snapshot])

  useEffect(() => {
    if (phase !== 'forming' || step >= formationSteps.length - 1) return
    const timer = window.setTimeout(() => setStep((value) => Math.min(formationSteps.length - 1, value + 1)), motionDuration(720))
    return () => window.clearTimeout(timer)
  }, [phase, step])

  const begin = () => {
    if (!replay) onBegin()
    setStep(0)
    setPhase('forming')
  }
  const stabilize = () => {
    if (!replay) onStabilize()
    setPhase('stable')
  }

  return <section className={`universe-core-experience universe-core-experience--${phase}`} data-testid="universe-core-experience">
    <button className="temporal-close" type="button" onClick={onClose} aria-label="关闭核心观测">×</button>
    {phase === 'detected' && <div className="core-detection">
      <div className="core-detection-pulse" aria-hidden="true"><i /><i /><i /></div>
      <small>INTERNAL OBSERVATION</small>
      <h2>Planet 内部出现稳定结构。</h2>
      <p>信号来源：Planet Core</p>
      <button className="temporal-primary-action" type="button" onClick={begin}>进入核心观测</button>
    </div>}
    {phase === 'forming' && <div className="core-formation">
      <small>CORE OBSERVATION / {`${step + 1}`.padStart(2, '0')}</small>
      <CoreGeometryView geometry={preview.geometry} activeStep={step} />
      <div className="core-formation-copy">
        <b>{formationSteps[step][0]}</b>
        <p>{formationSteps[step][1]}</p>
      </div>
      {step === formationSteps.length - 1 && (replay
        ? <button className="temporal-primary-action" type="button" onClick={onClose}>结束短版观测</button>
        : <button className="temporal-primary-action" type="button" onClick={stabilize}>保留 Universe Core I</button>)}
    </div>}
    {phase === 'stable' && <div className="core-stable">
      <small>UNIVERSE CORE / I</small>
      <CoreGeometryView geometry={(frozenCore ?? preview).geometry} />
      <h2>宇宙核心已稳定。</h2>
      <CoreFacts core={frozenCore ?? preview} designation={snapshot.universe.planetState.designation} />
      <button className="temporal-primary-action" type="button" onClick={onClose}>返回 Planet</button>
      <em>PRIVATE SNAPSHOT · {`${(frozenCore ?? preview).checksum}`.slice(0, 8).toUpperCase()}</em>
    </div>}
  </section>
}
