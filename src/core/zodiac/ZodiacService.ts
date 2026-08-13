import type {
  CalibrationAxisId,
  OwnerBirthDate,
  ZodiacElement,
  ZodiacId,
  ZodiacModality,
  ZodiacPublicInfo,
} from '../models/universe'

export interface ZodiacTraditionalTheme {
  id: string
  label: string
  trait: CalibrationAxisId
  affinity: number
}

export interface ZodiacAstronomyHighlight {
  id: string
  label: string
  symbol: string
  description: string
}

export interface ZodiacDefinition {
  id: ZodiacId
  nameZh: string
  nameEn: string
  symbol: string
  element: ZodiacElement
  modality: ZodiacModality
  traditionalRuler: string
  dateRange: string
  start: readonly [number, number]
  end: readonly [number, number]
  traditionalThemes: ZodiacTraditionalTheme[]
  astronomyHighlights?: ZodiacAstronomyHighlight[]
}

const elementTheme: Record<ZodiacElement, Omit<ZodiacTraditionalTheme, 'id' | 'label'>> = {
  fire: { trait: 'expression', affinity: .76 },
  earth: { trait: 'structure', affinity: .76 },
  air: { trait: 'connection', affinity: .72 },
  water: { trait: 'intuition', affinity: .78 },
}
const modalityTheme: Record<ZodiacModality, Omit<ZodiacTraditionalTheme, 'id' | 'label'>> = {
  cardinal: { trait: 'structure', affinity: .66 },
  fixed: { trait: 'detail', affinity: .72 },
  mutable: { trait: 'exploration', affinity: .68 },
}
const elementZh: Record<ZodiacElement, string> = { fire: '火象', earth: '土象', air: '风象', water: '水象' }
const modalityZh: Record<ZodiacModality, string> = { cardinal: '基本宫', fixed: '固定宫', mutable: '变动宫' }

function definition(
  base: Omit<ZodiacDefinition, 'traditionalThemes'>,
  accentTrait: CalibrationAxisId,
  accentAffinity: number,
): ZodiacDefinition {
  return {
    ...base,
    traditionalThemes: [
      { id: `${base.id}-element`, label: elementZh[base.element], ...elementTheme[base.element] },
      { id: `${base.id}-modality`, label: modalityZh[base.modality], ...modalityTheme[base.modality] },
      { id: `${base.id}-ruler`, label: base.traditionalRuler, trait: accentTrait, affinity: accentAffinity },
    ],
  }
}

