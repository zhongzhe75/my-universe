export interface PlanetRotation {
  pitch: number
  longitude: number
}

export const clampPlanetPitch = (pitch: number): number => Math.max(-22, Math.min(22, pitch))
export const clampPlanetAngularVelocity = (velocity: number): number => Math.max(-.14, Math.min(.14, velocity))

export function rotatePlanet(current: PlanetRotation, deltaX: number, deltaY: number): PlanetRotation {
  return {
    longitude: current.longitude - deltaX * .4,
    pitch: clampPlanetPitch(current.pitch + deltaY * .16),
  }
}

export function dampPlanetVelocity(value: number, elapsedMs: number): number {
  return value * Math.pow(.94, Math.max(0, elapsedMs) / (1000 / 60))
}
