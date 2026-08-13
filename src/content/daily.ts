import type { CalibrationAxisId, DailyLuckyElement } from '../core/models/universe'

export interface DailyTextTemplate {
  id: string
  text: string
  tags: string[]
  traitAffinity?: Partial<Record<CalibrationAxisId, number>>
  exclusions?: string[]
  weight: number
}

export interface LuckyElementTemplate extends DailyLuckyElement {
  id: string
  weight: number
}

export const dailySignalTemplates: DailyTextTemplate[] = [
  { id: 'signal-stable-orbit', text: '今天的轨道比平时稳定一点。', tags: ['quiet', 'structure'], traitAffinity: { structure: 0.7 }, weight: 1 },
  { id: 'signal-open-edge', text: '外围星尘正在向一条陌生轨迹缓慢移动。', tags: ['exploration', 'dust'], traitAffinity: { exploration: 0.8 }, weight: 1 },
  { id: 'signal-small-light', text: '一些很小的光正在变得比平时清晰。', tags: ['detail', 'light'], traitAffinity: { detail: 0.8 }, weight: 1 },
  { id: 'signal-aura', text: '大气层里有一道还没有完全说出来的微光。', tags: ['expression', 'aurora'], traitAffinity: { expression: 0.7 }, weight: 1 },
  { id: 'signal-companion', text: '附近星体之间的回应比昨天更容易被听见。', tags: ['connection', 'signal'], traitAffinity: { connection: 0.75 }, weight: 1 },
  { id: 'signal-soft-drift', text: '今天的光流没有急着决定唯一的方向。', tags: ['intuition', 'flow'], traitAffinity: { intuition: 0.75 }, weight: 1 },
  { id: 'signal-zodiac-stable', text: '{ZODIAC} 星域今日信号稳定。', tags: ['zodiac', 'quiet'], weight: 0.72 },
  { id: 'signal-zodiac-resonance', text: '{SYMBOL} 区域检测到一次很轻的共振。', tags: ['zodiac', 'signal'], weight: 0.68 },
  { id: 'signal-slow-cloud', text: '云层移动得很慢，许多事情不必立刻得出结论。', tags: ['cloud', 'quiet'], weight: 0.86 },
  { id: 'signal-distant-point', text: '远处有一颗光点，正在等待被多看一会儿。', tags: ['light', 'exploration'], traitAffinity: { exploration: 0.35, detail: 0.35 }, weight: 0.9 },
  { id: 'signal-breathing-room', text: '{PLANET} 今天留出了一小片安静的空间。', tags: ['quiet', 'planet'], weight: 0.9 },
  { id: 'signal-faint-meteor', text: '一条很淡的轨迹刚刚经过，没有催促任何事情。', tags: ['meteor', 'flow'], weight: 0.82 },
]

export const dailyGuidanceTemplates: DailyTextTemplate[] = [
  { id: 'good-finish-one', text: '把一件拖了很久的小事收个尾。', tags: ['structure'], traitAffinity: { structure: 0.75 }, weight: 1 },
  { id: 'good-one-important', text: '先照顾今天最重要的那一件事。', tags: ['structure', 'quiet'], traitAffinity: { structure: 0.45 }, weight: 0.95 },
  { id: 'good-new-corner', text: '路过没去过的小地方时，多看一眼。', tags: ['exploration'], traitAffinity: { exploration: 0.8 }, weight: 1 },
  { id: 'good-small-change', text: '留意一个平常容易略过的小变化。', tags: ['detail'], traitAffinity: { detail: 0.8 }, weight: 1 },
  { id: 'good-say-one-line', text: '如果有一句话一直想说，可以先说一点。', tags: ['expression'], traitAffinity: { expression: 0.75 }, weight: 1 },
  { id: 'good-soft-company', text: '和一个让你觉得舒服的人待一会儿。', tags: ['connection'], traitAffinity: { connection: 0.8 }, weight: 1 },
  { id: 'good-first-feeling', text: '两个选择差不多时，允许第一感觉投一票。', tags: ['intuition'], traitAffinity: { intuition: 0.8 }, weight: 1 },
  { id: 'good-ten-seconds', text: '遇到喜欢的东西时，多停留十秒。', tags: ['detail', 'quiet'], traitAffinity: { detail: 0.4 }, weight: 0.92 },
  { id: 'good-unplanned', text: '给一件没有安排的小事留一点位置。', tags: ['exploration', 'flow'], traitAffinity: { exploration: 0.35, intuition: 0.25 }, weight: 0.9 },
  { id: 'good-rest-space', text: '留一段不需要证明效率的时间。', tags: ['quiet'], weight: 0.9 },
  { id: 'good-familiar-return', text: '回到一件熟悉、能让自己安定的小事里。', tags: ['quiet', 'familiar'], traitAffinity: { exploration: -0.35 }, weight: 0.9 },
  { id: 'good-share-small', text: '把一个很小的开心告诉重要的人。', tags: ['connection', 'expression'], traitAffinity: { connection: 0.45, expression: 0.35 }, weight: 0.94 },
]

export const dailyAvoidTemplates: DailyTextTemplate[] = [
  { id: 'avoid-perfect', text: '不用要求每件事都刚刚好。', tags: ['soft'], traitAffinity: { structure: 0.3 }, weight: 1 },
  { id: 'avoid-all-at-once', text: '可以少一点同时处理所有事情。', tags: ['quiet'], weight: 0.95 },
  { id: 'avoid-explain-everything', text: '不必急着把每一种感受解释清楚。', tags: ['intuition'], traitAffinity: { intuition: 0.35 }, weight: 0.9 },
  { id: 'avoid-noise', text: '可以离太嘈杂的信息远一点。', tags: ['quiet'], weight: 0.86 },
  { id: 'avoid-rush-answer', text: '重要的回答不需要因为催促而提前。', tags: ['flow'], weight: 0.9 },
  { id: 'avoid-compare', text: '不用拿今天的速度和别人的轨道比较。', tags: ['soft'], weight: 0.88 },
]

export const luckyElementTemplates: LuckyElementTemplate[] = [
  { id: 'element-blue-grey', type: 'color', value: '接近清晨的蓝灰色', weight: 1 },
  { id: 'element-after-rain', type: 'weather', value: '雨停以后的一小段空气', weight: 0.9 },
  { id: 'element-east', type: 'direction', value: '稍微偏东的方向', weight: 0.78 },
  { id: 'element-warm-drink', type: 'food', value: '一杯温热的东西', weight: 0.96 },
  { id: 'element-evening', type: 'time', value: '天刚暗下来的时候', weight: 1 },
  { id: 'element-pocket', type: 'gesture', value: '把常用的小东西放回原位', weight: 0.84 },
  { id: 'element-window', type: 'gesture', value: '经过窗边时看一眼远处', weight: 0.9 },
  { id: 'element-something-round', type: 'gesture', value: '留意一个圆形的小东西', weight: 0.82 },
]
