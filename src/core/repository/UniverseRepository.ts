import { calibrationNodes } from '../../content/calibration'
import { content } from '../../content'
import { surfaceMotifConfig, surfaceMotifs } from '../../content/planetPersonalization'
import type { DateService } from '../../services/date/DateService'
import type { StorageAdapter } from '../../services/storage/StorageAdapter'
import { axisResultsToTraits, calculateAxisResults, createMockCalibrationChoices, getCompletedAxisCount, getFirstUnansweredIndex } from '../calibration/calibrationEngine'
import { DEFAULT_PLANET_APPEARANCE, mapAxesToPlanetAppearance } from '../calibration/planetAppearance'
import { DailyCelestialEngine } from '../daily/DailyCelestialEngine'
import { hashSeed } from '../daily/seededRandom'
import { identityService } from '../identity/IdentityService'
import { legacyIdentityDefaults } from '../identity/legacyIdentity'
import { recordWorldTransition } from '../milestones/worldStateTransitions'
import { worldCapabilityResolver } from '../capabilities/WorldCapabilityResolver'
import { generateUniverseSpectra, isValidUniverseSpectrum, NEUTRAL_UNIVERSE_SPECTRUM } from '../planet/spectrumEngine'
import { assertSurfaceMotifSelection, createSurfaceAnchor, generateSurfaceMotifSelection } from '../planet/surfaceEngine'
import { freeStardust, stardustShapingEngine, type AllocateStardustInput } from '../planet/StardustShapingEngine'
import { createPeer, createVerifiedPeer, peerDisplayName, syncPeerProfile, updateLocalRemark } from '../peers/PeerUniverseService'
import { echoScheduler } from '../temporal/EchoScheduler'
import { hiddenSignalEngine, temporalGlyphFrom } from '../temporal/HiddenSignalEngine'
import { universeMomentRegistry } from '../temporal/UniverseMomentRegistry'
import { resonanceEngine } from '../resonance/ResonanceEngine'
import { futureBeaconEngine, resolveFutureBeaconDate, type FutureBeaconDateKind } from '../future/FutureBeaconEngine'
import { compareCurrentToUniverseCore, createUniverseCoreSnapshot, type UniverseCoreComparison } from '../convergence/UniverseCoreEngine'
import { unknownCoordinateEngine } from '../convergence/UnknownCoordinateEngine'
import { calculateResonanceComparisons } from '../zodiac/resonanceEngine'
import { generateUniverseSignatureV2 } from '../zodiac/signatureEngine'
import { canRevealStarWish, createStarCoordinate } from '../zodiac/starWishEngine'
import { zodiacService } from '../zodiac/ZodiacService'
import { migrateFinalCoordinate, migrateMilestoneState, normalizeUnknownCoordinate } from '../migrations/worldificationV12'
import type {
  CalibrationAxisId, CalibrationState, CelestialEvent, CelestialEventType, CelestialSignalLevel,
  DailyObservation, EncounterCommitPhase, Gender, OwnerBirthDate, PendingEncounterCommit, PlanetLocation, PublicProfileSettings, PublicUniverseProfile,
  FutureBeacon, HiddenSignal, PlanetResonanceEvent, ResonanceKind, ResonanceTrace, StarWish, StardustAllocation, SurfaceMotifId, UnknownCoordinate,
  UniverseCoreSnapshot, UniverseEcho, UniverseMilestoneId, UniverseSignature, UniverseSnapshot, UniverseSpectrum, WorldCapabilities, ZodiacResonanceKind,
} from '../models/universe'
import { createInitialSnapshot } from '../state/initialState'

export const UNIVERSE_STORAGE_KEY = 'my-universe.snapshot.v1'
type Listener = () => void
type UnknownRecord = Record<string, unknown>
const isRecord = (value: unknown): value is UnknownRecord => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const NEUTRAL_DAILY_SKY: DailyObservation['skyState'] = { starDensityModifier: 1, dustActivityModifier: 1, auroraModifier: 1, cloudDriftModifier: 1, distantLightModifier: 1, meteorActivityModifier: 1, atmospherePulseModifier: 1 }
const normalizeDailyObservations = (value: unknown): DailyObservation[] => Array.isArray(value)
  ? value.filter(isRecord).map((observation, index) => ({
    ...observation,
    id: String(observation.id ?? `legacy-daily:${index}`),
    localDate: String(observation.localDate ?? ''),
    seed: String(observation.seed ?? `legacy-daily:${observation.localDate ?? index}`),
    engineVersion: Number(observation.engineVersion ?? 1),
    skyState: { ...NEUTRAL_DAILY_SKY, ...(isRecord(observation.skyState) ? observation.skyState : {}) },
    primarySignalId: String(observation.primarySignalId ?? `legacy-signal:${index}`),
    primarySignal: String(observation.primarySignal ?? ''),
    goodFor: Array.isArray(observation.goodFor) ? observation.goodFor : [],
    sourceTraitIds: Array.isArray(observation.sourceTraitIds) ? observation.sourceTraitIds : [],
    usedTemplateIds: Array.isArray(observation.usedTemplateIds) ? observation.usedTemplateIds : [],
    generatedAt: String(observation.generatedAt ?? ''),
  } as DailyObservation))
  : []

export interface CalibrationAnswerResult { completedNow: boolean; completedAxis: boolean; nextNodeIndex: number }
export interface DailyCycleResult { observation: DailyObservation; event: CelestialEvent; generatedNow: boolean }
export interface SignatureGenerationResult { signature: UniverseSignature; generatedNow: boolean }
export interface OwnerSetupInput { displayName: string; birthDate: OwnerBirthDate; gender: Gender; customGenderLabel?: string }
export interface CreateFutureBeaconInput {
  dateKind: FutureBeaconDateKind
  customLocalDate?: string
  linkedStarWishId?: string
  note?: string
  debugGenerated?: boolean
}

export class UniverseRepository {
  private snapshot: UniverseSnapshot
  private readonly listeners = new Set<Listener>()
  private readonly dailyEngine: DailyCelestialEngine

  constructor(private readonly storage: StorageAdapter, private readonly dates: DateService, engine?: DailyCelestialEngine) {
    this.dailyEngine = engine ?? new DailyCelestialEngine(content)
    this.snapshot = this.load()
    this.storage.setItem(UNIVERSE_STORAGE_KEY, JSON.stringify(this.snapshot))
    if (this.snapshot.app.debugDateOverride) this.dates.setDebugOverride(this.snapshot.app.debugDateOverride)
  }

  getSnapshot = (): UniverseSnapshot => this.snapshot
  subscribe = (listener: Listener): (() => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }

  recordOpen(): void {
    this.update((draft) => { draft.app.openCount += 1; draft.app.lastOpenDate = this.dates.now().toISOString() })
    if (this.snapshot.owner?.setupCompleted && this.snapshot.calibration.status === 'completed') this.ensureTodayCycle()
  }

  completeOwnerSetup(input: OwnerSetupInput): void {
    this.update((draft) => {
      const now = this.dates.now().toISOString()
      const universeId = draft.owner?.universeId ?? identityService.createUniverseId()
      const createdAt = draft.owner?.createdAt ?? now
      const old = draft.owner
      const next = identityService.createOwner({ ...input, now, universeId, setupCompleted: true })
      next.createdAt = createdAt
      next.profileRevision = old?.profileRevision ?? 1
      draft.owner = next
      draft.profile.id = universeId
      draft.profile.updatedAt = now
      draft.universe.planetState.planetId = `planet:${universeId}`
      draft.universe.planetState.designation = zodiacService.planetDesignation(next.birthDate)
      draft.universe.planetState.zodiacId = next.zodiacId
      if (old && (old.birthDate.month !== next.birthDate.month || old.birthDate.day !== next.birthDate.day)) {
        draft.signatures.forEach((signature) => { if (signature.status !== 'archived') signature.status = 'archived' })
        draft.resonanceComparisons = []
        for (const wish of draft.starWishState.wishes) if (wish.status === 'sealed' && wish.revealRule) wish.revealRule.revealOnLocalDate = this.dates.getNextOwnerBirthday(next.birthDate)
      }
      draft.universe.lastUpdatedAt = now
    })
  }

  updateDisplayName(displayName: string): void {
    this.update((draft) => {
      if (!draft.owner) throw new Error('Owner profile is missing')
      const normalized = Array.from(displayName.trim()).slice(0, 30).join('')
      if (!normalized || normalized === draft.owner.displayName) return
      draft.owner.displayName = normalized
      if (draft.publicProfileSettings.displayName) draft.owner.profileRevision += 1
      draft.owner.updatedAt = this.dates.now().toISOString()
    })
  }

  updateGender(gender: Gender, customGenderLabel?: string): void {
    this.update((draft) => {
      if (!draft.owner) throw new Error('Owner profile is missing')
      const label = gender === 'custom' ? Array.from(customGenderLabel?.trim() ?? '').slice(0, 30).join('') : undefined
      if (gender === 'custom' && !label) throw new Error('Custom gender label is required')
      if (draft.owner.gender === gender && draft.owner.customGenderLabel === label) return
      draft.owner.gender = gender
      if (label) draft.owner.customGenderLabel = label; else delete draft.owner.customGenderLabel
      if (draft.publicProfileSettings.gender) draft.owner.profileRevision += 1
      draft.owner.updatedAt = this.dates.now().toISOString()
    })
  }

  correctBirthDate(birthDate: OwnerBirthDate): void {
    zodiacService.assertValidBirthDate(birthDate)
    this.update((draft) => {
      if (!draft.owner) throw new Error('Owner profile is missing')
      const old = draft.owner.birthDate
      if (old.year === birthDate.year && old.month === birthDate.month && old.day === birthDate.day) return
      const birthdayChanged = old.month !== birthDate.month || old.day !== birthDate.day
      const birthYearChanged = old.year !== birthDate.year
      const now = this.dates.now().toISOString()
      draft.owner.birthDate = structuredClone(birthDate)
      draft.owner.zodiacId = zodiacService.resolve(birthDate.month, birthDate.day).id
      if ((birthdayChanged && (draft.publicProfileSettings.birthday || draft.publicProfileSettings.zodiac || draft.publicProfileSettings.planet || draft.publicProfileSettings.signature)) || (birthYearChanged && draft.publicProfileSettings.birthYear)) draft.owner.profileRevision += 1
      draft.owner.updatedAt = now
      draft.universe.planetState.designation = zodiacService.planetDesignation(birthDate)
      draft.universe.planetState.zodiacId = draft.owner.zodiacId
      if (birthdayChanged) {
        draft.signatures.forEach((signature) => { if (signature.status !== 'archived') signature.status = 'archived' })
        draft.resonanceComparisons = []
        for (const wish of draft.starWishState.wishes) {
          if (wish.status === 'sealed' && wish.revealRule?.kind === 'next_birthday') wish.revealRule.revealOnLocalDate = this.dates.getNextOwnerBirthday(birthDate)
        }
      }
      draft.universe.lastUpdatedAt = now
    })
  }

  setPublicProfileSetting(field: keyof PublicProfileSettings, enabled: boolean): void {
    this.update((draft) => {
      if (draft.publicProfileSettings[field] === enabled) return
      draft.publicProfileSettings[field] = enabled
      if (draft.owner) { draft.owner.profileRevision += 1; draft.owner.updatedAt = this.dates.now().toISOString() }
    })
  }

