import { SeededRandom } from '../daily/seededRandom'
import type { StarCoordinate, StarWish } from '../models/universe'

const round = (value: number): number => Math.round(value * 1_000) / 1_000

export function createStarCoordinate(signatureSeed: string, index: number): StarCoordinate {
  const random = new SeededRandom(`${signatureSeed}|star-wish|${index}`)
  const angle = round(random.between(205, 332))
  const distance = round(random.between(0.72, 0.9))
  const radians = angle * Math.PI / 180
  return {
    angle,
    distance,
    x: round(50 + Math.cos(radians) * distance * 43),
    y: round(50 + Math.sin(radians) * distance * 43),
  }
}

export function canRevealStarWish(wish: StarWish, localDate: string): boolean {
  return wish.status === 'sealed' && Boolean(wish.revealRule && localDate >= wish.revealRule.revealOnLocalDate)
}

export function isStarWishContentVisible(wish: StarWish, localDate: string): boolean {
  void localDate
  return wish.status === 'active' || wish.status === 'revealed'
}
