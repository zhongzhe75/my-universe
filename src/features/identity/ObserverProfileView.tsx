import { useMemo, type CSSProperties } from 'react'
import type { UniverseSnapshot } from '../../core/models/universe'
import type { ComposedPlanetVisualState } from '../../core/daily/planetVisualComposition'
import { identityService } from '../../core/identity/IdentityService'
import { zodiacService } from '../../core/zodiac/ZodiacService'
import { createZodiacFormationSnapshot } from '../../core/zodiac/zodiacFormationSnapshot'
import { BirthConstellationField } from '../../components/space/BirthConstellationField'
import { Planet } from '../planet/Planet'
import { OwnerProfilePanel } from './OwnerProfilePanel'

export function ObserverProfileView({
  snapshot,
  visualState,
  onClose,
  onOpenMap,
  onOpenPlanet,
}: {
  snapshot: UniverseSnapshot
  visualState: ComposedPlanetVisualState
  onClose: () => void
  onOpenMap: () => void
  onOpenPlanet: () => void
}) {
  const owner = snapshot.owner!
  const zodiac = zodiacService.get(owner.zodiacId!)
  const formation = useMemo(() => createZodiacFormationSnapshot(zodiac), [zodiac])
  const created = new Date(owner.createdAt)
  const establishedAt = Number.isNaN(created.getTime())
    ? owner.createdAt
    : created.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
  const spectrumStyle = {
    '--profile-primary-hue': visualState.spectrum.primaryHue,
    '--profile-secondary-hue': visualState.spectrum.secondaryHue,
  } as CSSProperties
  const previewVisual = useMemo<ComposedPlanetVisualState>(() => ({
    ...visualState,
    surfaceMotifs: visualState.surfaceMotifs.map((motif) => ({ ...motif, locationId: undefined })),
    temporal: { ...visualState.temporal, echoes: [], glyphs: [], signal: undefined },
    resonance: { ...visualState.resonance, traces: [], event: undefined },
  }), [visualState])

  return (
    <section className="observer-profile-view" aria-label="观测者档案" data-testid="observer-profile-view" style={spectrumStyle}>
      <header className="observer-profile-header">
        <button type="button" onClick={onClose} aria-label="返回 Planet">← <span>Planet</span></button>
        <small>OBSERVER PROFILE</small>
        <h1>观测者档案</h1>
      </header>

      <article className="observer-identity">
        <span>这个 Universe 属于</span>
        <h2>{owner.displayName}</h2>
        <p>{zodiac.nameEn} · {zodiac.nameZh} {zodiac.symbol}</p>
        <strong>{snapshot.universe.planetState.designation}</strong>
      </article>

      <div className="observer-world-previews">
        <button className="observer-constellation-preview" type="button" onClick={onOpenMap} aria-label="打开出生星图">
          <BirthConstellationField snapshot={formation} phase="edges" />
          <span><small>BIRTH FIELD</small><b>出生星域</b><em>进入星图 ›</em></span>
        </button>
        <div className="observer-planet-preview">
          <Planet compact interactive={false} visualState={previewVisual} designation={snapshot.universe.planetState.designation} surfaceSeed={owner.universeId} zodiacSymbol={zodiac.symbol} stardustShaping={snapshot.stardustShaping} />
          <button className="observer-preview-action" type="button" onClick={onOpenPlanet} aria-label={`返回 ${snapshot.universe.planetState.designation}`}><span><small>OWNER PLANET</small><b>{snapshot.universe.planetState.designation}</b><em>触碰返回 ›</em></span></button>
        </div>
      </div>

      <section className="observer-fingerprint" aria-label="Universe Fingerprint">
        <small>UNIVERSE FINGERPRINT</small>
        <strong>{identityService.fingerprintFor(owner.universeId)}</strong>
        <p>用于在“宇宙相遇”时确认身份。</p>
        <span>建立于 {establishedAt}</span>
      </section>

      <OwnerProfilePanel snapshot={snapshot} />
    </section>
  )
}
