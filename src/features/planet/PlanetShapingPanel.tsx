import { useMemo, useState, type CSSProperties } from 'react'
import { surfaceMotifConfig, surfaceMotifs } from '../../content/planetPersonalization'
import type { ComposedPlanetVisualState, RenderedSurfaceMotif } from '../../core/daily/planetVisualComposition'
import type { PlanetLocation, SurfaceMotifId, UniverseSnapshot } from '../../core/models/universe'
import { generateSurfaceMotifSelection } from '../../core/planet/surfaceEngine'
import { universeRepository } from '../../core/repository'
import { Planet } from './Planet'
import { SecondaryPageHeader } from '../../components/navigation/SecondaryPageHeader'

export type PlanetShapingScreen = 'spectrum' | 'surface' | 'anchors' | 'anchor'

function surfacePreview(
  snapshot: UniverseSnapshot,
  selectedIds: SurfaceMotifId[],
): RenderedSurfaceMotif[] {
  const ownerId = snapshot.owner!.universeId
  return selectedIds.map((id) => {
    const existing = snapshot.planetPersonalization.surfaceMotifs.find((item) => item.motifId === id)
    const selection = existing ?? generateSurfaceMotifSelection(ownerId, id, 'preview')
    return { id, ...selection.coordinate, visual: selection.visual }
  })
}

export function PlanetShapingPanel({
  snapshot,
  visualState,
  initialScreen,
  initialAnchorId,
  designation,
  zodiacSymbol,
  onClose,
}: {
  snapshot: UniverseSnapshot
  visualState: ComposedPlanetVisualState
  initialScreen: PlanetShapingScreen
  initialAnchorId?: string
  designation: string
  zodiacSymbol: string
  onClose: () => void
}) {
  const [screen, setScreen] = useState<PlanetShapingScreen>(initialScreen)
  const [anchorId, setAnchorId] = useState(initialAnchorId)
  const openAnchor = (id: string) => { setAnchorId(id); setScreen('anchor') }
  const screenIdentity = screen === 'spectrum'
    ? { eyebrow: 'PLANET SPECTRUM', title: '星球色谱', description: '选择并保留这颗星球的环境色谱。' }
    : screen === 'surface'
      ? { eyebrow: 'PLANET SURFACE', title: '地表观测', description: '选择希望稳定存在于这颗星球上的地表意象。' }
      : { eyebrow: 'PLANET DETAIL', title: '星球档案', description: '查看已经确认的地表、色谱与本地点位。' }

  return (
    <section className="planet-shaping-panel" data-testid="planet-shaping-panel">
      <SecondaryPageHeader backLabel="返回星球" eyebrow={screenIdentity.eyebrow} title={screenIdentity.title} description={screenIdentity.description} onBack={onClose} compact />
      {screen === 'spectrum' && <SpectrumObservation snapshot={snapshot} visualState={visualState} designation={designation} zodiacSymbol={zodiacSymbol} onSaved={onClose} />}
      {screen === 'surface' && <SurfaceObservation snapshot={snapshot} visualState={visualState} designation={designation} zodiacSymbol={zodiacSymbol} onSaved={onClose} />}
      {screen === 'anchors' && <AnchorDirectory snapshot={snapshot} onAnchor={openAnchor} onSpectrum={() => setScreen('spectrum')} onSurface={() => setScreen('surface')} />}
      {screen === 'anchor' && anchorId && <AnchorDetail location={snapshot.planetLocations.find((item) => item.id === anchorId)} onBack={() => setScreen('anchors')} />}
    </section>
  )
}

function SpectrumObservation({ snapshot, visualState, designation, zodiacSymbol, onSaved }: {
  snapshot: UniverseSnapshot
  visualState: ComposedPlanetVisualState
  designation: string
  zodiacSymbol: string
  onSaved: () => void
}) {
  const candidates = useMemo(() => universeRepository.getSpectrumCandidates(), [snapshot.owner?.universeId, snapshot.owner?.zodiacId, snapshot.signatures])
  const currentId = snapshot.planetPersonalization.spectrum?.spectrum.id
  const currentIndex = Math.max(0, candidates.findIndex((item) => item.id === currentId))
  const [index, setIndex] = useState(currentIndex)
  const candidate = candidates[index]
  const preview = { ...visualState, spectrum: candidate }
  const move = (delta: number) => setIndex((value) => (value + delta + candidates.length) % candidates.length)

  return (
    <div className="spectrum-observation" data-testid="spectrum-observation">
      <header><small>SPECTRUM OBSERVATION</small><h2>色谱观测</h2><p>左右移动观测环，Planet 会保留在这里。</p></header>
      <div className="spectrum-stage">
        <button type="button" onClick={() => move(-1)} aria-label="上一种光谱">‹</button>
        <Planet interactive={false} visualState={preview} designation={designation} surfaceSeed={snapshot.owner!.universeId} zodiacSymbol={zodiacSymbol} />
        <button type="button" onClick={() => move(1)} aria-label="下一种光谱">›</button>
      </div>
      <div className="spectrum-reading" aria-live="polite">
        <small>{String(index + 1).padStart(2, '0')} / 03</small>
        <h3>{candidate.label}</h3>
        <div>{candidates.map((item, itemIndex) => <i key={item.id} className={itemIndex === index ? 'is-active' : ''} />)}</div>
      </div>
      <div className="shaping-actions">
        <button type="button" data-testid="keep-spectrum" onClick={() => { universeRepository.stabilizeSpectrum(candidate, index); onSaved() }}>保留这一种光</button>
        <button className="quiet-action" type="button" onClick={() => { universeRepository.stabilizeSpectrum(null); onSaved() }}>保留当前状态</button>
      </div>
    </div>
  )
}

