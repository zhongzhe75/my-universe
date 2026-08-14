import { calibrationNodes } from '../../content/calibration'
import type { CalibrationStatus, UniverseSignature } from '../../core/models/universe'
import { SignatureGlyph } from '../zodiac/SignatureGlyph'
import { BirthConstellationField } from '../../components/space/BirthConstellationField'
import type { ZodiacFormationSnapshot } from '../../core/zodiac/zodiacFormationSnapshot'

export function CalibrationStarMap({
  answeredNodeIds,
  status,
  currentNodeId,
  onCore,
  signature,
  zodiacName = 'ZODIAC',
  zodiacSymbol = '·',
  birthConstellation,
  variant = 'default',
}: {
  answeredNodeIds: Set<string>
  status: CalibrationStatus
  currentNodeId?: string
  onCore: () => void
  signature?: UniverseSignature
  zodiacName?: string
  zodiacSymbol?: string
  birthConstellation: ZodiacFormationSnapshot
  variant?: 'default' | 'observation'
}) {
  const complete = status === 'completed'
  const connections = calibrationNodes.map((node, index) => ({
    from: node,
    to: calibrationNodes[(index + 1) % calibrationNodes.length],
    closed: index < calibrationNodes.length - 1 || complete,
  }))

  const coreLabel = complete
    ? '打开星核档案'
    : status === 'in_progress'
      ? '继续观测'
      : '开始校准'

  return (
    <div className={`calibration-star-map calibration-star-map--${variant}${complete ? ' is-complete' : ''}`} aria-label={`艺术化 ${zodiacName} 校准星图`} data-focus-hierarchy={variant === 'observation' ? 'calibration' : undefined}>
      <BirthConstellationField snapshot={birthConstellation} phase="background" placement="map" />
      <svg viewBox="0 0 320 340" aria-hidden="true">
        <g className="calibration-connections">
          {connections.map(({ from, to, closed }) => {
            const active = closed && answeredNodeIds.has(from.id) && answeredNodeIds.has(to.id)
            return (
              <line
                key={`${from.id}-${to.id}`}
                x1={from.position.x}
                y1={from.position.y}
                x2={to.position.x}
                y2={to.position.y}
                className={active ? 'is-active' : ''}
              />
            )
          })}
        </g>
        <circle className="calibration-core-orbit" cx="160" cy="171" r="54" />
        <circle className="calibration-core-orbit calibration-core-orbit--outer" cx="160" cy="171" r="82" />
      </svg>
      {signature && <div className="calibration-signature"><SignatureGlyph signature={signature} compact /></div>}
      {calibrationNodes.map((node, index) => {
        const answered = answeredNodeIds.has(node.id)
        const state = currentNodeId === node.id ? 'current' : answered ? 'completed' : 'unanswered'
        return (
          <span
            key={node.id}
            className={`calibration-map-node${answered ? ' is-answered' : ''}${currentNodeId === node.id ? ' is-current' : ''}`}
            style={{ left: `${node.position.x / 3.2}%`, top: `${node.position.y / 3.4}%` }}
            aria-hidden="true"
            data-calibration-state={state}
          >
            <i />
            <small>{`${index + 1}`.padStart(2, '0')}</small>
          </span>
        )
      })}
      {variant === 'observation' ? (
        <div className="calibration-core calibration-core--forming" aria-hidden="true"><span /><small>FORMING</small></div>
      ) : (
        <button className="calibration-core" type="button" onClick={onCore} aria-label={coreLabel}>
          <span aria-hidden="true" />
          <small>{complete ? 'STAR CORE' : 'CALIBRATE'}</small>
          <strong>{complete ? '星核' : status === 'in_progress' ? '继续观测' : '开始校准'}</strong>
        </button>
      )}
      <div className="calibration-zodiac-mark" aria-hidden="true"><span>{zodiacName.toUpperCase()} FIELD</span><b>{zodiacSymbol}</b></div>
    </div>
  )
}