  incrementProfileRevisionForDevelopment(): void { this.update((draft) => { if (draft.owner) draft.owner.profileRevision += 1 }) }
  regenerateInstallationId(): void { this.update((draft) => { draft.app.installationId = identityService.createInstallationId() }) }
  resetOwnerSetupForDevelopment(): void { this.update((draft) => { if (draft.owner) draft.owner.setupCompleted = false }) }

  upsertPeer(remoteProfile: PublicUniverseProfile): void {
    this.update((draft) => {
      const now = this.dates.now().toISOString()
      const index = draft.peers.findIndex((item) => item.peerUniverseId === remoteProfile.universeId)
      if (index < 0) { draft.peers.push(createPeer(remoteProfile, now)); draft.galaxy.peerOrbitOrder.push(remoteProfile.universeId); draft.galaxy.orbitMetadata.push({ peerUniverseId: remoteProfile.universeId, orbitIndex: draft.galaxy.peerOrbitOrder.length - 1, phase: (draft.galaxy.peerOrbitOrder.length * .173) % 1, inclination: ((draft.galaxy.peerOrbitOrder.length % 5) - 2) * .08 }) }
      else draft.peers[index] = syncPeerProfile(draft.peers[index], remoteProfile, now)
      draft.galaxy.updatedAt = now
    })
  }
  setPeerLocalRemark(peerUniverseId: string, remark?: string): void { this.update((draft) => { const index = draft.peers.findIndex((item) => item.peerUniverseId === peerUniverseId); if (index >= 0) draft.peers[index] = updateLocalRemark(draft.peers[index], remark) }) }
  setPeerRelationshipForDevelopment(peerUniverseId: string, status: 'pending' | 'accepted'): void { this.update((draft) => { const peer = draft.peers.find((item) => item.peerUniverseId === peerUniverseId); if (!peer || !draft.owner) return; const now = this.dates.now().toISOString(); peer.relationship = { kind: 'friend', status, requestedByUniverseId: draft.owner.universeId, requestedAt: peer.relationship?.requestedAt ?? now, ...(status === 'accepted' ? { respondedAt: now } : {}) } }) }
  peerDisplayName(peerUniverseId: string): string | undefined { const peer = this.snapshot.peers.find((item) => item.peerUniverseId === peerUniverseId); return peer ? peerDisplayName(peer) : undefined }
  removePeer(peerUniverseId: string): void { this.update((draft) => { draft.peers = draft.peers.filter((item) => item.peerUniverseId !== peerUniverseId); draft.galaxy.peerOrbitOrder = draft.galaxy.peerOrbitOrder.filter((id) => id !== peerUniverseId); draft.galaxy.orbitMetadata = draft.galaxy.orbitMetadata.filter((item) => item.peerUniverseId !== peerUniverseId); draft.encounters.pendingCommits = draft.encounters.pendingCommits.filter((item) => item.peerUniverseId !== peerUniverseId); draft.galaxy.updatedAt = this.dates.now().toISOString() }) }

  stageEncounterCommit(commit: PendingEncounterCommit): void {
    this.update((draft) => {
      const ownerId = draft.owner?.universeId
      if (!ownerId || commit.authentication.localUniverseId !== ownerId || commit.authentication.remoteUniverseId !== commit.peerUniverseId) throw new Error('Encounter commit identity mismatch')
      const existing = draft.encounters.pendingCommits.findIndex((item) => item.commitId === commit.commitId)
      if (existing >= 0) draft.encounters.pendingCommits[existing] = structuredClone(commit)
      else draft.encounters.pendingCommits.push(structuredClone(commit))
    })
  }

  setEncounterCommitPhase(commitId: string, phase: EncounterCommitPhase): void {
    this.update((draft) => {
      const commit = draft.encounters.pendingCommits.find((item) => item.commitId === commitId)
      if (!commit) throw new Error('Pending encounter commit not found')
      commit.phase = phase
      commit.updatedAt = this.dates.now().toISOString()
    })
  }

  finalizeEncounterCommit(commitId: string): void {
    this.update((draft) => {
      const commit = draft.encounters.pendingCommits.find((item) => item.commitId === commitId)
      if (!commit || commit.phase !== 'acknowledged') throw new Error('Encounter commit is not acknowledged')
      const now = this.dates.now().toISOString()
      const index = draft.peers.findIndex((item) => item.peerUniverseId === commit.peerUniverseId)
      const peer = createVerifiedPeer(commit.remoteProfile, commit.relationship, { ...commit.authentication, authState: 'verified', lastVerifiedAt: now }, now, index >= 0 ? draft.peers[index] : undefined)
      if (index >= 0) draft.peers[index] = peer
      else {
        draft.peers.push(peer)
        draft.galaxy.peerOrbitOrder.push(peer.peerUniverseId)
        const orbitIndex = draft.galaxy.peerOrbitOrder.length - 1
        draft.galaxy.orbitMetadata.push({ peerUniverseId: peer.peerUniverseId, orbitIndex, phase: ((orbitIndex + 1) * .173) % 1, inclination: (((orbitIndex + 1) % 5) - 2) * .08 })
      }
      const wasExisting = index >= 0
      draft.encounters.history.push({ id: `encounter:${commit.commitId}`, kind: wasExisting ? 'relationship_updated' : 'relationship_established', peerUniverseId: peer.peerUniverseId, relationshipKind: peer.relationship?.kind, occurredAt: now })
      draft.encounters.pendingCommits = draft.encounters.pendingCommits.filter((item) => item.commitId !== commitId)
      draft.galaxy.updatedAt = now
    })
  }

  syncAuthenticatedPeer(remoteProfile: PublicUniverseProfile, relationshipId: string): 'updated' | 'stable' {
    let result: 'updated' | 'stable' = 'stable'
    this.update((draft) => {
      const peer = draft.peers.find((item) => item.peerUniverseId === remoteProfile.universeId)
      if (!peer?.authentication || peer.authState !== 'verified' || peer.authentication.relationshipId !== relationshipId) throw new Error('Peer relationship is not authenticated')
      const now = this.dates.now().toISOString()
      const before = peer.lastReceivedRevision
      const next = syncPeerProfile(peer, remoteProfile, now)
      const index = draft.peers.indexOf(peer)
      next.authentication = { ...next.authentication!, lastVerifiedAt: now }
      draft.peers[index] = next
      if (remoteProfile.profileRevision > before) {
        result = 'updated'
        draft.encounters.history.push({ id: `sync:${remoteProfile.universeId}:${remoteProfile.profileRevision}`, kind: 'profile_synced', peerUniverseId: remoteProfile.universeId, occurredAt: now })
      }
      draft.galaxy.updatedAt = now
    })
    return result
  }

  abandonEncounterCommit(commitId: string): void { this.update((draft) => { draft.encounters.pendingCommits = draft.encounters.pendingCommits.filter((item) => item.commitId !== commitId) }) }

  ensureTodayCycle(): DailyCycleResult {
    const owner = this.snapshot.owner
    if (!owner?.setupCompleted) throw new Error('Owner setup is required before daily observation')
    const localDate = this.dates.toLocalDateString()
    const existingObservation = this.snapshot.dailyObservations.find((item) => item.localDate === localDate)
    const existingEvent = this.snapshot.celestialEvents.find((item) => item.localDate === localDate)
    if (existingObservation && existingEvent) return { observation: existingObservation, event: existingEvent, generatedNow: false }
    let generatedNow = false
    this.update((draft) => {
      const currentOwner = draft.owner
      if (!currentOwner?.setupCompleted) throw new Error('Owner setup is required')
      const now = this.dates.now().toISOString()
      let observation = draft.dailyObservations.find((item) => item.localDate === localDate)
      if (!observation) {
        observation = this.dailyEngine.generateObservation({ localDate, owner: structuredClone(currentOwner), profile: structuredClone(draft.profile), universe: structuredClone(draft.universe), history: structuredClone(draft.dailyObservations), generatedAt: now })
        draft.dailyObservations.push(observation); generatedNow = true
      }
      if (!draft.celestialEvents.some((item) => item.localDate === localDate)) draft.celestialEvents.push(this.dailyEngine.generateEvent({ observation, owner: structuredClone(currentOwner), profile: structuredClone(draft.profile), generatedAt: now }))
    })
    const observation = this.snapshot.dailyObservations.find((item) => item.localDate === localDate)
    const event = this.snapshot.celestialEvents.find((item) => item.localDate === localDate)
    if (!observation || !event) throw new Error('Today celestial cycle could not be established')
    return { observation, event, generatedNow }
  }

  viewTodayObservation(): void { const date = this.dates.toLocalDateString(); this.ensureTodayCycle(); this.update((d) => { const o = d.dailyObservations.find((x) => x.localDate === date); if (o && !o.firstViewedAt) o.firstViewedAt = this.dates.now().toISOString(); this.completeEligibleMilestones(d, this.dates.now().toISOString()) }) }
  detectTodayEvent(): boolean { const date = this.dates.toLocalDateString(); this.ensureTodayCycle(); let changed = false; this.update((d) => { const e = d.celestialEvents.find((x) => x.localDate === date); if (e?.status === 'undiscovered') { e.status = 'detected'; e.detectedAt = this.dates.now().toISOString(); changed = true } }); return changed }
  recoverTodayEvent(): boolean { const date = this.dates.toLocalDateString(); let changed = false; this.update((d) => { const e = d.celestialEvents.find((x) => x.localDate === date); if (e?.status !== 'detected') return; const now = this.dates.now().toISOString(); e.status = 'recovered'; e.recoveredAt = now; this.applyEventReward(d, e); const o = d.dailyObservations.find((x) => x.id === e.observationId); if (o?.firstViewedAt) o.completedAt ??= now; this.completeEligibleMilestones(d, now); changed = true }); return changed }
  setMissionDisposition(id: string, disposition: 'accepted' | 'kept'): void { this.update((d) => { const e = d.celestialEvents.find((x) => x.id === id); if (e?.type === 'micro_mission' && e.status === 'recovered') e.missionDisposition = disposition }) }
  redeemGiftToken(id: string): void { this.update((d) => { const t = d.collections.giftTokens.find((x) => x.id === id); if (!t?.redeemable || t.redeemedAt) return; const now = this.dates.now().toISOString(); t.redeemedAt = now; const e = d.celestialEvents.find((x) => x.id === t.eventId); if (e) e.redeemedAt = now }) }

  completeIntro(): void { this.update((d) => { d.app.hasCompletedIntro = true }) }
  replayIntro(): void { this.update((d) => { d.app.hasCompletedIntro = false }) }
  setDeveloperMode(value: boolean): void { this.update((d) => { d.app.developerMode = value }) }
  setDebugDateOverride(value: Date | null): void { this.dates.setDebugOverride(value); this.update((d) => { d.app.debugDateOverride = value?.toISOString() ?? null }) }
  setLegacyCompletionForDevelopment(value: number): void { this.update((d) => { d.universe.legacyCompletion = Math.min(99, Math.max(0, value)) }) }

