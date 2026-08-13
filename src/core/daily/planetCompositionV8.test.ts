import { describe, expect, it } from 'vitest'
import { DEFAULT_PLANET_APPEARANCE } from '../calibration/planetAppearance'
import { generateSurfaceMotifSelection } from '../planet/surfaceEngine'
import { NEUTRAL_UNIVERSE_SPECTRUM } from '../planet/spectrumEngine'
import { composePlanetVisualState } from './planetVisualComposition'

describe('six-layer Planet composition', () => {
  it('composes base, traits, personalization, daily sky and current event as inspectable layers', () => {
    const ocean = generateSurfaceMotifSelection('universe', 'ocean', 'now')
    const visual = composePlanetVisualState(
      { ...DEFAULT_PLANET_APPEARANCE, surfaceDetail: .82 },
      { id: 'daily', localDate: '2026-08-11', seed: 'seed', engineVersion: 2, skyState: { starDensityModifier: 1.1, dustActivityModifier: .9, auroraModifier: 1.18, cloudDriftModifier: 1.12, distantLightModifier: 1, meteorActivityModifier: 1, atmospherePulseModifier: 1.14 }, primarySignalId: 'signal', primarySignal: '保持原文', goodFor: [], sourceTraitIds: [], usedTemplateIds: [], generatedAt: 'now' },
      { id: 'event', observationId: 'daily', localDate: '2026-08-11', seed: 'event', type: 'stardust', level: 'I', status: 'recovered', contentId: 'dust', title: 'dust', description: 'dust', generatedAt: 'now' },
      { signatureEstablished: true, starWishInitialized: true },
      { state: { status: 'surface_anchored', spectrum: { spectrum: { ...NEUTRAL_UNIVERSE_SPECTRUM, id: 'selected', primaryHue: 251 }, source: 'candidate', candidateIndex: 0, algorithmVersion: 'palette-v1', selectedAt: 'now' }, surfaceMotifs: [ocean], initializedAt: 'now', spectrumStabilizedAt: 'now', surfaceAnchoredAt: 'now', version: 3 }, locations: [{ id: 'ocean-anchor', label: '未命名海域', latitude: ocean.coordinate.latitude, longitude: ocean.coordinate.longitude, kind: 'surface_anchor', status: 'unlocked', memoryFragmentIds: [], motifId: 'ocean', isPublic: false }] },
    )
    expect(visual).toMatchObject({ surfaceDetail: .82, spectrum: { primaryHue: 251 }, dailyAurora: 1.18, eventState: 'recovered', recoveredStardustGlow: 1, surfaceInitialized: true })
    expect(visual.surfaceMotifs[0]).toMatchObject({ id: 'ocean', locationId: 'ocean-anchor' })
    expect(Object.keys(visual.layers)).toEqual(['base', 'traits', 'personalization', 'temporal', 'daily', 'resonance', 'event'])
  })

  it('renders a complete neutral planet when the initialized surface has zero motifs', () => {
    const visual = composePlanetVisualState(DEFAULT_PLANET_APPEARANCE, undefined, undefined, undefined, { state: { status: 'surface_anchored', surfaceMotifs: [], initializedAt: 'now', spectrumStabilizedAt: 'now', surfaceAnchoredAt: 'now', version: 2 } })
    expect(visual.spectrum).toEqual(NEUTRAL_UNIVERSE_SPECTRUM)
    expect(visual.surfaceInitialized).toBe(true)
    expect(visual.surfaceMotifs).toEqual([])
  })
})
