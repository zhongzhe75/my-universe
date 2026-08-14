import { useState } from 'react'
import { useUniverse } from '../../core/state/useUniverse'
import type { CelestialEvent, UniverseMomentSource } from '../../core/models/universe'
import { dateService } from '../../services/date/DateService'
import { zodiacService } from '../../core/zodiac/ZodiacService'

type TimelineKind = 'celestial' | 'event' | 'structure' | 'shaping' | 'signal' | 'encounter' | 'wish'

interface TimelineEntry {
  id: string
  localDate: string
  kind: TimelineKind
  label: string
  text: string
  echoId?: string
  significant?: boolean
}

const eventTypeLabels: Record<CelestialEvent['type'], string> = {
  stardust: '星尘回收',
  message: '信号记录',
  micro_mission: '微型轨迹',
  gift_token: '现实信物',
  artifact: '宇宙物件',
}

const momentKinds: Partial<Record<UniverseMomentSource, TimelineKind>> = {
  calibration_complete: 'structure',
  zodiac_resonance: 'structure',
  spectrum_stabilized: 'structure',
  surface_anchored: 'structure',
  universe_core_stabilized: 'structure',
  first_stardust_shaping: 'shaping',
  first_micro_satellite: 'shaping',
  first_planet_resonance: 'signal',
  first_future_beacon: 'signal',
  future_beacon_opened: 'signal',
  unknown_coordinate_stabilized: 'signal',
  star_wish_initialized: 'wish',
  star_wish_created: 'wish',
  encounter: 'encounter',
}

const categoryLabels: Record<TimelineKind, string> = {
  celestial: '天象', event: '回收信号', structure: '结构形成', shaping: '塑形变化', signal: '重要时刻', encounter: '宇宙相遇', wish: '星愿',
}

function eventSummary(event: CelestialEvent): string {
  const residual = event.residualStardust ? `，并留下 ${event.residualStardust} 星尘残留` : ''
  if (event.type === 'stardust') return `回收 ${event.stardustAmount ?? 0} 星尘${residual}。`
  return `${event.description}${residual}。`
}

function dayLabel(localDate: string, today: string): string {
  if (localDate === today) return '今天'
  const current = new Date(`${today}T12:00:00`)
  const target = new Date(`${localDate}T12:00:00`)
  if (Math.round((current.getTime() - target.getTime()) / 86_400_000) === 1) return '昨天'
  return localDate.replaceAll('-', '.')
}

const TIMELINE_PAGE_SIZE = 40