  startCalibration(): void { if (this.snapshot.calibration.status !== 'not_started') return; this.update((d) => { d.calibration.status = 'in_progress'; d.calibration.startedAt = this.dates.now().toISOString(); d.calibration.currentNodeIndex = getFirstUnansweredIndex(d.calibration.answers) }) }
  setCalibrationNode(index: number): void { this.update((d) => { d.calibration.currentNodeIndex = Math.max(0, Math.min(calibrationNodes.length - 1, index)) }) }
  answerCalibrationNode(nodeId: string, optionId: string): CalibrationAnswerResult {
    const node = calibrationNodes.find((x) => x.id === nodeId); const option = node?.options.find((x) => x.id === optionId)
    if (!node || !option) throw new Error('Unknown calibration observation')
    let result: CalibrationAnswerResult = { completedNow: false, completedAxis: false, nextNodeIndex: this.snapshot.calibration.currentNodeIndex }
    this.update((d) => {
      const now = this.dates.now().toISOString(); const was = d.calibration.status === 'completed'; const before = getCompletedAxisCount(d.calibration.answers)
      delete d.calibration.debugGenerated; if (d.calibration.status === 'not_started') { d.calibration.status = 'in_progress'; d.calibration.startedAt = now }
      d.calibration.answers = [...d.calibration.answers.filter((a) => a.nodeId !== nodeId), { nodeId, optionId, value: option.value, answeredAt: now }].sort((a, b) => calibrationNodes.findIndex((x) => x.id === a.nodeId) - calibrationNodes.findIndex((x) => x.id === b.nodeId))
      d.calibration.axisResults = calculateAxisResults(d.calibration.answers)
      const after = getCompletedAxisCount(d.calibration.answers); const all = d.calibration.answers.length === calibrationNodes.length
      d.calibration.currentNodeIndex = all ? calibrationNodes.length - 1 : getFirstUnansweredIndex(d.calibration.answers)
      if (all) { d.calibration.status = 'completed'; d.calibration.completedAt ??= now; if (!was) { result.completedNow = true; recordWorldTransition(d, 'CALIBRATION_ESTABLISHED', now) } } else { d.calibration.status = 'in_progress'; delete d.calibration.completedAt }
      this.applyCalibrationDerivedState(d, after, now); result.completedAxis = after > before; result.nextNodeIndex = d.calibration.currentNodeIndex
    })
    if (result.completedNow && this.snapshot.owner?.setupCompleted) this.ensureTodayCycle()
    return result
  }
  acknowledgeMilestone(id?: UniverseMilestoneId): void { this.update((d) => { if (id) d.milestones.pending = d.milestones.pending.filter((x) => x !== id); else d.milestones.pending.shift() }) }

  detectEcho(id: string): boolean {
    let changed = false
    this.update((draft) => {
      const echo = draft.universeEchoes.find((item) => item.id === id)
      if (!echo || echo.state !== 'latent') return
      echo.state = 'detected'
      echo.detectedAt = this.dates.now().toISOString()
      changed = true
    })
    return changed
  }

  revealEcho(id: string): boolean {
    let changed = false
    this.update((draft) => {
      const echo = draft.universeEchoes.find((item) => item.id === id)
      if (!echo || echo.state === 'revealed') return
      const now = this.dates.now().toISOString()
      echo.detectedAt ??= now
      echo.state = 'revealed'
      echo.revealedAt = now
      recordWorldTransition(draft, 'TEMPORAL_LAYER_ESTABLISHED', now)
      this.updateTemporalVisualSummary(draft, 1, now)
      changed = true
    })
    return changed
  }

  detectHiddenSignal(id: string): boolean {
    let changed = false
    this.update((draft) => {
      const signal = draft.hiddenSignals.find((item) => item.id === id)
      if (!signal || signal.state !== 'latent') return
      signal.state = 'detected'
      signal.detectedAt = this.dates.now().toISOString()
      changed = true
    })
    return changed
  }

  advanceHiddenSignal(id: string): number {
    let progress = 0
    this.update((draft) => {
      const signal = draft.hiddenSignals.find((item) => item.id === id)
      if (!signal || signal.state === 'decoded') return
      const now = this.dates.now().toISOString()
      signal.detectedAt ??= now
      signal.state = 'tracking'
      signal.trackingProgress = Math.min(3, signal.trackingProgress + 1)
      progress = signal.trackingProgress
    })
    return progress
  }

  decodeHiddenSignal(id: string): boolean {
    let changed = false
    this.update((draft) => {
      const signal = draft.hiddenSignals.find((item) => item.id === id)
      if (!signal || signal.state === 'decoded' || signal.trackingProgress < 3) return
      const now = this.dates.now().toISOString()
      signal.state = 'decoded'
      signal.decodedAt = now
      if (!draft.temporalLayer.glyphs.some((item) => item.signalId === signal.id)) {
        draft.temporalLayer.glyphs.push(temporalGlyphFrom(signal, now))
      }
      if (signal.attachedAnchorId) {
        const anchor = draft.planetLocations.find((item) => item.id === signal.attachedAnchorId && item.kind === 'surface_anchor')
        if (anchor && !anchor.memoryFragmentIds.includes(signal.fragment.id)) anchor.memoryFragmentIds.push(signal.fragment.id)
      }
      recordWorldTransition(draft, 'HIDDEN_SIGNAL_DECODED', now)
      this.updateTemporalVisualSummary(draft, 2, now)
      changed = true
    })
    return changed
  }

  ensurePrimaryPlanetResonance(options: { forceKind?: ResonanceKind; includeArtifact?: boolean; debugGenerated?: boolean } = {}): PlanetResonanceEvent | undefined {
    const existing = this.snapshot.resonanceEngine.primaryEventId
      ? this.snapshot.resonanceEvents.find((event) => event.id === this.snapshot.resonanceEngine.primaryEventId)
      : this.snapshot.resonanceEvents[0]
    if (existing) return existing
    if (!this.snapshot.owner) return undefined
    if (this.snapshot.owner.setupCompleted && this.snapshot.calibration.status === 'completed') this.ensureTodayCycle()
    let event: PlanetResonanceEvent | undefined
    this.update((draft) => {
      event = resonanceEngine.ensurePrimary(draft, {
        localDate: this.dates.toLocalDateString(),
        createdAt: this.dates.now().toISOString(),
        ...options,
      })
    })
    return event
  }

  ensureOccasionalPlanetResonance(): PlanetResonanceEvent | undefined {
    if (!this.snapshot.owner || !worldCapabilityResolver.resolve(this.snapshot).resonanceLayerEstablished) return undefined
    if (this.snapshot.owner.setupCompleted && this.snapshot.calibration.status === 'completed') this.ensureTodayCycle()
    let event: PlanetResonanceEvent | undefined
    this.update((draft) => {
      event = resonanceEngine.ensureOccasional(draft, {
        localDate: this.dates.toLocalDateString(),
        createdAt: this.dates.now().toISOString(),
      })
    })
    return event
  }

  detectPlanetResonance(eventId: string): boolean {
    let changed = false
    this.update((draft) => {
      const event = draft.resonanceEvents.find((item) => item.id === eventId)
      if (!event || event.state !== 'latent') return
      event.state = 'detected'
      draft.resonanceEngine.status = 'detected'
      draft.resonanceEngine.version += 1
      changed = true
    })
    return changed
  }

  beginPlanetResonance(eventId: string): boolean {
    let changed = false
    this.update((draft) => { changed = resonanceEngine.beginStabilizing(draft, eventId) })
    return changed
  }

  stabilizePlanetResonance(eventId: string): ResonanceTrace | undefined {
    let trace: ResonanceTrace | undefined
    this.update((draft) => {
      const now = this.dates.now().toISOString()
      const result = resonanceEngine.stabilize(draft, eventId, now)
      trace = result.trace
      if (result.changed) recordWorldTransition(draft, 'RESONANCE_LAYER_ESTABLISHED', now)
    })
    return trace
  }

  resolveFutureBeaconDate(kind: FutureBeaconDateKind, customLocalDate?: string): Date {
    if (!this.snapshot.owner) throw new Error('Owner identity is required before creating a Future Beacon')
    return resolveFutureBeaconDate(kind, this.dates.now(), this.snapshot.owner.birthDate, customLocalDate)
  }

  createFutureBeacon(input: CreateFutureBeaconInput): FutureBeacon {
    if (!worldCapabilityResolver.resolve(this.snapshot).resonanceLayerEstablished) throw new Error('A stable Planet Resonance is required before creating a Future Beacon')
    const revealAt = this.resolveFutureBeaconDate(input.dateKind, input.customLocalDate)
    let beacon: FutureBeacon | undefined
    this.update((draft) => {
      const now = this.dates.now().toISOString()
      beacon = futureBeaconEngine.create(draft, {
        revealAt,
        createdAt: now,
        createdLocalDate: this.dates.toLocalDateString(),
        linkedStarWishId: input.linkedStarWishId,
        note: input.note,
        debugGenerated: input.debugGenerated,
      })
      recordWorldTransition(draft, 'FUTURE_LAYER_ESTABLISHED', now)
    })
    if (!beacon) throw new Error('Future Beacon could not be created')
    return beacon
  }

  refreshFutureLayer(): void {
    this.update(() => undefined)
  }

  openFutureBeacon(beaconId: string): boolean {
    let changed = false
    this.update((draft) => {
      changed = futureBeaconEngine.open(draft, beaconId, this.dates.now().toISOString())
    })
    return changed
  }

  beginUniverseCoreFormation(): boolean {
    if (this.snapshot.universeCore.status !== 'not_initialized') return false
    if (!worldCapabilityResolver.resolve(this.snapshot).futureLayerEstablished) return false
    let changed = false
    this.update((draft) => {
      if (draft.universeCore.status !== 'not_initialized') return
      draft.universeCore.status = 'forming'
      draft.universeCore.detectedAt = this.dates.now().toISOString()
      draft.universeCore.version += 1
      changed = true
    })
    return changed
  }

  stabilizeUniverseCore(debugGenerated = false): UniverseCoreSnapshot {
    const existing = this.snapshot.universeCore.primaryCoreId
      ? this.snapshot.universeCoreSnapshots.find((item) => item.id === this.snapshot.universeCore.primaryCoreId)
      : this.snapshot.universeCoreSnapshots[0]
    if (existing) return existing
    if (!worldCapabilityResolver.resolve(this.snapshot).futureLayerEstablished) throw new Error('Future Layer is required before Universe Core formation')
    let core: UniverseCoreSnapshot | undefined
    this.update((draft) => {
      const now = this.dates.now().toISOString()
      const alreadyFrozen = draft.universeCore.primaryCoreId
        ? draft.universeCoreSnapshots.find((item) => item.id === draft.universeCore.primaryCoreId)
        : draft.universeCoreSnapshots[0]
      if (alreadyFrozen) { core = alreadyFrozen; return }
      core = createUniverseCoreSnapshot(draft, now, debugGenerated)
      draft.universeCoreSnapshots.push(core)
      draft.universeCore.status = 'stabilized'
      draft.universeCore.primaryCoreId = core.id
      draft.universeCore.detectedAt ??= now
      draft.universeCore.stabilizedAt = now
      draft.universeCore.version += 1
      recordWorldTransition(draft, 'UNIVERSE_CORE_ESTABLISHED', now)
    })
    if (!core) throw new Error('Universe Core could not be stabilized')
    return core
  }

  compareCurrentToCoreSnapshot(): UniverseCoreComparison | undefined {
    const core = this.snapshot.universeCore.primaryCoreId
      ? this.snapshot.universeCoreSnapshots.find((item) => item.id === this.snapshot.universeCore.primaryCoreId)
      : this.snapshot.universeCoreSnapshots[0]
    return core ? compareCurrentToUniverseCore(this.snapshot, core) : undefined
  }

  ensureUnknownCoordinate(debugGenerated = false): UnknownCoordinate | undefined {
    if (this.snapshot.unknownCoordinates.length) return this.snapshot.unknownCoordinates[0]
    let coordinate: UnknownCoordinate | undefined
    this.update((draft) => {
      coordinate = unknownCoordinateEngine.ensure(draft, this.dates.now().toISOString(), debugGenerated)
    })
    return coordinate
  }

