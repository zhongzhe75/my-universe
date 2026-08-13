import type { OwnerBirthDate, SpecialDateKind } from '../models/universe'

export class SpecialDateResolver {
  resolve(localDate: string, birthDate?: Pick<OwnerBirthDate, 'month' | 'day'>): SpecialDateKind | undefined {
    if (!birthDate) return undefined
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDate)
    if (!match) return undefined
    return Number(match[2]) === birthDate.month && Number(match[3]) === birthDate.day ? 'birthday' : undefined
  }
}

export const specialDateResolver = new SpecialDateResolver()
