import { describe, expect, it } from 'vitest'
import { createInitialSnapshot } from '../state/initialState'
import { worldCapabilityResolver } from './WorldCapabilityResolver'

describe('WorldCapabilityResolver', () => {
  it('ignores a tampered legacy completion of 99 when world facts do not exist', () => {
    const snapshot = createInitialSnapshot(new Date('2026-08-11T00:00:00.000Z'))
    const rawUniverse = snapshot.universe as unknown as Record<string, unknown>
    rawUniverse.completion = 99
    snapshot.universe.legacyCompletion = 99

    expect(worldCapabilityResolver.resolve(snapshot)).toEqual({
      observerEstablished: false,
      calibrationEstablished: false,
      zodiacResonanceEstablished: false,
      signatureEstablished: false,
      starWishFieldEstablished: false,
      dailyCelestialEstablished: false,
      planetSpectrumEstablished: false,
      planetSurfaceEstablished: false,
      temporalLayerEstablished: false,
      resonanceLayerEstablished: false,
      futureLayerEstablished: false,
      universeCoreEstablished: false,
      unknownCoordinatesAvailable: false,
    })
  })

  it('recognizes real structures even when legacy completion is low', () => {
    const snapshot = createInitialSnapshot(new Date('2026-08-11T00:00:00.000Z'))
    snapshot.universe.legacyCompletion = 0.8
    snapshot.calibration.status = 'completed'
    snapshot.calibration.completedAt = '2026-08-11T00:00:00.000Z'
    snapshot.planetPersonalization.status = 'surface_anchored'
    snapshot.planetPersonalization.spectrumStabilizedAt = '2026-08-11T00:00:00.000Z'
    snapshot.planetPersonalization.surfaceAnchoredAt = '2026-08-11T00:00:00.000Z'
    snapshot.planetPersonalization.spectrum = {
      source: 'neutral',
      algorithmVersion: 'palette-v1',
      selectedAt: '2026-08-11T00:00:00.000Z',
      spectrum: {
        id: 'test-spectrum', primaryHue: 210, secondaryHue: 250,
        saturationRange: [0.2, 0.4], luminosityRange: [0.3, 0.6],
        atmosphereTemperature: 0.5, auroraBias: 0.4, surfaceGlowBias: 0.4,
        dustTintBias: 0.4, label: 'test',
      },
    }
    snapshot.temporalLayer.formedAt = '2026-08-11T00:00:00.000Z'

    const capabilities = worldCapabilityResolver.resolve(snapshot)
    expect(capabilities.calibrationEstablished).toBe(true)
    expect(capabilities.planetSpectrumEstablished).toBe(true)
    expect(capabilities.planetSurfaceEstablished).toBe(true)
    expect(capabilities.temporalLayerEstablished).toBe(true)
  })

  it('keeps preview overrides out of formal capability resolution', () => {
    const snapshot = createInitialSnapshot(new Date('2026-08-11T00:00:00.000Z'))
    snapshot.app.capabilityPreview = { universeCoreEstablished: true }
    expect(worldCapabilityResolver.resolve(snapshot).universeCoreEstablished).toBe(false)
    expect(worldCapabilityResolver.resolvePreview(snapshot).universeCoreEstablished).toBe(true)
  })
})
