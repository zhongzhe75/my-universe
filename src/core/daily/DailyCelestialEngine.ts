import {
  dailyAvoidTemplates,
  dailyGuidanceTemplates,
  dailySignalTemplates,
  luckyElementTemplates,
  type DailyTextTemplate,
} from '../../content/daily'
import {
  celestialContentTemplates,
  signalLevelOrder,
  type CelestialContentTemplate,
} from '../../content/celestial'
import type { PrivateContent } from '../../content/types'
import type {
  CalibrationAxisId,
  CalibrationTraits,
  CelestialEvent,
  CelestialEventType,
  CelestialSignalLevel,
  DailyObservation,
  OwnerProfile,
  UniverseProfile,
  UniverseState,
} from '../models/universe'
import { SeededRandom } from './seededRandom'
import { SpecialDateResolver, specialDateResolver } from './SpecialDateResolver'

import { zodiacService } from '../zodiac/ZodiacService'

export const DAILY_ENGINE_VERSION = 2
const AXES: CalibrationAxisId[] = ['structure', 'exploration', 'detail', 'expression', 'connection', 'intuition']

interface GenerateObservationInput {
  localDate: string
  owner: OwnerProfile
  profile: UniverseProfile
  universe: UniverseState
  history: DailyObservation[]
  generatedAt: string
}

function renderIdentityText(text: string, owner: OwnerProfile): string {
  if (!owner.zodiacId) return text.replaceAll('{ZODIAC}', '当前').replaceAll('{SYMBOL}', '·').replaceAll('{PLANET}', '这颗星球')
  const zodiac = zodiacService.get(owner.zodiacId)
  return text
    .replaceAll('{ZODIAC}', zodiac.nameEn)
    .replaceAll('{SYMBOL}', zodiac.symbol)
    .replaceAll('{PLANET}', zodiacService.planetDesignation(owner.birthDate))
}

interface GenerateEventInput {
  observation: DailyObservation
  profile: UniverseProfile
  owner: OwnerProfile
  generatedAt: string
  forceType?: CelestialEventType
  forceLevel?: CelestialSignalLevel
}

function clamp(value: number, minimum = 0.84, maximum = 1.18): number {
  return Math.min(maximum, Math.max(minimum, Number(value.toFixed(3))))
}

function normalizedTraits(profile: UniverseProfile): CalibrationTraits {
  return Object.fromEntries(AXES.map((axis) => [axis, profile.traits[axis] ?? 0.5])) as CalibrationTraits
}

function affinityWeight(
  baseWeight: number,
  affinity: Partial<Record<CalibrationAxisId, number>> | undefined,
  traits: CalibrationTraits,
): number {
  const adjustment = Object.entries(affinity ?? {}).reduce((total, [axis, strength]) => (
    total + (traits[axis as CalibrationAxisId] - 0.5) * (strength ?? 0) * 1.3
  ), 0)
  return Math.max(0.04, baseWeight * (1 + adjustment))
}

function chooseWeighted<T>(
  items: T[],
  random: SeededRandom,
  weightFor: (item: T) => number,
): T {
  if (items.length === 0) throw new Error('Daily celestial template pool is empty')
  const weights = items.map((item) => Math.max(0, weightFor(item)))
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  let target = random.next() * total
  for (let index = 0; index < items.length; index += 1) {
    target -= weights[index]
    if (target <= 0) return items[index]
  }
  return items[items.length - 1]
}

function chooseWithoutRecent(
  templates: DailyTextTemplate[],
  recentIds: string[],
  random: SeededRandom,
  traits: CalibrationTraits,
): DailyTextTemplate {
  const windows = [7, 3, 1, 0]
  for (const window of windows) {
    const excluded = new Set(recentIds.slice(-window))
    const available = templates.filter((template) => !excluded.has(template.id))
    if (available.length > 0) {
      return chooseWeighted(available, random, (item) => affinityWeight(item.weight, item.traitAffinity, traits))
    }
  }
  return templates[0]
}

