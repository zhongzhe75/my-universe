import { describe, expect, it } from 'vitest'
import { createDefaultSurfaceFeatures, motifSurfaceFeature, projectSphericalFeature } from './sphericalProjection'

describe('spherical planet projection', () => {
  const feature = motifSurfaceFeature('ocean', { latitude: 0, longitude: 0 }, { scale: 1, rotation: 0, intensity: .8, hueShift: 0 })

  it('keeps a central feature broad, compresses it at the limb, and hides it on the far side', () => {
    const center = projectSphericalFeature(feature, { longitude: 0, pitch: 0 })
    const limb = projectSphericalFeature(feature, { longitude: 82, pitch: 0 })
    const far = projectSphericalFeature(feature, { longitude: 110, pitch: 0 })
    expect(center).toMatchObject({ x: 50, depth: 1, scaleX: 1, opacity: 1, visible: true })
    expect(limb.visible).toBe(true)
    expect(limb.scaleX).toBeLessThan(.15)
    expect(limb.opacity).toBeLessThan(center.opacity)
    expect(far).toMatchObject({ visible: false, opacity: 0, scaleX: 0 })
  })

  it('brings the same stable coordinate back from the opposite side', () => {
    const first = projectSphericalFeature(feature, { longitude: -270, pitch: 0 })
    const oppositeLimb = projectSphericalFeature(feature, { longitude: 90, pitch: 0 })
    expect(first).toEqual(oppositeLimb)
  })

  it('generates deterministic non-circular default regions from the surface seed', () => {
    const first = createDefaultSurfaceFeatures('universe-1')
    expect(first).toEqual(createDefaultSurfaceFeatures('universe-1'))
    expect(first).not.toEqual(createDefaultSurfaceFeatures('universe-2'))
    expect(first.some((item) => item.type === 'terrain_mass' && item.visual.aspect > 1)).toBe(true)
  })
})