  detectUnknownCoordinate(coordinateId?: string): boolean {
    let changed = false
    this.update((draft) => {
      const coordinate = draft.unknownCoordinates.find((item) => item.id === coordinateId)
        ?? draft.unknownCoordinates[0]
        ?? unknownCoordinateEngine.ensure(draft, this.dates.now().toISOString())
      if (coordinate) changed = unknownCoordinateEngine.detect(coordinate, this.dates.now().toISOString())
    })
    return changed
  }

  advanceUnknownCoordinateTracking(coordinateId?: string): number {
    let progress = this.snapshot.unknownCoordinates.find((item) => item.id === coordinateId)?.trackingProgress
      ?? this.snapshot.unknownCoordinates[0]?.trackingProgress
      ?? 0
    this.update((draft) => {
      const coordinate = draft.unknownCoordinates.find((item) => item.id === coordinateId)
        ?? draft.unknownCoordinates[0]
        ?? unknownCoordinateEngine.ensure(draft, this.dates.now().toISOString())
      if (coordinate) progress = unknownCoordinateEngine.advance(coordinate, this.dates.now().toISOString())
    })
    return progress
  }

  stabilizeUnknownCoordinate(coordinateId?: string): boolean {
    let changed = false
    this.update((draft) => {
      const coordinate = draft.unknownCoordinates.find((item) => item.id === coordinateId) ?? draft.unknownCoordinates[0]
      if (!coordinate) return
      const now = this.dates.now().toISOString()
      changed = unknownCoordinateEngine.stabilize(coordinate, now)
      if (changed) recordWorldTransition(draft, 'UNKNOWN_COORDINATE_ESTABLISHED', now)
    })
    return changed
  }

  reactivateUnknownCoordinateForDevelopment(coordinateId?: string): boolean {
    let changed = false
    this.update((draft) => {
      const coordinate = draft.unknownCoordinates.find((item) => item.id === coordinateId) ?? draft.unknownCoordinates[0]
      if (coordinate) changed = unknownCoordinateEngine.reactivate(coordinate, this.dates.now().toISOString())
    })
    return changed
  }

  generateSignature(debugGenerated = false): SignatureGenerationResult {
    const owner = this.snapshot.owner
    if (!owner?.setupCompleted || !owner.zodiacId) throw new Error('Owner setup is required before zodiac resonance')
    const existing = [...this.snapshot.signatures].reverse().find((s) => s.status !== 'archived' && s.zodiacId === owner.zodiacId && s.birthDateSnapshot?.month === owner.birthDate.month && s.birthDateSnapshot?.day === owner.birthDate.day)
    if (existing) { if (!this.snapshot.milestones.achieved.some((x) => x.id === 'ZODIAC_RESONANCE_ESTABLISHED')) this.update((d) => { recordWorldTransition(d, 'ZODIAC_RESONANCE_ESTABLISHED', this.dates.now().toISOString()) }); return { signature: existing, generatedNow: false } }
    if (this.snapshot.calibration.status !== 'completed') throw new Error('Calibration must be completed before zodiac resonance')
    let signature: UniverseSignature | undefined
    this.update((d) => { const current = d.owner!; const now = this.dates.now().toISOString(); const version = d.signatures.length + 1; signature = generateUniverseSignatureV2(d.calibration.axisResults, current, now, version); if (debugGenerated) signature.debugGenerated = true; d.signatures.push(signature); d.resonanceComparisons = calculateResonanceComparisons(signature.traitSnapshot, current.zodiacId!, signature.id); if (!d.universe.discoveredStars.includes(`signature:${signature.id}`)) d.universe.discoveredStars.push(`signature:${signature.id}`); recordWorldTransition(d, 'ZODIAC_RESONANCE_ESTABLISHED', now) })
    if (!signature) throw new Error('Universe signature could not be generated')
    return { signature, generatedNow: true }
  }

  initializeStarWishNode(skipped = false, debugGenerated = false): boolean { if (!this.snapshot.signatures.some((s) => s.status !== 'archived')) throw new Error('Zodiac resonance must exist before the star-wish field'); if (this.snapshot.starWishState.initializedAt) return false; this.update((d) => { const now = this.dates.now().toISOString(); d.starWishState.initializedAt = now; d.starWishState.initializedLocalDate = this.dates.toLocalDateString(); if (skipped) d.starWishState.skippedAt = now; if (debugGenerated) d.starWishState.debugInitialized = true; if (!d.universe.discoveredStars.includes('star-wish:unnamed')) d.universe.discoveredStars.push('star-wish:unnamed'); recordWorldTransition(d, 'STAR_WISH_FIELD_ESTABLISHED', now) }); return true }
  saveStarWish(contentValue: string, debugGenerated = false): StarWish { const value = contentValue.trim(); if (!value || Array.from(value).length > 1000) throw new Error('Invalid star wish content'); if (!this.snapshot.starWishState.initializedAt) this.initializeStarWishNode(false, debugGenerated); let saved: StarWish | undefined; this.update((d) => { const signature = [...d.signatures].reverse().find((s) => s.status !== 'archived') ?? d.signatures.at(-1); if (!signature) throw new Error('Universe signature is missing'); const existing = d.starWishState.wishes.find((w) => w.status !== 'sealed'); if (existing) { existing.content = value; saved = existing; return } const now = this.dates.now().toISOString(); saved = { id: `star-wish-${d.starWishState.wishes.length + 1}`, createdAt: now, localDate: this.dates.toLocalDateString(), content: value, status: 'active', starCoordinate: createStarCoordinate(signature.seed, d.starWishState.wishes.length), ...(debugGenerated ? { debugGenerated: true } : {}) }; d.starWishState.wishes.push(saved); delete d.starWishState.skippedAt }); return saved! }
  sealStarWish(id: string): boolean { const owner = this.snapshot.owner; if (!owner) return false; let changed = false; this.update((d) => { const w = d.starWishState.wishes.find((x) => x.id === id); if (!w || w.status === 'sealed') return; const now = this.dates.now().toISOString(); w.status = 'sealed'; w.revealRule = { kind: 'next_birthday', sealedAt: now, revealOnLocalDate: this.dates.getNextOwnerBirthday(d.owner!.birthDate) }; changed = true }); return changed }
  revealStarWish(id: string): boolean { let changed = false; this.update((d) => { const w = d.starWishState.wishes.find((x) => x.id === id); if (w && canRevealStarWish(w, this.dates.toLocalDateString())) { w.status = 'revealed'; changed = true } }); return changed }

  getSpectrumCandidates(): UniverseSpectrum[] {
    const owner = this.snapshot.owner
    if (!owner?.zodiacId) throw new Error('Owner identity is required before spectrum observation')
    const signature = [...this.snapshot.signatures].reverse().find((item) => item.status !== 'archived')
    return generateUniverseSpectra({ universeId: owner.universeId, zodiacId: owner.zodiacId, signature: signature?.checksum ?? 'signature:unobserved' })
  }

  stabilizeSpectrum(spectrum: UniverseSpectrum | null, candidateIndex?: number): boolean {
    const selectedSpectrum = structuredClone(spectrum ?? NEUTRAL_UNIVERSE_SPECTRUM)
    if (!isValidUniverseSpectrum(selectedSpectrum)) throw new Error('Invalid universe spectrum')
    if (spectrum) {
      const candidate = this.getSpectrumCandidates().find((item) => item.id === spectrum.id)
      if (!candidate || JSON.stringify(candidate) !== JSON.stringify(spectrum)) throw new Error('Spectrum is not one of this universe candidates')
    }
    let changed = false
    this.update((draft) => {
      if (!draft.owner) throw new Error('Owner identity is required before spectrum observation')
      const now = this.dates.now().toISOString()
      const previous = draft.planetPersonalization.spectrum
      const visualChanged = !previous || JSON.stringify(previous.spectrum) !== JSON.stringify(selectedSpectrum)
        || previous.source !== (spectrum ? 'candidate' : 'neutral')
      const firstStabilization = !draft.planetPersonalization.spectrumStabilizedAt
      if (!firstStabilization && !visualChanged) return
      draft.planetPersonalization.spectrum = {
        spectrum: selectedSpectrum,
        source: spectrum ? 'candidate' : 'neutral',
        ...(spectrum && candidateIndex !== undefined ? { candidateIndex } : {}),
        algorithmVersion: 'palette-v1',
        selectedAt: now,
      }
      draft.planetPersonalization.initializedAt ??= now
      draft.planetPersonalization.spectrumStabilizedAt ??= now
      draft.planetPersonalization.status = draft.planetPersonalization.surfaceAnchoredAt ? 'surface_anchored' : 'spectrum_stable'
      draft.planetPersonalization.version += 1
      if (firstStabilization || visualChanged) {
        draft.owner.profileRevision += 1
        draft.owner.updatedAt = now
      }
      recordWorldTransition(draft, 'PLANET_SPECTRUM_ESTABLISHED', now)
      changed = true
    })
    return changed
  }

  setSurfaceMotifs(motifIds: SurfaceMotifId[], allowAll = false): boolean {
    assertSurfaceMotifSelection(motifIds, allowAll ? surfaceMotifs.length : undefined)
    let changed = false
    this.update((draft) => {
      if (!draft.owner) throw new Error('Owner identity is required before surface observation')
      if (!draft.planetPersonalization.spectrumStabilizedAt) throw new Error('Spectrum must be stable before surface observation')
      const now = this.dates.now().toISOString()
      const previousIds = draft.planetPersonalization.surfaceMotifs.map((item) => item.motifId)
      const visualChanged = previousIds.length !== motifIds.length || previousIds.some((id, index) => id !== motifIds[index])
      const firstAnchoring = !draft.planetPersonalization.surfaceAnchoredAt
      if (!firstAnchoring && !visualChanged) return
      const previousSelections = draft.planetPersonalization.surfaceMotifs
      const selections = motifIds.map((motifId) => previousSelections.find((item) => item.motifId === motifId)
        ?? generateSurfaceMotifSelection(draft.owner!.universeId, motifId, now))
      const existingAnchors = draft.planetLocations.filter((item) => item.kind === 'surface_anchor')
      const otherLocations = draft.planetLocations.filter((item) => item.kind !== 'surface_anchor')
      const anchors = selections.map((selection) => createSurfaceAnchor(
        draft.owner!.universeId,
        selection,
        now,
        existingAnchors.find((item) => item.motifId === selection.motifId),
      ))
      draft.planetPersonalization.surfaceMotifs = selections
      draft.planetPersonalization.surfaceAnchoredAt ??= now
      draft.planetPersonalization.initializedAt ??= now
      draft.planetPersonalization.status = 'surface_anchored'
      draft.planetPersonalization.version += 1
      draft.planetLocations = [...otherLocations, ...anchors]
      if (firstAnchoring || visualChanged) {
        draft.owner.profileRevision += 1
        draft.owner.updatedAt = now
      }
      recordWorldTransition(draft, 'PLANET_SURFACE_ESTABLISHED', now)
      changed = true
    })
    return changed
  }

  renameSurfaceAnchor(locationId: string, value: string): void {
    this.update((draft) => {
      const location = draft.planetLocations.find((item) => item.id === locationId && item.kind === 'surface_anchor')
      if (!location?.motifId) throw new Error('Surface anchor was not found')
      const localName = Array.from(value.trim()).slice(0, 30).join('')
      if (localName) {
        location.localName = localName
        location.label = localName
      } else {
        delete location.localName
        location.label = surfaceMotifConfig(location.motifId).defaultLocationLabel
      }
    })
  }