export function ObservationRecordsView({ onOpenEcho }: { onOpenEcho?: (echoId: string) => void } = {}) {
  const snapshot = useUniverse()
  const [visibleCount, setVisibleCount] = useState(TIMELINE_PAGE_SIZE)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set())
  const owner = snapshot.owner!
  const today = dateService.toLocalDateString()
  const entries: TimelineEntry[] = []

  snapshot.dailyObservations.filter((item) => item.firstViewedAt).forEach((observation) => {
    entries.push({ id: observation.id, localDate: observation.localDate, kind: 'celestial', label: '当天的主要信号', text: observation.primarySignal })
    const event = snapshot.celestialEvents.find((item) => item.observationId === observation.id)
    if (event?.status === 'recovered') entries.push({
      id: event.id, localDate: observation.localDate, kind: 'event',
      label: eventTypeLabels[event.type], text: eventSummary(event), significant: event.level === 'III' || event.level === 'OMEGA',
    })
  })

  snapshot.universeMoments.forEach((moment) => {
    const kind = momentKinds[moment.sourceType]
    if (!kind) return
    const echo = snapshot.universeEchoes.find((item) => item.momentId === moment.id && item.state === 'revealed')
    entries.push({ id: moment.id, localDate: moment.localDate, kind, label: moment.title.replace(/。$/, ''), text: moment.summary, echoId: echo?.id, significant: kind === 'structure' || kind === 'encounter' || kind === 'signal' })
  })

  snapshot.universeEchoes.filter((echo) => echo.state === 'revealed' && echo.revealedAt).forEach((echo) => {
    const moment = snapshot.universeMoments.find((item) => item.id === echo.momentId)
    entries.push({
      id: `timeline:${echo.id}`,
      localDate: dateService.toLocalDateString(new Date(echo.revealedAt!)),
      kind: 'signal',
      label: '发现一段旧回声',
      text: moment ? `来自「${moment.title.replace(/。$/, '')}」的历史信号已经可以重访。` : '一段属于这颗 Planet 的历史信号已经可以重访。',
      echoId: echo.id,
      significant: true,
    })
  })

  snapshot.hiddenSignals.filter((signal) => signal.state === 'decoded' && signal.decodedAt).forEach((signal) => entries.push({
    id: `timeline:${signal.id}`,
    localDate: dateService.toLocalDateString(new Date(signal.decodedAt!)),
    kind: 'signal',
    label: '解析一条隐藏信号',
    text: '信号携带的 Echo Fragment 已经稳定在 Planet 地表。',
  }))

  snapshot.encounters.history.forEach((record) => {
    if (entries.some((entry) => entry.id.includes(record.id))) return
    const peer = snapshot.peers.find((item) => item.peerUniverseId === record.peerUniverseId)
    const name = peer ? (peer.localMetadata.localRemark || peer.remoteProfile.displayName || peer.remoteProfile.universeFingerprint) : '另一个宇宙'
    entries.push({
      id: record.id,
      localDate: dateService.toLocalDateString(new Date(record.occurredAt)),
      kind: 'encounter',
      label: record.kind === 'relationship_established' ? '建立新的关系轨道' : '关系轨道发生变化',
      text: record.kind === 'relationship_established' ? `与 ${name} 建立了一条本地轨道。` : `与 ${name} 的轨道资料已经更新。`,
    })
  })

  const uniqueEntries = [...new Map(entries.map((entry) => [entry.id, entry])).values()]
    .sort((left, right) => right.localDate.localeCompare(left.localDate) || left.id.localeCompare(right.id))
  const visibleEntries = uniqueEntries.slice(0, visibleCount)
  const grouped = [...new Set(visibleEntries.map((entry) => entry.localDate))]
    .sort((left, right) => right.localeCompare(left))
    .map((localDate) => ({ localDate, entries: visibleEntries.filter((entry) => entry.localDate === localDate) }))
  const structureCount = uniqueEntries.filter((entry) => entry.kind === 'structure').length
  const changeCount = uniqueEntries.filter((entry) => entry.kind === 'shaping' || entry.kind === 'signal' || entry.kind === 'encounter').length
  const toggleEntry = (id: string) => setExpandedIds((current) => {
    const next = new Set(current)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })

  return (
    <section className="observation-records" data-testid="records-view">
      <header>
        <small>TIME TRACK / {zodiacService.birthCode(owner.birthDate, '')}</small>
        <h1>时间星轨</h1>
        <p>沿着轨迹往回走，查看这个 Universe 曾经发生的变化。</p>
        {uniqueEntries.length > 0 && <div className="records-summary" aria-label="时间线摘要"><span>结构形成 · {structureCount}</span><i /><span>重要变化 · {changeCount}</span></div>}
      </header>
      {grouped.length === 0 ? (
        <div className="records-empty"><i /><h2>当前观测记录不足</h2><p>第一次天象、结构形成或世界变化会出现在这里。</p></div>
      ) : (
        <div className="observation-timeline">
          {grouped.map((group) => (
            <article key={group.localDate} data-testid={`record-${group.localDate}`}>
              <header><strong>{dayLabel(group.localDate, today)}</strong><time>{group.localDate.replaceAll('-', '.')}</time></header>
              {group.entries.map((entry) => (
                <div key={entry.id} className={`timeline-entry timeline-entry--${entry.kind}${entry.significant ? ' is-significant' : ''}${expandedIds.has(entry.id) ? ' is-expanded' : ''}`} data-record-category={categoryLabels[entry.kind]}>
                  <i className="timeline-glyph" aria-hidden="true" />
                  <div>
                    <button className="timeline-entry-summary" type="button" onClick={() => toggleEntry(entry.id)} aria-expanded={expandedIds.has(entry.id)}>
                      <span><small>{categoryLabels[entry.kind]}{entry.echoId ? ' · 回声标记' : ''}</small><h2>{entry.label}</h2></span><em aria-hidden="true">⌄</em>
                    </button>
                    {expandedIds.has(entry.id) && <div className="timeline-entry-detail"><p>{entry.text}</p>{entry.echoId && onOpenEcho && <button type="button" onClick={() => onOpenEcho(entry.echoId!)}>重访这段回声 ›</button>}</div>}
                  </div>
                </div>
              ))}
            </article>
          ))}
        </div>
      )}
      {visibleCount < uniqueEntries.length && <button className="timeline-load-more" type="button" onClick={() => setVisibleCount((count) => count + TIMELINE_PAGE_SIZE)}>继续沿星轨向过去 · 还有 {uniqueEntries.length - visibleCount} 条</button>}
      {(snapshot.collections.artifacts.length > 0 || snapshot.collections.giftTokens.length > 0) && (
        <footer className="record-collection">
          <small>已经回收的宇宙物件</small>
          {[...snapshot.collections.artifacts, ...snapshot.collections.giftTokens].map((item) => <div key={item.id}><i /><span>{item.title}</span></div>)}
        </footer>
      )}
    </section>
  )
}
