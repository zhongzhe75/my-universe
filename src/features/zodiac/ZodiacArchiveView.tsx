import { useMemo, useState } from 'react'
import { resonanceKindCopy } from '../../content/zodiac'
import type { ResonanceComparison, ZodiacId } from '../../core/models/universe'
import { zodiacService } from '../../core/zodiac/ZodiacService'

const elementNames = { fire: '火象', earth: '土象', air: '风象', water: '水象' }
const modalityNames = { cardinal: '基本宫', fixed: '固定宫', mutable: '变动宫' }
export function ZodiacArchiveView({ zodiacId, comparisons, onBack }: { zodiacId: ZodiacId; comparisons: ResonanceComparison[]; onBack: () => void }) {
  const zodiac = zodiacService.get(zodiacId)
  const nodes = useMemo(() => [
    { id: 'zodiac', label: zodiac.nameEn, symbol: zodiac.symbol, layer: 'astronomy', position: { x: 50, y: 49 }, description: `${zodiac.nameEn} 是当前宇宙采用的背景星域。校准节点是艺术化坐标，不被声称为真实恒星清单。` },
    ...(zodiac.astronomyHighlights ?? []).map((item, index) => ({ ...item, layer: 'astronomy', position: { x: 69 + index * 3, y: 31 + index * 6 } })),
    { id: 'element', label: elementNames[zodiac.element], symbol: '△', layer: 'tradition', themeId: `${zodiac.id}-element`, position: { x: 25, y: 38 }, description: `在西方占星传统中，${zodiac.nameEn} 被归入${elementNames[zodiac.element]}；这是一种文化符号分类，不是对个人性格的科学判定。` },
    { id: 'modality', label: modalityNames[zodiac.modality], symbol: '◇', layer: 'tradition', themeId: `${zodiac.id}-modality`, position: { x: 28, y: 72 }, description: `在传统占星分类中，${zodiac.nameEn} 属于${modalityNames[zodiac.modality]}。这里把符号与真实校准结果并列，而不让传统覆盖个人回答。` },
    { id: 'ruler', label: zodiac.traditionalRuler, symbol: '○', layer: 'tradition', themeId: `${zodiac.id}-ruler`, position: { x: 76, y: 70 }, description: `在传统占星体系中，${zodiac.nameEn} 与${zodiac.traditionalRuler}关联。这里仅作为历史文化符号使用，不据此生成命运或性格结论。` },
  ], [zodiac])
  const [selectedId, setSelectedId] = useState(nodes[0].id)
  const selected = nodes.find((item) => item.id === selectedId) ?? nodes[0]
  const comparison = 'themeId' in selected && selected.themeId ? comparisons.find((item) => item.themeId === selected.themeId) : undefined
  return <section className="zodiac-archive-view" data-testid="zodiac-archive"><button className="calibration-back" type="button" onClick={onBack}>← <span>完整星图</span></button><header><small>{zodiac.nameEn.toUpperCase()} FIELD ARCHIVE</small><h2>{zodiac.nameEn} 星域档案</h2><p>真实天文参照与传统文化符号，在这里分别记录。</p></header><div className="zodiac-archive-map" aria-label={`${zodiac.nameEn} 星域探索节点`}><svg viewBox="0 0 100 100" aria-hidden="true"><path d="M25 38 L50 49 L69 31 M50 49 L76 70 M50 49 L28 72"/><ellipse cx="50" cy="50" rx="34" ry="25"/></svg>{nodes.map((node) => <button key={node.id} type="button" className={selected.id === node.id ? 'is-selected' : ''} style={{ left: `${node.position.x}%`, top: `${node.position.y}%` }} onClick={() => setSelectedId(node.id)}><i/><span>{node.symbol}</span><small>{node.label}</small></button>)}</div><article className="zodiac-archive-reading"><small>{selected.layer === 'astronomy' ? 'ASTRONOMY / 天文学参照' : 'ASTROLOGY TRADITION / 占星传统'}</small><h3>{selected.label}</h3><p>{selected.description}</p>{comparison && <div className={`resonance-comparison resonance-comparison--${comparison.kind}`} data-testid={`comparison-${comparison.themeId}`}><small>当前宇宙中的表现</small><div className="resonance-axis"><i style={{ left: `${comparison.observedAffinity * 100}%` }}/><span/></div><p>{resonanceKindCopy[comparison.kind]}</p></div>}</article><footer>{zodiac.nameEn} 提供的是古老符号框架；星核档案保留的是你自己做出的选择。</footer></section>
}
