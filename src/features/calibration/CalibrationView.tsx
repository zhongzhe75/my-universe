import { useEffect, useMemo, useRef, useState } from 'react'
import { calibrationAxes, calibrationCopy, calibrationNodes } from '../../content/calibration'
import { universeRepository } from '../../core/repository'
import { useUniverse } from '../../core/state/useUniverse'
import { platformService } from '../../services/platform/PlatformService'
import { CalibrationStarMap } from './CalibrationStarMap'
import { StarCoreProfile } from './StarCoreProfile'
import { ZodiacResonanceView } from '../zodiac/ZodiacResonanceView'
import { ZodiacArchiveView } from '../zodiac/ZodiacArchiveView'
import { SignatureView } from '../zodiac/SignatureView'
import { StarWishView } from '../zodiac/StarWishView'
import { zodiacService } from '../../core/zodiac/ZodiacService'
import { createZodiacFormationSnapshot } from '../../core/zodiac/zodiacFormationSnapshot'

type CalibrationMode = 'map' | 'observe' | 'profile' | 'finalizing' | 'resonance' | 'signature' | 'archive' | 'wish'

function motionDuration(milliseconds: number): number {
  const scale = Math.max(0.02, Number(import.meta.env.VITE_MOTION_SCALE ?? '1'))
  return Math.max(55, milliseconds * scale)
}

