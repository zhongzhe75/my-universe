import type { CalibrationAxisId, CelestialEventType, CelestialSignalLevel } from '../core/models/universe'

export interface CelestialContentTemplate {
  id: string
  type: CelestialEventType
  title: string
  description: string
  tags: string[]
  traitAffinity?: Partial<Record<CalibrationAxisId, number>>
  weight: number
  minimumLevel?: CelestialSignalLevel
  redeemable?: boolean
}

export const celestialContentTemplates: CelestialContentTemplate[] = [
  { id: 'dust-fine-01', type: 'stardust', title: '细微星尘', description: '轨迹散开后，留下了一小簇安静的星尘。', tags: ['dust'], weight: 1.35 },
  { id: 'dust-orbit-02', type: 'stardust', title: '轨道残留', description: '未知星体经过的地方，凝结出可以被保存的微光物质。', tags: ['dust', 'orbit'], weight: 1.2 },
  { id: 'dust-zodiac-03', type: 'stardust', title: '{ZODIAC} 星尘样本', description: '来自 {SYMBOL} 区域的一份轻微信号残留。', tags: ['dust', 'zodiac'], weight: 0.82 },
  { id: 'message-enough', type: 'message', title: '未编号信号', description: '今天不用每件事都做得刚刚好。', tags: ['soft'], traitAffinity: { structure: 0.35 }, weight: 1 },
  { id: 'message-unplanned', type: 'message', title: '轨迹留言', description: '有些事情没有计划，也可以有一个不错的结局。', tags: ['flow'], traitAffinity: { structure: -0.4, intuition: 0.25 }, weight: 0.95 },
  { id: 'message-stay', type: 'message', title: '停留信号', description: '如果今天遇到喜欢的东西，可以多停一会儿。', tags: ['detail'], traitAffinity: { detail: 0.45 }, weight: 1 },
  { id: 'message-small-joy', type: 'message', title: '微光回应', description: '很小的开心也值得被认真接住。', tags: ['connection'], traitAffinity: { connection: 0.35 }, weight: 0.94 },
  { id: 'mission-look', type: 'micro_mission', title: '十秒观测', description: '今天找一个你觉得好看的东西，多看十秒。', tags: ['detail'], traitAffinity: { detail: 0.75 }, weight: 1 },
  { id: 'mission-photo', type: 'micro_mission', title: '一帧微光', description: '可以拍下一样今天让你觉得舒服的东西。无需上传。', tags: ['detail', 'expression'], traitAffinity: { detail: 0.45, expression: 0.25 }, weight: 0.9 },
  { id: 'mission-taste', type: 'micro_mission', title: '临时补给', description: '吃一个今天突然想吃的东西。', tags: ['intuition'], traitAffinity: { intuition: 0.55 }, weight: 0.92 },
  { id: 'mission-unplanned', type: 'micro_mission', title: '偏离许可', description: '今天允许自己有一件事不按照原计划完成。', tags: ['flow'], traitAffinity: { structure: -0.45, intuition: 0.3 }, weight: 0.9 },
  { id: 'mission-finish', type: 'micro_mission', title: '微型收束', description: '挑一件两分钟能完成的小事，把它轻轻收好。', tags: ['structure'], traitAffinity: { structure: 0.7 }, weight: 0.96 },
  { id: 'mission-say', type: 'micro_mission', title: '发送一束信号', description: '如果想起一个重要的人，可以只说一句“刚刚想到你”。', tags: ['connection', 'expression'], traitAffinity: { connection: 0.5, expression: 0.45 }, weight: 0.84 },
  { id: 'artifact-core', type: 'artifact', title: '无名星核', description: '一颗没有编号的小型星核，表面保留着今天的轨迹。', tags: ['exploration'], traitAffinity: { exploration: 0.55 }, weight: 0.72, minimumLevel: 'II' },
  { id: 'artifact-aurora', type: 'artifact', title: '极光碎片', description: '一片不会照亮房间、但会留在宇宙里的微光。', tags: ['expression'], traitAffinity: { expression: 0.4 }, weight: 0.7, minimumLevel: 'II' },
  { id: 'artifact-path', type: 'artifact', title: '未知轨迹', description: '一段无法复原起点的柔和轨迹样本。', tags: ['intuition'], traitAffinity: { intuition: 0.45 }, weight: 0.68, minimumLevel: 'II' },
  { id: 'artifact-zodiac', type: 'artifact', title: '{ZODIAC} 微光样本', description: '从 {SYMBOL} 星域边缘收集到的一枚稳定光点。', tags: ['zodiac', 'detail'], traitAffinity: { detail: 0.35 }, weight: 0.64, minimumLevel: 'II' },
]

export const signalLevelOrder: CelestialSignalLevel[] = ['I', 'II', 'III', 'OMEGA']
