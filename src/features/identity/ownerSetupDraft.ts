import type { OwnerProfile } from '../../core/models/universe'

export interface OwnerSetupDraft {
  month: string
  day: string
  includeYear: boolean
  year: number
}

const twoDigits = (value: number): string => String(value).padStart(2, '0')

export function createOwnerSetupDraft(owner: OwnerProfile | null): OwnerSetupDraft {
  return {
    month: twoDigits(owner?.birthDate.month ?? 1),
    day: twoDigits(owner?.birthDate.day ?? 1),
    includeYear: Boolean(owner?.birthDate.year),
    year: owner?.birthDate.year ?? 2000,
  }
}

export function normalizeBirthField(value: string, max: number): string {
  const digits = value.replace(/\D/g, '').slice(0, 2)
  if (!digits) return ''
  return String(Math.min(max, Number(digits)))
}

export function formatBirthField(value: string): string {
  return value ? value.padStart(2, '0') : value
}
