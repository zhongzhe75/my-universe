import type { SurfaceObservationType } from '../core/models/universe'

export interface SurfaceObservationTemplate {
  id: string
  type: SurfaceObservationType
  text: string
}

/** Deliberately small, factual template set. Selection is deterministic per cell and date. */
export const surfaceObservationTemplates: SurfaceObservationTemplate[] = [
  { id: 'surface-stable', type: 'surface', text: '当前地表结构保持稳定。' },
  { id: 'surface-faint', type: 'surface', text: '这里的表面纹理比周围更清晰。' },
  { id: 'light-high', type: 'light', text: '这里的表面光比周围稍强。' },
  { id: 'light-low', type: 'light', text: '当前区域处在较弱的光照中。' },
  { id: 'atmosphere-leaving', type: 'atmosphere', text: '一层很薄的云正在离开这片区域。' },
  { id: 'atmosphere-crossing', type: 'atmosphere', text: '今日云层正在经过这里。' },
  { id: 'dust-deposit', type: 'dust', text: '检测到微弱星尘沉积。' },
  { id: 'dust-drift', type: 'dust', text: '少量星尘正沿地表缓慢移动。' },
  { id: 'quiet-stable', type: 'quiet', text: '当前区域没有稳定信号。' },
  { id: 'quiet-low', type: 'quiet', text: '这里暂时没有新的变化。' },
  { id: 'unknown-coordinate', type: 'unknown', text: '当前坐标仍然保持未知。' },
  { id: 'unknown-data', type: 'unknown', text: '当前区域的观测数据仍然很少。' },
]

export const surfaceMotifObservation: Record<string, string[]> = {
  ocean: ['今日云层正在经过这里。', '当前反射强度比平时稍高。'],
  rain: ['薄雨仍在这片区域移动。', '当前云层密度正在缓慢下降。'],
  forest: ['这片地表的光照正在减弱。', '当前区域保持稳定。'],
  city_lights: ['这里的地表微光仍然清晰。', '当前光点分布保持稳定。'],
  mountain: ['当前山脊处在较弱的光照中。', '这里的地表轮廓比周围清晰。'],
  snow: ['当前反射强度比周围稍高。', '薄云正在离开这片区域。'],
  morning_mist: ['薄雾正在缓慢离开这里。', '当前地表轮廓仍不清晰。'],
  flower_field: ['这里的表面光比周围稍强。', '当前区域保持安静。'],
}
