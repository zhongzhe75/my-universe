import { describe, expect, it } from 'vitest'
import { zodiacRegistry, zodiacService } from './ZodiacService'
import { createZodiacFormationSnapshot } from './zodiacFormationSnapshot'

describe('zodiac formation snapshot', () => {
  it('provides one self-consistent visual snapshot for every zodiac', () => {
    const snapshots = zodiacRegistry.map(createZodiacFormationSnapshot)
    expect(snapshots).toHaveLength(12)
    expect(new Set(snapshots.map((item) => JSON.stringify(item.points))).size).toBe(12)
    expect(new Set(snapshots.map((item) => JSON.stringify(item.edges))).size).toBe(12)
    expect(new Set(snapshots.map((item) => item.formationId)).size).toBe(12)
    snapshots.forEach((snapshot) => {
      expect(snapshot.points.length).toBeGreaterThanOrEqual(6)
      expect(snapshot.edges.every(([from, to]) => snapshot.points[from] && snapshot.points[to])).toBe(true)
      expect(snapshot.primaryStars.length).toBeGreaterThanOrEqual(2)
      expect(snapshot.primaryStars.every((index) => snapshot.points[index])).toBe(true)
      expect(snapshot.fieldId).toContain(snapshot.nameEn.toUpperCase())
    })
  })

  it('never reuses Virgo geometry or palette for Cancer', () => {
    const cancer = createZodiacFormationSnapshot(zodiacService.get('cancer'))
    const virgo = createZodiacFormationSnapshot(zodiacService.get('virgo'))
    expect(cancer).toMatchObject({ id: 'cancer', nameEn: 'Cancer', nameZh: '巨蟹座', symbol: '♋' })
    expect(cancer.points).not.toEqual(virgo.points)
    expect(cancer.hue).not.toBe(virgo.hue)
  })
})
