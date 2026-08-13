import type { SurfaceMotifId } from '../core/models/universe'

export interface SpectrumFamilyConfig {
  id: string
  label: string
  primaryHue: [number, number]
  secondaryOffset: [number, number]
  temperature: [number, number]
}

/** Quiet, deep-space families. Labels and ranges are content, not personality categories. */
export const spectrumFamilies: SpectrumFamilyConfig[] = [
  { id: 'twilight', label: '暮光', primaryHue: [222, 244], secondaryOffset: [34, 58], temperature: [-0.18, 0.06] },
  { id: 'deep-sea', label: '深海', primaryHue: [188, 211], secondaryOffset: [28, 49], temperature: [-0.32, -0.12] },
  { id: 'morning-mist', label: '晨雾', primaryHue: [196, 222], secondaryOffset: [-32, -14], temperature: [-0.08, 0.14] },
  { id: 'still-night', label: '静夜', primaryHue: [247, 271], secondaryOffset: [-42, -20], temperature: [-0.2, 0.02] },
  { id: 'stardust', label: '星尘', primaryHue: [268, 292], secondaryOffset: [32, 55], temperature: [0.02, 0.22] },
  { id: 'faint-light', label: '微光', primaryHue: [25, 47], secondaryOffset: [168, 196], temperature: [0.16, 0.34] },
]

export interface SurfaceMotifConfig {
  id: SurfaceMotifId
  label: string
  defaultLocationLabel: string
  description: string
}

export const surfaceMotifs: SurfaceMotifConfig[] = [
  { id: 'ocean', label: '海', defaultLocationLabel: '未命名海域', description: '缓慢反射远处的光。' },
  { id: 'rain', label: '雨', defaultLocationLabel: '未命名雨区', description: '云层间留下很轻的垂直光迹。' },
  { id: 'forest', label: '森林', defaultLocationLabel: '未命名林地', description: '较暗而细密的地表纹理。' },
  { id: 'city_lights', label: '城市灯光', defaultLocationLabel: '未命名灯火区', description: '夜面聚集少量微小光点。' },
  { id: 'mountain', label: '山', defaultLocationLabel: '未命名山脉', description: '柔和的明暗脊线。' },
  { id: 'snow', label: '雪', defaultLocationLabel: '未命名雪原', description: '低饱和的安静高亮区域。' },
  { id: 'morning_mist', label: '晨雾', defaultLocationLabel: '未命名雾区', description: '贴近地表的薄雾层。' },
  { id: 'flower_field', label: '花原', defaultLocationLabel: '未命名花原', description: '散落少量温和的细小色点。' },
]

export function surfaceMotifConfig(id: SurfaceMotifId): SurfaceMotifConfig {
  const motif = surfaceMotifs.find((item) => item.id === id)
  if (!motif) throw new Error(`Unknown surface motif: ${id}`)
  return motif
}
