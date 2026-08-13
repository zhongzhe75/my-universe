import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { FutureBeacon, OwnerBirthDate, StarWish } from '../../core/models/universe'
import type { ComposedPlanetVisualState } from '../../core/daily/planetVisualComposition'
import {
  daysUntilReveal,
  localDateString,
  resolveFutureBeaconDate,
  type FutureBeaconDateKind,
} from '../../core/future/FutureBeaconEngine'
import { isStarWishContentVisible } from '../../core/zodiac/starWishEngine'
import { historicalPlanetVisual } from './TemporalExperience'
import { Planet } from './Planet'

interface BeaconDraft {
  dateKind: FutureBeaconDateKind
  customLocalDate?: string
  linkedStarWishId?: string
  note?: string
}

const displayDate = (value: string): string => value.replaceAll('-', '.')
const motionDuration = (milliseconds: number): number => {
  const scale = Math.max(.02, Number(import.meta.env.VITE_MOTION_SCALE ?? '1'))
  return Math.max(48, milliseconds * scale)
}

function optionDate(
  kind: FutureBeaconDateKind,
  now: Date,
  birthDate: Pick<OwnerBirthDate, 'month' | 'day'>,
  custom?: string,
): string {
  try { return localDateString(resolveFutureBeaconDate(kind, now, birthDate, custom)) }
  catch { return '—' }
}

export function FutureBeaconCreator({
  now,
  birthDate,
  wishes,
  currentVisual,
  designation,
  zodiacSymbol,
  onCreate,
  onFinish,
}: {
  now: Date
  birthDate: Pick<OwnerBirthDate, 'month' | 'day'>
  wishes: StarWish[]
  currentVisual: ComposedPlanetVisualState
  designation: string
  zodiacSymbol: string
  onCreate: (draft: BeaconDraft) => void
  onFinish: () => void
}) {
  const [kind, setKind] = useState<FutureBeaconDateKind>('next_birthday')
  const tomorrow = localDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12))
  const [customDate, setCustomDate] = useState(tomorrow)
  const [linkWish, setLinkWish] = useState(false)
  const [note, setNote] = useState('')
  const [phase, setPhase] = useState<'choosing' | 'launching' | 'created'>('choosing')
  const [error, setError] = useState('')
  const timer = useRef<number | null>(null)
  const wish = [...wishes].reverse()[0]

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
  }, [])

  const create = () => {
    try {
      onCreate({
        dateKind: kind,
        ...(kind === 'custom' ? { customLocalDate: customDate } : {}),
        ...(linkWish && wish ? { linkedStarWishId: wish.id } : {}),
        ...(note.trim() ? { note } : {}),
      })
      setError('')
      setPhase('launching')
      timer.current = window.setTimeout(() => setPhase('created'), motionDuration(2_500))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '无法建立这个未来坐标。')
    }
  }

  if (phase !== 'choosing') return <aside className={`future-beacon-experience beacon-launch-phase--${phase}`} data-testid="future-beacon-launch" aria-label="Future Beacon">
    <div className="beacon-launch-scene">
      <Planet compact interactive={false} visualState={currentVisual} designation={designation} zodiacSymbol={zodiacSymbol} />
      <i className="beacon-departing-light" />
      <i className="beacon-destination-star" />
    </div>
    <div className="beacon-launch-copy" aria-live="polite">
      <small>FUTURE LAYER · PRIVATE</small>
      <h2>{phase === 'launching' ? '正在建立时间坐标。' : '未来坐标已建立。'}</h2>
      {phase === 'created' && <button className="temporal-primary-action" type="button" onClick={onFinish}>返回 Planet</button>}
    </div>
  </aside>

  return <aside className="future-beacon-experience beacon-creator" data-testid="future-beacon-creator" aria-label="建立 Future Beacon">
    <button className="temporal-close" type="button" onClick={onFinish} aria-label="关闭未来坐标">×</button>
    <header><small>UNFIXED TIME COORDINATE</small><h2>这枚信标什么时候重新亮起？</h2><p>只需要选择一个未来日期。文字与星愿都可以留空。</p></header>
    <div className="beacon-date-options">
      {([
        ['next_birthday', '下一次生日', '推荐'],
        ['one_month', '一个月以后', ''],
        ['one_year', '一年以后', ''],
        ['custom', '自定义日期', ''],
      ] as const).map(([value, label, badge]) => <label className={kind === value ? 'is-selected' : ''} key={value}>
        <input type="radio" name="beacon-date" value={value} checked={kind === value} onChange={() => setKind(value)} />
        <span><strong>{label}</strong><small>{value === 'custom' ? customDate : displayDate(optionDate(value, now, birthDate))}</small></span>
        {badge && <em>{badge}</em>}
      </label>)}
    </div>
    {kind === 'custom' && <label className="beacon-custom-date"><span>未来日期</span><input type="date" min={tomorrow} value={customDate} onChange={(event) => setCustomDate(event.target.value)} /></label>}
    {wish && <section className="beacon-wish-link">
      <small>检测到一条{wish.status === 'sealed' ? '已封存的' : '已有'}星愿。</small>
      <div><button type="button" className={linkWish ? 'is-selected' : ''} onClick={() => setLinkWish(true)}>与这枚信标连接</button><button type="button" className={!linkWish ? 'is-selected' : ''} onClick={() => setLinkWish(false)}>不连接</button></div>
    </section>}
    <label className="beacon-note"><span>想留给那时候的自己一句什么？ <small>可跳过</small></span><textarea value={note} maxLength={1_000} onChange={(event) => setNote(event.target.value)} /><output>{Array.from(note).length} / 1000</output></label>
    {error && <p className="beacon-error" role="alert">{error}</p>}
    <button className="temporal-primary-action" type="button" onClick={create}>建立时间坐标</button>
    <small className="beacon-private-note">PRIVATE · 日期、记录、星愿与 Snapshot 不进入公开档案</small>
  </aside>
}

