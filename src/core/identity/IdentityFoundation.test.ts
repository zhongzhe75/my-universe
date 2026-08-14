import { describe, expect, it, vi } from 'vitest'
import { privateContent } from '../../content/private.example'
import { DateService } from '../../services/date/DateService'
import { MemoryStorage } from '../../services/storage/StorageAdapter'
import { DailyCelestialEngine } from '../daily/DailyCelestialEngine'
import type { PublicUniverseProfile } from '../models/universe'
import { peerDisplayName, syncPeerProfile } from '../peers/PeerUniverseService'
import { UNIVERSE_STORAGE_KEY, UniverseRepository } from '../repository/UniverseRepository'
import { generateUniverseSignature, generateUniverseSignatureV2 } from '../zodiac/signatureEngine'
import { IdentityService } from './IdentityService'
import { publicProfileService } from './PublicProfileService'

const clock = () => new Date(2026, 2, 1, 12)
function repositoryFor(month = 3, day = 12) {
  const repository = new UniverseRepository(new MemoryStorage(), new DateService(clock))
  repository.completeOwnerSetup({ displayName: '星星', birthDate: { year: 2001, month, day }, gender: 'female' })
  return repository
}

describe('identity foundation', () => {
  it('creates distinct secure IDs and a deterministic human fingerprint', () => {
    let index = 0
    const ids = ['550e8400-e29b-41d4-a716-446655440000', '550e8400-e29b-41d4-a716-446655440001']
    const service = new IdentityService(() => ids[index++])
    expect(service.createUniverseId()).not.toBe(service.createInstallationId())
    expect(service.fingerprintFor(ids[0])).toMatch(/^[A-F0-9]{4}-[A-F0-9]{4}$/)
    expect(service.fingerprintFor(ids[0])).toBe(service.fingerprintFor(ids[0]))
  })

  it('keeps Universe ID stable across name, gender and birthday corrections', () => {
    const repository = repositoryFor()
    const id = repository.getSnapshot().owner!.universeId
    repository.updateDisplayName('新的称呼')
    repository.updateGender('custom', '宇宙旅人')
    repository.correctBirthDate({ month: 8, day: 25 })
    const snapshot = repository.getSnapshot()
    expect(snapshot.owner!.universeId).toBe(id)
    expect(snapshot.owner).toMatchObject({ zodiacId: 'virgo', displayName: '新的称呼', customGenderLabel: '宇宙旅人' })
    expect(snapshot.universe.planetState).toMatchObject({ planetId: `planet:${id}`, designation: 'Planet 08.25', zodiacId: 'virgo' })
  })

  it('does not increment public revision for hidden gender or local peer remarks', async () => {
    const repository = repositoryFor()
    expect(repository.getSnapshot().owner!.profileRevision).toBe(1)
    repository.updateGender('male')
    expect(repository.getSnapshot().owner!.profileRevision).toBe(1)
    repository.updateDisplayName('公开新名字')
    expect(repository.getSnapshot().owner!.profileRevision).toBe(2)
    const own = await publicProfileService.generate(repository.getSnapshot(), new Date().toISOString())
    const remoteId = crypto.randomUUID()
    repository.upsertPeer({ ...own, universeId: remoteId, universeFingerprint: 'AAAA-BBBB', displayName: '张三', checksum: 'remote' })
    repository.setPeerLocalRemark(remoteId, '小张')
    expect(repository.peerDisplayName(remoteId)).toBe('小张')
    expect(repository.getSnapshot().owner!.profileRevision).toBe(2)
    expect(JSON.stringify(await publicProfileService.generate(repository.getSnapshot(), new Date().toISOString()))).not.toContain('小张')
  })

  it('increments revision only when the changed owner field is in the public observation range', () => {
    const repository = repositoryFor()
    expect(repository.getSnapshot().owner!.profileRevision).toBe(1)

    repository.correctBirthDate({ year: 1999, month: 3, day: 12 })
    expect(repository.getSnapshot().owner!.profileRevision).toBe(1)

    repository.setPublicProfileSetting('birthYear', true)
    expect(repository.getSnapshot().owner!.profileRevision).toBe(2)
    repository.correctBirthDate({ year: 2000, month: 3, day: 12 })
    expect(repository.getSnapshot().owner!.profileRevision).toBe(3)

    repository.correctBirthDate({ year: 2000, month: 8, day: 25 })
    expect(repository.getSnapshot().owner!.profileRevision).toBe(4)
    expect(repository.getSnapshot().owner).toMatchObject({ birthDate: { year: 2000, month: 8, day: 25 }, zodiacId: 'virgo' })

    repository.updateGender('male')
    expect(repository.getSnapshot().owner!.profileRevision).toBe(4)
    repository.setPublicProfileSetting('gender', true)
    repository.updateGender('custom', '旅行者')
    expect(repository.getSnapshot().owner!.profileRevision).toBe(6)
  })

  it('builds a whitelisted public snapshot and excludes private state', async () => {
    const repository = repositoryFor()
    repository.completeCalibrationWithMockData()
    repository.generateSignature()
    repository.saveStarWish('不会被交换的星愿')
    const snapshot = await publicProfileService.generate(repository.getSnapshot(), '2026-03-01T04:00:00.000Z')
    expect(snapshot).toMatchObject({ displayName: '星星', birthday: { month: 3, day: 12 }, zodiac: { id: 'pisces' }, planet: { planetDesignation: 'Planet 03.12' }, profileRevision: 1 })
    expect(snapshot).not.toHaveProperty('universeCompletion')
    expect(snapshot.signature?.geometry.foundationNodes).toHaveLength(12)
    const serialized = JSON.stringify(snapshot)
    for (const privateKey of ['year', 'starWish', 'calibration', 'giftToken', 'totalStardust', 'freeStardust', 'allocations', 'dailyObservation', 'localRemark', 'installationId', 'developerMode']) expect(serialized.toLowerCase()).not.toContain(privateKey.toLowerCase())
  })

  it('preserves local metadata when a newer remote revision replaces the public profile', () => {
    const remote = { protocolVersion: 1, universeId: 'remote', universeFingerprint: 'AAAA-BBBB', displayName: 'Alice', profileRevision: 1, generatedAt: 'now', checksum: 'one' } satisfies PublicUniverseProfile
    const peer = { peerUniverseId: 'remote', remoteProfile: remote, localMetadata: { localRemark: '825', favorite: true, addedAt: 'now' }, relationship: { kind: 'bestie', status: 'accepted', requestedByUniverseId: 'remote', requestedAt: 'now', respondedAt: 'now' }, firstMetAt: 'now', lastSyncedAt: 'now', lastReceivedRevision: 1 } as const
    const synced = syncPeerProfile(peer, { ...remote, displayName: 'Alice II', profileRevision: 2, checksum: 'two' }, 'later')
    expect(peerDisplayName(synced)).toBe('825')
    expect(synced.localMetadata).toEqual(peer.localMetadata)
    expect(synced.relationship).toEqual(peer.relationship)

    const stale = syncPeerProfile(synced, { ...remote, displayName: 'Old Alice', profileRevision: 1, checksum: 'stale' }, 'latest')
    expect(stale).toEqual(synced)
    expect(synced.remoteProfile.displayName).toBe('Alice II')
  })
})

