import type { CalibrationAxisId } from '../core/models/universe'

export interface CalibrationOptionConfig {
  id: string
  text: string
  value: number
}

export interface CalibrationNodeConfig {
  id: string
  axis: CalibrationAxisId
  prompt: string
  options: CalibrationOptionConfig[]
  position: { x: number; y: number }
}

export interface CalibrationAxisConfig {
  id: CalibrationAxisId
  leftLabel: string
  rightLabel: string
  leftValue: 0 | 1
  descriptions: { low: string; balanced: string; high: string }
}

export interface CalibrationSummaryRule {
  id: string
  conditions: Array<{
    axisId: CalibrationAxisId
    direction: 'low' | 'high'
    threshold: number
  }>
  text: string
}

const options = (values: Array<[string, string, number]>): CalibrationOptionConfig[] =>
  values.map(([id, text, value]) => ({ id, text, value }))

export const calibrationAxes: CalibrationAxisConfig[] = [
  {
    id: 'structure', leftLabel: '结构', rightLabel: '随性', leftValue: 1,
    descriptions: {
      low: '当前星图更愿意为变化留出自然发生的空间。',
      balanced: '秩序与临场变化之间保持着相对平衡的信号。',
      high: '当前星图在清晰的结构中表现出更稳定的信号。',
    },
  },
  {
    id: 'exploration', leftLabel: '熟悉', rightLabel: '探索', leftValue: 0,
    descriptions: {
      low: '熟悉的坐标更容易让当前信号安定下来。',
      balanced: '面对已知与未知时，星图会先观察当下的状态。',
      high: '未知的微光似乎更容易吸引这片星图靠近。',
    },
  },
  {
    id: 'detail', leftLabel: '概览', rightLabel: '细节', leftValue: 0,
    descriptions: {
      low: '星图往往先接收一片空间的整体轮廓。',
      balanced: '整体氛围与局部变化会被依次捕捉。',
      high: '很小的变化也可能较早进入当前观测范围。',
    },
  },
  {
    id: 'expression', leftLabel: '内藏', rightLabel: '表达', leftValue: 0,
    descriptions: {
      low: '许多信号会先在星核内部安静地停留。',
      balanced: '信号是否向外传递，似乎取决于彼此的距离。',
      high: '重要的光更容易越过大气层，被附近的坐标看见。',
    },
  },
  {
    id: 'connection', leftLabel: '独处', rightLabel: '联结', leftValue: 0,
    descriptions: {
      low: '独自运行能够让星核恢复清晰而稳定的光。',
      balanced: '独处与陪伴都可能成为恢复信号的方式。',
      high: '与重要坐标相互回应时，星核恢复得更快。',
    },
  },
  {
    id: 'intuition', leftLabel: '推演', rightLabel: '直觉', leftValue: 0,
    descriptions: {
      low: '继续拆解与确认，会让星图更接近可靠的方向。',
      balanced: '推演与第一感受会在决定前彼此校验。',
      high: '最初出现的微弱信号，往往不会被轻易忽略。',
    },
  },
]

