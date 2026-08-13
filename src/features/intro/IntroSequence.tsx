import { useEffect, useMemo, useState } from 'react'
import { content } from '../../content'
import { Planet } from '../planet/Planet'
import type { OwnerProfile } from '../../core/models/universe'
import { zodiacService } from '../../core/zodiac/ZodiacService'
import { identityService } from '../../core/identity/IdentityService'

const stageTimes = [0, 1200, 3000, 5800, 7900, 9900, 12100, 14500, 16900, 19400]

function getMotionScale(): number {
  const configured = Number(import.meta.env.VITE_MOTION_SCALE ?? '1')
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  return Math.max(0.02, configured * (reduced ? 0.28 : 1))
}

export function IntroSequence({ owner, onComplete, onStageChange }: { owner: OwnerProfile; onComplete: () => void; onStageChange: (stage: number) => void }) {
  const [stage, setStage] = useState(0)
  const timings = useMemo(() => stageTimes.map((time) => time * getMotionScale()), [])
  const zodiac = zodiacService.get(owner.zodiacId!)
  const birthCode = zodiacService.birthCode(owner.birthDate, '.')
  const designation = zodiacService.planetDesignation(owner.birthDate)

  useEffect(() => {
    const timers = timings.slice(1).map((delay, index) => window.setTimeout(() => {
      const nextStage = index + 1
      if (nextStage === timings.length - 1) onComplete()
      else setStage(nextStage)
    }, delay))
    return () => timers.forEach(window.clearTimeout)
  }, [onComplete, timings])

  useEffect(() => onStageChange(stage), [onStageChange, stage])

  return (
    <section className={`intro-sequence intro-stage-${stage}`} data-testid="intro-sequence" aria-live="polite">
      <div className="intro-copy intro-copy--connection">
        {stage === 3 && <p>{content.intro.connecting}</p>}
        {stage === 4 && <p>{content.intro.bodyDetected}</p>}
      </div>
      <div className={`intro-planet${stage >= 5 ? ' is-visible' : ''}`}>
        <Planet compact interactive={false} designation={designation} zodiacSymbol={zodiac.symbol} />
      </div>
      <div className="intro-copy intro-copy--identity">
        {stage === 6 && <><small>星体编号</small><strong>{birthCode}</strong><p>{content.intro.confirming}</p></>}
        {stage === 7 && <><p>{content.intro.confirmed}</p><small>{content.intro.observerCount}</small></>}
      </div>
      <div className={`intro-title${stage === 8 ? ' is-visible' : ''}`}>
        <small>UNIVERSE / {identityService.fingerprintFor(owner.universeId)}</small>
        <h1>{content.intro.title}</h1>
        <span aria-hidden="true" />
      </div>
    </section>
  )
}