describe('dynamic birthday engines', () => {
  it('uses the owner birthday for date math and star-wish reveal', () => {
    const dates = new DateService(clock)
    expect(dates.isOwnerBirthday({ month: 3, day: 12 }, new Date(2026, 2, 12, 1))).toBe(true)
    expect(dates.isOwnerBirthday({ month: 3, day: 12 }, new Date(2026, 7, 25, 1))).toBe(false)
    expect(dates.getNextOwnerBirthday({ month: 3, day: 12 })).toBe('2026-03-12')
    const repository = repositoryFor(); repository.completeCalibrationWithMockData(); repository.generateSignature(); const wish = repository.saveStarWish('下一次生日再见'); repository.sealStarWish(wish.id)
    expect(repository.getSnapshot().starWishState.wishes[0].revealRule?.revealOnLocalDate).toBe('2026-03-12')
  })

  it('uses Universe ID and engine v2 for new days without Math.random', () => {
    const repository = repositoryFor()
    const random = vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('Math.random forbidden') })
    repository.completeCalibrationWithMockData()
    const observation = repository.ensureTodayCycle().observation
    expect(observation.engineVersion).toBe(2)
    expect(observation.seed).toBe(`${repository.getSnapshot().owner!.universeId}|2026-03-01|daily-celestial-v2`)
    random.mockRestore()
  })

  it('keeps the daily engine deterministic for another universe', () => {
    const repository = repositoryFor(); const snapshot = repository.getSnapshot(); const engine = new DailyCelestialEngine(privateContent)
    const input = { localDate: '2026-03-12', universeId: snapshot.owner!.universeId, owner: snapshot.owner!, profile: snapshot.profile, universe: snapshot.universe, history: [], generatedAt: '2026-03-12T04:00:00.000Z' }
    expect(engine.generateObservation(input)).toEqual(engine.generateObservation(input))
    expect(engine.generateObservation(input).specialDateKind).toBe('birthday')
  })
})