  freeStardust(): number { return freeStardust(this.snapshot.universe.stardust, this.snapshot.stardustShaping) }

  allocateStardust(input: AllocateStardustInput): StardustAllocation {
    let result: StardustAllocation | undefined
    this.update((draft) => {
      if (!draft.owner) throw new Error('Owner identity is required before shaping')
      const now = this.dates.now().toISOString()
      result = stardustShapingEngine.allocate(draft.stardustShaping, draft.universe.stardust, input, draft.owner.universeId, now)
      draft.universe.lastUpdatedAt = now
      if (result.isPublic && draft.publicProfileSettings.planet) {
        draft.owner.profileRevision += 1
        draft.owner.updatedAt = now
      }
    })
    return result!
  }

  releaseStardustAllocation(allocationId: string): number {
    let released = 0
    this.update((draft) => {
      const allocation = draft.stardustShaping.allocations.find((item) => item.id === allocationId)
      if (!allocation) return
      released = stardustShapingEngine.release(draft.stardustShaping, allocationId)
      const now = this.dates.now().toISOString()
      draft.universe.lastUpdatedAt = now
      if (allocation.isPublic && draft.owner && draft.publicProfileSettings.planet) {
        draft.owner.profileRevision += 1
        draft.owner.updatedAt = now
      }
    })
    return released
  }

  addStardustForDevelopment(amount: number): void { this.update((draft) => { const allocated = draft.stardustShaping.allocations.reduce((sum, item) => sum + item.amount, 0); draft.universe.stardust = Math.max(allocated, draft.universe.stardust + Math.floor(amount)) }) }
  resetTodayClaimForDevelopment(): void { const date = this.dates.toLocalDateString(); this.update((draft) => { const event = draft.celestialEvents.find((item) => item.localDate === date); if (!event || event.status !== 'recovered') return; this.rollbackEventReward(draft, event); event.status = 'detected'; delete event.recoveredAt; delete event.residualClaimedAt; const observation = draft.dailyObservations.find((item) => item.id === event.observationId); if (observation) delete observation.completedAt }) }
  resetStardustShapingForDevelopment(): void { this.update((draft) => { const visible = draft.stardustShaping.allocations.some((item) => item.isPublic); draft.stardustShaping = { allocations: [], microSatellites: [], version: draft.stardustShaping.version + 1 }; if (visible && draft.owner && draft.publicProfileSettings.planet) draft.owner.profileRevision += 1 }) }

  addSurfaceMotifForDevelopment(motifId: SurfaceMotifId): void {
    if (!this.snapshot.planetPersonalization.spectrumStabilizedAt) this.stabilizeSpectrum(null)
    const ids = this.snapshot.planetPersonalization.surfaceMotifs.map((item) => item.motifId)
    if (!ids.includes(motifId)) this.setSurfaceMotifs([...ids, motifId], true)
  }
  removeSurfaceMotifForDevelopment(motifId: SurfaceMotifId): void { this.setSurfaceMotifs(this.snapshot.planetPersonalization.surfaceMotifs.map((item) => item.motifId).filter((id) => id !== motifId), true) }
  generateAllSurfaceMotifsForDevelopment(): void { if (!this.snapshot.planetPersonalization.spectrumStabilizedAt) this.stabilizeSpectrum(null); this.setSurfaceMotifs(surfaceMotifs.map((item) => item.id), true) }
  resetSpectrumForDevelopment(): void { this.update((draft) => { delete draft.planetPersonalization.spectrum; delete draft.planetPersonalization.spectrumStabilizedAt; draft.planetPersonalization.status = 'not_initialized'; draft.planetPersonalization.version += 1 }) }
  resetSurfaceForDevelopment(): void { this.update((draft) => { draft.planetPersonalization.surfaceMotifs = []; delete draft.planetPersonalization.surfaceAnchoredAt; draft.planetPersonalization.status = draft.planetPersonalization.spectrumStabilizedAt ? 'spectrum_stable' : 'not_initialized'; draft.planetPersonalization.version += 1; draft.planetLocations = draft.planetLocations.filter((item) => item.kind !== 'surface_anchor') }) }
  setPlanetLayerDebug<K extends keyof UniverseSnapshot['app']['planetLayerDebug']>(field: K, value: UniverseSnapshot['app']['planetLayerDebug'][K]): void { this.update((draft) => { draft.app.planetLayerDebug[field] = value }) }
  resetPlanetMilestoneForDevelopment(id: 'PLANET_SPECTRUM_ESTABLISHED' | 'PLANET_SURFACE_ESTABLISHED'): void { this.update((draft) => { draft.milestones.achieved = draft.milestones.achieved.filter((item) => item.id !== id); draft.milestones.pending = draft.milestones.pending.filter((item) => item !== id) }) }

  resetCalibration(): void { this.update((d) => { const now = this.dates.now().toISOString(); d.calibration = this.emptyCalibration(); d.profile.traits = {}; d.profile.updatedAt = now; d.universe.planetState = { ...d.universe.planetState, mood: 'quiet', lightLevel: .42, appearance: { ...DEFAULT_PLANET_APPEARANCE } }; d.universe.skyState = { density: .64, aurora: .12, meteorActivity: 0 }; d.milestones.achieved = d.milestones.achieved.filter((x) => x.id !== 'CALIBRATION_ESTABLISHED'); d.milestones.pending = d.milestones.pending.filter((x) => x !== 'CALIBRATION_ESTABLISHED'); d.universe.lastUpdatedAt = now }) }
  completeCalibrationWithMockData(): void { if (!this.snapshot.owner?.setupCompleted) this.completeOwnerSetup({ displayName: '观测者', birthDate: { month: 1, day: 1 }, gender: 'prefer_not_to_say' }); const choices = createMockCalibrationChoices(); this.update((d) => { const now = this.dates.now().toISOString(); const was = d.calibration.status === 'completed'; d.calibration = { status: 'completed', currentNodeIndex: 11, startedAt: d.calibration.startedAt ?? now, completedAt: d.calibration.completedAt ?? now, resultVersion: 1, debugGenerated: true, answers: choices.map((choice) => { const option = calibrationNodes.find((n) => n.id === choice.nodeId)?.options.find((o) => o.id === choice.optionId); if (!option) throw new Error('Invalid mock choice'); return { ...choice, value: option.value, answeredAt: now } }), axisResults: [] }; d.calibration.axisResults = calculateAxisResults(d.calibration.answers); this.applyCalibrationDerivedState(d, 6, now); if (!was) recordWorldTransition(d, 'CALIBRATION_ESTABLISHED', now) }); this.ensureTodayCycle(); this.update((d) => { const date = this.dates.toLocalDateString(); const o = d.dailyObservations.find((x) => x.localDate === date); const e = d.celestialEvents.find((x) => x.localDate === date); if (o) o.debugGenerated = true; if (e) e.debugGenerated = true }) }
  setCalibrationAxisForDevelopment(axisId: CalibrationAxisId, value: number): void { this.update((d) => { d.calibration.axisResults = [...d.calibration.axisResults.filter((x) => x.axisId !== axisId), { axisId, value: Math.max(0, Math.min(1, value)) }]; this.applyCalibrationDerivedState(d, d.universe.planetState.appearance.calibratedAxisCount, this.dates.now().toISOString()) }) }
  resetSignatureForDevelopment(): void { this.update((d) => { d.signatures = []; d.resonanceComparisons = []; d.starWishState = { wishes: [] }; d.universe.discoveredStars = d.universe.discoveredStars.filter((x) => !x.startsWith('signature:') && x !== 'star-wish:unnamed'); d.milestones.achieved = d.milestones.achieved.filter((x) => x.id !== 'ZODIAC_RESONANCE_ESTABLISHED' && x.id !== 'STAR_WISH_FIELD_ESTABLISHED'); d.milestones.pending = d.milestones.pending.filter((x) => x !== 'ZODIAC_RESONANCE_ESTABLISHED' && x !== 'STAR_WISH_FIELD_ESTABLISHED') }) }
  forceResonanceKindForDevelopment(kind: Extract<ZodiacResonanceKind, 'resonant' | 'divergent'>): void { this.update((d) => { d.resonanceComparisons = d.resonanceComparisons.map((x) => ({ ...x, observedAffinity: kind === 'resonant' ? x.traditionalAffinity : x.traditionalAffinity >= .5 ? 0 : 1, delta: kind === 'resonant' ? 0 : x.traditionalAffinity >= .5 ? -x.traditionalAffinity : 1 - x.traditionalAffinity, kind })) }) }
  createMockWishForDevelopment(): void { if (!this.snapshot.signatures.some((s) => s.status !== 'archived')) this.generateSignature(true); this.saveStarWish('在下一次星光抵达以前，留住一件真正想做的事。', true) }
  setWishRevealDateForDevelopment(id: string, date: string): void { this.update((d) => { const w = d.starWishState.wishes.find((x) => x.id === id); if (w) { w.status = 'sealed'; w.revealRule = { kind: 'next_birthday', sealedAt: w.revealRule?.sealedAt ?? this.dates.now().toISOString(), revealOnLocalDate: date } } }) }
  revealWishForDevelopment(id: string): void { this.update((d) => { const w = d.starWishState.wishes.find((x) => x.id === id); if (w) w.status = 'revealed' }) }
  resetStarWishesForDevelopment(): void { this.update((d) => { d.starWishState = { wishes: [] }; d.universe.discoveredStars = d.universe.discoveredStars.filter((x) => x !== 'star-wish:unnamed'); d.milestones.achieved = d.milestones.achieved.filter((x) => x.id !== 'STAR_WISH_FIELD_ESTABLISHED'); d.milestones.pending = d.milestones.pending.filter((x) => x !== 'STAR_WISH_FIELD_ESTABLISHED') }) }
  resetZodiacMilestoneForDevelopment(id: 'ZODIAC_RESONANCE_ESTABLISHED' | 'STAR_WISH_FIELD_ESTABLISHED'): void { this.update((d) => { d.milestones.achieved = d.milestones.achieved.filter((x) => x.id !== id); d.milestones.pending = d.milestones.pending.filter((x) => x !== id) }) }

  clearTodayObservation(): void { const date = this.dates.toLocalDateString(); this.update((d) => { d.dailyObservations = d.dailyObservations.filter((x) => x.localDate !== date) }) }
  regenerateToday(includeEvent: boolean): void { const date = this.dates.toLocalDateString(); this.update((d) => { d.dailyObservations = d.dailyObservations.filter((x) => x.localDate !== date); if (includeEvent) { const e = d.celestialEvents.find((x) => x.localDate === date); if (e) this.rollbackEventReward(d, e); d.celestialEvents = d.celestialEvents.filter((x) => x.localDate !== date) } }); this.ensureTodayCycle() }
  forceTodayEvent(type?: CelestialEventType, level?: CelestialSignalLevel): void { const date = this.dates.toLocalDateString(); const cycle = this.ensureTodayCycle(); this.update((d) => { if (!d.owner) throw new Error('Owner setup is required'); const old = d.celestialEvents.find((x) => x.localDate === date); if (old) this.rollbackEventReward(d, old); d.celestialEvents = d.celestialEvents.filter((x) => x.localDate !== date); const e = this.dailyEngine.generateEvent({ observation: cycle.observation, owner: structuredClone(d.owner), profile: structuredClone(d.profile), generatedAt: this.dates.now().toISOString(), forceType: type, forceLevel: level }); e.debugGenerated = true; d.celestialEvents.push(e) }) }
  resetFirstCelestialMilestone(): void { this.update((d) => { d.milestones.achieved = d.milestones.achieved.filter((x) => x.id !== 'DAILY_CELESTIAL_ESTABLISHED'); d.milestones.pending = d.milestones.pending.filter((x) => x !== 'DAILY_CELESTIAL_ESTABLISHED') }) }

