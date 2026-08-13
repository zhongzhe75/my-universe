import { useState } from 'react'
import type { UniverseSnapshot } from '../../core/models/universe'
import { universeRepository } from '../../core/repository'
import { dateService } from '../../services/date/DateService'
import { calibrationAxes } from '../../content/calibration'
import { getAxisValue } from '../../core/calibration/calibrationEngine'
import type { CelestialEventType, CelestialSignalLevel } from '../../core/models/universe'
import { DeveloperBackupTools } from './DeveloperBackupTools'
import { DeveloperZodiacTools } from './DeveloperZodiacTools'
import { DeveloperIdentityTools } from './DeveloperIdentityTools'
import { DeveloperEncounterTools } from './DeveloperEncounterTools'
import { DeveloperPlanetTools } from './DeveloperPlanetTools'
import { DeveloperTemporalTools } from './DeveloperTemporalTools'
import { DeveloperResonanceTools } from './DeveloperResonanceTools'
import { DeveloperConvergenceTools } from './DeveloperConvergenceTools'

export function DeveloperPanel({
  snapshot,
  onClose,
  onReplayIntro,
  onClear,
  onReplayEcho,
  onReplayCore,
  onOpenUnknownCoordinate,
}: {
  snapshot: UniverseSnapshot
  onClose: () => void
  onReplayIntro: () => void
  onClear: () => void
  onReplayEcho: (echoId: string) => void
  onReplayCore: () => void
  onOpenUnknownCoordinate: () => void
}) {
  const [showData, setShowData] = useState(false)
  const [forcedType, setForcedType] = useState<CelestialEventType>('stardust')
  const [forcedLevel, setForcedLevel] = useState<CelestialSignalLevel>('I')
  const activeDate = snapshot.app.debugDateOverride
    ? dateService.localDateStringFromIso(snapshot.app.debugDateOverride)
    : 'SYSTEM'

  const setBirthdayOffset = (offset: -1 | 0 | 1) => {
    const birth = snapshot.owner?.birthDate
    if (!birth) return
    universeRepository.setDebugDateOverride(dateService.shiftedLocalDate(offset, dateService.localDateInCurrentYear(birth.month, birth.day)))
  }
  const localDate = dateService.toLocalDateString()
  const todayObservation = snapshot.dailyObservations.find((item) => item.localDate === localDate)
  const todayEvent = snapshot.celestialEvents.find((item) => item.localDate === localDate)

  return (
    <aside className="developer-panel" aria-label="观测校准台">
      <header>
        <div><small>PRIVATE CHANNEL</small><h2>观测校准台</h2></div>
        <button type="button" onClick={onClose} aria-label="关闭">×</button>
      </header>
      <section>
        <label>DEBUG DATE OVERRIDE <output>{activeDate}</output></label>
        <div className="developer-actions">
          <button type="button" onClick={() => universeRepository.setDebugDateOverride(dateService.shiftedLocalDate(-1))}>Previous Day</button>
          <button type="button" onClick={() => universeRepository.setDebugDateOverride(dateService.shiftedLocalDate(1))}>Next Day</button>
          <button type="button" onClick={() => setBirthdayOffset(-1)}>Birthday -1</button>
          <button type="button" onClick={() => setBirthdayOffset(0)}>Owner Birthday</button>
          <button type="button" onClick={() => setBirthdayOffset(1)}>Birthday +1</button>
          <button type="button" onClick={() => universeRepository.setDebugDateOverride(null)}>Clear Date Override</button>
        </div>
      </section>
      <section className="developer-daily">
        <label>DAILY CELESTIAL ENGINE <output>{localDate}</output></label>
        <div className="developer-actions developer-actions--stacked">
          <button type="button" onClick={() => universeRepository.regenerateToday(false)}>Regenerate Today Observation</button>
          <button type="button" onClick={() => universeRepository.regenerateToday(true)}>Regenerate Observation + CelestialEvent</button>
          <button type="button" onClick={() => universeRepository.clearTodayObservation()}>Clear Today Observation</button>
          <button type="button" onClick={() => universeRepository.resetTodayClaimForDevelopment()}>Reset Daily Claim</button>
        </div>
        <div className="developer-force-row">
          <label>
            <span>Force Event Type</span>
            <select value={forcedType} onChange={(event) => setForcedType(event.target.value as CelestialEventType)}>
              <option value="stardust">Stardust</option><option value="message">Message</option>
              <option value="micro_mission">Micro Mission</option><option value="gift_token">Gift Token</option>
              <option value="artifact">Artifact</option>
            </select>
          </label>
          <label>
            <span>Force Signal Level</span>
            <select value={forcedLevel} onChange={(event) => setForcedLevel(event.target.value as CelestialSignalLevel)}>
              <option value="I">I</option><option value="II">II</option><option value="III">III</option><option value="OMEGA">Ω</option>
            </select>
          </label>
          <button type="button" onClick={() => universeRepository.forceTodayEvent(forcedType, forcedLevel)}>Apply Forced Event</button>
        </div>
        <details>
          <summary>Preview DailySkyState</summary>
          <pre>{JSON.stringify(todayObservation?.skyState ?? null, null, 2)}</pre>
        </details>
        <details>
          <summary>Today CelestialEvent</summary>
          <pre>{JSON.stringify(todayEvent ?? null, null, 2)}</pre>
        </details>
      </section>
      <DeveloperBackupTools />
      <DeveloperIdentityTools snapshot={snapshot} />
      <DeveloperEncounterTools />
      <DeveloperZodiacTools snapshot={snapshot} />
      <DeveloperPlanetTools snapshot={snapshot} />
      <DeveloperTemporalTools snapshot={snapshot} onReplayEcho={onReplayEcho} />
      <DeveloperResonanceTools snapshot={snapshot} />
      <DeveloperConvergenceTools snapshot={snapshot} onReplayCore={onReplayCore} onOpenUnknownCoordinate={onOpenUnknownCoordinate} />
      <section>
        <label>MILESTONE <output>{snapshot.milestones.achieved.length}</output></label>
        <div className="developer-actions developer-actions--stacked">
          <button type="button" onClick={() => universeRepository.resetFirstCelestialMilestone()}>Reset First Celestial Milestone</button>
        </div>
      </section>
      <section>
        <label htmlFor="completion">LEGACY COMPLETION <output>{snapshot.universe.legacyCompletion?.toFixed(2) ?? 'NONE'}</output></label>
        <input
          id="completion"
          type="range"
          min="0"
          max="99"
          step="0.1"
          value={snapshot.universe.legacyCompletion ?? 0}
          onChange={(event) => universeRepository.setLegacyCompletionForDevelopment(Number(event.target.value))}
        />
      </section>
      <section className="developer-calibration">
        <label>UNIVERSE CALIBRATION <output>{snapshot.calibration.answers.length} / 12</output></label>
        <div className="developer-actions developer-actions--stacked">
          <button type="button" onClick={() => universeRepository.resetCalibration()}>Reset Calibration</button>
          <button type="button" onClick={() => universeRepository.completeCalibrationWithMockData()}>Complete Calibration With Mock Data</button>
        </div>
        <div className="developer-axis-controls">
          {calibrationAxes.map((axis) => {
            const value = getAxisValue(snapshot.calibration.axisResults, axis.id)
            return (
              <label key={axis.id}>
                <span>{axis.leftLabel} · {axis.rightLabel}</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={value}
                  onChange={(event) => universeRepository.setCalibrationAxisForDevelopment(axis.id, Number(event.target.value))}
                />
                <output>{value.toFixed(2)}</output>
              </label>
            )
          })}
        </div>
        <details>
          <summary>PlanetAppearanceState</summary>
          <pre>{JSON.stringify(snapshot.universe.planetState.appearance, null, 2)}</pre>
        </details>
      </section>
      <div className="developer-actions developer-actions--stacked">
        <button type="button" onClick={onReplayIntro}>重播宇宙初始化</button>
        <button type="button" onClick={() => setShowData((value) => !value)}>查看本地观测数据</button>
        <button type="button" onClick={onClear}>清空本地宇宙状态</button>
      </div>
      {showData && <pre>{JSON.stringify(snapshot, null, 2)}</pre>}
    </aside>
  )
}
