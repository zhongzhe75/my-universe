import type { PublicProfileSettings, RelationshipProposalPreview, UniverseSnapshot } from '../core/models/universe'
import { SimulatedProximityTransport, type SimulatedEncounterOptions } from '../core/proximity/SimulatedProximityTransport'
import { NativeLifecycleSimulation } from '../core/proximity/EncounterDiagnostics'
import { universeBackupService, universeRepository } from '../core/repository'
import { UniverseRepository, UNIVERSE_STORAGE_KEY } from '../core/repository/UniverseRepository'
import { DateService } from '../services/date/DateService'
import { MemoryStorage } from '../services/storage/StorageAdapter'
import { calibrationNodes } from '../content/calibration'

let remote: UniverseRepository | undefined
const transport = new SimulatedProximityTransport()

function requireRemote(): UniverseRepository { if (!remote) throw new Error('Remote simulator is not initialized'); return remote }
function publicSnapshot(snapshot: UniverseSnapshot) { return structuredClone(snapshot) }

export const encounterTestBridge = {
  seedPublicPreview(input: { now: string }): UniverseSnapshot {
    universeRepository.clear()
    universeRepository.setDebugDateOverride(new Date(input.now))
    universeRepository.completeOwnerSetup({ displayName: 'Aster', birthDate: { month: 3, day: 12 }, gender: 'prefer_not_to_say' })
    universeRepository.completeIntro()
    universeRepository.completeCalibrationWithMockData()
    universeRepository.generateSignature()
    universeRepository.initializeStarWishNode(true)
    universeRepository.stabilizeSpectrum(universeRepository.getSpectrumCandidates()[0], 0)
    universeRepository.setSurfaceMotifs([])
    universeRepository.addStardustForDevelopment(220)
    universeRepository.allocateStardust({ targetType: 'surface_glow', coordinate: { latitude: 4, longitude: 9 }, amount: 24, isPublic: true })
    universeRepository.allocateStardust({ targetType: 'dust_ring', amount: 36, isPublic: true })
    universeRepository.allocateStardust({ targetType: 'micro_satellite', amount: 60, isPublic: true })
    universeRepository.ensureTodayCycle()
    const echo = universeRepository.primaryEcho()
    if (echo) universeRepository.revealEcho(echo.id)
    universeRepository.getSnapshot().milestones.pending.forEach((id) => universeRepository.acknowledgeMilestone(id))
    return publicSnapshot(universeRepository.getSnapshot())
  },
  seedConvergenceStage(input: { month: number; day: number; now: string }): UniverseSnapshot {
    universeRepository.clear()
    universeRepository.setDebugDateOverride(new Date(input.now))
    universeRepository.completeOwnerSetup({ displayName: '归一观测者', birthDate: { month: input.month, day: input.day }, gender: 'prefer_not_to_say' })
    universeRepository.completeIntro()
    universeRepository.startCalibration()
    calibrationNodes.forEach((node) => universeRepository.answerCalibrationNode(node.id, node.options[0].id))
    universeRepository.generateSignature()
    universeRepository.initializeStarWishNode(true)
    universeRepository.stabilizeSpectrum(universeRepository.getSpectrumCandidates()[0], 0)
    universeRepository.setSurfaceMotifs([])
    const echo = universeRepository.primaryEcho()
    if (!echo) throw new Error('Expected Primary Echo')
    universeRepository.revealEcho(echo.id)
    const signal = universeRepository.getSnapshot().hiddenSignals[0]
    if (!signal) throw new Error('Expected Hidden Signal')
    universeRepository.advanceHiddenSignal(signal.id)
    universeRepository.advanceHiddenSignal(signal.id)
    universeRepository.advanceHiddenSignal(signal.id)
    universeRepository.decodeHiddenSignal(signal.id)
    const resonance = universeRepository.ensurePrimaryPlanetResonance()
    if (!resonance) throw new Error('Expected Planet Resonance')
    universeRepository.stabilizePlanetResonance(resonance.id)
    universeRepository.createFutureBeacon({ dateKind: 'one_month' })
    universeRepository.getSnapshot().milestones.pending.forEach((id) => universeRepository.acknowledgeMilestone(id))
    return publicSnapshot(universeRepository.getSnapshot())
  },
  changeLocalSpectrum(candidateIndex = 1): UniverseSnapshot {
    const candidate = universeRepository.getSpectrumCandidates()[candidateIndex]
    universeRepository.stabilizeSpectrum(candidate, candidateIndex)
    return publicSnapshot(universeRepository.getSnapshot())
  },
  seedWorldInteractionStage(input: { now: string }): UniverseSnapshot {
    universeRepository.clear()
    universeRepository.setDebugDateOverride(new Date(input.now))
    universeRepository.completeOwnerSetup({ displayName: 'Aster', birthDate: { month: 3, day: 12 }, gender: 'prefer_not_to_say' })
    universeRepository.completeIntro()
    universeRepository.completeCalibrationWithMockData()
    universeRepository.generateSignature()
    universeRepository.initializeStarWishNode(true)
    universeRepository.stabilizeSpectrum(universeRepository.getSpectrumCandidates()[0], 0)
    universeRepository.setSurfaceMotifs([])
    universeRepository.addStardustForDevelopment(160)
    universeRepository.getSnapshot().milestones.pending.forEach((id) => universeRepository.acknowledgeMilestone(id))
    return publicSnapshot(universeRepository.getSnapshot())
  },
  prepareWorldRecording(input: { scene: 'daily' | 'surface' | 'satellite' | 'tomorrow' }): UniverseSnapshot {
    if (input.scene === 'daily') universeRepository.ensureTodayCycle()
    if (input.scene === 'surface' && !universeRepository.getSnapshot().stardustShaping.allocations.some((item) => item.targetType === 'surface_glow')) {
      universeRepository.allocateStardust({ targetType: 'surface_glow', coordinate: { latitude: 4, longitude: 9 }, amount: 24, isPublic: true })
    }
    if (input.scene === 'satellite' && !universeRepository.getSnapshot().stardustShaping.microSatellites.length) {
      universeRepository.allocateStardust({ targetType: 'micro_satellite', amount: 60, isPublic: true })
    }
    if (input.scene === 'tomorrow') {
      const current = new Date(universeRepository.getSnapshot().app.debugDateOverride ?? '2026-08-13T12:00:00')
      current.setDate(current.getDate() + 1)
      universeRepository.setDebugDateOverride(current)
      universeRepository.ensureTodayCycle()
    }
    return publicSnapshot(universeRepository.getSnapshot())
  },
  addRecordingStardust(amount = 120): UniverseSnapshot {
    universeRepository.addStardustForDevelopment(amount)
    return publicSnapshot(universeRepository.getSnapshot())
  },
  createRemote(input: { displayName: string; month: number; day: number }): UniverseSnapshot {
    remote = new UniverseRepository(new MemoryStorage(), new DateService())
    remote.completeOwnerSetup({ displayName: input.displayName, birthDate: { month: input.month, day: input.day }, gender: 'prefer_not_to_say' })
    return publicSnapshot(remote.getSnapshot())
  },
  async encounter(options: SimulatedEncounterOptions = {}) {
    const result = await transport.encounter({ repository: universeRepository }, { repository: requireRemote() }, options)
    return { status: result.status, mode: result.mode, errorCode: result.errorCode, wireTypes: result.wire.map((item) => item.messageType) }
  },
  async updateRelationship(relationship: RelationshipProposalPreview, accept = true) { return this.encounter({ relationshipUpdate: relationship, accept }) },
  setRemoteDisplayName(value: string): void { requireRemote().updateDisplayName(value) },
  setRemoteSpectrum(candidateIndex = 0): { revision: number; spectrumId: string } {
    const repository = requireRemote()
    const candidate = repository.getSpectrumCandidates()[candidateIndex]
    repository.stabilizeSpectrum(candidate, candidateIndex)
    return { revision: repository.getSnapshot().owner!.profileRevision, spectrumId: candidate.id }
  },
  setRemotePublicSetting(field: keyof PublicProfileSettings, enabled: boolean): void { requireRemote().setPublicProfileSetting(field, enabled) },
  setLocalRemark(value: string): void { const id = requireRemote().getSnapshot().owner!.universeId; universeRepository.setPeerLocalRemark(id, value) },
  interrupt(failure: 'commit_interrupted' | 'commit_ack_lost') { return this.encounter({ relationship: { kind: 'friend' }, failure }) },
  resumePending(): boolean { return transport.resumePendingCommit({ repository: universeRepository }, { repository: requireRemote() }) },
  localSnapshot(): UniverseSnapshot { return publicSnapshot(universeRepository.getSnapshot()) },
  remoteSnapshot(): UniverseSnapshot { return publicSnapshot(requireRemote().getSnapshot()) },
  async sameUniverseEncounter() {
    const storage = new MemoryStorage(); const clone = structuredClone(universeRepository.getSnapshot()); clone.app.installationId = crypto.randomUUID()
    storage.setItem(UNIVERSE_STORAGE_KEY, JSON.stringify(clone)); remote = new UniverseRepository(storage, new DateService())
    return this.encounter({ relationship: { kind: 'friend' } })
  },
  async backupRoundTrip() {
    const before = universeRepository.getSnapshot().app.installationId
    const generated = await universeBackupService.generateFormalBackup()
    universeRepository.clear()
    const afterClear = universeRepository.getSnapshot().app.installationId
    await universeBackupService.restore(await universeBackupService.validate(generated.text))
    return { before, afterClear, afterRestore: universeRepository.getSnapshot().app.installationId, snapshot: publicSnapshot(universeRepository.getSnapshot()) }
  },
  nativeLifecycleSimulation(options: { bootstrapValid?: boolean } = {}) {
    const events: string[] = []
    const lifecycle = new NativeLifecycleSimulation(() => events.push('BLE_SCAN_STARTED'))
    for (const step of ['NFC_READER_ENABLED', 'NFC_TAG_DISCOVERED', 'ISODEP_CONNECTED', 'SELECT_AID_SENT', 'SELECT_AID_RESPONSE_RECEIVED', 'AID_VALIDATED', 'BOOTSTRAP_RECEIVED'] as const) {
      lifecycle.mark(step); events.push(step)
    }
    if (options.bootstrapValid !== false) lifecycle.mark('BOOTSTRAP_VALIDATED')
    return { events, readerReady: lifecycle.receiverReady(), bleStarted: lifecycle.has('BLE_SCAN_STARTED') }
  },
}

declare global { interface Window { __universeEncounterTest?: typeof encounterTestBridge } }

if (typeof window !== 'undefined') window.__universeEncounterTest = encounterTestBridge
if (import.meta.env.MODE === 'public-preview') {
  encounterTestBridge.seedPublicPreview({ now: '2026-08-13T12:00:00' })
  encounterTestBridge.createRemote({ displayName: 'Nova', month: 10, day: 6 })
  void encounterTestBridge.encounter({ relationship: { kind: 'friend' } })
}
