import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useUniverse } from '../../core/state/useUniverse'
import { universeRepository } from '../../core/repository'
import { dateService } from '../../services/date/DateService'
import { platformService } from '../../services/platform/PlatformService'
import type { CelestialEvent, DailyLuckyElement } from '../../core/models/universe'
import { zodiacService } from '../../core/zodiac/ZodiacService'

const elementLabels: Record<DailyLuckyElement['type'], string> = {
  color: '颜色', weather: '天气意象', direction: '方向', food: '补给', time: '时间', gesture: '微小行为',
}

const levelLabels: Record<CelestialEvent['level'], string> = {
  I: 'I 级信号', II: 'II 级信号', III: 'III 级信号', OMEGA: 'Ω 特殊信号',
}

function RecoveredSignal({ event }: { event: CelestialEvent }) {
  const snapshot = useUniverse()
  const token = snapshot.collections.giftTokens.find((item) => item.eventId === event.id)

  return (
    <div className={`recovered-signal recovered-signal--${event.type}`} data-testid="recovered-signal">
      <small>{levelLabels[event.level]} / RECOVERED</small>
      <h3>{event.title}</h3>
      <p>{event.description}</p>
      {event.type === 'stardust' && <strong>回收到 {event.stardustAmount} 星尘</strong>}
      <span className="residual-stardust">星尘残留 · {event.residualStardust ?? 0}</span>
      {event.type === 'artifact' && <span>已进入宇宙收藏</span>}
      {event.type === 'message' && <span>信号已写入观测记录</span>}
      {event.type === 'micro_mission' && !event.missionDisposition && (
        <div className="mission-disposition">
          <button type="button" onClick={() => universeRepository.setMissionDisposition(event.id, 'accepted')}>收下</button>
          <button type="button" onClick={() => universeRepository.setMissionDisposition(event.id, 'kept')}>留在这里</button>
        </div>
      )}
      {event.type === 'micro_mission' && event.missionDisposition && (
        <span>{event.missionDisposition === 'accepted' ? '这段微小轨迹已被收下。' : '它会安静地留在今天。'}</span>
      )}
      {token && (
        <div className="gift-token-state">
          <span>{token.redeemedAt ? '信物已使用' : '已保存至宇宙收藏'}</span>
          {token.redeemable && !token.redeemedAt && (
            <button type="button" onClick={() => universeRepository.redeemGiftToken(token.id)}>标记为已使用</button>
          )}
        </div>
      )}
    </div>
  )
}