  rebuildMomentsFromHistoryForDevelopment(): void {
    this.update((draft) => {
      const fragmentIds = new Set(draft.hiddenSignals.map((item) => item.fragment.id))
      draft.planetLocations.forEach((location) => { location.memoryFragmentIds = location.memoryFragmentIds.filter((id) => !fragmentIds.has(id)) })
      draft.universeMoments = []
      draft.universeEchoes = []
      draft.hiddenSignals = []
      draft.temporalLayer = { enabled: true, echoDensityLevel: 0, temporalGlowSeed: '', glyphs: [], version: 1 }
      draft.echoScheduler = { activeEchoIds: [], maxVisibleEchoes: 3, version: 1 }
      draft.milestones.achieved = draft.milestones.achieved.filter((item) => item.id !== 'TEMPORAL_LAYER_ESTABLISHED' && item.id !== 'HIDDEN_SIGNAL_DECODED')
      draft.milestones.pending = draft.milestones.pending.filter((item) => item !== 'TEMPORAL_LAYER_ESTABLISHED' && item !== 'HIDDEN_SIGNAL_DECODED')
    }, { backfilled: true })
  }

  createMockMomentForDevelopment(): string {
    let id = ''
    this.update((draft) => {
      const now = this.dates.now().toISOString()
      id = `moment:milestone:mock-${hashSeed(`${now}|${draft.universeMoments.length}`).toString(16).padStart(8, '0')}`
      draft.universeMoments.push({
        id, sourceType: 'milestone', sourceId: id, occurredAt: now, localDate: this.dates.toLocalDateString(),
        datePrecision: 'instant', title: '一条模拟时间节点。', summary: '仅用于 Developer Mode 的事实型测试 Moment。',
        privacy: 'private', createdAt: now, version: 1, debugGenerated: true,
      })
    })
    return id
  }

  deleteMockMomentsForDevelopment(): void {
    this.update((draft) => {
      const ids = new Set(draft.universeMoments.filter((item) => item.debugGenerated && item.sourceType === 'milestone').map((item) => item.id))
      const echoIds = new Set(draft.universeEchoes.filter((item) => ids.has(item.momentId)).map((item) => item.id))
      draft.universeMoments = draft.universeMoments.filter((item) => !ids.has(item.id))
      draft.universeEchoes = draft.universeEchoes.filter((item) => !echoIds.has(item.id))
      draft.echoScheduler.activeEchoIds = draft.echoScheduler.activeEchoIds.filter((id) => !echoIds.has(id))
      draft.hiddenSignals = draft.hiddenSignals.filter((item) => !item.sourceEchoIds.some((id) => echoIds.has(id)))
    })
  }

  revealPrimaryEchoForDevelopment(): boolean {
    const id = this.snapshot.echoScheduler.primaryEchoId
    return id ? this.revealEcho(id) : false
  }

  hideEchoForDevelopment(id = this.snapshot.echoScheduler.primaryEchoId): void {
    if (!id) return
    this.update((draft) => {
      const echo = draft.universeEchoes.find((item) => item.id === id)
      if (!echo) return
      echo.state = 'latent'
      delete echo.detectedAt
      delete echo.revealedAt
    })
  }

  resetFirstEchoForDevelopment(): void {
    this.update((draft) => {
      const primary = draft.universeEchoes.find((item) => item.id === draft.echoScheduler.primaryEchoId)
      if (primary) { primary.state = 'latent'; delete primary.detectedAt; delete primary.revealedAt }
      const fragmentIds = new Set(draft.hiddenSignals.map((item) => item.fragment.id))
      draft.hiddenSignals = []
      draft.temporalLayer.glyphs = []
      draft.planetLocations.forEach((location) => { location.memoryFragmentIds = location.memoryFragmentIds.filter((id) => !fragmentIds.has(id)) })
      draft.temporalLayer.echoDensityLevel = 0
      draft.temporalLayer.temporalGlowSeed = ''
      delete draft.temporalLayer.formedAt
      draft.milestones.achieved = draft.milestones.achieved.filter((item) => item.id !== 'TEMPORAL_LAYER_ESTABLISHED' && item.id !== 'HIDDEN_SIGNAL_DECODED')
      draft.milestones.pending = draft.milestones.pending.filter((item) => item !== 'TEMPORAL_LAYER_ESTABLISHED' && item !== 'HIDDEN_SIGNAL_DECODED')
    })
  }

  generateHiddenSignalForDevelopment(): HiddenSignal | undefined {
    let result: HiddenSignal | undefined
    this.update((draft) => { result = hiddenSignalEngine.ensureFirst(draft, this.dates.now().toISOString()) })
    return result
  }

  skipHiddenSignalToTargetForDevelopment(id: string): void {
    this.update((draft) => {
      const signal = draft.hiddenSignals.find((item) => item.id === id)
      if (!signal || signal.state === 'decoded') return
      signal.detectedAt ??= this.dates.now().toISOString()
      signal.state = 'tracking'
      signal.trackingProgress = 3
    })
  }

  resetHiddenSignalForDevelopment(): void {
    this.update((draft) => {
      const fragmentIds = new Set(draft.hiddenSignals.map((item) => item.fragment.id))
      draft.hiddenSignals = []
      draft.temporalLayer.glyphs = []
      draft.planetLocations.forEach((location) => { location.memoryFragmentIds = location.memoryFragmentIds.filter((id) => !fragmentIds.has(id)) })
      draft.milestones.achieved = draft.milestones.achieved.filter((item) => item.id !== 'HIDDEN_SIGNAL_DECODED')
      draft.milestones.pending = draft.milestones.pending.filter((item) => item !== 'HIDDEN_SIGNAL_DECODED')
      const density = draft.universeEchoes.some((item) => item.state === 'revealed') ? 1 : 0
      draft.temporalLayer.echoDensityLevel = density
    })
  }

  resetFutureBeaconForDevelopment(): void {
    this.update((draft) => {
      const beaconIds = new Set(draft.futureBeacons.map((beacon) => beacon.id))
      draft.futureBeacons = []
      draft.futureLayer = { status: 'not_initialized', beaconIds: [], version: draft.futureLayer.version + 1 }
      draft.universeMoments = draft.universeMoments.filter((moment) =>
        !(moment.sourceType === 'first_future_beacon' || moment.sourceType === 'future_beacon_opened')
        || !moment.sourceId || !beaconIds.has(moment.sourceId))
      draft.milestones.achieved = draft.milestones.achieved.filter((item) => item.id !== 'FUTURE_LAYER_ESTABLISHED')
      draft.milestones.pending = draft.milestones.pending.filter((item) => item !== 'FUTURE_LAYER_ESTABLISHED')
    })
  }

  resetPlanetResonanceForDevelopment(): void {
    this.update((draft) => {
      const resonanceIds = new Set(draft.resonanceEvents.map((event) => event.id))
      draft.resonanceEvents = []
      draft.resonanceTraces = []
      draft.resonanceEngine = { status: 'not_initialized', version: draft.resonanceEngine.version + 1 }
      draft.futureBeacons = []
      draft.futureLayer = { status: 'not_initialized', beaconIds: [], version: draft.futureLayer.version + 1 }
      draft.universeMoments = draft.universeMoments.filter((moment) =>
        !(moment.sourceType === 'first_planet_resonance' && moment.sourceId && resonanceIds.has(moment.sourceId))
        && moment.sourceType !== 'first_future_beacon'
        && moment.sourceType !== 'future_beacon_opened')
      draft.milestones.achieved = draft.milestones.achieved.filter((item) => item.id !== 'RESONANCE_LAYER_ESTABLISHED' && item.id !== 'FUTURE_LAYER_ESTABLISHED')
      draft.milestones.pending = draft.milestones.pending.filter((item) => item !== 'RESONANCE_LAYER_ESTABLISHED' && item !== 'FUTURE_LAYER_ESTABLISHED')
    })
  }

  forcePlanetResonanceKindForDevelopment(kind: ResonanceKind): PlanetResonanceEvent | undefined {
    this.resetPlanetResonanceForDevelopment()
    return this.ensurePrimaryPlanetResonance({ forceKind: kind, debugGenerated: true })
  }

  previewPlanetResonanceArtifactForDevelopment(includeArtifact: boolean): PlanetResonanceEvent | undefined {
    this.resetPlanetResonanceForDevelopment()
    return this.ensurePrimaryPlanetResonance({ includeArtifact, debugGenerated: true })
  }

  createMockFutureBeaconForDevelopment(kind: FutureBeaconDateKind = 'one_month'): FutureBeacon {
    return this.createFutureBeacon({ dateKind: kind, debugGenerated: true })
  }

  setFutureBeaconTomorrowForDevelopment(beaconId: string): void {
    this.update((draft) => {
      const beacon = draft.futureBeacons.find((item) => item.id === beaconId)
      if (!beacon) return
      beacon.revealAt = this.dates.shiftedLocalDate(1).toISOString()
      beacon.state = 'active'
      delete beacon.openedAt
    })
  }

  setFutureBeaconNextBirthdayForDevelopment(beaconId: string): void {
    if (!this.snapshot.owner) return
    const revealAt = resolveFutureBeaconDate('next_birthday', this.dates.now(), this.snapshot.owner.birthDate)
    this.update((draft) => {
      const beacon = draft.futureBeacons.find((item) => item.id === beaconId)
      if (!beacon) return
      beacon.revealAt = revealAt.toISOString()
      beacon.state = 'active'
      delete beacon.openedAt
    })
  }

  forceFutureBeaconArrivedForDevelopment(beaconId: string): void {
    this.update((draft) => {
      const beacon = draft.futureBeacons.find((item) => item.id === beaconId)
      if (!beacon) return
      beacon.revealAt = this.dates.now().toISOString()
      beacon.state = 'arrived'
      delete beacon.openedAt
    })
  }

  resetResonanceMilestoneForDevelopment(id: 'RESONANCE_LAYER_ESTABLISHED' | 'FUTURE_LAYER_ESTABLISHED'): void {
    if (id === 'RESONANCE_LAYER_ESTABLISHED') this.resetPlanetResonanceForDevelopment()
    else this.resetFutureBeaconForDevelopment()
  }

  generateUniverseCoreForDevelopment(): UniverseCoreSnapshot {
    this.beginUniverseCoreFormation()
    return this.stabilizeUniverseCore(true)
  }

  resetUnknownCoordinatesForDevelopment(): void {
    this.update((draft) => {
      draft.unknownCoordinates = []
      draft.universeMoments = draft.universeMoments.filter((moment) => moment.sourceType !== 'unknown_coordinate_stabilized')
      draft.milestones.achieved = draft.milestones.achieved.filter((item) => item.id !== 'UNKNOWN_COORDINATE_ESTABLISHED')
      draft.milestones.pending = draft.milestones.pending.filter((item) => item !== 'UNKNOWN_COORDINATE_ESTABLISHED')
    })
  }

