import { useEffect, useMemo, useRef, useState } from 'react'
import type { CalibrationAxisResult, OwnerProfile, UniverseSignature } from '../../core/models/universe'
import { universeRepository } from '../../core/repository'
import { generateUniverseSignatureV2 } from '../../core/zodiac/signatureEngine'
import { zodiacService } from '../../core/zodiac/ZodiacService'
import { platformService } from '../../services/platform/PlatformService'
import { SignatureGlyph } from './SignatureGlyph'

function duration(milliseconds: number): number {
  const scale = Math.max(0.02, Number(import.meta.env.VITE_MOTION_SCALE ?? '1'))
  return Math.max(55, milliseconds * scale)
}

export function ZodiacResonanceView({
  results,
  existing,
  hapticsEnabled,
  onBack,
  onReturnPlanet,
  owner,
}: {
  results: CalibrationAxisResult[]
  existing?: UniverseSignature
  hapticsEnabled: boolean
  onBack: () => void
  onReturnPlanet: () => void
  owner: OwnerProfile
}) {
  const zodiac = zodiacService.get(owner.zodiacId!)
  const designation = zodiacService.planetDesignation(owner.birthDate)
  const steps = ['正在读取六组星核信号……', `${zodiac.nameEn} 星域正在回应。`, '正在形成 Universe Signature……']
  const preview = useMemo(() => existing ?? generateUniverseSignatureV2(results, owner, 'preview'), [existing, owner, results])
  const [signature, setSignature] = useState(existing)
  const [step, setStep] = useState(existing ? 3 : 0)
  const timers = useRef<number[]>([])

  useEffect(() => {
    if (existing) return
    timers.current.push(
      window.setTimeout(() => setStep(1), duration(900)),
      window.setTimeout(() => setStep(2), duration(1850)),
      window.setTimeout(() => {
        const generated = universeRepository.generateSignature().signature
        setSignature(generated)
        setStep(3)
        void platformService.calibrationImpact(hapticsEnabled, 'complete')
      }, duration(3050)),
    )
    return () => timers.current.forEach(window.clearTimeout)
  }, [existing, hapticsEnabled])

  return (
    <section className={`zodiac-resonance-view resonance-step-${step}`} data-testid="zodiac-resonance">
      <button className="calibration-back" type="button" onClick={onBack}>← <span>完整星图</span></button>
      <header>
        <small>{zodiac.nameEn.toUpperCase()} RESONANCE / SIGNATURE {preview.version}</small>
        <h2>{step < 3 ? '星域共鸣' : 'Universe Signature'}</h2>
        <p>{step < 3 ? steps[Math.min(step, 2)] : '星域共鸣已建立。'}</p>
      </header>
      <div className="signature-stage">
        <span className="signature-field-label signature-field-label--zodiac">{zodiac.nameEn.toUpperCase()} FIELD</span>
        <span className="signature-field-label signature-field-label--planet">{designation.toUpperCase()}</span>
        <i className="signature-planet-link" aria-hidden="true" />
        <SignatureGlyph signature={signature ?? preview} forming={!signature} />
      </div>
      <div className="signature-caption">
        <small>{signature ? `SIGNATURE I · ${signature.checksum.toUpperCase()}` : `${step + 1} / 3`}</small>
        <p>{signature ? `由永久 Universe ID、${zodiacService.birthCode(owner.birthDate, '.')} 与当时的星核档案共同形成。` : '几何正在从十二个观测节点之间稳定下来。'}</p>
      </div>
      {signature && (
        <div className="zodiac-view-actions">
          <button type="button" onClick={onBack}>返回星图</button>
          <button type="button" data-testid="resonance-return-planet" onClick={onReturnPlanet}>查看 {designation}</button>
        </div>
      )}
    </section>
  )
}
