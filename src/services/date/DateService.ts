import type { OwnerBirthDate } from '../../core/models/universe'

export class DateService {
  private override: Date | null = null
  private readonly clock: () => Date

  constructor(clock: () => Date = () => new Date()) {
    this.clock = clock
  }

  now(): Date {
    return new Date((this.override ?? this.clock()).getTime())
  }

  setDebugOverride(value: Date | string | null): void {
    if (value === null) {
      this.override = null
      return
    }

    const candidate = value instanceof Date ? value : new Date(value)
    if (Number.isNaN(candidate.getTime())) {
      throw new Error('Invalid debug date override')
    }
    this.override = new Date(candidate.getTime())
  }

  hasDebugOverride(): boolean {
    return this.override !== null
  }

  isOwnerBirthday(birthDate: Pick<OwnerBirthDate, 'month' | 'day'>, date = this.now()): boolean {
    return date.getMonth() + 1 === birthDate.month && date.getDate() === birthDate.day
  }

  daysUntilOwnerBirthday(birthDate: Pick<OwnerBirthDate, 'month' | 'day'>, date = this.now()): number {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate())
    let birthday = new Date(date.getFullYear(), birthDate.month - 1, birthDate.day)
    if (birthday < start) birthday = new Date(date.getFullYear() + 1, birthDate.month - 1, birthDate.day)
    return Math.round((birthday.getTime() - start.getTime()) / 86_400_000)
  }

  getNextOwnerBirthday(birthDate: Pick<OwnerBirthDate, 'month' | 'day'>, date = this.now()): string {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate())
    let birthday = new Date(date.getFullYear(), birthDate.month - 1, birthDate.day)
    if (birthday <= start) birthday = new Date(date.getFullYear() + 1, birthDate.month - 1, birthDate.day)
    return this.toLocalDateString(birthday)
  }

  toLocalDateString(date = this.now()): string {
    const year = date.getFullYear()
    const month = `${date.getMonth() + 1}`.padStart(2, '0')
    const day = `${date.getDate()}`.padStart(2, '0')
    return `${year}-${month}-${day}`
  }

  localDateInCurrentYear(month: number, day: number): Date {
    const current = this.now()
    return new Date(current.getFullYear(), month - 1, day, 12, 0, 0, 0)
  }

  shiftedLocalDate(days: number, date = this.now()): Date {
    return new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate() + days,
      12,
      0,
      0,
      0,
    )
  }

  localDateStringFromIso(value: string): string {
    const parsed = new Date(value)
    if (Number.isNaN(parsed.getTime())) throw new Error('Invalid ISO date')
    return this.toLocalDateString(parsed)
  }
}

export const dateService = new DateService()