  resetUniverseCoreForDevelopment(): void {
    this.update((draft) => {
      draft.universeCoreSnapshots = []
      draft.universeCore = { status: 'not_initialized', version: draft.universeCore.version + 1 }
      draft.unknownCoordinates = []
      draft.universeMoments = draft.universeMoments.filter((moment) =>
        moment.sourceType !== 'universe_core_stabilized' && moment.sourceType !== 'unknown_coordinate_stabilized')
      draft.milestones.achieved = draft.milestones.achieved.filter((item) =>
        item.id !== 'UNIVERSE_CORE_ESTABLISHED' && item.id !== 'UNKNOWN_COORDINATE_ESTABLISHED')
      draft.milestones.pending = draft.milestones.pending.filter((item) =>
        item !== 'UNIVERSE_CORE_ESTABLISHED' && item !== 'UNKNOWN_COORDINATE_ESTABLISHED')
    })
  }

  generateUnknownCoordinateForDevelopment(): UnknownCoordinate | undefined {
    return this.ensureUnknownCoordinate(true)
  }

  detectUnknownCoordinateForDevelopment(): UnknownCoordinate | undefined {
    const coordinate = this.ensureUnknownCoordinate(true)
    if (coordinate) this.detectUnknownCoordinate(coordinate.id)
    return this.snapshot.unknownCoordinates.find((item) => item.id === coordinate?.id)
  }

  trackUnknownCoordinateForDevelopment(): UnknownCoordinate | undefined {
    const coordinate = this.ensureUnknownCoordinate(true)
    if (!coordinate) return undefined
    if (coordinate.state === 'latent') this.detectUnknownCoordinate(coordinate.id)
    while ((this.snapshot.unknownCoordinates.find((item) => item.id === coordinate.id)?.trackingProgress ?? 0) < 3) this.advanceUnknownCoordinateTracking(coordinate.id)
    return this.snapshot.unknownCoordinates.find((item) => item.id === coordinate.id)
  }

  stabilizeUnknownCoordinateForDevelopment(): boolean {
    const coordinate = this.trackUnknownCoordinateForDevelopment()
    return coordinate ? this.stabilizeUnknownCoordinate(coordinate.id) : false
  }

  setCapabilityPreviewForDevelopment<K extends keyof WorldCapabilities>(field: K, value: boolean | null): void {
    this.update((draft) => {
      if (value === null) delete draft.app.capabilityPreview[field]
      else draft.app.capabilityPreview[field] = value
    })
  }

  clearCapabilityPreviewForDevelopment(): void { this.update((draft) => { draft.app.capabilityPreview = {} }) }

  toggleTemporalLayerForDevelopment(): void { this.setPlanetLayerDebug('disableTemporal', !this.snapshot.app.planetLayerDebug.disableTemporal) }
  previewEchoDensityForDevelopment(level: number | null): void { this.setPlanetLayerDebug('previewEchoDensity', level === null ? null : Math.max(0, Math.min(3, level))) }
  previewHistoricalGlowForDevelopment(value: boolean): void { this.setPlanetLayerDebug('previewHistoricalGlow', value) }
  primaryEcho(): UniverseEcho | undefined { return this.snapshot.universeEchoes.find((item) => item.id === this.snapshot.echoScheduler.primaryEchoId) }

  clear(): void { this.dates.setDebugOverride(null); const installationId = identityService.createInstallationId(); this.storage.removeItem(UNIVERSE_STORAGE_KEY); this.snapshot = createInitialSnapshot(this.dates.now(), installationId); this.persistAndNotify() }
  recordBackupExport(at: string): void { this.update((d) => { d.backup.lastBackupExportAt = at }) }
  acknowledgeRestoreConnection(): void { this.update((d) => { d.app.pendingRestoreConnection = false }) }
  replaceSnapshotForRestore(snapshot: UniverseSnapshot): void { if (snapshot.schemaVersion !== 13 || (snapshot.owner && snapshot.profile.id !== snapshot.owner.universeId)) throw new Error('Invalid restore snapshot'); const installationId = this.snapshot.app.installationId; this.dates.setDebugOverride(null); const candidate = this.normalizeCurrent(structuredClone(snapshot) as unknown as UnknownRecord); candidate.app.installationId = installationId; candidate.app.developerMode = false; candidate.app.debugDateOverride = null; this.snapshot = candidate; this.storage.setItem(UNIVERSE_STORAGE_KEY, JSON.stringify(candidate)); this.listeners.forEach((x) => x()) }

  private completeEligibleMilestones(d: UniverseSnapshot, now: string): void { if (d.calibration.status === 'completed' && d.dailyObservations.some((x) => x.completedAt)) recordWorldTransition(d, 'DAILY_CELESTIAL_ESTABLISHED', now) }
  private applyEventReward(d: UniverseSnapshot, e: CelestialEvent): void { const settledAt = e.recoveredAt ?? e.generatedAt; if (!e.residualClaimedAt) { d.universe.stardust += e.residualStardust ?? 0; e.residualClaimedAt = settledAt } if (e.type === 'stardust') d.universe.stardust += e.stardustAmount ?? 0; if (e.type === 'artifact' && !d.collections.artifacts.some((x) => x.id === e.contentId)) { d.collections.artifacts.push({ id: e.contentId, eventId: e.id, title: e.title, description: e.description, obtainedAt: settledAt }); const id = `artifact:${e.contentId}`; if (!d.universe.discoveredStars.includes(id)) d.universe.discoveredStars.push(id) } if (e.type === 'gift_token' && !d.collections.giftTokens.some((x) => x.id === e.contentId)) d.collections.giftTokens.push({ id: e.contentId, eventId: e.id, title: e.title, description: e.description, redeemable: e.redeemable ?? false, obtainedAt: settledAt }); d.universe.lastUpdatedAt = settledAt }
  private rollbackEventReward(d: UniverseSnapshot, e: CelestialEvent): void { if (e.status !== 'recovered') return; if (e.residualClaimedAt) d.universe.stardust = Math.max(0, d.universe.stardust - (e.residualStardust ?? 0)); if (e.type === 'stardust') d.universe.stardust = Math.max(0, d.universe.stardust - (e.stardustAmount ?? 0)); if (e.type === 'artifact') { d.collections.artifacts = d.collections.artifacts.filter((x) => x.eventId !== e.id); d.universe.discoveredStars = d.universe.discoveredStars.filter((x) => x !== `artifact:${e.contentId}`) } if (e.type === 'gift_token') d.collections.giftTokens = d.collections.giftTokens.filter((x) => x.eventId !== e.id) }
  private applyCalibrationDerivedState(d: UniverseSnapshot, count: number, now: string): void { const a = mapAxesToPlanetAppearance(d.calibration.axisResults, count); d.profile.traits = axisResultsToTraits(d.calibration.axisResults); d.profile.updatedAt = now; d.universe.planetState.appearance = a; d.universe.planetState.mood = count === 6 ? 'luminous' : count ? 'awakening' : 'quiet'; d.universe.planetState.lightLevel = .42 + count * .012; d.universe.skyState.density = .64 + (a.outerActivity - .5) * .08; d.universe.skyState.aurora = .12 + a.auraExpression * .08; d.universe.lastUpdatedAt = now }
  private emptyCalibration(): CalibrationState { return { status: 'not_started', currentNodeIndex: 0, answers: [], axisResults: [], resultVersion: 1 } }
  private updateTemporalVisualSummary(draft: UniverseSnapshot, density: number, now: string): void {
    const nextDensity = Math.max(draft.temporalLayer.echoDensityLevel, density)
    const visualChanged = nextDensity !== draft.temporalLayer.echoDensityLevel
    draft.temporalLayer.echoDensityLevel = nextDensity
    draft.temporalLayer.temporalGlowSeed ||= `temporal:${hashSeed(`${draft.owner?.universeId ?? draft.profile.id}|temporal-layer-v1`).toString(16).padStart(8, '0')}`
    draft.temporalLayer.formedAt ??= now
    if (visualChanged) {
      draft.temporalLayer.version += 1
      if (draft.owner && draft.publicProfileSettings.planet) {
        draft.owner.profileRevision += 1
        draft.owner.updatedAt = now
      }
    }
  }

  private reconcileTemporal(draft: UniverseSnapshot, createdAt: string, backfilled = false): void {
    futureBeaconEngine.reconcile(draft, new Date(createdAt))
    universeMomentRegistry.reconcile(draft, {
      createdAt,
      backfilled,
      localDateFromInstant: (value) => this.dates.localDateStringFromIso(value),
    })
    echoScheduler.reconcile(draft, createdAt)
    hiddenSignalEngine.ensureFirst(draft, createdAt)
  }

