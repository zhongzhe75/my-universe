import { useMemo } from 'react'
import type { UniverseSnapshot } from '../../core/models/universe'
import { freeStardust, MICRO_SATELLITE_LIMIT, MICRO_SATELLITE_MINIMUM } from '../../core/planet/StardustShapingEngine'
import { createZodiacFormationSnapshot } from '../../core/zodiac/zodiacFormationSnapshot'
import { zodiacService } from '../../core/zodiac/ZodiacService'
import { universeRepository } from '../../core/repository'
import { SecondaryPageHeader } from '../../components/navigation/SecondaryPageHeader'
import type { ComposedPlanetVisualState } from '../../core/daily/planetVisualComposition'
import { BirthConstellationField } from '../../components/space/BirthConstellationField'
import { Planet } from './Planet'

const labels = {
  constellation_star: 'Birth Star Focus',
  surface_glow: '地表微光',
  dust_ring: '外围星尘',
  micro_satellite: '微星',
} as const

export function StardustShapingExperience({
  snapshot,
  visualState,
  designation,
  zodiacSymbol,
  onClose,
}: {
  snapshot: UniverseSnapshot
  visualState: ComposedPlanetVisualState
  designation: string
  zodiacSymbol: string
  onClose: () => void
}) {
  const owner = snapshot.owner!
  const formation = useMemo(() => createZodiacFormationSnapshot(zodiacService.get(owner.zodiacId!)), [owner.zodiacId])
  const free = freeStardust(snapshot.universe.stardust, snapshot.stardustShaping)
  const ring = snapshot.stardustShaping.allocations.filter((item) => item.targetType === 'dust_ring')
  const focusVisual = useMemo<ComposedPlanetVisualState>(() => ({
    ...visualState,
    surfaceMotifs: visualState.surfaceMotifs.map((motif) => ({ ...motif, locationId: undefined })),
    dailyDistantLight: 0,
    dailyMeteorActivity: 0,
    eventState: 'none',
    recoveredStardustGlow: 0,
    temporal: { ...visualState.temporal, enabled: false, echoes: [], glyphs: [], signal: undefined },
    resonance: { ...visualState.resonance, enabled: false, traces: [], event: undefined },
  }), [visualState])

  const allocate = (targetType: 'constellation_star' | 'dust_ring' | 'micro_satellite', amount: number, targetId?: string) => {
    universeRepository.allocateStardust({ targetType, amount, targetId, isPublic: true })
  }

  return <section className="stardust-shaping-experience" aria-label="星尘塑形">
    <SecondaryPageHeader
      backLabel="返回星球"
      eyebrow="STARDUST SHAPING"
      title="星尘塑形"
      description="把收集到的星尘重新聚集到你的世界中；任何聚集都可以完整解聚。"
      onBack={onClose}
    />
    <div className="stardust-balance"><span>星尘 · {snapshot.universe.stardust}</span><strong>可用星尘 · {free}</strong></div>
    <div className="stardust-focus-stage" data-testid="stardust-focus-stage" aria-label="当前 Planet 与星尘塑形目标">
      <div className="stardust-focus-birth-field" aria-hidden="true"><BirthConstellationField snapshot={formation} phase="background" /></div>
      <Planet
        compact
        interactive={false}
        visualState={focusVisual}
        designation={designation}
        surfaceSeed={owner.universeId}
        zodiacSymbol={zodiacSymbol}
        stardustShaping={snapshot.stardustShaping}
      />
      <span><small>FOCUS FIELD</small><b>只显示当前塑形层</b></span>
    </div>
    <article>
      <small>BIRTH STAR FOCUS</small><h3>出生星域强调点</h3><p>选择一颗主星，形成只属于当前 Formation 的微光强调。</p>
      <div className="birth-star-focus-list">{formation.primaryStars.map((starIndex) => <button type="button" key={starIndex} disabled={free < 18} onClick={() => allocate('constellation_star', Math.min(24, free), `primary:${starIndex}`)}>主星 {starIndex + 1}</button>)}</div>
    </article>
    <article>
      <small>DUST RING</small><h3>外围星尘</h3><p>{ring.length ? '外围已经形成一条克制的星尘带。' : '让少量星尘沿 Planet 外围稳定移动。'}</p>
      <button type="button" disabled={free < 24} onClick={() => allocate('dust_ring', Math.min(36, free))}>聚集 {Math.min(36, free)} 星尘</button>
    </article>
    <article>
      <small>MICRO SATELLITE</small><h3>凝聚微星</h3><p>最低聚集量 {MICRO_SATELLITE_MINIMUM}，最多 {MICRO_SATELLITE_LIMIT} 颗；它仍然可以完整解聚。</p>
      <button type="button" disabled={free < MICRO_SATELLITE_MINIMUM || snapshot.stardustShaping.microSatellites.length >= MICRO_SATELLITE_LIMIT} onClick={() => allocate('micro_satellite', MICRO_SATELLITE_MINIMUM)}>凝聚微星</button>
    </article>
    {snapshot.stardustShaping.allocations.length > 0 && <article className="stardust-distribution"><small>当前星尘分布</small>{snapshot.stardustShaping.allocations.map((allocation) => <div key={allocation.id}><span>{labels[allocation.targetType]} · {allocation.amount}</span><button type="button" onClick={() => universeRepository.releaseStardustAllocation(allocation.id)}>解聚</button></div>)}</article>}
  </section>
}
