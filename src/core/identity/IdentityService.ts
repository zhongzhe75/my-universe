import { hashSeed } from '../daily/seededRandom'
import type { Gender, OwnerBirthDate, OwnerProfile } from '../models/universe'
import { zodiacService } from '../zodiac/ZodiacService'

export type UuidFactory = () => string

function systemUuid(): string {
  if (!globalThis.crypto?.randomUUID) throw new Error('Secure UUID generation is unavailable')
  return globalThis.crypto.randomUUID()
}

export class IdentityService {
  constructor(private readonly uuidFactory: UuidFactory = systemUuid) {}

  createUniverseId(): string { return this.uuidFactory() }
  createInstallationId(): string { return this.uuidFactory() }

  fingerprintFor(universeId: string): string {
    const value = hashSeed(`my-universe-fingerprint|${universeId}`).toString(16).padStart(8, '0').toUpperCase()
    return `${value.slice(0, 4)}-${value.slice(4)}`
  }

  createOwner(input: {
    displayName: string
    birthDate: OwnerBirthDate
    gender: Gender
    customGenderLabel?: string
    now: string
    universeId?: string
    setupCompleted?: boolean
  }): OwnerProfile {
    const displayName = Array.from(input.displayName.trim()).slice(0, 30).join('')
    if (input.setupCompleted !== false && !displayName) throw new Error('Observer display name is required')
    zodiacService.assertValidBirthDate(input.birthDate)
    const customGenderLabel = input.gender === 'custom'
      ? Array.from(input.customGenderLabel?.trim() ?? '').slice(0, 30).join('')
      : undefined
    if (input.gender === 'custom' && input.setupCompleted !== false && !customGenderLabel) {
      throw new Error('Custom gender label is required')
    }
    return {
      universeId: input.universeId ?? this.createUniverseId(),
      displayName,
      birthDate: structuredClone(input.birthDate),
      gender: input.gender,
      ...(customGenderLabel ? { customGenderLabel } : {}),
      zodiacId: zodiacService.resolve(input.birthDate.month, input.birthDate.day).id,
      profileRevision: 1,
      createdAt: input.now,
      updatedAt: input.now,
      setupCompleted: input.setupCompleted ?? true,
    }
  }
}

export const identityService = new IdentityService()
