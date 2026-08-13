import type { PropsWithChildren } from 'react'
import { StarField } from './StarField'
import { BirthConstellationField, type BirthConstellationPhase } from './BirthConstellationField'
import type { ZodiacFormationSnapshot } from '../../core/zodiac/zodiacFormationSnapshot'
import type { BirthConstellationFieldTuning } from './BirthConstellationField'

export function SpaceBackdrop({ children, birthConstellation, constellationPhase = 'dormant', constellationTuning }: PropsWithChildren<{
  birthConstellation?: ZodiacFormationSnapshot
  constellationPhase?: BirthConstellationPhase
  constellationTuning?: BirthConstellationFieldTuning
}>) {
  return (
    <main className="space-backdrop">
      <div className="nebula nebula--one" aria-hidden="true" />
      <div className="nebula nebula--two" aria-hidden="true" />
      <StarField />
      {birthConstellation && <BirthConstellationField snapshot={birthConstellation} phase={constellationPhase} tuning={constellationTuning} />}
      <div className="space-vignette" aria-hidden="true" />
      {children}
      <div className="portrait-notice" role="status">
        <span>请将设备转回竖屏</span>
        <small>Planet 的观测方向以竖屏校准</small>
      </div>
    </main>
  )
}
