import { calibrationAxes, calibrationCopy } from '../../content/calibration'
import { createCoreDescription, getAxisValue } from '../../core/calibration/calibrationEngine'
import type { CalibrationAxisResult, UniverseSignature } from '../../core/models/universe'
import { SecondaryPageHeader } from '../../components/navigation/SecondaryPageHeader'

export function StarCoreProfile({
  results,
  onBack,
  onReturnPlanet,
  signature,
  onViewSignature,
  planetDesignation,
  returnLabel,
}: {
  results: CalibrationAxisResult[]
  onBack: () => void
  onReturnPlanet?: () => void
  signature?: UniverseSignature
  onViewSignature?: () => void
  planetDesignation: string
  returnLabel?: string
}) {
  const descriptions = createCoreDescription(results)

  return (
    <section className="star-core-profile" data-testid="star-core-profile">
      <SecondaryPageHeader backLabel="返回星图" eyebrow="STAR CORE ARCHIVE / 01" title="星核档案" description="这里汇总十二个观测节点形成的六轴结构。" onBack={onBack} compact />
      <div className="stellar-axes" aria-label="六组星体坐标">
        {calibrationAxes.map((axis, index) => {
          const value = getAxisValue(results, axis.id)
          const position = axis.leftValue === 1 ? (1 - value) * 100 : value * 100
          return (
            <div className="stellar-axis" key={axis.id} style={{ '--axis-delay': `${index * 90}ms` } as React.CSSProperties}>
              <span>{axis.leftLabel}</span>
              <div className="stellar-axis-line" aria-label={`${axis.leftLabel}到${axis.rightLabel}`}>
                <i className="stellar-axis-star" style={{ left: `${position}%` }} />
                <b /><b /><b /><b /><b />
              </div>
              <span>{axis.rightLabel}</span>
            </div>
          )
        })}
      </div>
      <div className="core-description">
        {descriptions.map((description) => <p key={description}>{description}</p>)}
      </div>
      <footer className="external-observation">
        <small>EXTERNAL OBSERVATION</small>
        <h3>外部观测记录</h3>
        <p>{calibrationCopy.externalObservation}</p>
      </footer>
      {signature && onViewSignature && (
        <button className="profile-signature-entry" type="button" onClick={onViewSignature}>
          <small>UNIVERSE SIGNATURE</small><span>Signature I</span><i>{signature.checksum.slice(0, 6).toUpperCase()}</i>
        </button>
      )}
      {onReturnPlanet && (
        <button className="profile-return-planet" type="button" onClick={onReturnPlanet}>返回 {returnLabel ?? planetDesignation}</button>
      )}
    </section>
  )
}