export function DailyPhenomenaView({ onReturnPlanet }: { onReturnPlanet: () => void }) {
  const snapshot = useUniverse()
  const owner = snapshot.owner!
  const zodiac = zodiacService.get(owner.zodiacId!)
  const localDate = dateService.toLocalDateString()
  const observation = snapshot.dailyObservations.find((item) => item.localDate === localDate)
  const event = snapshot.celestialEvents.find((item) => item.localDate === localDate)
  const [visualPhase, setVisualPhase] = useState<'detected' | 'tracking' | 'approaching' | 'recovered'>('detected')
  const trackingTimer = useRef<number | null>(null)

  useEffect(() => {
    if (snapshot.calibration.status !== 'completed') return
    universeRepository.ensureTodayCycle()
    universeRepository.viewTodayObservation()
  }, [localDate, snapshot.calibration.status])

  useEffect(() => {
    if (!event) return
    setVisualPhase(event.status === 'recovered' ? 'recovered' : event.status === 'detected' ? 'approaching' : 'detected')
    return () => { if (trackingTimer.current !== null) window.clearTimeout(trackingTimer.current) }
  }, [event?.id, event?.status])

  if (snapshot.calibration.status !== 'completed') {
    return (
      <section className="daily-phenomena daily-phenomena--waiting" data-testid="phenomena-view">
        <header className="phenomena-header"><small>{zodiac.nameEn.toUpperCase()} OBSERVATION FIELD</small><h2>今日天象</h2></header>
        <div className="records-empty"><i /><p>{zodiac.nameEn} 星域仍在等待星核参数。</p></div>
      </section>
    )
  }

  if (!observation || !event) {
    return <section className="daily-phenomena" data-testid="phenomena-view"><p>正在读取今日天幕……</p></section>
  }

  const detect = () => {
    if (!universeRepository.detectTodayEvent()) return
    setVisualPhase('tracking')
    trackingTimer.current = window.setTimeout(() => setVisualPhase('approaching'), 620)
    void platformService.celestialImpact(snapshot.preferences.hapticsEnabled, 'detect')
  }

  const recover = () => {
    if (!universeRepository.recoverTodayEvent()) return
    setVisualPhase('recovered')
    void platformService.celestialImpact(
      snapshot.preferences.hapticsEnabled,
      event.level === 'III' || event.level === 'OMEGA' ? 'rare' : 'recover',
    )
  }

  return (
    <section className="daily-phenomena" data-testid="phenomena-view">
      <header className="phenomena-header">
        <small>DAILY CELESTIAL / {localDate.replaceAll('-', '.')}</small>
        <h1>今日天象</h1>
        <span>{observation.specialDateKind === 'birthday' ? `${zodiacService.birthCode(owner.birthDate, '.')} / SPECIAL RESONANCE` : `${zodiac.nameEn.toUpperCase()} OBSERVATION FIELD`}</span>
      </header>

      <div className={`daily-sky-window daily-sky-window--phenomenon is-${visualPhase}`} style={{
        '--today-aurora': observation.skyState.auroraModifier,
        '--today-dust': observation.skyState.dustActivityModifier,
        '--today-drift': observation.skyState.cloudDriftModifier,
      } as CSSProperties} aria-label="今天的天空与异常轨迹" data-testid={`celestial-event-${event.status}`} data-visual-phase={visualPhase}>
        <i /><i /><i /><span /><b />
        <div className="celestial-trajectory" aria-hidden="true"><i /><i /><i /></div>
        <button
          className="celestial-object"
          type="button"
          disabled={event.status === 'recovered' || visualPhase === 'tracking'}
          onClick={event.status === 'undiscovered' ? detect : recover}
          aria-label={event.status === 'undiscovered' ? '追踪异常轨迹' : event.status === 'detected' ? '轻触回收未知星体' : '今日异常已回收'}
        >
          <i /><span /><b />
        </button>
        <div className="daily-field-relation">
          <small>{zodiac.nameEn} 星域</small>
          <strong>{visualPhase === 'recovered' ? '异常消失，只留下一点微光' : visualPhase === 'tracking' ? '正在锁定这条轨迹' : visualPhase === 'approaching' ? '未知星体正在靠近' : '外围出现一条异常轨迹'}</strong>
          <em>{event.status === 'undiscovered' ? '触碰轨迹开始追踪' : event.status === 'detected' ? '触碰靠近的星体完成回收' : '今日天空已恢复安静'}</em>
        </div>
      </div>

      <article className="daily-reading" data-testid="daily-observation">
        <small>今天的主要现象</small>
        <p className="daily-primary-signal">{observation.primarySignal}</p>
        {observation.secondarySignal && <p className="daily-secondary-signal">{observation.secondarySignal}</p>}
      </article>

      {event.status === 'recovered' && (
        <section className="daily-recovered-layer" aria-label="回收结果"><RecoveredSignal event={event} /></section>
      )}

      <section className="daily-guidance-grid" aria-label="今日观测提示">
        <div className="daily-guidance">
          <small>今日适合</small>
          {observation.goodFor.map((item) => <p key={item.id}>{item.text}</p>)}
        </div>
        {observation.avoid && (
          <div className="daily-guidance daily-guidance--soft">
            <small>今天可以少做一点</small>
            <p>{observation.avoid.text}</p>
          </div>
        )}
        {observation.luckyElement && (
          <div className="daily-element">
            <small>今日元素 · {elementLabels[observation.luckyElement.type]}</small>
            <span>{observation.luckyElement.value}</span>
          </div>
        )}
      </section>

      {event.status === 'recovered' && <div className="daily-continuity"><strong>今日天象已记录。</strong><span>新的天象会在下一次日期变化后形成。</span><small>下一次观测 · 明日</small></div>}

      {event.status === 'recovered' && snapshot.milestones.pending.includes('DAILY_CELESTIAL_ESTABLISHED') && (
        <button className="return-with-signal" type="button" onClick={onReturnPlanet}>让星光返回 {snapshot.universe.planetState.designation}</button>
      )}
    </section>
  )
}
