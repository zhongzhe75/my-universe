export type UniverseView = 'map' | 'phenomena' | 'planet' | 'records'

interface NavigationItem {
  id: UniverseView
  label: string
  glyph: 'constellation' | 'orbit' | 'planet' | 'track'
}

const items: NavigationItem[] = [
  { id: 'map', label: '星图', glyph: 'constellation' },
  { id: 'phenomena', label: '天象', glyph: 'orbit' },
  { id: 'planet', label: '星球', glyph: 'planet' },
  { id: 'records', label: '观测记录', glyph: 'track' },
]

function Glyph({ kind }: { kind: NavigationItem['glyph'] }) {
  if (kind === 'constellation') return <svg viewBox="0 0 28 28"><path d="m5 19 6-10 6 5 6-8"/><circle cx="5" cy="19" r="1.5"/><circle cx="11" cy="9" r="1.5"/><circle cx="17" cy="14" r="1.5"/><circle cx="23" cy="6" r="1.5"/></svg>
  if (kind === 'orbit') return <svg viewBox="0 0 28 28"><ellipse cx="14" cy="14" rx="11" ry="5" transform="rotate(-24 14 14)"/><circle cx="14" cy="14" r="2"/><circle cx="23" cy="9" r="1.5"/></svg>
  if (kind === 'planet') return <svg viewBox="0 0 28 28"><circle cx="14" cy="14" r="7"/><path d="M3 17c4 2 18-2 22-7"/></svg>
  return <svg viewBox="0 0 28 28"><path d="M6 5v12c0 4 3 6 7 6s7-3 7-7V8"/><circle cx="6" cy="5" r="1.5"/><circle cx="20" cy="8" r="1.5"/><path d="m16 4 4 4-4 4"/></svg>
}

export function OrbitNavigation({
  active,
  onChange,
  phenomenaSignal = false,
}: {
  active: UniverseView
  onChange: (view: UniverseView) => void
  phenomenaSignal?: boolean
}) {
  return (
    <nav className="orbit-navigation" aria-label="宇宙坐标">
      <div className="orbit-navigation-line" aria-hidden="true" />
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={active === item.id ? 'is-active' : ''}
          aria-label={item.label}
          aria-current={active === item.id ? 'page' : undefined}
          onClick={() => onChange(item.id)}
        >
          <Glyph kind={item.glyph} />
          <span>{item.label}</span>
          {item.id === 'phenomena' && phenomenaSignal && <i className="navigation-signal" aria-label="今日天象尚未观测" />}
        </button>
      ))}
    </nav>
  )
}
