import { hashSeed } from '../daily/seededRandom'
import type { UniverseSnapshot } from '../models/universe'

export type WorldSceneElementType =
  | 'daily_celestial'
  | 'hidden_signal'
  | 'echo'
  | 'future_beacon'
  | 'unknown_coordinate'
  | 'peer_planet'
  | 'star_wish'
  | 'micro_satellite'
  | 'surface_signal'
  | 'resonance_trace'

export interface WorldSceneElement {
  id: string
  type: WorldSceneElementType
  targetId: string
  priority: number
  label: string
  position: { x: number; y: number }
}

const positionFor = (id: string, type: WorldSceneElementType): { x: number; y: number } => {
  const hash = hashSeed(`${id}|${type}|world-scene-v1`)
  const baseByType: Record<WorldSceneElementType, { x: number; y: number }> = {
    daily_celestial: { x: 76, y: 21 }, hidden_signal: { x: 15, y: 37 }, echo: { x: 20, y: 64 },
    future_beacon: { x: 80, y: 43 }, unknown_coordinate: { x: 69, y: 75 }, peer_planet: { x: 84, y: 66 },
    star_wish: { x: 32, y: 20 }, micro_satellite: { x: 75, y: 58 }, surface_signal: { x: 27, y: 73 },
    resonance_trace: { x: 18, y: 52 },
  }
  const base = baseByType[type]
  return { x: base.x + hash % 5 - 2, y: base.y + Math.floor(hash / 97) % 5 - 2 }
}

export class WorldSceneOrchestrator {
  candidates(snapshot: UniverseSnapshot, localDate: string): WorldSceneElement[] {
    const result: WorldSceneElement[] = []
    const add = (type: WorldSceneElementType, id: string, priority: number, label: string) => result.push({ id: `world:${type}:${id}`, type, targetId: id, priority, label, position: positionFor(id, type) })
    const event = snapshot.celestialEvents.find((item) => item.localDate === localDate && item.status !== 'recovered')
    if (event) add('daily_celestial', event.id, 100, '今天的天象')
    snapshot.hiddenSignals.filter((item) => item.state !== 'decoded').forEach((item) => add('hidden_signal', item.id, 90, '未确认信号'))
    snapshot.universeEchoes.filter((item) => item.state !== 'revealed').forEach((item) => add('echo', item.id, 80, '一段旧回声'))
    snapshot.futureBeacons.filter((item) => item.state === 'arrived').forEach((item) => add('future_beacon', item.id, 70, '到达的信标'))
    snapshot.unknownCoordinates.filter((item) => item.activity === 'active').forEach((item) => add('unknown_coordinate', item.id, 60, '未知坐标'))
    snapshot.peers.slice(0, 2).forEach((item) => add('peer_planet', item.peerUniverseId, 50, '来自另一个宇宙'))
    snapshot.starWishState.wishes.filter((item) => item.status === 'active').slice(0, 1).forEach((item) => add('star_wish', item.id, 40, '我的星愿'))
    snapshot.stardustShaping.microSatellites.forEach((item) => add('micro_satellite', item.id, 36, '微星'))
    snapshot.stardustShaping.allocations.filter((item) => item.targetType === 'surface_glow').slice(0, 2).forEach((item) => add('surface_signal', item.id, 32, '地表微光'))
    snapshot.resonanceTraces.slice(-2).forEach((item) => add('resonance_trace', item.id, 30, '共振痕迹'))
    return result.sort((left, right) => right.priority - left.priority || left.id.localeCompare(right.id))
  }

  resolve(snapshot: UniverseSnapshot, localDate: string, density = 4): WorldSceneElement[] {
    return this.candidates(snapshot, localDate).slice(0, Math.max(1, Math.min(4, density)))
  }
}

export const worldSceneOrchestrator = new WorldSceneOrchestrator()
