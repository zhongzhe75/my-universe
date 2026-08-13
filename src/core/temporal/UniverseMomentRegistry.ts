import { hashSeed } from '../daily/seededRandom'
import type {
  HistoricalPlanetSnapshot,
  UniverseMoment,
  UniverseMomentSource,
  UniverseSignature,
  UniverseSnapshot,
} from '../models/universe'
import { createHistoricalPlanetSnapshot } from './historicalPlanetSnapshot'

interface MomentEvidence {
  sourceType: UniverseMomentSource
  sourceId?: string
  occurredAt: string
  localDate?: string
  title: string
  summary: string
  significantSnapshot?: boolean
  layers?: Partial<Record<'signature' | 'spectrum' | 'surface', boolean>>
  signature?: UniverseSignature
  planetSnapshot?: HistoricalPlanetSnapshot
  debugGenerated?: boolean
}

export interface MomentReconcileOptions {
  createdAt: string
  backfilled?: boolean
  localDateFromInstant?: (value: string) => string
}

const localDateFallback = (value: string): string => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value.slice(0, 10)
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function universeMomentId(sourceType: UniverseMomentSource, sourceId: string | undefined, occurredAt: string): string {
  const hash = hashSeed(`${sourceType}|${sourceId ?? occurredAt}|moment-v1`).toString(16).padStart(8, '0')
  return `moment:${sourceType}:${hash}`
}