  private load(): UniverseSnapshot {
    const raw = this.storage.getItem(UNIVERSE_STORAGE_KEY); if (!raw) return createInitialSnapshot(this.dates.now())
    try { const parsed = JSON.parse(raw) as UnknownRecord; if (parsed.schemaVersion === 13) return this.normalizeV13(parsed); if (parsed.schemaVersion === 12) return this.normalizeV12(parsed); if (parsed.schemaVersion === 11) return this.normalizeV11(parsed); if (parsed.schemaVersion === 10) return this.normalizeV10(parsed); if (parsed.schemaVersion === 9) return this.normalizeV9(parsed); if (parsed.schemaVersion === 8) return this.normalizeV8(parsed); if (parsed.schemaVersion === 7) return this.normalizeV7(parsed); if (parsed.schemaVersion === 6) return this.normalizeV6(parsed); if (typeof parsed.schemaVersion === 'number' && parsed.schemaVersion >= 1 && parsed.schemaVersion <= 5) { const migrated = this.migrateLegacy(parsed); this.reconcileTemporal(migrated, this.dates.now().toISOString(), true); return migrated } return createInitialSnapshot(this.dates.now()) } catch { return createInitialSnapshot(this.dates.now()) }
  }
  private normalizeV13(value: UnknownRecord): UniverseSnapshot { return this.normalizeCurrent(value) }
  private normalizeV12(value: UnknownRecord): UniverseSnapshot { return this.normalizeCurrent(value) }
  private normalizeV11(value: UnknownRecord): UniverseSnapshot { return this.normalizeCurrent(value) }
  private normalizeV10(value: UnknownRecord): UniverseSnapshot { return this.normalizeCurrent(value) }
  private normalizeV9(value: UnknownRecord): UniverseSnapshot { return this.normalizeCurrent(value) }
  private normalizeV8(value: UnknownRecord): UniverseSnapshot { return this.normalizeCurrent(value, false, true) }
  private normalizeV7(value: UnknownRecord): UniverseSnapshot { return this.normalizeCurrent(value, false, true) }
  private normalizeV6(value: UnknownRecord): UniverseSnapshot { return this.normalizeCurrent(value, true, true) }
  private normalizeCurrent(value: UnknownRecord, resetEncounters = false, backfilled = false): UniverseSnapshot {
    const fresh = createInitialSnapshot(this.dates.now())
    const candidate = value as unknown as Partial<UniverseSnapshot>
    const now = this.dates.now().toISOString()
    const rawUniverse = isRecord(value.universe) ? value.universe : {}
    const { completion: legacyCompletionValue, ...currentUniverse } = rawUniverse
    const rawPlanet = isRecord(rawUniverse.planetState) ? rawUniverse.planetState : {}
    const rawAppearance = isRecord(rawPlanet.appearance) ? rawPlanet.appearance : {}
    const rawSky = isRecord(rawUniverse.skyState) ? rawUniverse.skyState : {}
    const candidateApp = candidate.app
    const candidateGalaxy = candidate.galaxy
    const unknownCoordinates = (Array.isArray(value.unknownCoordinates) ? value.unknownCoordinates : [])
      .map((coordinate, index) => normalizeUnknownCoordinate(coordinate, index + 1))
      .filter((coordinate): coordinate is UnknownCoordinate => Boolean(coordinate))
    const ownerUniverseId = candidate.owner?.universeId ?? candidate.profile?.id ?? fresh.profile.id
    const migratedFinalCoordinate = unknownCoordinates.length ? undefined : migrateFinalCoordinate(value.finalCoordinate, ownerUniverseId)
    const rawSettings = isRecord(value.publicProfileSettings) ? value.publicProfileSettings : {}
    const result: UniverseSnapshot = {
      ...fresh,
      ...candidate,
      schemaVersion: 13,
      universe: {
        ...fresh.universe,
        ...currentUniverse as unknown as UniverseSnapshot['universe'],
        ...(typeof rawUniverse.legacyCompletion === 'number'
          ? { legacyCompletion: Math.min(99, Math.max(0, rawUniverse.legacyCompletion)) }
          : typeof legacyCompletionValue === 'number'
            ? { legacyCompletion: Math.min(99, Math.max(0, legacyCompletionValue)) }
            : {}),
        planetState: { ...fresh.universe.planetState, ...rawPlanet as unknown as UniverseSnapshot['universe']['planetState'], appearance: { ...fresh.universe.planetState.appearance, ...rawAppearance } },
        skyState: { ...fresh.universe.skyState, ...rawSky },
      },
      milestones: migrateMilestoneState(value.milestones, now),
      app: { ...fresh.app, ...candidateApp, installationId: candidateApp?.installationId || fresh.app.installationId, capabilityPreview: { ...candidateApp?.capabilityPreview }, planetLayerDebug: { ...fresh.app.planetLayerDebug, ...candidateApp?.planetLayerDebug } },
      planetPersonalization: { ...fresh.planetPersonalization, ...candidate.planetPersonalization, surfaceMotifs: candidate.planetPersonalization?.surfaceMotifs ?? [] },
      stardustShaping: { ...fresh.stardustShaping, ...candidate.stardustShaping, allocations: candidate.stardustShaping?.allocations ?? [], microSatellites: candidate.stardustShaping?.microSatellites ?? [] },
      universeMoments: candidate.universeMoments ?? [],
      universeEchoes: candidate.universeEchoes ?? [],
      hiddenSignals: candidate.hiddenSignals ?? [],
      temporalLayer: { ...fresh.temporalLayer, ...candidate.temporalLayer, glyphs: candidate.temporalLayer?.glyphs ?? [] },
      echoScheduler: { ...fresh.echoScheduler, ...candidate.echoScheduler, activeEchoIds: candidate.echoScheduler?.activeEchoIds ?? [] },
      resonanceEvents: candidate.resonanceEvents ?? [],
      resonanceTraces: candidate.resonanceTraces ?? [],
      resonanceEngine: { ...fresh.resonanceEngine, ...candidate.resonanceEngine },
      futureBeacons: candidate.futureBeacons ?? [],
      futureLayer: { ...fresh.futureLayer, ...candidate.futureLayer, beaconIds: candidate.futureLayer?.beaconIds ?? [] },
      universeCoreSnapshots: candidate.universeCoreSnapshots ?? [],
      universeCore: { ...fresh.universeCore, ...candidate.universeCore },
      unknownCoordinates: migratedFinalCoordinate ? [migratedFinalCoordinate] : unknownCoordinates,
      planetLocations: this.normalizePlanetLocations(candidate.planetLocations),
      publicProfileSettings: {
        displayName: typeof rawSettings.displayName === 'boolean' ? rawSettings.displayName : fresh.publicProfileSettings.displayName,
        birthday: typeof rawSettings.birthday === 'boolean' ? rawSettings.birthday : fresh.publicProfileSettings.birthday,
        zodiac: typeof rawSettings.zodiac === 'boolean' ? rawSettings.zodiac : fresh.publicProfileSettings.zodiac,
        planet: typeof rawSettings.planet === 'boolean' ? rawSettings.planet : fresh.publicProfileSettings.planet,
        signature: typeof rawSettings.signature === 'boolean' ? rawSettings.signature : fresh.publicProfileSettings.signature,
        gender: typeof rawSettings.gender === 'boolean' ? rawSettings.gender : fresh.publicProfileSettings.gender,
        birthYear: typeof rawSettings.birthYear === 'boolean' ? rawSettings.birthYear : fresh.publicProfileSettings.birthYear,
      },
      peers: (candidate.peers ?? []).map((peer) => ({ ...peer, authState: peer.authState ?? (peer.authentication ? 'verified' : 'legacy_unverified') })),
      galaxy: { ...fresh.galaxy, ...candidateGalaxy, orbitMetadata: candidateGalaxy?.orbitMetadata ?? [] },
      encounters: resetEncounters ? fresh.encounters : { ...fresh.encounters, ...candidate.encounters },
    }
    result.dailyObservations = normalizeDailyObservations(result.dailyObservations)
    result.celestialEvents = (result.celestialEvents ?? []).map((event) => ({ ...event, residualStardust: Number.isFinite(event.residualStardust) ? Math.max(0, Math.floor(event.residualStardust ?? 0)) : 0 }))
    result.stardustShaping.allocations = result.stardustShaping.allocations.filter((item) => Number.isFinite(item.amount) && item.amount > 0)
    if (result.stardustShaping.allocations.reduce((sum, item) => sum + item.amount, 0) > result.universe.stardust) result.stardustShaping = structuredClone(fresh.stardustShaping)
    this.reconcileTemporal(result, this.dates.now().toISOString(), backfilled)
    return result
  }
  private normalizePlanetLocations(locations: PlanetLocation[] | undefined): PlanetLocation[] {
    return (locations ?? []).map((location) => ({ ...location, kind: location.kind ?? (location.status === 'hidden' ? 'hidden' : 'memory'), isPublic: location.isPublic ?? false, memoryFragmentIds: location.memoryFragmentIds ?? [] }))
  }
  private migrateLegacy(value: UnknownRecord): UniverseSnapshot {
    const fresh = createInitialSnapshot(this.dates.now()); const now = this.dates.now().toISOString(); const universeId = identityService.createUniverseId(); const oldProfile = isRecord(value.profile) ? value.profile : {}; const oldUniverse = isRecord(value.universe) ? value.universe : {}; const oldPlanet = isRecord(oldUniverse.planetState) ? oldUniverse.planetState : {}; const oldApp = isRecord(value.app) ? value.app : {}; const legacyIdentity = legacyIdentityDefaults(oldProfile); const owner = identityService.createOwner({ displayName: '', birthDate: legacyIdentity.birthDate, gender: 'prefer_not_to_say', now, universeId, setupCompleted: false }); const calibration: UnknownRecord = isRecord(value.calibration) ? structuredClone(value.calibration) : structuredClone(fresh.calibration) as unknown as UnknownRecord
    if (calibration.status === 'not-started') calibration.status = 'not_started'; if (calibration.status === 'observing') calibration.status = 'in_progress'; if (calibration.status === 'calibrated') calibration.status = 'completed'; calibration.currentNodeIndex ??= Math.max(0, Math.min(11, Number(calibration.progress ?? 0))); calibration.answers ??= []; calibration.axisResults ??= []; calibration.resultVersion ??= 1
    const signatures = Array.isArray(value.signatures) ? structuredClone(value.signatures) as UniverseSignature[] : []; signatures.forEach((s) => { s.algorithmVersion ??= 1; s.zodiacId ??= legacyIdentity.zodiacId; s.birthDateSnapshot ??= legacyIdentity.birthDate; s.status ??= 'current' })
    const { completion: legacyCompletion, ...currentOldUniverse } = oldUniverse
    return {
      ...fresh, schemaVersion: 13, owner,
      profile: { id: universeId, traits: Array.isArray(oldProfile.traits) ? {} : (oldProfile.traits as UniverseSnapshot['profile']['traits'] ?? {}), preferences: isRecord(oldProfile.preferences) ? oldProfile.preferences as UniverseSnapshot['profile']['preferences'] : {}, externalObservations: Array.isArray(oldProfile.externalObservations) ? oldProfile.externalObservations as UniverseSnapshot['profile']['externalObservations'] : [], createdAt: String(oldProfile.createdAt ?? now), updatedAt: String(oldProfile.updatedAt ?? now) },
      universe: { ...fresh.universe, ...currentOldUniverse as unknown as UniverseSnapshot['universe'], ...(typeof legacyCompletion === 'number' ? { legacyCompletion: Math.min(99, Math.max(0, legacyCompletion)) } : {}), planetState: { ...fresh.universe.planetState, ...oldPlanet as unknown as UniverseSnapshot['universe']['planetState'], planetId: `planet:${universeId}`, designation: legacyIdentity.designation, zodiacId: legacyIdentity.zodiacId, appearance: isRecord(oldPlanet.appearance) ? oldPlanet.appearance as unknown as UniverseSnapshot['universe']['planetState']['appearance'] : fresh.universe.planetState.appearance } },
      calibration: calibration as unknown as CalibrationState,
      dailyObservations: normalizeDailyObservations(value.dailyObservations), celestialEvents: Array.isArray(value.celestialEvents) ? value.celestialEvents as UniverseSnapshot['celestialEvents'] : [],
      collections: isRecord(value.collections) ? value.collections as unknown as UniverseSnapshot['collections'] : fresh.collections,
      milestones: isRecord(value.milestones)
        ? migrateMilestoneState(value.milestones, now)
        : calibration.status === 'completed'
          ? { achieved: [{ id: 'CALIBRATION_ESTABLISHED', establishedAt: String(calibration.completedAt ?? now), legacyId: 'CALIBRATION_COMPLETE', legacyValue: 8.25 }], pending: [] }
          : fresh.milestones,
      signatures, resonanceComparisons: Array.isArray(value.resonanceComparisons) ? (value.resonanceComparisons as UniverseSnapshot['resonanceComparisons']).map((x) => ({ ...x, zodiacId: x.zodiacId ?? legacyIdentity.zodiacId })) : [], starWishState: isRecord(value.starWishState) ? value.starWishState as unknown as UniverseSnapshot['starWishState'] : fresh.starWishState,
      memoryFragments: Array.isArray(value.memoryFragments) ? value.memoryFragments as UniverseSnapshot['memoryFragments'] : [], planetLocations: this.normalizePlanetLocations(Array.isArray(value.planetLocations) ? value.planetLocations as UniverseSnapshot['planetLocations'] : []), preferences: isRecord(value.preferences) ? value.preferences as unknown as UniverseSnapshot['preferences'] : fresh.preferences,
      app: { ...fresh.app, hasCompletedIntro: Boolean(oldApp.hasCompletedIntro), installDate: String(oldApp.installDate ?? now), lastOpenDate: String(oldApp.lastOpenDate ?? now), openCount: Number(oldApp.openCount ?? 0), developerMode: Boolean(oldApp.developerMode), debugDateOverride: typeof oldApp.debugDateOverride === 'string' ? oldApp.debugDateOverride : null, pendingRestoreConnection: false }, backup: isRecord(value.backup) ? { ...fresh.backup, ...value.backup as unknown as UniverseSnapshot['backup'] } : fresh.backup,
    }
  }
  private update(mutator: (draft: UniverseSnapshot) => void, options: { backfilled?: boolean } = {}): void { const draft = structuredClone(this.snapshot); mutator(draft); this.reconcileTemporal(draft, this.dates.now().toISOString(), options.backfilled); this.snapshot = draft; this.persistAndNotify() }
  private persistAndNotify(): void { this.storage.setItem(UNIVERSE_STORAGE_KEY, JSON.stringify(this.snapshot)); this.listeners.forEach((x) => x()) }
}