export function FutureBeaconViewer({
  beacon,
  wish,
  now,
  currentLocalDate,
  designation,
  zodiacSymbol,
  onOpen,
  onClose,
}: {
  beacon: FutureBeacon
  wish?: StarWish
  now: Date
  currentLocalDate: string
  designation: string
  zodiacSymbol: string
  onOpen: () => boolean
  onClose: () => void
}) {
  const [openedLocally, setOpenedLocally] = useState(false)
  const historicalVisual = useMemo(() => historicalPlanetVisual(beacon.sourcePlanetSnapshot), [beacon.sourcePlanetSnapshot])
  const opened = beacon.state === 'opened' || openedLocally
  const arrived = beacon.state === 'arrived'
  const remainingDays = daysUntilReveal(beacon, now)
  const revealDate = localDateString(new Date(beacon.revealAt))
  const wishVisible = wish ? isStarWishContentVisible(wish, currentLocalDate) : false

  return <aside className={`future-beacon-experience beacon-viewer beacon-state--${beacon.state}`} data-testid="future-beacon-viewer" aria-label="Future Beacon">
    <button className="temporal-close" type="button" onClick={onClose} aria-label="关闭 Future Beacon">×</button>
    {!opened && <div className="beacon-distance-card">
      <i className="beacon-fixed-star" style={{ '--beacon-angle': `${beacon.coordinate.angle}deg` } as CSSProperties} />
      <small>FUTURE COORDINATE · PRIVATE</small>
      <h2>{arrived ? '未来坐标已经抵达。' : `距离重新观测还有 ${remainingDays} 天`}</h2>
      <time>{displayDate(revealDate)}</time>
      <p>这不是实时倒计时。信标只在日期抵达时改变状态。</p>
      {arrived && <button className="temporal-primary-action" type="button" onClick={() => { if (onOpen()) setOpenedLocally(true) }}>重新观测这枚信标</button>}
    </div>}
    {opened && <div className="beacon-opened-view">
      <small>THEN / {displayDate(beacon.createdLocalDate)}</small>
      <h2>这是建立信标时的 Planet。</h2>
      <div className="beacon-historical-planet"><Planet compact interactive={false} visualState={historicalVisual} designation={`${designation} · 当时`} zodiacSymbol={zodiacSymbol} /></div>
      <dl><div><dt>创建日期</dt><dd>{displayDate(beacon.createdLocalDate)}</dd></div><div><dt>重新观测</dt><dd>{displayDate(revealDate)}</dd></div></dl>
      {beacon.note && <blockquote>{beacon.note}</blockquote>}
      {wish && <section className="beacon-linked-wish"><small>LINKED STAR WISH</small>{wishVisible ? <p>{wish.content}</p> : <p>一条已封存的星愿。其揭示规则仍未允许查看。</p>}</section>}
      <button className="temporal-primary-action" type="button" onClick={onClose}>回到现在</button>
    </div>}
    <small className="beacon-private-note">PRIVATE · 不进入好友 Planet 或 Encounter Payload</small>
  </aside>
}
