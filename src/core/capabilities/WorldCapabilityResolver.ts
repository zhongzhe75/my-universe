import type { UniverseSnapshot, WorldCapabilities } from '../models/universe'

export type WorldCapabilityKey = keyof WorldCapabilities

/**
 * Resolves the current world from repository-owned facts. Legacy completion is
 * intentionally ignored: a percentage cannot create or remove world structure.
 */
export class WorldCapabilityResolver {
  resolve(snapshot: UniverseSnapshot): WorldCapabilities {
    const currentSignature = [...snapshot.signatures]
      .reverse()
      .find((signature) => signature.status !== 'archived')
    const revealedEcho = snapshot.universeEchoes.some((echo) => echo.state === 'revealed')
    const stabilizedResonance = snapshot.resonanceEvents.some((event) => event.state === 'stabilized')
    const primaryCore = snapshot.universeCore.primaryCoreId
      ? snapshot.universeCoreSnapshots.find((core) => core.id === snapshot.universeCore.primaryCoreId)
      : snapshot.universeCoreSnapshots[0]

    return {
      observerEstablished: Boolean(snapshot.owner?.setupCompleted),
      calibrationEstablished: snapshot.calibration.status === 'completed',
      zodiacResonanceEstablished: Boolean(currentSignature?.zodiacId && snapshot.resonanceComparisons.length),
      signatureEstablished: Boolean(currentSignature),
      starWishFieldEstablished: Boolean(snapshot.starWishState.initializedAt),
      dailyCelestialEstablished: snapshot.dailyObservations.some((observation) => Boolean(observation.firstViewedAt || observation.completedAt)),
      planetSpectrumEstablished: Boolean(snapshot.planetPersonalization.spectrum && snapshot.planetPersonalization.spectrumStabilizedAt),
      planetSurfaceEstablished: Boolean(snapshot.planetPersonalization.surfaceAnchoredAt),
      temporalLayerEstablished: Boolean(revealedEcho || snapshot.temporalLayer.formedAt || snapshot.temporalLayer.glyphs.length),
      resonanceLayerEstablished: Boolean(stabilizedResonance || snapshot.resonanceTraces.length),
      futureLayerEstablished: snapshot.futureLayer.status === 'established' && snapshot.futureBeacons.length > 0,
      universeCoreEstablished: snapshot.universeCore.status === 'stabilized' && Boolean(primaryCore),
      unknownCoordinatesAvailable: snapshot.unknownCoordinates.length > 0,
    }
  }

  resolvePreview(snapshot: UniverseSnapshot): WorldCapabilities {
    return { ...this.resolve(snapshot), ...snapshot.app.capabilityPreview }
  }

  validate(snapshot: UniverseSnapshot): string[] {
    const capabilities = this.resolve(snapshot)
    const issues: string[] = []
    if (capabilities.signatureEstablished && !capabilities.calibrationEstablished) issues.push('Signature exists without established calibration.')
    if (capabilities.planetSurfaceEstablished && !capabilities.planetSpectrumEstablished) issues.push('Planet surface exists without a stable spectrum.')
    if (capabilities.resonanceLayerEstablished && !capabilities.temporalLayerEstablished) issues.push('Resonance layer exists without temporal evidence.')
    if (capabilities.futureLayerEstablished && !capabilities.resonanceLayerEstablished) issues.push('Future layer exists without a stable resonance layer.')
    if (capabilities.universeCoreEstablished && !capabilities.futureLayerEstablished) issues.push('Universe Core exists without a future layer.')
    if (capabilities.unknownCoordinatesAvailable && !capabilities.universeCoreEstablished) issues.push('Unknown coordinates exist without an established Universe Core.')
    return issues
  }
}

export const worldCapabilityResolver = new WorldCapabilityResolver()
