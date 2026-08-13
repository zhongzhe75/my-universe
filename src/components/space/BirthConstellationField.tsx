import type { CSSProperties } from 'react'
import type { ZodiacFormationSnapshot } from '../../core/zodiac/zodiacFormationSnapshot'

export type BirthConstellationPhase =
  | 'hidden'
  | 'primary'
  | 'points'
  | 'edges'
  | 'label'
  | 'retreat'
  | 'background'
  | 'dormant'

export interface BirthConstellationFieldTuning {
  primaryStarBrightness?: number
  edgeVisibility?: number
  fieldGlow?: number
  focusedPrimaryStars?: Record<number, number>
}

export function BirthConstellationField({
  snapshot,
  phase,
  placement = 'stage',
  tuning = {},
}: {
  snapshot: ZodiacFormationSnapshot
  phase: BirthConstellationPhase
  placement?: 'stage' | 'map'
  tuning?: BirthConstellationFieldTuning
}) {
  const originStarIndex = snapshot.primaryStars[0]
  const style = {
    '--zodiac-hue': snapshot.hue,
    '--zodiac-accent-hue': snapshot.accentHue,
    '--birth-primary-brightness': tuning.primaryStarBrightness ?? 1,
    '--birth-edge-visibility': tuning.edgeVisibility ?? 1,
    '--birth-field-glow': tuning.fieldGlow ?? 1,
  } as CSSProperties

  return (
    <div
      className={`birth-constellation-field birth-constellation-field--${placement} zodiac-formation zodiac-formation--${snapshot.id}`}
      data-birth-constellation-field="true"
      data-phase={placement === 'map' ? 'map' : phase}
      data-zodiac-id={snapshot.id}
      data-geometry-id={snapshot.formationId}
      data-zodiac-field={snapshot.fieldId}
      aria-label={`${snapshot.nameZh} ${snapshot.nameEn} 出生星域`}
      aria-hidden={phase === 'background' || phase === 'dormant' || undefined}
      onClick={phase === 'background' ? () => window.dispatchEvent(new CustomEvent('my-universe:open-map')) : undefined}
      style={style}
    >
      <svg viewBox="0 0 180 190">
        <g className="birth-constellation-edges zodiac-lines">
          {snapshot.edges.map(([from, to], index) => {
            const start = snapshot.points[from]
            const end = snapshot.points[to]
            return <line key={`${from}-${to}`} x1={start[0]} y1={start[1]} x2={end[0]} y2={end[1]} style={{ '--edge-index': index } as CSSProperties} />
          })}
        </g>
        <g className="birth-constellation-stars zodiac-stars">
          {snapshot.points.map(([cx, cy], index) => {
            const primary = snapshot.primaryStars.includes(index)
            const origin = index === originStarIndex
            return <circle
              key={`${cx}-${cy}`}
              cx={cx}
              cy={cy}
              r={primary ? 2.8 : 1.8}
              data-point-index={index}
              data-primary-star={primary || undefined}
              data-origin-star={origin || undefined}
              style={{ '--point-index': index, '--birth-star-focus': 1 + (tuning.focusedPrimaryStars?.[index] ?? 0) * .9 } as CSSProperties}
            />
          })}
        </g>
      </svg>
      <div className="birth-constellation-label zodiac-mark"><span>{snapshot.nameEn.toUpperCase()} · {snapshot.nameZh}</span><b>{snapshot.symbol}</b></div>
    </div>
  )
}
