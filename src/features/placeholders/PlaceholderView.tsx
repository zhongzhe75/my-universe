import type { UniverseView } from '../../components/navigation/OrbitNavigation'
import { content } from '../../content'

const viewCopy: Record<Exclude<UniverseView, 'planet'>, { index: string; title: string; message: string }> = {
  map: { index: 'SECTOR 01', title: '星图', message: content.placeholders.map },
  phenomena: { index: 'SECTOR 02', title: '天象', message: content.placeholders.phenomena },
  records: { index: 'SECTOR 04', title: '观测记录', message: content.placeholders.records },
}

export function PlaceholderView({ view }: { view: Exclude<UniverseView, 'planet'> }) {
  const copy = viewCopy[view]
  return (
    <section className={`placeholder-view placeholder-view--${view}`} data-testid={`${view}-view`}>
      <div className="placeholder-symbol" aria-hidden="true">
        <span /><span /><span /><i />
      </div>
      <small>{copy.index}</small>
      <h2>{copy.title}</h2>
      <div className="placeholder-coordinate"><span>--</span><i /><span>--</span></div>
      <p>{copy.message}</p>
    </section>
  )
}