function traitSources(traits: CalibrationTraits): CalibrationAxisId[] {
  return [...AXES]
    .sort((left, right) => Math.abs(traits[right] - 0.5) - Math.abs(traits[left] - 0.5))
    .slice(0, 3)
}

function minimumLevelMet(minimum: CelestialSignalLevel | undefined, actual: CelestialSignalLevel): boolean {
  if (!minimum) return true
  return signalLevelOrder.indexOf(actual) >= signalLevelOrder.indexOf(minimum)
}

export class DailyCelestialEngine {
  constructor(
    private readonly privateContent: PrivateContent,
    private readonly specialDates: SpecialDateResolver = specialDateResolver,
  ) {}

  seedFor(localDate: string, universeId: string): string {
    return `${universeId}|${localDate}|daily-celestial-v${DAILY_ENGINE_VERSION}`
  }

  generateObservation(input: GenerateObservationInput): DailyObservation {
    const owner = input.owner
    const seed = this.seedFor(input.localDate, owner.universeId)
    const random = new SeededRandom(seed)
    const traits = normalizedTraits(input.profile)
    const recentPrimaryIds = [...input.history]
      .sort((left, right) => left.localDate.localeCompare(right.localDate))
      .slice(-7)
      .map((observation) => observation.primarySignalId)
    const privateSignals: DailyTextTemplate[] = this.privateContent.daily.specialSignals.map((item) => ({
      ...item,
      tags: ['private'],
    }))
    const signals = [...dailySignalTemplates, ...privateSignals]
    const primary = chooseWithoutRecent(signals, recentPrimaryIds, random, traits)
    const secondaryPool = signals.filter((template) => template.id !== primary.id)
    const secondary = random.next() < 0.48
      ? chooseWeighted(secondaryPool, random, (item) => affinityWeight(item.weight, item.traitAffinity, traits))
      : undefined

    const guidanceCount = random.next() < 0.56 ? 2 : 1
    const guidancePool = [...dailyGuidanceTemplates]
    const goodFor = Array.from({ length: guidanceCount }, () => {
      const picked = chooseWeighted(guidancePool, random, (item) => affinityWeight(item.weight, item.traitAffinity, traits))
      guidancePool.splice(guidancePool.indexOf(picked), 1)
      return { id: picked.id, text: picked.text }
    })
    const avoidTemplate = random.next() < 0.58
      ? chooseWeighted(dailyAvoidTemplates, random, (item) => affinityWeight(item.weight, item.traitAffinity, traits))
      : undefined
    const luckyTemplate = random.next() < 0.52
      ? chooseWeighted(luckyElementTemplates, random, (item) => item.weight)
      : undefined
    const specialDateKind = this.specialDates.resolve(input.localDate, owner.birthDate)
    const birthdayLift = specialDateKind === 'birthday' ? 0.035 : 0
    const stateInfluence = (input.universe.skyState.density - 0.64) * 0.2

    const usedTemplateIds = [primary.id, ...goodFor.map((item) => item.id)]
    if (secondary) usedTemplateIds.push(secondary.id)
    if (avoidTemplate) usedTemplateIds.push(avoidTemplate.id)
    if (luckyTemplate) usedTemplateIds.push(luckyTemplate.id)

    return {
      id: `daily-${input.localDate}`,
      localDate: input.localDate,
      seed,
      engineVersion: DAILY_ENGINE_VERSION,
      skyState: {
        starDensityModifier: clamp(random.between(0.94, 1.07) + (traits.detail - 0.5) * 0.05 + stateInfluence),
        dustActivityModifier: clamp(random.between(0.9, 1.08) + (traits.exploration - 0.5) * 0.08 + birthdayLift),
        auroraModifier: clamp(random.between(0.91, 1.08) + (traits.expression - 0.5) * 0.07 + birthdayLift),
        cloudDriftModifier: clamp(random.between(0.9, 1.09) + (traits.intuition - 0.5) * 0.08),
        distantLightModifier: clamp(random.between(0.91, 1.08) + (traits.exploration + traits.connection - 1) * 0.045 + birthdayLift),
        meteorActivityModifier: clamp(random.between(0.86, 1.12) + (traits.exploration + traits.intuition - 1) * 0.04 + birthdayLift, 0.82, 1.22),
        atmospherePulseModifier: clamp(random.between(0.92, 1.07) + (traits.expression - 0.5) * 0.07),
      },
      primarySignalId: primary.id,
      primarySignal: renderIdentityText(primary.text, owner),
      secondarySignalId: secondary?.id,
      secondarySignal: secondary ? renderIdentityText(secondary.text, owner) : undefined,
      goodFor: goodFor.map((item) => ({ ...item, text: renderIdentityText(item.text, owner) })),
      avoid: avoidTemplate ? { id: avoidTemplate.id, text: renderIdentityText(avoidTemplate.text, owner) } : undefined,
      luckyElement: luckyTemplate ? { type: luckyTemplate.type, value: luckyTemplate.value } : undefined,
      sourceTraitIds: traitSources(traits),
      usedTemplateIds,
      specialDateKind,
      generatedAt: input.generatedAt,
    }
  }

