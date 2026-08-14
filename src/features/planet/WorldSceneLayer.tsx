import type { CSSProperties } from 'react'
import type { WorldSceneElement } from '../../core/world/WorldSceneOrchestrator'

export function WorldSceneLayer({ elements, onActivate, showScores }: { elements: WorldSceneElement[]; onActivate: (element: WorldSceneElement) => void; showScores?: boolean }) {
  return <div className="world-scene-layer" aria-label="当前世界信号">
    {elements.map((element) => <button type="button" key={element.id} className={`world-scene-element world-scene-element--${element.type}`} data-world-priority={element.priority} style={{ '--world-x': `${element.position.x}%`, '--world-y': `${element.position.y}%`, '--world-priority': element.priority / 100 } as CSSProperties} onClick={() => onActivate(element)} aria-label={element.type === 'daily_celestial' ? '进入异常轨迹' : element.label}>
      <i /><span>{element.label}</span>{showScores && <small>{element.priority}</small>}
    </button>)}
  </div>
}