export function CalibrationView({
  onReturnPlanet,
  returnLabel,
  resumePendingProfile = false,
}: {
  onReturnPlanet: () => void
  returnLabel?: string
  resumePendingProfile?: boolean
}) {
  const snapshot = useUniverse()
  const calibration = snapshot.calibration
  const owner = snapshot.owner!
  const zodiac = zodiacService.get(owner.zodiacId!)
  const birthConstellation = useMemo(() => createZodiacFormationSnapshot(zodiac), [zodiac])
  const signature = [...snapshot.signatures].reverse().find((item) => item.status !== 'archived')
  const [mode, setMode] = useState<CalibrationMode>(resumePendingProfile ? 'profile' : 'map')
  const [nodeIndex, setNodeIndex] = useState(calibration.currentNodeIndex)
  const [feedbackOption, setFeedbackOption] = useState<string | null>(null)
  const [formationStep, setFormationStep] = useState(0)
  const [profileFromFormation, setProfileFromFormation] = useState(resumePendingProfile)
  const timersRef = useRef<number[]>([])
  const answeredIds = useMemo(() => new Set(calibration.answers.map((answer) => answer.nodeId)), [calibration.answers])

  useEffect(() => () => timersRef.current.forEach(window.clearTimeout), [])

  const observe = () => {
    universeRepository.startCalibration()
    const index = universeRepository.getSnapshot().calibration.currentNodeIndex
    setNodeIndex(index)
    setMode('observe')
  }

  const showNode = (index: number) => {
    const bounded = Math.max(0, Math.min(calibrationNodes.length - 1, index))
    universeRepository.setCalibrationNode(bounded)
    setNodeIndex(bounded)
    setFeedbackOption(null)
  }

  const beginFormationEvent = () => {
    setMode('finalizing')
    setFormationStep(0)
    timersRef.current.push(
      window.setTimeout(() => setFormationStep(1), motionDuration(1150)),
      window.setTimeout(() => setFormationStep(2), motionDuration(2450)),
      window.setTimeout(() => {
        setProfileFromFormation(true)
        setMode('profile')
      }, motionDuration(3800)),
    )
  }

  const chooseOption = (optionId: string) => {
    if (feedbackOption) return
    const node = calibrationNodes[nodeIndex]
    setFeedbackOption(optionId)
    const result = universeRepository.answerCalibrationNode(node.id, optionId)
    void platformService.calibrationImpact(
      snapshot.preferences.hapticsEnabled,
      result.completedNow ? 'complete' : result.completedAxis ? 'axis' : 'answer',
    )
    timersRef.current.push(window.setTimeout(() => {
      if (result.completedNow) beginFormationEvent()
      else {
        setNodeIndex(result.nextNodeIndex)
        setFeedbackOption(null)
      }
    }, motionDuration(560)))
  }

  if (mode === 'profile') {
    return (
      <StarCoreProfile
        results={calibration.axisResults}
        onBack={() => setMode('map')}
        onReturnPlanet={profileFromFormation ? onReturnPlanet : undefined}
        signature={signature}
        onViewSignature={() => setMode('signature')}
        planetDesignation={snapshot.universe.planetState.designation}
        returnLabel={returnLabel}
      />
    )
  }

  if (mode === 'resonance') {
    return <ZodiacResonanceView owner={owner} results={calibration.axisResults} existing={signature} hapticsEnabled={snapshot.preferences.hapticsEnabled}
      onBack={() => setMode('map')} onReturnPlanet={onReturnPlanet} />
  }

  if (mode === 'signature' && signature) {
    return <SignatureView signature={signature} planetDesignation={snapshot.universe.planetState.designation} onBack={() => setMode('map')} onReturnPlanet={onReturnPlanet} />
  }

  if (mode === 'archive') {
    return <ZodiacArchiveView zodiacId={owner.zodiacId!} comparisons={snapshot.resonanceComparisons} onBack={() => setMode('map')} />
  }

  if (mode === 'wish') {
    return <StarWishView onBack={() => setMode('map')} onReturnPlanet={onReturnPlanet} />
  }

  if (mode === 'finalizing') {
    return (
      <section className="calibration-finalizing" data-testid="calibration-complete-event" aria-live="polite">
        <CalibrationStarMap answeredNodeIds={new Set(calibrationNodes.map((node) => node.id))} status="completed" onCore={() => undefined} zodiacName={zodiac.nameEn} zodiacSymbol={zodiac.symbol} birthConstellation={birthConstellation} />
        <div className="calibration-final-copy" key={formationStep}>
          <small>12 / 12</small>
          <p>{calibrationCopy.formation[formationStep]}</p>
        </div>
        <div className="core-particle-flow" aria-hidden="true">
          {Array.from({ length: 10 }, (_, index) => <i key={index} />)}
        </div>
      </section>
    )
  }

  if (mode === 'observe') {
    const node = calibrationNodes[nodeIndex]
    const axis = calibrationAxes.find((item) => item.id === node.axis)
    const existingAnswer = calibration.answers.find((answer) => answer.nodeId === node.id)
    return (
      <section className={`calibration-observation${feedbackOption ? ' is-resolving' : ''}`} data-testid={`calibration-node-${nodeIndex + 1}`}>
        <header className="calibration-observation-header">
          <button type="button" onClick={() => setMode('map')} aria-label="返回星图">‹ <span>星图</span></button>
          <div><small>观测节点</small><strong>{`${nodeIndex + 1}`.padStart(2, '0')}</strong></div>
          <span>{calibration.answers.length} / 12</span>
        </header>
        <div className="calibration-observation-formation">
          <CalibrationStarMap
            answeredNodeIds={answeredIds}
            status={calibration.status}
            currentNodeId={node.id}
            onCore={() => undefined}
            zodiacName={zodiac.nameEn}
            zodiacSymbol={zodiac.symbol}
            birthConstellation={birthConstellation}
            variant="observation"
          />
          <small>{axis ? `${axis.leftLabel} · ${axis.rightLabel}` : 'OBSERVING'}</small>
        </div>
        <div className="calibration-question">
          <p>{node.prompt}</p>
          <div className="calibration-options">
            {node.options.map((option, index) => {
              const selected = feedbackOption === option.id || (!feedbackOption && existingAnswer?.optionId === option.id)
              return (
                <button
                  key={option.id}
                  type="button"
                  className={`calibration-option${selected ? ' is-selected' : ''}`}
                  onClick={() => chooseOption(option.id)}
                  disabled={feedbackOption !== null}
                >
                  <i aria-hidden="true">{String.fromCharCode(65 + index)}</i>
                  <span>{option.text}</span>
                  <b aria-hidden="true" />
                </button>
              )
            })}
          </div>
        </div>
        {feedbackOption && (
          <div className="answer-particle-flow" aria-hidden="true">
            {Array.from({ length: 6 }, (_, index) => <i key={index} />)}
          </div>
        )}
        <nav className="calibration-node-nav" aria-label="观测节点切换">
          <button type="button" disabled={nodeIndex === 0 || feedbackOption !== null} onClick={() => showNode(nodeIndex - 1)}>‹ 上一节点</button>
          <span>{`${nodeIndex + 1}`.padStart(2, '0')} · 12</span>
          <button type="button" disabled={nodeIndex === 11 || feedbackOption !== null || !existingAnswer} onClick={() => showNode(nodeIndex + 1)}>下一节点 ›</button>
        </nav>
      </section>
    )
  }

  const completed = calibration.status === 'completed'
  const mapMessage = completed
    ? calibrationCopy.map.completed
    : calibration.answers.length > 0
      ? calibrationCopy.map.progress
      : calibrationCopy.map.initial

  return (
    <section className="calibration-map-view" data-testid="calibration-map-view">
      <header className="calibration-map-identity">
        <small>UNIVERSE STRUCTURE / {zodiac.symbol}</small>
        <h1>{zodiac.nameEn} 星域</h1>
        <p>这里记录这个宇宙已经形成的核心结构。</p>
        <strong>{completed ? '12 个观测节点已形成' : `${calibration.answers.length} 个节点已有观测`}</strong>
      </header>
      <CalibrationStarMap
        answeredNodeIds={answeredIds}
        status={calibration.status}
        currentNodeId={calibrationNodes[calibration.currentNodeIndex]?.id}
        onCore={completed ? () => setMode('profile') : observe}
        signature={signature}
        zodiacName={zodiac.nameEn}
        zodiacSymbol={zodiac.symbol}
        birthConstellation={birthConstellation}
      />
      <div className="calibration-map-legend" aria-label="星图结构说明">
        <span><i className="is-formation" /><b>背景星图</b><small>出生星域</small></span>
        <span><i className="is-node" /><b>外环光点</b><small>观测节点</small></span>
        <span><i className="is-core" /><b>中心星体</b><small>星核</small></span>
      </div>
      {completed && signature && (
        <button className={`unnamed-star-entry${snapshot.starWishState.initializedAt ? ' is-initialized' : ''}`} type="button" onClick={() => setMode('wish')}
          aria-label={snapshot.starWishState.initializedAt ? '打开星愿星体' : '检测未命名星体'} data-testid="unnamed-star-entry">
          <i /><span>{snapshot.starWishState.initializedAt ? 'STAR WISH' : 'UNNAMED'}</span>
        </button>
      )}
      <div className="calibration-map-copy">
        <small>STRUCTURE OVERVIEW</small>
        <h2>宇宙结构总览</h2>
        <p>{completed ? '出生星域、观测节点与星核已经形成稳定关系。' : mapMessage}</p>
        {!completed && (
          <button type="button" onClick={observe}>{calibration.status === 'in_progress' ? '继续观测' : '开始校准'}</button>
        )}
        {completed && (
          <div className="calibration-map-actions">
            <button type="button" aria-label="进入星核档案" onClick={() => setMode('profile')}><span><b>星核档案</b><small>查看六轴结构与核心观测记录</small></span><i>›</i></button>
            {!signature && <button type="button" data-testid="start-zodiac-resonance" onClick={() => setMode('resonance')}><span><b>建立星域共鸣</b><small>让当前星核与出生星域建立连接</small></span><i>›</i></button>}
            {signature && <button type="button" aria-label="查看 Signature I" onClick={() => setMode('signature')}><span><b>Universe Signature</b><small>查看这个宇宙的标识纹章</small></span><i>›</i></button>}
            {signature && <button type="button" aria-label={`${zodiac.nameEn} 星域档案`} onClick={() => setMode('archive')}><span><b>星域档案</b><small>查看出生星域与节点参照</small></span><i>›</i></button>}
          </div>
        )}
      </div>
    </section>
  )
}
