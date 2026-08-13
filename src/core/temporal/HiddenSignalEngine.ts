import { hashSeed, SeededRandom } from '../daily/seededRandom'
import type {
  EchoFragmentSnapshot,
  HiddenSignal,
  PlanetCoordinate,
  PlanetLocation,
  TemporalGlyph,
  UniverseMoment,
  UniverseMomentSource,
  UniverseSnapshot,
} from '../models/universe'

export const HIDDEN_SIGNAL_ALGORITHM_VERSION = 'hidden-signal-v1' as const
export const ECHO_GLYPH_ALGORITHM_VERSION = 'echo-glyph-v1' as const

interface FragmentTemplate { sourceLabel: string; statement: string }
export const ECHO_FRAGMENT_TEMPLATES: Record<UniverseMomentSource, FragmentTemplate> = {
  calibration_complete: { sourceLabel: '星图校准', statement: '这颗星球记得自己曾经从这里开始。' },
  first_celestial_cycle: { sourceLabel: '第一轮天象循环', statement: '一次完成的天象循环仍在地表留下微光。' },
  zodiac_resonance: { sourceLabel: 'Universe Signature', statement: '这段回声与已经建立的 Signature 保持连接。' },
  star_wish_initialized: { sourceLabel: '第一颗星愿节点', statement: '星愿节点形成时留下的坐标仍然存在。' },
  star_wish_created: { sourceLabel: '星愿记录', statement: '这里记得曾经有一条星愿被留下。' },
  celestial_event: { sourceLabel: 'Celestial Event', statement: '一次已经发生的天象检测仍在产生微弱响应。' },
  artifact_discovered: { sourceLabel: 'Artifact 回收', statement: 'Artifact 被发现时留下的观测痕迹仍然可辨认。' },
  spectrum_stabilized: { sourceLabel: '星体色谱', statement: '第一次稳定的色谱仍在当前 Planet 中留有痕迹。' },
  surface_anchored: { sourceLabel: '地表观测', statement: '地表第一次稳定时留下的坐标仍然有效。' },
  first_planet_resonance: { sourceLabel: 'Planet Resonance', statement: '一次完整共振在时间层里留下了稳定微痕。' },
  first_future_beacon: { sourceLabel: 'Future Beacon', statement: '一枚面向未来的坐标曾在这里被建立。' },
  future_beacon_opened: { sourceLabel: '重新观测', statement: '过去留下的未来坐标已经与现在相遇。' },
  universe_core_stabilized: { sourceLabel: 'Universe Core I', statement: '第一次宇宙归一留下的几何结构仍然稳定。' },
  unknown_coordinate_stabilized: { sourceLabel: '未知坐标', statement: '一个未被解析的远端坐标仍在保持稳定。' },
  first_stardust_shaping: { sourceLabel: '第一次星尘塑形', statement: '第一次主动改变 Planet 的微光仍在这里。' },
  first_micro_satellite: { sourceLabel: '第一颗微星', statement: '第一颗凝聚成形的微星仍沿原来的轨道移动。' },
  final_coordinate_stabilized: { sourceLabel: '未知坐标', statement: '一个未被解析的远端坐标仍在保持稳定。' },
  milestone: { sourceLabel: '世界状态变化', statement: '一个已经确认的世界结构仍然保留在时间层中。' },
  encounter: { sourceLabel: '其他宇宙轨道', statement: '一次真实建立过的轨道仍然留有抽象痕迹。' },
}

const round = (value: number): number => Math.round(value * 1_000) / 1_000
const clamp = (value: number, minimum: number, maximum: number): number => Math.max(minimum, Math.min(maximum, value))

function anchors(snapshot: UniverseSnapshot): PlanetLocation[] {
  return snapshot.planetLocations.filter((item) => item.kind === 'surface_anchor').sort((a, b) => a.id.localeCompare(b.id))
}