export const calibrationNodes: CalibrationNodeConfig[] = [
  {
    id: 'node-01', axis: 'structure', position: { x: 62, y: 66 },
    prompt: '原本安排好的事情突然被打乱，你更可能……',
    options: options([
      ['a', '很快重新排一个新的顺序', 1],
      ['b', '先确定最重要的一件事', 0.68],
      ['c', '看接下来发生什么再决定', 0.32],
      ['d', '难得没有计划，就随它去', 0],
    ]),
  },
  {
    id: 'node-02', axis: 'structure', position: { x: 130, y: 42 },
    prompt: '如果有一个完全属于自己的周末，你更喜欢……',
    options: options([
      ['a', '大概知道每个时间段要做什么', 1],
      ['b', '定几个想做的事情，不安排顺序', 0.67],
      ['c', '到时候看心情决定', 0.3],
      ['d', '什么都不提前想', 0],
    ]),
  },
  {
    id: 'node-03', axis: 'exploration', position: { x: 207, y: 55 },
    prompt: '到了一个完全陌生的地方，你通常会……',
    options: options([
      ['a', '先去最确定不会出错的地方', 0],
      ['b', '看好大概路线以后再走', 0.32],
      ['c', '会故意去看看没听过的小地方', 0.72],
      ['d', '越不知道前面有什么越想过去', 1],
    ]),
  },
  {
    id: 'node-04', axis: 'exploration', position: { x: 267, y: 98 },
    prompt: '面前同时出现熟悉的选择和从没试过的选择，你会……',
    options: options([
      ['a', '大多数时候还是选熟悉的', 0],
      ['b', '看当天状态', 0.4],
      ['c', '更容易被新的东西吸引', 0.75],
      ['d', '只要代价不大，一般都会试试新的', 1],
    ]),
  },
  {
    id: 'node-05', axis: 'detail', position: { x: 281, y: 169 },
    prompt: '进入一个从没去过的房间，你通常先注意到……',
    options: options([
      ['a', '整个空间给人的感觉', 0],
      ['b', '大概的布局和风格', 0.3],
      ['c', '一些特别显眼的小东西', 0.72],
      ['d', '很容易发现别人没有注意的细节', 1],
    ]),
  },
  {
    id: 'node-06', axis: 'detail', position: { x: 252, y: 237 },
    prompt: '熟悉的人和平常有一点点不一样时……',
    options: options([
      ['a', '通常要比较明显我才会发现', 0],
      ['b', '有时候能察觉，但不一定确定', 0.35],
      ['c', '很容易感觉到哪里不太一样', 0.72],
      ['d', '往往连很小的变化都会注意到', 1],
    ]),
  },
  {
    id: 'node-07', axis: 'expression', position: { x: 194, y: 291 },
    prompt: '心情明显不太好的时候，你更容易……',
    options: options([
      ['a', '自己慢慢消化', 0],
      ['b', '不主动说，但别人问可能会讲', 0.33],
      ['c', '找一个信任的人说一点', 0.72],
      ['d', '希望有人能听自己完整讲出来', 1],
    ]),
  },
  {
    id: 'node-08', axis: 'expression', position: { x: 120, y: 301 },
    prompt: '如果真的很喜欢一样东西，你通常……',
    options: options([
      ['a', '自己知道就够了', 0],
      ['b', '偶尔会表现出来', 0.35],
      ['c', '熟悉的人一般都能看出来', 0.72],
      ['d', '很难藏住，会很明显', 1],
    ]),
  },
  {
    id: 'node-09', axis: 'connection', position: { x: 55, y: 267 },
    prompt: '忙了一整周以后，最能让你恢复状态的是……',
    options: options([
      ['a', '一个人待一段时间', 0],
      ['b', '安静做自己的事情', 0.25],
      ['c', '和很熟的人待在一起', 0.75],
      ['d', '有喜欢的人陪着会恢复得最快', 1],
    ]),
  },
  {
    id: 'node-10', axis: 'connection', position: { x: 28, y: 194 },
    prompt: '遇到一件特别值得开心的事情，你第一反应更接近……',
    options: options([
      ['a', '自己开心一会儿', 0],
      ['b', '之后有机会再告诉别人', 0.3],
      ['c', '想告诉几个重要的人', 0.72],
      ['d', '会马上想到最想分享的那个人', 1],
    ]),
  },
  {
    id: 'node-11', axis: 'intuition', position: { x: 31, y: 126 },
    prompt: '两个选择看起来都差不多时，你更容易靠什么决定？',
    options: options([
      ['a', '把利弊继续拆开比较', 0],
      ['b', '再找一点信息', 0.25],
      ['c', '哪一个感觉更对', 0.72],
      ['d', '第一瞬间更想选哪个', 1],
    ]),
  },
  {
    id: 'node-12', axis: 'intuition', position: { x: 91, y: 111 },
    prompt: '有时候你说不清为什么，却觉得某件事“不太对”……',
    options: options([
      ['a', '没有证据的话我一般不会理它', 0],
      ['b', '会记住这种感觉，但继续观察', 0.35],
      ['c', '会因此明显提高警惕', 0.72],
      ['d', '我通常很相信这种第一感觉', 1],
    ]),
  },
]

export const calibrationSummaryRules: CalibrationSummaryRule[] = [
  {
    id: 'structured-explorer',
    conditions: [
      { axisId: 'structure', direction: 'high', threshold: 0.62 },
      { axisId: 'exploration', direction: 'high', threshold: 0.58 },
    ],
    text: '你的星图更偏向稳定的结构，但并不排斥未知。',
  },
  {
    id: 'quiet-detail',
    conditions: [
      { axisId: 'detail', direction: 'high', threshold: 0.6 },
      { axisId: 'expression', direction: 'low', threshold: 0.45 },
    ],
    text: '很多变化可能会先被你自己察觉，之后才决定是否让别人知道。',
  },
  {
    id: 'quiet-connection',
    conditions: [
      { axisId: 'connection', direction: 'high', threshold: 0.58 },
      { axisId: 'expression', direction: 'low', threshold: 0.48 },
    ],
    text: '有些信号会先被安静收好，再传向真正重要的坐标。',
  },
  {
    id: 'intuitive-detail',
    conditions: [
      { axisId: 'intuition', direction: 'high', threshold: 0.6 },
      { axisId: 'detail', direction: 'high', threshold: 0.6 },
    ],
    text: '细微变化与最初感受，似乎都会较早进入你的观测范围。',
  },
]

export const calibrationCopy = {
  map: {
    title: '当前星域',
    syncLabel: '星图同步状态',
    initial: '十二个观测节点仍等待被看见。',
    progress: '已有部分观测节点形成稳定信号。',
    completed: '十二个观测节点已形成稳定星图。',
  },
  formation: ['星图校准已稳定', '正在建立第一版星核档案……', '已建立。'],
  externalObservation: '有一部分信息仍需要另一位观测者补充。',
} as const
