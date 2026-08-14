import { useCallback, useEffect, useMemo, useState } from 'react'
import { SpaceBackdrop } from '../components/space/SpaceBackdrop'
import type { BirthConstellationPhase } from '../components/space/BirthConstellationField'
import { universeRepository } from '../core/repository'
import { IntroSequence } from '../features/intro/IntroSequence'
import { ShortLaunch } from '../features/intro/ShortLaunch'
import { UniverseShell } from './UniverseShell'
import { OwnerSetupFlow } from '../features/identity/OwnerSetupFlow'
import { useUniverse } from '../core/state/useUniverse'
import '../styles/global.css'
import '../styles/ux-reframing.css'
import { zodiacService } from '../core/zodiac/ZodiacService'
import { createZodiacFormationSnapshot } from '../core/zodiac/zodiacFormationSnapshot'

type AppPhase = 'full-intro' | 'short-launch' | 'universe'

export function App() {
  const snapshot = useUniverse()
  const [phase, setPhase] = useState<AppPhase>(() =>
    universeRepository.getSnapshot().app.hasCompletedIntro ? 'short-launch' : 'full-intro',
  )
  const [introStage, setIntroStage] = useState(0)
  const birthConstellation = useMemo(() => snapshot.owner?.zodiacId
    ? createZodiacFormationSnapshot(zodiacService.get(snapshot.owner.zodiacId))
    : undefined, [snapshot.owner?.zodiacId])
  const constellationPhase: BirthConstellationPhase = phase === 'full-intro'
    ? introStage < 1 ? 'hidden'
      : introStage === 1 ? 'primary'
        : introStage === 2 ? 'points'
          : introStage === 3 ? 'edges'
            : introStage === 4 ? 'label'
              : 'retreat'
    : phase === 'universe' ? 'background' : 'dormant'
  const focusedPrimaryStars = useMemo(() => Object.fromEntries(snapshot.stardustShaping.allocations
    .filter((item) => item.targetType === 'constellation_star' && item.targetId?.startsWith('primary:'))
    .map((item) => [Number(item.targetId!.split(':')[1]), Math.min(1, item.amount / 100)])), [snapshot.stardustShaping.allocations])
  const today = snapshot.dailyObservations.at(-1)

  useEffect(() => {
    universeRepository.recordOpen()
  }, [])

  const finishIntro = useCallback(() => {
    universeRepository.completeIntro()
    setPhase('universe')
  }, [])

  const showUniverse = useCallback(() => setPhase('universe'), [])

  const replayIntro = useCallback(() => {
    universeRepository.replayIntro()
    setIntroStage(0)
    setPhase('full-intro')
  }, [])

  const clearUniverse = useCallback(() => {
    universeRepository.clear()
    setPhase('full-intro')
  }, [])

  const ownerCompleted = useCallback((resumedExistingOwner: boolean) => {
    const current = universeRepository.getSnapshot()
    setIntroStage(0)
    setPhase(resumedExistingOwner && current.app.hasCompletedIntro ? 'short-launch' : 'full-intro')
  }, [])

  const restoredFromStart = useCallback(() => {
    const current = universeRepository.getSnapshot()
    setPhase(current.app.hasCompletedIntro ? 'short-launch' : 'full-intro')
  }, [])

  return (
    <SpaceBackdrop birthConstellation={birthConstellation} constellationPhase={constellationPhase} constellationTuning={{ focusedPrimaryStars, primaryStarBrightness: today?.skyState?.distantLightModifier ?? 1, fieldGlow: today?.skyState?.auroraModifier ?? 1 }}>
      {!snapshot.owner?.setupCompleted && <OwnerSetupFlow key={snapshot.owner?.universeId ?? 'fresh-install'} snapshot={snapshot} onCompleted={ownerCompleted} onRestored={restoredFromStart} />}
      {snapshot.owner?.setupCompleted && phase === 'full-intro' && <IntroSequence owner={snapshot.owner} onComplete={finishIntro} onStageChange={setIntroStage} />}
      {snapshot.owner?.setupCompleted && phase === 'short-launch' && <ShortLaunch owner={snapshot.owner} onComplete={showUniverse} />}
      {snapshot.owner?.setupCompleted && phase === 'universe' && <UniverseShell onReplayIntro={replayIntro} onClear={clearUniverse} />}
    </SpaceBackdrop>
  )
}
