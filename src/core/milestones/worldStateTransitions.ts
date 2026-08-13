import type { UniverseMilestoneId, UniverseSnapshot } from '../models/universe'

export const WORLD_STATE_TRANSITIONS: Record<UniverseMilestoneId, { message: string }> = {
  CALIBRATION_ESTABLISHED: { message: '第一组观测参数已确认。' },
  DAILY_CELESTIAL_ESTABLISHED: { message: '天象循环已建立。' },
  ZODIAC_RESONANCE_ESTABLISHED: { message: '星域连接已建立。' },
  STAR_WISH_FIELD_ESTABLISHED: { message: '星愿场已形成。' },
  PLANET_SPECTRUM_ESTABLISHED: { message: '星体色谱已稳定。' },
  PLANET_SURFACE_ESTABLISHED: { message: '地表观测已建立。' },
  TEMPORAL_LAYER_ESTABLISHED: { message: '第一段时间回声已确认。' },
  HIDDEN_SIGNAL_DECODED: { message: '隐藏信号已留下稳定微痕。' },
  RESONANCE_LAYER_ESTABLISHED: { message: '星体共振已稳定。' },
  FUTURE_LAYER_ESTABLISHED: { message: '未来坐标已建立。' },
  UNIVERSE_CORE_ESTABLISHED: { message: '宇宙核心已稳定。' },
  UNKNOWN_COORDINATE_ESTABLISHED: { message: '未知坐标已稳定。' },
}

export function recordWorldTransition(
  snapshot: UniverseSnapshot,
  id: UniverseMilestoneId,
  establishedAt: string,
): boolean {
  if (snapshot.milestones.achieved.some((transition) => transition.id === id)) return false
  snapshot.milestones.achieved.push({ id, establishedAt })
  snapshot.milestones.pending.push(id)
  snapshot.universe.lastUpdatedAt = establishedAt
  return true
}