export const zodiacRegistry: readonly ZodiacDefinition[] = [
  definition({ id: 'capricorn', nameZh: '摩羯座', nameEn: 'Capricorn', symbol: '♑', element: 'earth', modality: 'cardinal', traditionalRuler: '土星', dateRange: '12.22–01.19', start: [12, 22], end: [1, 19] }, 'structure', .82),
  definition({ id: 'aquarius', nameZh: '水瓶座', nameEn: 'Aquarius', symbol: '♒', element: 'air', modality: 'fixed', traditionalRuler: '土星', dateRange: '01.20–02.18', start: [1, 20], end: [2, 18] }, 'exploration', .76),
  definition({ id: 'pisces', nameZh: '双鱼座', nameEn: 'Pisces', symbol: '♓', element: 'water', modality: 'mutable', traditionalRuler: '木星', dateRange: '02.19–03.20', start: [2, 19], end: [3, 20] }, 'intuition', .84),
  definition({ id: 'aries', nameZh: '白羊座', nameEn: 'Aries', symbol: '♈', element: 'fire', modality: 'cardinal', traditionalRuler: '火星', dateRange: '03.21–04.19', start: [3, 21], end: [4, 19] }, 'expression', .8),
  definition({ id: 'taurus', nameZh: '金牛座', nameEn: 'Taurus', symbol: '♉', element: 'earth', modality: 'fixed', traditionalRuler: '金星', dateRange: '04.20–05.20', start: [4, 20], end: [5, 20] }, 'detail', .78),
  definition({ id: 'gemini', nameZh: '双子座', nameEn: 'Gemini', symbol: '♊', element: 'air', modality: 'mutable', traditionalRuler: '水星', dateRange: '05.21–06.20', start: [5, 21], end: [6, 20] }, 'expression', .74),
  definition({ id: 'cancer', nameZh: '巨蟹座', nameEn: 'Cancer', symbol: '♋', element: 'water', modality: 'cardinal', traditionalRuler: '月亮', dateRange: '06.21–07.22', start: [6, 21], end: [7, 22] }, 'connection', .8),
  definition({ id: 'leo', nameZh: '狮子座', nameEn: 'Leo', symbol: '♌', element: 'fire', modality: 'fixed', traditionalRuler: '太阳', dateRange: '07.23–08.22', start: [7, 23], end: [8, 22] }, 'expression', .84),
  definition({
    id: 'virgo', nameZh: '处女座', nameEn: 'Virgo', symbol: '♍', element: 'earth', modality: 'mutable', traditionalRuler: '水星', dateRange: '08.23–09.22', start: [8, 23], end: [9, 22],
    astronomyHighlights: [{ id: 'spica', label: 'Spica / 角宿一', symbol: 'α', description: 'Spica（角宿一）是 Virgo 星座的重要恒星之一。在这里，它是天文学参照，而不是“守护星”。' }],
  }, 'detail', .82),
  definition({ id: 'libra', nameZh: '天秤座', nameEn: 'Libra', symbol: '♎', element: 'air', modality: 'cardinal', traditionalRuler: '金星', dateRange: '09.23–10.22', start: [9, 23], end: [10, 22] }, 'connection', .78),
  definition({ id: 'scorpio', nameZh: '天蝎座', nameEn: 'Scorpio', symbol: '♏', element: 'water', modality: 'fixed', traditionalRuler: '火星', dateRange: '10.23–11.21', start: [10, 23], end: [11, 21] }, 'intuition', .82),
  definition({ id: 'sagittarius', nameZh: '射手座', nameEn: 'Sagittarius', symbol: '♐', element: 'fire', modality: 'mutable', traditionalRuler: '木星', dateRange: '11.22–12.21', start: [11, 22], end: [12, 21] }, 'exploration', .84),
] as const

const asOrdinal = (month: number, day: number): number => month * 100 + day

export class ZodiacService {
  resolve(month: number, day: number): ZodiacDefinition {
    this.assertValidBirthDate({ month, day })
    const value = asOrdinal(month, day)
    return zodiacRegistry.find((item) => {
      const start = asOrdinal(...item.start)
      const end = asOrdinal(...item.end)
      return start <= end ? value >= start && value <= end : value >= start || value <= end
    }) ?? zodiacRegistry[0]
  }

  get(id: ZodiacId): ZodiacDefinition {
    const result = zodiacRegistry.find((item) => item.id === id)
    if (!result) throw new Error(`Unknown zodiac: ${id}`)
    return result
  }

  assertValidBirthDate(birthDate: OwnerBirthDate): void {
    const year = birthDate.year ?? 2000
    const date = new Date(year, birthDate.month - 1, birthDate.day, 12)
    if (birthDate.month < 1 || birthDate.month > 12 || birthDate.day < 1 || date.getMonth() !== birthDate.month - 1 || date.getDate() !== birthDate.day) {
      throw new Error('Invalid owner birth date')
    }
  }

  publicInfo(id: ZodiacId): ZodiacPublicInfo {
    const item = this.get(id)
    return { id: item.id, nameZh: item.nameZh, nameEn: item.nameEn, symbol: item.symbol }
  }

  birthCode(birthDate: Pick<OwnerBirthDate, 'month' | 'day'>, separator = '-'): string {
    return `${String(birthDate.month).padStart(2, '0')}${separator}${String(birthDate.day).padStart(2, '0')}`
  }

  planetDesignation(birthDate: Pick<OwnerBirthDate, 'month' | 'day'>): string {
    return `Planet ${this.birthCode(birthDate, '.')}`
  }
}

export const zodiacService = new ZodiacService()
