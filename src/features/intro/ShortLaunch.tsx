import { useEffect, useMemo, useState } from 'react'
import { Planet } from '../planet/Planet'
import type { OwnerProfile } from '../../core/models/universe'
import { identityService } from '../../core/identity/IdentityService'
import { zodiacService } from '../../core/zodiac/ZodiacService'

export function ShortLaunch({ owner, onComplete }: { owner: OwnerProfile; onComplete: () => void }) {
  const scale = useMemo(() => Math.max(0.03, Number(import.meta.env.VITE_MOTION_SCALE ?? '1')), [])
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const reveal = window.setTimeout(() => setVisible(true), 320 * scale)
    const finish = window.setTimeout(onComplete, 1900 * scale)
    return () => {
      window.clearTimeout(reveal)
      window.clearTimeout(finish)
    }
  }, [onComplete, scale])

  return (
    <section className={`short-launch${visible ? ' is-visible' : ''}`} data-testid="short-launch">
      <Planet compact interactive={false} designation={zodiacService.planetDesignation(owner.birthDate)} zodiacSymbol={zodiacService.get(owner.zodiacId!).symbol} />
      <small>UNIVERSE / {identityService.fingerprintFor(owner.universeId)}</small>
    </section>
  )
}
