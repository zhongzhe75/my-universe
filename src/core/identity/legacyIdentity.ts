import type { OwnerBirthDate, ZodiacId } from '../models/universe'
import { zodiacService } from '../zodiac/ZodiacService'

type UnknownRecord = Record<string, unknown>

function isRecord(value: unknown): value is UnknownRecord {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function validBirthDate(value: OwnerBirthDate): OwnerBirthDate | undefined {
  try {
    zodiacService.assertValidBirthDate(value)
    return value
  } catch {
    return undefined
  }
}

export function legacyBirthDateFrom(profile: unknown): OwnerBirthDate {
  if (!isRecord(profile)) return { month: 1, day: 1 }
  const value = profile.birthDate
  if (isRecord(value)) {
    const month = Number(value.month)
    const day = Number(value.day)
    const year = typeof value.year === 'number' ? value.year : undefined
    const parsed = validBirthDate({ month, day, ...(year ? { year } : {}) })
    if (parsed) return parsed
  }
  if (typeof value === 'string') {
    const match = value.match(/^(\d{1,2})[-./](\d{1,2})$/)
    if (match) {
      const parsed = validBirthDate({ month: Number(match[1]), day: Number(match[2]) })
      if (parsed) return parsed
    }
  }
  return { month: 1, day: 1 }
}

export function legacyIdentityDefaults(profile: unknown): { birthDate: OwnerBirthDate; zodiacId: ZodiacId; designation: string } {
  const birthDate = legacyBirthDateFrom(profile)
  return {
    birthDate,
    zodiacId: zodiacService.resolve(birthDate.month, birthDate.day).id,
    designation: zodiacService.planetDesignation(birthDate),
  }
}