function evidenceFrom(snapshot: UniverseSnapshot): MomentEvidence[] {
  const result: MomentEvidence[] = []
  const milestone = (id: UniverseSnapshot['milestones']['achieved'][number]['id']) => snapshot.milestones.achieved.find((item) => item.id === id)

  const calibration = milestone('CALIBRATION_ESTABLISHED')
  const calibrationAt = snapshot.calibration.completedAt ?? calibration?.establishedAt
  if (calibrationAt) result.push({
    sourceType: 'calibration_complete', sourceId: 'calibration-v1', occurredAt: calibrationAt,
    title: '星图第一次稳定下来。', summary: '第一组宇宙校准参数已确认。',
    significantSnapshot: true, layers: { signature: false, spectrum: false, surface: false }, debugGenerated: snapshot.calibration.debugGenerated,
  })

  const completedObservation = [...snapshot.dailyObservations]
    .filter((item) => item.completedAt)
    .sort((a, b) => (a.completedAt ?? '').localeCompare(b.completedAt ?? ''))[0]
  const firstCycle = milestone('DAILY_CELESTIAL_ESTABLISHED')
  const cycleAt = completedObservation?.completedAt ?? firstCycle?.establishedAt
  if (cycleAt) result.push({
    sourceType: 'first_celestial_cycle', sourceId: completedObservation?.id ?? 'first-cycle', occurredAt: cycleAt,
    localDate: completedObservation?.localDate, title: '第一轮天象循环已建立。', summary: 'Planet 第一次形成了 Daily Celestial Cycle。',
    significantSnapshot: true, layers: { signature: false, spectrum: false, surface: false }, debugGenerated: completedObservation?.debugGenerated,
  })

  snapshot.signatures.forEach((signature) => result.push({
    sourceType: 'zodiac_resonance', sourceId: signature.id, occurredAt: signature.generatedAt,
    title: `Signature ${signature.version === 1 ? 'I' : signature.version} 已建立。`, summary: '星域连接在这里留下了稳定记录。',
    significantSnapshot: true, layers: { signature: true, spectrum: false, surface: false }, signature, debugGenerated: signature.debugGenerated,
  }))

  if (snapshot.starWishState.initializedAt) result.push({
    sourceType: 'star_wish_initialized', sourceId: 'star-wish-node', occurredAt: snapshot.starWishState.initializedAt,
    localDate: snapshot.starWishState.initializedLocalDate, title: '第一颗星愿节点形成。',
    summary: 'Planet 第一次拥有了星愿节点。',
    debugGenerated: snapshot.starWishState.debugInitialized,
  })
  snapshot.starWishState.wishes.forEach((wish) => result.push({
    sourceType: 'star_wish_created', sourceId: wish.id, occurredAt: wish.createdAt, localDate: wish.localDate,
    title: '一颗星愿在这里留下记录。', summary: '在这里留下过一条星愿。',
    debugGenerated: wish.debugGenerated,
  }))

  const firstDetectedEvent = [...snapshot.celestialEvents]
    .filter((event) => event.type !== 'gift_token' && Boolean(event.detectedAt || event.recoveredAt))
    .sort((a, b) => (a.detectedAt ?? a.recoveredAt ?? a.generatedAt).localeCompare(b.detectedAt ?? b.recoveredAt ?? b.generatedAt))[0]
  if (firstDetectedEvent) result.push({
    sourceType: 'celestial_event', sourceId: firstDetectedEvent.id,
    occurredAt: firstDetectedEvent.detectedAt ?? firstDetectedEvent.recoveredAt ?? firstDetectedEvent.generatedAt,
    localDate: firstDetectedEvent.localDate, title: '第一次检测到未知星体。',
    summary: '一次真实的 Celestial Event 检测被保留下来。', debugGenerated: firstDetectedEvent.debugGenerated,
  })

  snapshot.collections.artifacts.forEach((artifact) => {
    const event = snapshot.celestialEvents.find((item) => item.id === artifact.eventId)
    result.push({
      sourceType: 'artifact_discovered', sourceId: artifact.id, occurredAt: artifact.obtainedAt,
      localDate: event?.localDate, title: '一件 Artifact 被回收。',
      summary: '已发现的 Artifact 在这里留下观测记录。', debugGenerated: event?.debugGenerated,
    })
  })

  const spectrum = milestone('PLANET_SPECTRUM_ESTABLISHED')
  const spectrumAt = snapshot.planetPersonalization.spectrumStabilizedAt ?? spectrum?.establishedAt
  if (spectrumAt) result.push({
    sourceType: 'spectrum_stabilized', sourceId: 'first-spectrum',
    occurredAt: spectrumAt, title: 'Planet 第一次拥有了属于自己的色谱。',
    summary: '星体色谱已稳定。', significantSnapshot: true, layers: { signature: true, spectrum: true, surface: false },
  })

  const surface = milestone('PLANET_SURFACE_ESTABLISHED')
  const surfaceAt = snapshot.planetPersonalization.surfaceAnchoredAt ?? surface?.establishedAt
  if (surfaceAt) result.push({
    sourceType: 'surface_anchored', sourceId: 'surface-v1', occurredAt: surfaceAt,
    title: 'Planet 的地表观测第一次建立。', summary: snapshot.planetPersonalization.surfaceMotifs.length
      ? '稳定地表区域已经形成。'
      : '未知地表被确认为 Planet 的稳定状态。',
    significantSnapshot: true, layers: { signature: true, spectrum: true, surface: true },
  })

  const firstShaping = snapshot.stardustShaping.firstShapedAt
  if (firstShaping) result.push({
    sourceType: 'first_stardust_shaping', sourceId: 'first-shaping', occurredAt: firstShaping,
    title: '第一次主动改变 Planet。', summary: '星尘第一次被聚集到这个世界中。',
    significantSnapshot: true, layers: { signature: true, spectrum: true, surface: true },
  })

  const firstSatellite = [...snapshot.stardustShaping.microSatellites].sort((a, b) => a.formedAt.localeCompare(b.formedAt))[0]
  if (firstSatellite) result.push({
    sourceType: 'first_micro_satellite', sourceId: firstSatellite.id, occurredAt: firstSatellite.formedAt,
    title: '第一颗微星已经凝聚。', summary: '一颗由可回收星尘形成的微星进入稳定轨道。',
    significantSnapshot: true, layers: { signature: true, spectrum: true, surface: true },
  })

  const firstResonance = [...snapshot.resonanceEvents]
    .filter((event) => event.state === 'stabilized' && event.stabilizedAt)
    .sort((left, right) => left.stabilizedAt!.localeCompare(right.stabilizedAt!))[0]
  if (firstResonance?.stabilizedAt) result.push({
    sourceType: 'first_planet_resonance', sourceId: firstResonance.id,
    occurredAt: firstResonance.stabilizedAt, localDate: firstResonance.localDate,
    title: 'Planet 第一次产生完整共振。', summary: '过去、今日天空与地表在这里形成了稳定联系。',
    significantSnapshot: true, layers: { signature: true, spectrum: true, surface: true }, debugGenerated: firstResonance.debugGenerated,
  })

  const firstBeacon = [...snapshot.futureBeacons]
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt))[0]
  if (firstBeacon) result.push({
    sourceType: 'first_future_beacon', sourceId: firstBeacon.id,
    occurredAt: firstBeacon.createdAt, localDate: firstBeacon.createdLocalDate,
    title: '第一枚未来信标建立。', summary: '当前 Planet 第一次为未来留下了重新观测坐标。',
    significantSnapshot: true,
    planetSnapshot: structuredClone(firstBeacon.sourcePlanetSnapshot),
    debugGenerated: firstBeacon.debugGenerated,
  })

  snapshot.futureBeacons.filter((beacon) => beacon.openedAt).forEach((beacon) => result.push({
    sourceType: 'future_beacon_opened', sourceId: beacon.id,
    occurredAt: beacon.openedAt!, title: '一枚未来信标被重新观测。',
    summary: '过去留下的坐标在这里与现在重新相遇。', significantSnapshot: true,
    debugGenerated: beacon.debugGenerated,
  }))

  const primaryCore = snapshot.universeCore.primaryCoreId
    ? snapshot.universeCoreSnapshots.find((item) => item.id === snapshot.universeCore.primaryCoreId)
    : snapshot.universeCoreSnapshots[0]
  if (primaryCore && snapshot.universeCore.stabilizedAt) result.push({
    sourceType: 'universe_core_stabilized', sourceId: primaryCore.id,
    occurredAt: snapshot.universeCore.stabilizedAt,
    title: '宇宙核心已稳定。', summary: '第一份 Universe Core Snapshot 在这里形成。',
    significantSnapshot: true, layers: { signature: true, spectrum: true, surface: true }, debugGenerated: primaryCore.debugGenerated,
  })

  snapshot.unknownCoordinates.filter((coordinate) => coordinate.stabilizedAt).forEach((coordinate) => result.push({
    sourceType: 'unknown_coordinate_stabilized', sourceId: coordinate.id,
    occurredAt: coordinate.stabilizedAt!,
    title: `${coordinate.designation} 已稳定。`, summary: '一个现有宇宙模型无法解析的区域已保持稳定。',
    significantSnapshot: true, layers: { signature: true, spectrum: true, surface: true }, debugGenerated: coordinate.debugGenerated,
  }))

  snapshot.encounters.history
    .filter((record) => record.kind === 'relationship_established')
    .forEach((record) => result.push({
      sourceType: 'encounter', sourceId: record.id, occurredAt: record.occurredAt,
      title: '一条其他宇宙轨道曾在这里建立。',
      summary: '一次真实的 Universe Encounter 建立了本地轨道。',
    }))
  return result
}

