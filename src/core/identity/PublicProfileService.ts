import { sha256 } from '../backup/checksum'
import type { PublicProfileSettings, PublicUniverseProfile, UniverseSnapshot } from '../models/universe'
import { zodiacService } from '../zodiac/ZodiacService'
import { identityService } from './IdentityService'
import { NEUTRAL_UNIVERSE_SPECTRUM } from '../planet/spectrumEngine'
import { createStardustVisualSummary } from '../planet/StardustVisualSummary'

export const PROXIMITY_PROTOCOL_VERSION = 1

export class PublicProfileService {
  async generate(snapshot: UniverseSnapshot, generatedAt: string): Promise<PublicUniverseProfile> {
    const owner = snapshot.owner
    if (!owner?.setupCompleted || !owner.zodiacId) throw new Error('Owner setup is incomplete')
    const settings = snapshot.publicProfileSettings
    const signature = [...snapshot.signatures].reverse().find((item) => item.status !== 'archived' && item.zodiacId === owner.zodiacId)
      ?? [...snapshot.signatures].reverse().find((item) => item.status !== 'archived')
    const unsigned: Omit<PublicUniverseProfile, 'checksum'> = {
      protocolVersion: PROXIMITY_PROTOCOL_VERSION,
      universeId: owner.universeId,
      universeFingerprint: identityService.fingerprintFor(owner.universeId),
      ...(settings.displayName ? { displayName: owner.displayName } : {}),
      ...(settings.birthday ? { birthday: { month: owner.birthDate.month, day: owner.birthDate.day, ...(settings.birthYear && owner.birthDate.year ? { year: owner.birthDate.year } : {}) } } : {}),
      ...(settings.zodiac ? { zodiac: zodiacService.publicInfo(owner.zodiacId) } : {}),
      ...(settings.gender ? { gender: owner.gender === 'custom' ? owner.customGenderLabel ?? 'custom' : owner.gender } : {}),
      ...(settings.planet ? { planet: {
        snapshotVersion: 3,
        planetDesignation: snapshot.universe.planetState.designation,
        zodiacId: owner.zodiacId,
        appearanceSnapshot: structuredClone(snapshot.universe.planetState.appearance),
        currentVisualStateSummary: { mood: snapshot.universe.planetState.mood, lightLevel: snapshot.universe.planetState.lightLevel, skyDensity: snapshot.universe.skyState.density, aurora: snapshot.universe.skyState.aurora },
        spectrum: structuredClone(snapshot.planetPersonalization.spectrum?.spectrum ?? NEUTRAL_UNIVERSE_SPECTRUM),
        surfaceVisualSummary: {
          initialized: Boolean(snapshot.planetPersonalization.surfaceAnchoredAt),
          motifs: snapshot.planetPersonalization.surfaceMotifs.map((item) => ({
            motifId: item.motifId,
            coordinate: structuredClone(item.coordinate),
            visual: structuredClone(item.visual),
          })),
        },
        temporalVisualSummary: {
          echoDensityLevel: snapshot.temporalLayer.echoDensityLevel,
          temporalGlowSeed: snapshot.temporalLayer.temporalGlowSeed,
        },
        stardustVisualSummary: createStardustVisualSummary(snapshot.stardustShaping),
        ...(signature ? { signatureChecksum: signature.checksum } : {}), snapshotRevision: owner.profileRevision, snapshotGeneratedAt: generatedAt,
      } } : {}),
      ...(settings.signature && signature ? { signature: { id: signature.id, version: signature.version, checksum: signature.checksum, zodiacId: owner.zodiacId, geometry: structuredClone(signature.geometry) } } : {}),
      profileRevision: owner.profileRevision,
      generatedAt,
    }
    return { ...unsigned, checksum: await sha256(unsigned) }
  }

  isPublicSetting(settings: PublicProfileSettings, field: keyof PublicProfileSettings): boolean { return settings[field] }
}

export const publicProfileService = new PublicProfileService()