function SurfaceObservation({ snapshot, visualState, designation, zodiacSymbol, onSaved }: {
  snapshot: UniverseSnapshot
  visualState: ComposedPlanetVisualState
  designation: string
  zodiacSymbol: string
  onSaved: () => void
}) {
  const [selected, setSelected] = useState<SurfaceMotifId[]>(snapshot.planetPersonalization.surfaceMotifs.map((item) => item.motifId).slice(0, 3))
  const [limitNotice, setLimitNotice] = useState(false)
  const motifs = useMemo(() => surfacePreview(snapshot, selected), [snapshot, selected])
  const preview = { ...visualState, surfaceMotifs: motifs, surfaceInitialized: true }
  const toggle = (id: SurfaceMotifId) => {
    setSelected((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id)
      if (current.length >= 3) { setLimitNotice(true); return current }
      setLimitNotice(false)
      return [...current, id]
    })
  }

  return (
    <div className="surface-observation" data-testid="surface-observation">
      <header><small>SURFACE OBSERVATION</small><h2>如果这是你的星球，<br />你希望这里存在什么？</h2><p>这些只是你想留在 Planet 上的环境。最多选择三个，也可以一个都不选。</p></header>
      <div className="surface-preview"><Planet interactive={false} compact visualState={preview} designation={designation} surfaceSeed={snapshot.owner!.universeId} zodiacSymbol={zodiacSymbol} /></div>
      <div className="surface-motif-grid">
        {surfaceMotifs.map((motif) => {
          const active = selected.includes(motif.id)
          return <button type="button" key={motif.id} className={active ? 'is-selected' : ''} aria-pressed={active} onClick={() => toggle(motif.id)}><i /><span>{motif.label}</span></button>
        })}
      </div>
      <p className={`surface-limit${limitNotice ? ' is-visible' : ''}`}>最多保留三个地表意象。</p>
      <div className="shaping-actions">
        <button type="button" data-testid="keep-surface" onClick={() => { universeRepository.setSurfaceMotifs(selected); onSaved() }}>{selected.length ? '保留这些地表' : '保持未知地表'}</button>
        <small>{selected.length} / 3</small>
      </div>
    </div>
  )
}

function AnchorDirectory({ snapshot, onAnchor, onSpectrum, onSurface }: {
  snapshot: UniverseSnapshot
  onAnchor: (id: string) => void
  onSpectrum: () => void
  onSurface: () => void
}) {
  const anchors = snapshot.planetLocations.filter((item) => item.kind === 'surface_anchor')
  return (
    <div className="anchor-directory" data-testid="anchor-directory">
      <header><small>CONFIRMED SURFACE</small><h2>已确认地表</h2><p>{anchors.length ? '这些区域稳定存在于当前 Planet。' : '当前地表保持未知。'}</p></header>
      <div className="anchor-list">
        {anchors.map((anchor) => <button type="button" key={anchor.id} onClick={() => onAnchor(anchor.id)}><i /><span><b>{anchor.localName || anchor.label}</b><small>{anchor.motifId ? surfaceMotifConfig(anchor.motifId).label : '地表'} · 地表信号稳定</small></span><em>›</em></button>)}
      </div>
      <div className="anchor-directory-actions"><button type="button" onClick={onSurface}>重新观测地表</button><button type="button" onClick={onSpectrum}>重新观测色谱</button></div>
    </div>
  )
}

function AnchorDetail({ location, onBack }: { location?: PlanetLocation; onBack: () => void }) {
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(location?.localName ?? '')
  if (!location?.motifId) return <div className="anchor-detail"><p>地表信号暂时不可用。</p><button type="button" onClick={onBack}>返回</button></div>
  const motif = surfaceMotifConfig(location.motifId)
  return (
    <div className="anchor-detail" data-testid="anchor-detail" style={{ '--anchor-detail-hue': location.longitude + 220 } as CSSProperties}>
      <button type="button" className="anchor-back" onClick={onBack}>‹ 已确认地表</button>
      <i className={`anchor-detail-signal anchor-detail-signal--${location.motifId.replace('_', '-')}`} />
      <small>SURFACE ANCHOR</small>
      <h2>{location.localName || motif.defaultLocationLabel}</h2>
      <p>地表信号稳定。</p>
      <dl><div><dt>意象</dt><dd>{motif.label}</dd></div><div><dt>坐标</dt><dd>{location.latitude.toFixed(2)} / {location.longitude.toFixed(2)}</dd></div><div><dt>公开状态</dt><dd>仅本地</dd></div></dl>
      {!renaming ? <button className="anchor-rename" type="button" onClick={() => setRenaming(true)}>为这里命名</button> : <div className="anchor-rename-form"><input autoFocus maxLength={30} aria-label="地点名称" value={name} onChange={(event) => setName(event.target.value)} placeholder={motif.defaultLocationLabel} /><small>{Array.from(name).length} / 30</small><div><button type="button" onClick={() => setRenaming(false)}>取消</button><button type="button" onClick={() => { universeRepository.renameSurfaceAnchor(location.id, name); setRenaming(false) }}>保存名称</button></div></div>}
      <p className="anchor-privacy-note">名称只保存在这颗 Planet，不会进入好友公开快照。</p>
    </div>
  )
}