export class UniverseMomentRegistry {
  reconcile(snapshot: UniverseSnapshot, options: MomentReconcileOptions): number {
    const backfilled = Boolean(options.backfilled)
    const existingIds = new Set(snapshot.universeMoments.map((item) => item.id))
    let created = 0
    for (const evidence of evidenceFrom(snapshot)) {
      const id = universeMomentId(evidence.sourceType, evidence.sourceId, evidence.occurredAt)
      if (existingIds.has(id)) continue
      const parsedTime = new Date(evidence.occurredAt).getTime()
      const datePrecision = evidence.occurredAt.includes('T') && !Number.isNaN(parsedTime) ? 'instant' : 'date'
      let derivedLocalDate = evidence.occurredAt
      if (!evidence.localDate && datePrecision === 'instant') {
        try { derivedLocalDate = (options.localDateFromInstant ?? localDateFallback)(evidence.occurredAt) }
        catch { derivedLocalDate = localDateFallback(evidence.occurredAt) }
      }
      const localDate = evidence.localDate ?? derivedLocalDate
      const moment: UniverseMoment = {
        id,
        sourceType: evidence.sourceType,
        ...(evidence.sourceId ? { sourceId: evidence.sourceId } : {}),
        occurredAt: evidence.occurredAt,
        localDate,
        datePrecision,
        title: evidence.title,
        summary: evidence.summary,
        ...(evidence.significantSnapshot
          ? { planetSnapshot: evidence.planetSnapshot ?? createHistoricalPlanetSnapshot(snapshot, {
            generatedAt: options.createdAt,
            layers: evidence.layers,
            signature: evidence.signature,
            backfilled,
          }) }
          : {}),
        privacy: 'private',
        createdAt: options.createdAt,
        version: 1,
        ...(backfilled ? { backfilled: true } : {}),
        ...(evidence.debugGenerated ? { debugGenerated: true } : {}),
      }
      snapshot.universeMoments.push(moment)
      existingIds.add(id)
      created += 1
    }
    snapshot.universeMoments.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.id.localeCompare(b.id))
    return created
  }
}

export const universeMomentRegistry = new UniverseMomentRegistry()