  generateEvent(input: GenerateEventInput): CelestialEvent {
    const seed = `${input.observation.seed}|celestial-event`
    const random = new SeededRandom(seed)
    const traits = normalizedTraits(input.profile)
    const level = input.forceLevel ?? this.chooseLevel(random, input.observation.specialDateKind === 'birthday')
    const privateTemplates: CelestialContentTemplate[] = [
      ...this.privateContent.daily.messages.map((item) => ({ ...item, type: 'message' as const, tags: ['private'] })),
      ...this.privateContent.daily.microMissions.map((item) => ({ ...item, type: 'micro_mission' as const, tags: ['private'] })),
      ...this.privateContent.daily.giftTokens.map((item) => ({
        ...item,
        type: 'gift_token' as const,
        tags: ['private', 'gift'],
        minimumLevel: 'III' as const,
      })),
      ...(input.observation.specialDateKind === 'birthday'
        ? this.privateContent.daily.birthdayEvents.map((item) => ({
          ...item,
          tags: ['private', 'birthday'],
          minimumLevel: item.level,
        }))
        : []),
    ]
    let pool = [...celestialContentTemplates, ...privateTemplates]
      .filter((template) => minimumLevelMet(template.minimumLevel, level))
    if (input.forceType) pool = pool.filter((template) => template.type === input.forceType)
    if (pool.length === 0) pool = celestialContentTemplates.filter((template) => template.type === 'stardust')
    const template = chooseWeighted(pool, random, (item) => affinityWeight(item.weight, item.traitAffinity, traits))
    const stardustByLevel: Record<CelestialSignalLevel, [number, number]> = {
      I: [12, 20], II: [20, 31], III: [32, 48], OMEGA: [50, 66],
    }
    const [minimumDust, maximumDust] = stardustByLevel[level]
    const residualByLevel: Record<CelestialSignalLevel, [number, number]> = {
      I: [6, 9], II: [8, 12], III: [11, 15], OMEGA: [15, 18],
    }
    const [minimumResidual, maximumResidual] = residualByLevel[level]
    const title = renderIdentityText(template.title, input.owner)
    const description = renderIdentityText(template.description, input.owner)

    return {
      id: `event-${input.observation.localDate}`,
      observationId: input.observation.id,
      localDate: input.observation.localDate,
      seed,
      type: template.type,
      level,
      status: 'undiscovered',
      contentId: template.id,
      title,
      description,
      stardustAmount: template.type === 'stardust'
        ? Math.round(random.between(minimumDust, maximumDust))
        : undefined,
      residualStardust: Math.round(random.between(minimumResidual, maximumResidual)),
      redeemable: template.redeemable,
      generatedAt: input.generatedAt,
    }
  }

  private chooseLevel(random: SeededRandom, birthday: boolean): CelestialSignalLevel {
    const roll = random.next()
    if (birthday && roll > 0.975) return 'OMEGA'
    if (roll > 0.94) return 'III'
    if (roll > 0.73) return 'II'
    return 'I'
  }
}
