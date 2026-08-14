import { useLayoutEffect, useMemo, useRef, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { DEFAULT_PLANET_APPEARANCE } from '../../core/calibration/planetAppearance'
import type { PlanetAppearanceState, PlanetCoordinate, StardustShapingState } from '../../core/models/universe'
import { composePlanetVisualState, type ComposedPlanetVisualState } from '../../core/daily/planetVisualComposition'
import { surfaceMotifConfig } from '../../content/planetPersonalization'
import { hashSeed } from '../../core/daily/seededRandom'
import {
  createCloudFeatures,
  createDefaultSurfaceFeatures,
  motifSurfaceFeature,
  projectSphericalFeature,
} from '../../core/planet/sphericalProjection'
import { clampPlanetAngularVelocity, dampPlanetVelocity, rotatePlanet } from './planetRotation'
import { screenPointToPlanetCoordinate } from '../../core/planet/PlanetObservationEngine'
import { createStardustVisualSummary } from '../../core/planet/StardustVisualSummary'

interface PlanetProps {
  interactive?: boolean
  compact?: boolean
  onObserve?: (coordinate: PlanetCoordinate, screen: { x: number; y: number }) => void
  onLongPress?: (coordinate: PlanetCoordinate, screen: { x: number; y: number }) => void
  appearance?: PlanetAppearanceState
  visualState?: ComposedPlanetVisualState
  designation?: string
  surfaceSeed?: string
  zodiacSymbol?: string
  onHiddenSignalObserve?: (signalId: string) => void
  onResonanceObserve?: (eventId: string) => void
  onEchoObserve?: (echoId: string) => void
  onAnchorObserve?: (anchorId: string) => void
  showAnchorCoordinates?: boolean
  showEchoCoordinates?: boolean
  stabilizing?: boolean
  anchoring?: boolean
  stardustShaping?: StardustShapingState
}

export function Planet({
  interactive = true,
  compact = false,
  onObserve,
  onLongPress,
  appearance = DEFAULT_PLANET_APPEARANCE,
  visualState,
  designation = 'Planet',
  surfaceSeed = designation,
  zodiacSymbol = '·',
  onHiddenSignalObserve,
  onResonanceObserve,
  onEchoObserve,
  onAnchorObserve,
  showAnchorCoordinates = false,
  showEchoCoordinates = false,
  stabilizing = false,
  anchoring = false,
  stardustShaping,
}: PlanetProps) {
  const shellRef = useRef<HTMLDivElement>(null)
  const pointerRef = useRef({ id: -1, x: 0, y: 0, startX: 0, startY: 0, lastAt: 0, moved: false, longPressed: false })
  const longPressTimerRef = useRef(0)
  const rotationRef = useRef({ pitch: -8, longitude: 12 })
  const velocityRef = useRef({ pitch: 0, longitude: 0 })
  const inertiaFrameRef = useRef(0)
  const visual = visualState ?? composePlanetVisualState(appearance)
  const shapingVisual = useMemo(() => createStardustVisualSummary(stardustShaping ?? { allocations: [], microSatellites: [], version: 1 }), [stardustShaping])
  const reducedProjection = typeof window !== 'undefined' && (
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
    || (((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4)
  )
  const surfaceFeatures = useMemo(() => [
    ...createDefaultSurfaceFeatures(surfaceSeed, reducedProjection),
    ...visual.surfaceMotifs.map((motif) => motifSurfaceFeature(motif.id, motif, motif.visual)),
  ], [surfaceSeed, reducedProjection, visual.surfaceMotifs])
  const cloudFeatures = useMemo(() => createCloudFeatures(surfaceSeed, reducedProjection), [surfaceSeed, reducedProjection])
  const saturation = (visual.spectrum.saturationRange[0] + visual.spectrum.saturationRange[1]) / 2
  const luminosity = (visual.spectrum.luminosityRange[0] + visual.spectrum.luminosityRange[1]) / 2
  const appearanceStyle = {
    '--orbit-duration': `${43 - visual.orbitStability * 14}s`,
    '--inner-orbit-duration': `${52 - visual.orbitStability * 12}s`,
    '--orbit-drift': `${1.5 + (1 - visual.orbitStability) * 5}px`,
    '--outer-activity': visual.outerActivity,
    '--dust-opacity': (0.28 + visual.outerActivity * 0.62) * visual.dailyDustActivity,
    '--surface-detail': visual.surfaceDetail,
    '--surface-opacity': 0.48 + visual.surfaceDetail * 0.32,
    '--detail-opacity': (0.12 + visual.surfaceDetail * 0.58) * visual.dailyStarDensity,
    '--aura-expression': visual.auraExpression,
    '--aura-opacity': (0.22 + visual.auraExpression * 0.46) * visual.dailyAurora,
    '--companion-presence': visual.companionPresence,
    '--companion-opacity': (0.12 + visual.companionPresence * 0.68) * visual.dailyDistantLight,
    '--flow-duration': `${(40 + visual.flowPredictability * 16) / visual.dailyCloudDrift}s`,
    '--flow-easing': visual.flowPredictability > 0.6 ? 'ease-in-out' : 'linear',
    '--daily-atmosphere': visual.dailyAtmospherePulse,
    '--daily-meteor': visual.dailyMeteorActivity,
    '--daily-distant': visual.dailyDistantLight,
    '--recovered-glow': visual.recoveredStardustGlow,
    '--zodiac-connection': visual.zodiacFieldConnection,
    '--wish-presence': visual.starWishPresence,
    '--spectrum-primary-hue': visual.spectrum.primaryHue,
    '--spectrum-secondary-hue': visual.spectrum.secondaryHue,
    '--spectrum-saturation': `${saturation}%`,
    '--spectrum-luminosity': `${luminosity}%`,
    '--spectrum-temperature': visual.spectrum.atmosphereTemperature,
    '--spectrum-aurora': visual.spectrum.auroraBias,
    '--spectrum-surface-glow': visual.spectrum.surfaceGlowBias,
    '--spectrum-dust-tint': visual.spectrum.dustTintBias,
    '--temporal-density': visual.temporal.echoDensityLevel,
  } as CSSProperties

  const applyRotation = () => {
    const element = shellRef.current
    if (!element) return
    element.querySelectorAll<HTMLElement>('[data-sphere-feature], [data-sphere-anchor]').forEach((node) => {
      const projected = projectSphericalFeature(
        { latitude: Number(node.dataset.latitude), longitude: Number(node.dataset.longitude) },
        rotationRef.current,
        node.dataset.sphereLayer === 'cloud' ? { layerRotationRatio: .84, radius: 49.5 } : undefined,
      )
      const intensity = Number(node.dataset.featureIntensity ?? 1)
      node.style.setProperty('--sphere-x', `${projected.x}%`)
      node.style.setProperty('--sphere-y', `${projected.y}%`)
      node.style.setProperty('--sphere-scale-x', `${projected.scaleX}`)
      node.style.setProperty('--sphere-scale-y', `${projected.scaleY}`)
      node.style.setProperty('--sphere-opacity', `${projected.opacity * intensity}`)
      node.style.zIndex = `${Math.round((projected.depth + 1) * 100)}`
      node.style.visibility = projected.visible ? 'visible' : 'hidden'
      node.style.pointerEvents = projected.visible ? '' : 'none'
      node.dataset.projectionDepth = projected.depth.toFixed(4)
      node.dataset.projectionVisible = String(projected.visible)
    })
    element.dataset.rotationLongitude = rotationRef.current.longitude.toFixed(2)
    element.dataset.rotationPitch = rotationRef.current.pitch.toFixed(2)
  }

  const stopInertia = () => {
    cancelAnimationFrame(inertiaFrameRef.current)
    inertiaFrameRef.current = 0
    shellRef.current?.classList.remove('is-inertial')
  }

  const shouldReduceRotationMotion = () => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
    return reduced || (typeof memory === 'number' && memory <= 4)
  }

  const startInertia = () => {
    stopInertia()
    if (shouldReduceRotationMotion()) return
    const element = shellRef.current
    if (!element || Math.hypot(velocityRef.current.pitch, velocityRef.current.longitude) < .015) return
    element.classList.add('is-inertial')
    let previous = performance.now()
    const frame = (now: number) => {
      const elapsed = Math.min(34, Math.max(1, now - previous))
      previous = now
      velocityRef.current.pitch = dampPlanetVelocity(velocityRef.current.pitch, elapsed)
      velocityRef.current.longitude = dampPlanetVelocity(velocityRef.current.longitude, elapsed)
      rotationRef.current = rotatePlanet(
        rotationRef.current,
        -velocityRef.current.longitude * elapsed / .4,
        velocityRef.current.pitch * elapsed / .16,
      )
      applyRotation()
      if (Math.hypot(velocityRef.current.pitch, velocityRef.current.longitude) < .0025) {
        stopInertia()
        return
      }
      inertiaFrameRef.current = requestAnimationFrame(frame)
    }
    inertiaFrameRef.current = requestAnimationFrame(frame)
  }

  const coordinateAt = (clientX: number, clientY: number): { coordinate: PlanetCoordinate; screen: { x: number; y: number } } | null => {
    const bounds = shellRef.current?.getBoundingClientRect()
    if (!bounds) return null
    const screen = { x: (clientX - bounds.left) / bounds.width, y: (clientY - bounds.top) / bounds.height }
    const coordinate = screenPointToPlanetCoordinate(screen, rotationRef.current)
    return coordinate ? { coordinate, screen } : null
  }

  const finishPointer = (event: ReactPointerEvent<HTMLDivElement>, allowObserve: boolean) => {
    if (!interactive || pointerRef.current.id !== event.pointerId) return
    const wasMoved = pointerRef.current.moved
    const longPressed = pointerRef.current.longPressed
    window.clearTimeout(longPressTimerRef.current)
    pointerRef.current.id = -1
    event.currentTarget.classList.remove('is-dragging')
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    if (wasMoved) startInertia()
    else if (allowObserve && !longPressed) {
      const observation = coordinateAt(event.clientX, event.clientY)
      if (observation) onObserve?.(observation.coordinate, observation.screen)
    }
  }

  useLayoutEffect(() => {
    applyRotation()
    return stopInertia
  }, [surfaceFeatures, cloudFeatures])

  return (
    <div
      ref={shellRef}
      role={interactive ? 'button' : 'img'}
      className={`planet-shell${compact ? ' planet-shell--compact' : ''}${interactive ? '' : ' planet-shell--passive'}${stabilizing ? ' is-spectrum-stabilizing' : ''}${anchoring ? ' is-surface-anchoring' : ''}`}
      aria-label={interactive ? `观测 ${designation}` : designation}
      data-calibrated-axes={visual.calibratedAxisCount}
      data-daily-event={visual.eventState}
      data-surface-motifs={visual.surfaceMotifs.map((item) => item.id).join(',')}
      data-temporal-density={visual.temporal.echoDensityLevel}
      data-projection-mode="orthographic-surface-features"
      data-projection-reduced={reducedProjection || undefined}
      style={appearanceStyle}
      tabIndex={interactive ? 0 : -1}
      onPointerDown={(event) => {
        if (!interactive || (event.target as Element).closest('.planet-hidden-signal, .planet-resonance-signal, .planet-echo-mark')) return
        stopInertia()
        event.currentTarget.setPointerCapture(event.pointerId)
        event.currentTarget.classList.add('is-dragging')
        velocityRef.current = { pitch: 0, longitude: 0 }
        pointerRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, lastAt: event.timeStamp, moved: false, longPressed: false }
        window.clearTimeout(longPressTimerRef.current)
        longPressTimerRef.current = window.setTimeout(() => {
          if (pointerRef.current.id !== event.pointerId || pointerRef.current.moved) return
          const observation = coordinateAt(pointerRef.current.x, pointerRef.current.y)
          if (!observation) return
          pointerRef.current.longPressed = true
          onLongPress?.(observation.coordinate, observation.screen)
        }, 560)
      }}
      onPointerMove={(event) => {
        const pointer = pointerRef.current
        if (!interactive || pointer.id !== event.pointerId) return
        const dx = event.clientX - pointer.x
        const dy = event.clientY - pointer.y
        const elapsed = Math.max(4, event.timeStamp - pointer.lastAt)
        if (Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY) > 5) { pointer.moved = true; window.clearTimeout(longPressTimerRef.current) }
        const next = rotatePlanet(rotationRef.current, dx, dy)
        velocityRef.current.longitude = clampPlanetAngularVelocity(velocityRef.current.longitude * .62 + ((next.longitude - rotationRef.current.longitude) / elapsed) * .38)
        velocityRef.current.pitch = clampPlanetAngularVelocity(velocityRef.current.pitch * .62 + ((next.pitch - rotationRef.current.pitch) / elapsed) * .38)
        rotationRef.current = next
        pointer.x = event.clientX
        pointer.y = event.clientY
        pointer.lastAt = event.timeStamp
        applyRotation()
      }}
      onPointerUp={(event) => finishPointer(event, true)}
      onPointerCancel={(event) => finishPointer(event, false)}
      onKeyDown={(event) => {
        if (interactive && (event.key === 'Enter' || event.key === ' ')) onObserve?.({ latitude: -8, longitude: 12 }, { x: .5, y: .5 })
      }}
    >
      <span className="planet-orbit planet-orbit--outer" aria-hidden="true" />
      <span className="planet-orbit planet-orbit--inner" aria-hidden="true" />
      <span className="planet-aura" aria-hidden="true" />
      <span className="planet-body">
        <span className="planet-surface planet-surface-base" />
        <span className="planet-surface-feature-layer" aria-hidden="true">
          {surfaceFeatures.map((feature) => (
            <i
              key={feature.id}
              className={`planet-sphere-feature planet-surface-feature planet-surface-feature--${feature.type.replaceAll('_', '-')}${feature.type === 'terrain_mass' || feature.type === 'terrain_ridge' || feature.type === 'terrain_veil' || feature.type === 'micro_structure' ? '' : ` planet-motif planet-motif--${feature.type.replaceAll('_', '-')}`}`}
              data-sphere-feature={feature.id}
              data-sphere-layer="surface"
              data-feature-type={feature.type}
              data-latitude={feature.latitude}
              data-longitude={feature.longitude}
              data-feature-intensity={feature.visual.intensity}
              style={{
                '--feature-size': `${feature.size}%`,
                '--feature-height': `${feature.size / feature.visual.aspect}%`,
                '--feature-rotation': `${feature.visual.rotation}deg`,
                '--feature-hue-shift': `${feature.visual.hueShift}deg`,
                '--feature-variant': feature.visual.variant,
              } as CSSProperties}
            />
          ))}
        </span>
        <span className="planet-temporal-layer" data-enabled={visual.temporal.enabled || undefined}>
          {visual.temporal.echoes.map((echo, index) => (
            <button
              type="button"
              key={echo.id}
              className={`planet-temporal-mark planet-echo-mark planet-echo-mark--${echo.state}`}
              style={{
                '--temporal-x': `${echo.x}%`, '--temporal-y': `${echo.y}%`,
                '--glyph-rotation': `${hashSeed(echo.seed) % 180}deg`,
                zIndex: echo.state === 'revealed' ? 1 : visual.temporal.echoes.length - index + 1,
              } as CSSProperties}
              aria-label={echo.state === 'revealed' ? '重访时间回声' : '检测旧信号'}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => { event.stopPropagation(); onEchoObserve?.(echo.id) }}
            >
              <b />
              {showEchoCoordinates && <small>{echo.coordinateLabel}</small>}
            </button>
          ))}
          {visual.temporal.glyphs.map((glyph) => (
            <i
              key={glyph.id}
              className="planet-temporal-mark planet-echo-glyph"
              style={{
                '--temporal-x': `${glyph.x}%`, '--temporal-y': `${glyph.y}%`,
                '--glyph-rotation': `${hashSeed(glyph.seed) % 180}deg`,
              } as CSSProperties}
              title={showEchoCoordinates ? glyph.coordinateLabel : undefined}
            />
          ))}
          {visual.temporal.signal && (() => {
            const signal = visual.temporal.signal!
            const progress = signal.state === 'latent' ? .12 : signal.state === 'detected' ? .25 : Math.min(1, (signal.progress + 1) / 4)
            const x = signal.originX + (signal.targetX - signal.originX) * progress
            const y = signal.originY + (signal.targetY - signal.originY) * progress
            const distance = Math.hypot(signal.targetX - signal.originX, signal.targetY - signal.originY)
            const angle = Math.atan2(signal.targetY - signal.originY, signal.targetX - signal.originX) * 180 / Math.PI
            return <button
              type="button"
              className={`planet-temporal-mark planet-hidden-signal planet-hidden-signal--${signal.state}${signal.artifactEnhanced ? ' is-artifact-enhanced' : ''}`}
              style={{
                '--temporal-x': `${x}%`, '--temporal-y': `${y}%`, '--signal-origin-x': `${signal.originX}%`,
                '--signal-origin-y': `${signal.originY}%`, '--signal-length': `${distance}%`, '--signal-angle': `${angle}deg`,
                zIndex: 20,
              } as CSSProperties}
              aria-label="追踪隐藏信号"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => { event.stopPropagation(); onHiddenSignalObserve?.(signal.id) }}
            ><i /></button>
          })()}
        </span>
        <span className="planet-resonance-layer" data-enabled={visual.resonance.enabled || undefined}>
          {visual.resonance.traces.map((trace) => (
            <i
              key={trace.id}
              className="planet-resonance-trace"
              style={{
                '--resonance-x': `${trace.x}%`, '--resonance-y': `${trace.y}%`,
                '--trace-strength': trace.strength,
                '--glyph-rotation': `${hashSeed(trace.seed) % 180}deg`,
              } as CSSProperties}
            />
          ))}
          {visual.resonance.event && (() => {
            const resonance = visual.resonance.event!
            return <button
              type="button"
              className={`planet-resonance-signal planet-resonance-signal--${resonance.kind} planet-resonance-signal--${resonance.state}${resonance.artifactEnhanced ? ' is-artifact-enhanced' : ''}`}
              style={{
                '--resonance-x': `${resonance.x}%`, '--resonance-y': `${resonance.y}%`,
                '--resonance-entry-angle': `${resonance.visualState.entryAngle}deg`,
                '--resonance-hue': resonance.visualState.pathHue,
                '--resonance-intensity': resonance.visualState.pathIntensity,
                '--resonance-width': resonance.visualState.pathWidth,
                '--resonance-dust': resonance.visualState.dustDensity,
                '--resonance-pulse': resonance.visualState.atmospherePulse,
              } as CSSProperties}
              aria-label="观测同步波动"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => { event.stopPropagation(); onResonanceObserve?.(resonance.id) }}
            ><i /><b /></button>
          })()}
        </span>
        <span className="planet-cloud-layer" aria-hidden="true">
          {cloudFeatures.map((feature) => (
            <i
              key={feature.id}
              className={`planet-sphere-feature planet-cloud-feature planet-cloud-feature--${feature.visual.variant}`}
              data-sphere-feature={feature.id}
              data-sphere-layer="cloud"
              data-feature-type="cloud"
              data-latitude={feature.latitude}
              data-longitude={feature.longitude}
              data-feature-intensity={feature.visual.intensity * visual.dailyAtmospherePulse}
              style={{
                '--feature-size': `${feature.size}%`,
                '--feature-height': `${feature.size / feature.visual.aspect}%`,
                '--feature-rotation': `${feature.visual.rotation}deg`,
              } as CSSProperties}
            />
          ))}
        </span>
        <span className="planet-lighting planet-night" />
        <span className="planet-atmosphere planet-rim" />
      </span>
      <span className="planet-dust planet-dust--one" aria-hidden="true" />
      <span className="planet-dust planet-dust--two" aria-hidden="true" />
      <span className="planet-dust planet-dust--three" aria-hidden="true" />
      {shapingVisual.dustRing && <span className="planet-shaped-dust-ring" style={{ '--ring-density': shapingVisual.dustRing.density, '--ring-width': shapingVisual.dustRing.width } as CSSProperties} aria-hidden="true" />}
      <span className="planet-surface-glow-layer" aria-hidden="true">
        {shapingVisual.surfaceGlows.map((glow) => {
          const projected = projectSphericalFeature(glow.coordinate, rotationRef.current)
          return <i key={glow.visualSeed} data-sphere-feature={glow.visualSeed} data-sphere-layer="surface" data-latitude={glow.coordinate.latitude} data-longitude={glow.coordinate.longitude} className="planet-surface-glow" style={{ '--sphere-x': `${projected.x}%`, '--sphere-y': `${projected.y}%`, '--glow-intensity': glow.intensity, '--glyph-complexity': glow.complexity } as CSSProperties} />
        })}
      </span>
      <span className="planet-micro-satellite-layer" aria-hidden="true">
        {shapingVisual.microSatellites.map((satellite, index) => <i key={satellite.visualSeed} className="planet-micro-satellite" style={{ '--satellite-radius': `${satellite.orbitRadius}%`, '--satellite-inclination': `${satellite.inclination}deg`, '--satellite-phase': `${satellite.phase * -18}s`, '--satellite-index': index } as CSSProperties}><b /></i>)}
      </span>
      <span className="planet-companions" aria-hidden="true"><i /><i /><i /></span>
      <span className="planet-detail-lights" aria-hidden="true"><i /><i /><i /><i /></span>
      <span className="planet-daily-aurora" aria-hidden="true" />
      <span className="planet-distant-lights" aria-hidden="true"><i /><i /><i /></span>
      <span className="planet-daily-meteor" aria-hidden="true" />
      <span className="planet-zodiac-connection" aria-hidden="true"><i>{zodiacSymbol}</i></span>
      <span className="planet-wish-star" aria-hidden="true"><i /></span>
      <span className="planet-anchor-layer">
        {visual.surfaceMotifs.filter((motif) => motif.locationId).map((motif) => (
          <button
            type="button"
            className="planet-anchor"
            key={motif.locationId}
            data-sphere-anchor={motif.locationId}
            data-sphere-layer="surface"
            data-latitude={motif.latitude}
            data-longitude={motif.longitude}
            aria-label={`观测${surfaceMotifConfig(motif.id).label}地表锚点`}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => { event.stopPropagation(); onAnchorObserve?.(motif.locationId!) }}
          >
            <i />
            {showAnchorCoordinates && <small>{motif.latitude.toFixed(1)} · {motif.longitude.toFixed(1)}</small>}
          </button>
        ))}
      </span>
    </div>
  )
}
