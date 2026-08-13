import type { ZodiacId } from '../models/universe'
import type { ZodiacDefinition } from './ZodiacService'

export interface ZodiacFormationSnapshot {
  id: ZodiacId
  formationId: string
  fieldId: string
  nameZh: string
  nameEn: string
  symbol: string
  hue: number
  accentHue: number
  points: ReadonlyArray<readonly [number, number]>
  edges: ReadonlyArray<readonly [number, number]>
  primaryStars: ReadonlyArray<number>
}

type FormationGeometry = Pick<ZodiacFormationSnapshot, 'hue' | 'accentHue' | 'points' | 'edges' | 'primaryStars'>

const geometries: Record<ZodiacId, FormationGeometry> = {
  capricorn: { hue: 205, accentHue: 174, points: [[27, 128], [52, 103], [78, 111], [95, 77], [126, 65], [147, 38], [136, 101], [157, 130]], edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [4, 6], [6, 7]], primaryStars: [1, 4, 6] },
  aquarius: { hue: 198, accentHue: 222, points: [[24, 62], [49, 48], [74, 66], [99, 51], [126, 69], [151, 54], [36, 112], [65, 98], [96, 116], [129, 99], [154, 119]], edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [6, 7], [7, 8], [8, 9], [9, 10]], primaryStars: [2, 4, 8] },
  pisces: { hue: 222, accentHue: 191, points: [[28, 52], [51, 38], [69, 61], [82, 91], [101, 101], [127, 80], [151, 97], [137, 127], [108, 141]], edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [4, 8]], primaryStars: [1, 4, 7] },
  aries: { hue: 16, accentHue: 349, points: [[28, 117], [56, 87], [87, 75], [116, 82], [145, 58], [155, 33]], edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]], primaryStars: [1, 2, 4] },
  taurus: { hue: 43, accentHue: 117, points: [[24, 119], [53, 105], [80, 82], [105, 91], [132, 69], [155, 39], [110, 119], [144, 137]], edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [3, 6], [6, 7]], primaryStars: [2, 3, 6] },
  gemini: { hue: 54, accentHue: 198, points: [[47, 31], [55, 68], [48, 108], [38, 148], [126, 36], [117, 73], [127, 111], [140, 148]], edges: [[0, 1], [1, 2], [2, 3], [4, 5], [5, 6], [6, 7], [1, 5], [2, 6]], primaryStars: [1, 2, 5, 6] },
  cancer: { hue: 194, accentHue: 274, points: [[27, 105], [53, 91], [75, 104], [93, 75], [118, 57], [148, 68], [129, 103], [101, 119], [77, 143]], edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [4, 6], [6, 7], [7, 8]], primaryStars: [2, 4, 6] },
  leo: { hue: 31, accentHue: 349, points: [[25, 116], [52, 95], [78, 104], [100, 77], [128, 66], [151, 86], [135, 119], [111, 137], [84, 130]], edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 3]], primaryStars: [3, 4, 6] },
  virgo: { hue: 221, accentHue: 184, points: [[34, 30], [72, 40], [105, 27], [132, 56], [114, 92], [145, 126], [91, 130], [62, 162]], edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [3, 6], [4, 6], [6, 7]], primaryStars: [1, 3, 4, 6] },
  libra: { hue: 233, accentHue: 308, points: [[25, 53], [61, 75], [91, 53], [125, 76], [155, 51], [89, 111], [52, 139], [128, 140]], edges: [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5], [5, 6], [5, 7]], primaryStars: [1, 2, 3, 5] },
  scorpio: { hue: 276, accentHue: 348, points: [[23, 44], [49, 57], [75, 48], [96, 72], [107, 101], [132, 119], [153, 105], [148, 139], [126, 156]], edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8]], primaryStars: [2, 4, 6, 7] },
  sagittarius: { hue: 259, accentHue: 32, points: [[25, 138], [54, 111], [79, 119], [91, 88], [119, 64], [153, 35], [128, 96], [154, 116], [65, 60]], edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [4, 6], [6, 7], [3, 8]], primaryStars: [2, 3, 4, 6] },
}

export function createZodiacFormationSnapshot(zodiac: ZodiacDefinition): ZodiacFormationSnapshot {
  const geometry = geometries[zodiac.id]
  return {
    id: zodiac.id,
    formationId: `formation-${zodiac.id}`,
    fieldId: `${zodiac.nameEn.toUpperCase()}_FORMATION_FIELD`,
    nameZh: zodiac.nameZh,
    nameEn: zodiac.nameEn,
    symbol: zodiac.symbol,
    ...geometry,
  }
}