function targetFor(seed: string, source: PlanetCoordinate, available: PlanetLocation[]): { coordinate: PlanetCoordinate; anchorId?: string } {
  const random = new SeededRandom(seed)
  if (available.length) {
    const anchor = available[Math.floor(random.next() * available.length)]
    return {
      coordinate: {
        latitude: round(clamp(anchor.latitude + random.between(-3.8, 3.8), -82, 82)),
        longitude: round(clamp(anchor.longitude + random.between(-5.4, 5.4), -175, 175)),
      },
      anchorId: anchor.id,
    }
  }
  return {
    coordinate: {
      latitude: round(clamp(source.latitude + random.between(18, 43) * (random.next() > .5 ? 1 : -1), -68, 68)),
      longitude: round(clamp(source.longitude + random.between(37, 91) * (random.next() > .5 ? 1 : -1), -168, 168)),
    },
  }
}

function createFragment(moment: UniverseMoment, seed: string, createdAt: string): EchoFragmentSnapshot {
  const template = ECHO_FRAGMENT_TEMPLATES[moment.sourceType]
  const glyphSeed = `${seed}|${ECHO_GLYPH_ALGORITHM_VERSION}`
  return {
    id: `fragment:${hashSeed(`${seed}|fragment-v1`).toString(16).padStart(8, '0')}`,
    sourceType: moment.sourceType,
    sourceLabel: template.sourceLabel,
    firstObserved: moment.localDate,
    statement: template.statement,
    glyphSeed,
    createdAt,
    privacy: 'private',
    version: 1,
  }
}

export class HiddenSignalEngine {
  ensureFirst(snapshot: UniverseSnapshot, createdAt: string): HiddenSignal | undefined {
    if (snapshot.hiddenSignals.length) return snapshot.hiddenSignals[0]
    const sourceEcho = snapshot.universeEchoes.find((item) => item.id === snapshot.echoScheduler.primaryEchoId && item.state === 'revealed')
      ?? snapshot.universeEchoes.find((item) => item.state === 'revealed')
    if (!sourceEcho || !snapshot.owner) return undefined
    const moment = snapshot.universeMoments.find((item) => item.id === sourceEcho.momentId)
    if (!moment) return undefined
    const signature = [...snapshot.signatures].reverse().find((item) => item.status !== 'archived') ?? snapshot.signatures.at(-1)
    const signatureChecksum = signature?.checksum ?? 'signature:unobserved'
    const seed = `${snapshot.owner.universeId}|${sourceEcho.id}|${signatureChecksum}|${HIDDEN_SIGNAL_ALGORITHM_VERSION}`
    const target = targetFor(seed, sourceEcho.coordinate, anchors(snapshot))
    const responsiveArtifact = snapshot.collections.artifacts.length
      ? [...snapshot.collections.artifacts].sort((a, b) => a.id.localeCompare(b.id))[hashSeed(seed) % snapshot.collections.artifacts.length]
      : undefined
    const signal: HiddenSignal = {
      id: `hidden-signal:${hashSeed(seed).toString(16).padStart(8, '0')}`,
      seed,
      version: 1,
      sourceEchoIds: [sourceEcho.id],
      originCoordinate: structuredClone(sourceEcho.coordinate),
      targetCoordinate: target.coordinate,
      ...(target.anchorId ? { attachedAnchorId: target.anchorId } : {}),
      state: 'latent',
      trackingProgress: 0,
      fragment: createFragment(moment, seed, createdAt),
      ...(responsiveArtifact ? { responsiveArtifactId: responsiveArtifact.id } : {}),
      privacy: 'private',
      createdAt,
    }
    snapshot.hiddenSignals.push(signal)
    return signal
  }
}

export function temporalGlyphFrom(signal: HiddenSignal, formedAt: string): TemporalGlyph {
  return {
    id: `temporal-glyph:${signal.fragment.id}`,
    signalId: signal.id,
    seed: signal.fragment.glyphSeed,
    coordinate: structuredClone(signal.targetCoordinate),
    ...(signal.attachedAnchorId ? { attachedAnchorId: signal.attachedAnchorId } : {}),
    formedAt,
  }
}

export const hiddenSignalEngine = new HiddenSignalEngine()