describe('Signature V2 and V5 continuity', () => {
  const results = ['structure', 'exploration', 'detail', 'expression', 'connection', 'intuition'].map((axisId, index) => ({ axisId, value: .2 + index * .1 })) as Parameters<typeof generateUniverseSignatureV2>[0]
  it.each([[8, 25], [3, 12], [1, 1], [12, 31]])('encodes %s/%s over a complete constant geometry', (month, day) => {
    const repository = repositoryFor(month, day); const owner = repository.getSnapshot().owner!; const first = generateUniverseSignatureV2(results, owner, 'now'); const second = generateUniverseSignatureV2(results, owner, 'later')
    expect(first.checksum).toBe(second.checksum)
    expect(first.geometry.foundationNodes).toHaveLength(12)
    expect(first.geometry.outerNodes).toHaveLength(month)
    expect(first.geometry.microNodes).toHaveLength(day)
    expect(first.geometry.connections.length).toBeGreaterThanOrEqual(10)
  })

  it('creates different V2 geometry from different traits and never rewrites a generated signature', () => {
    const repository = repositoryFor(); repository.completeCalibrationWithMockData(); const first = structuredClone(repository.generateSignature().signature); repository.setCalibrationAxisForDevelopment('detail', 0); expect(repository.generateSignature().signature).toEqual(first)
    const owner = repository.getSnapshot().owner!; const other = generateUniverseSignatureV2(results.map((item) => ({ ...item, value: 1 - item.value })), owner, 'now')
    expect(other.checksum).not.toBe(first.checksum)
  })

  it('migrates a V5 identity once and freezes Signature I and history', () => {
    const storage = new MemoryStorage(); const dates = new DateService(clock); const legacySignature = generateUniverseSignature(results, '2025-08-25T00:00:00.000Z')
    const legacy = { schemaVersion: 5, profile: { id: 'Universe-0825', birthDate: '08-25', zodiac: 'Virgo', traits: {}, preferences: {}, externalObservations: [], createdAt: 'old', updatedAt: 'old' }, universe: { completion: 33, planetState: { mood: 'luminous', rotationOffset: 0, lightLevel: .5, appearance: legacySignature.geometry ? { orbitStability: .5, outerActivity: .5, surfaceDetail: .5, auraExpression: .5, companionPresence: .5, flowPredictability: .5, calibratedAxisCount: 6 } : {} }, skyState: { density: .64, aurora: .12, meteorActivity: 0 }, unlockedLocations: [], discoveredStars: [], stardust: 12, lastUpdatedAt: 'old' }, calibration: { status: 'completed', currentNodeIndex: 11, answers: [], axisResults: results, resultVersion: 1 }, dailyObservations: [{ id: 'old', localDate: '2025-08-25', seed: 'legacy-seed', engineVersion: 1, skyState: { starDensityModifier: 1, dustActivityModifier: 1, auroraModifier: 1, cloudDriftModifier: 1, distantLightModifier: 1, meteorActivityModifier: 1, atmospherePulseModifier: 1 }, primarySignalId: 'old', primarySignal: '已经发生', goodFor: [], sourceTraitIds: [], usedTemplateIds: [], generatedAt: 'old' }], celestialEvents: [], collections: { artifacts: [], giftTokens: [] }, milestones: { achieved: [{ id: 'VIRGO_RESONANCE_COMPLETE', value: 24.75, achievedAt: 'old' }, { id: 'FIRST_STAR_WISH_NODE', value: 33, achievedAt: 'old' }], pending: [] }, signatures: [legacySignature], resonanceComparisons: [], starWishState: { initializedAt: 'old', wishes: [{ id: 'wish', createdAt: 'old', localDate: '2025-08-25', content: '保留', status: 'active', starCoordinate: { x: 1, y: 1, angle: 1, distance: 1 } }] }, memoryFragments: [], planetLocations: [], preferences: { soundEnabled: false, hapticsEnabled: true, reducedMotion: 'system' }, app: { hasCompletedIntro: true, installDate: 'old', lastOpenDate: 'old', openCount: 1, developerMode: false, debugDateOverride: null }, backup: { formatVersion: 1, lastBackupExportAt: null, lastBackupImportAt: null, safetyBackupCount: 0 } }
    storage.setItem(UNIVERSE_STORAGE_KEY, JSON.stringify(legacy)); const first = new UniverseRepository(storage, dates).getSnapshot(); const second = new UniverseRepository(storage, dates).getSnapshot()
    expect(first.owner).toMatchObject({ birthDate: { month: 8, day: 25 }, zodiacId: 'virgo', setupCompleted: false })
    expect(first.owner!.universeId).toBe(second.owner!.universeId)
    expect(first.signatures[0]).toMatchObject({ seed: legacySignature.seed, algorithmVersion: 1, status: 'current' })
    expect(first.starWishState.wishes[0].content).toBe('保留')
    expect(first.dailyObservations[0].primarySignal).toBe('已经发生')
    expect(first.universe.legacyCompletion).toBe(33)
  })
})
