import { describe, expect, it } from 'vitest'
import { clampPlanetAngularVelocity, clampPlanetPitch, dampPlanetVelocity, rotatePlanet } from './planetRotation'
import { projectSphericalFeature } from '../../core/planet/sphericalProjection'

describe('Planet pseudo-3D rotation', () => {
  it('changes longitude and clamps pitch without translating the sphere', () => {
    expect(rotatePlanet({ pitch: -8, longitude: 12 }, 100, -500)).toEqual({ pitch: -22, longitude: -28 })
    expect(clampPlanetPitch(-99)).toBe(-22)
  })

  it('moves a central surface feature in the same screen direction as the pointer on both axes', () => {
    const feature = { latitude: 0, longitude: 0 }
    const center = { pitch: 0, longitude: 0 }
    const screen = (deltaX: number, deltaY: number) => projectSphericalFeature(feature, rotatePlanet(center, deltaX, deltaY))
    expect(screen(30, 0).x).toBeGreaterThan(50)
    expect(screen(-30, 0).x).toBeLessThan(50)
    expect(screen(0, -30).y).toBeLessThan(50)
    expect(screen(0, 30).y).toBeGreaterThan(50)
  })

  it('caps angular velocity so a flick keeps the sense of planetary mass', () => {
    expect(clampPlanetAngularVelocity(4)).toBe(.14)
    expect(clampPlanetAngularVelocity(-4)).toBe(-.14)
  })

  it('damps release velocity smoothly toward rest', () => {
    const afterOneFrame = dampPlanetVelocity(1, 1000 / 60)
    expect(afterOneFrame).toBeCloseTo(.94)
    expect(dampPlanetVelocity(afterOneFrame, 1200)).toBeLessThan(.02)
  })
})
