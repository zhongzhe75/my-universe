import { useState } from 'react'
import { calibrationAxes } from '../../content/calibration'
import type { UniverseSnapshot } from '../../core/models/universe'
import { universeRepository } from '../../core/repository'
import { generateUniverseSignatureV2 } from '../../core/zodiac/signatureEngine'
import { zodiacService } from '../../core/zodiac/ZodiacService'
import { dateService } from '../../services/date/DateService'

export function DeveloperZodiacTools({ snapshot }: { snapshot: UniverseSnapshot }) {
  const [result, setResult] = useState('')
  const [revealDate, setRevealDate] = useState(dateService.toLocalDateString())
  const wish = snapshot.starWishState.wishes[0]
  const owner = snapshot.owner
  const zodiac = owner?.zodiacId ? zodiacService.get(owner.zodiacId) : null

  const safe = (action: () => void) => {
    try { action() } catch (error) { setResult(error instanceof Error ? error.message : String(error)) }
  }
  const extremes = () => {
    if (!owner) return
    const low = generateUniverseSignatureV2(calibrationAxes.map((axis) => ({ axisId: axis.id, value: 0 })), owner, 'preview-low')
    const high = generateUniverseSignatureV2(calibrationAxes.map((axis) => ({ axisId: axis.id, value: 1 })), owner, 'preview-high')
    setResult(JSON.stringify({ low: { checksum: low.checksum, geometry: low.geometry }, high: { checksum: high.checksum, geometry: high.geometry } }, null, 2))
  }
  const compareSignatures = () => {
    const firstValues = [.18, .34, .5, .66, .82, .27]
    const secondValues = firstValues.map((value) => 1 - value)
    if (!owner) return
    const first = generateUniverseSignatureV2(calibrationAxes.map((axis, index) => ({ axisId: axis.id, value: firstValues[index] })), owner, 'preview-a')
    const second = generateUniverseSignatureV2(calibrationAxes.map((axis, index) => ({ axisId: axis.id, value: secondValues[index] })), owner, 'preview-b')
    setResult(JSON.stringify({
      signatureA: { checksum: first.checksum, symmetry: first.geometry.symmetryOrder, extensions: first.geometry.extensions.length, connections: first.geometry.connections.length },
      signatureB: { checksum: second.checksum, symmetry: second.geometry.symmetryOrder, extensions: second.geometry.extensions.length, connections: second.geometry.connections.length },
      geometryIsDifferent: first.checksum !== second.checksum,
    }, null, 2))
  }

  return (
    <>
      <section>
        <label>SIGNATURE <output>{snapshot.signatures[0]?.checksum ?? 'NONE'}</output></label>
        <div className="developer-actions developer-actions--stacked">
          <button type="button" onClick={() => safe(() => { const value = universeRepository.generateSignature(true); setResult(JSON.stringify(value.signature, null, 2)) })}>Generate Signature</button>
          <button type="button" onClick={() => universeRepository.resetSignatureForDevelopment()}>Reset Signature</button>
          <button type="button" onClick={extremes}>Preview Trait Extremes</button>
          <button type="button" onClick={compareSignatures}>Compare Two Signatures</button>
        </div>
      </section>
      <section>
        <label>{zodiac?.nameEn.toUpperCase() ?? 'ZODIAC'} <output>{snapshot.resonanceComparisons.length} COMPARISONS</output></label>
        <div className="developer-actions developer-actions--stacked">
          <button type="button" onClick={() => setResult(zodiac ? JSON.stringify(zodiac, null, 2) : 'No zodiac')}>Show All Zodiac Nodes</button>
          <button type="button" onClick={() => setResult(JSON.stringify(snapshot.resonanceComparisons, null, 2))}>Preview Resonance State</button>
          <button type="button" onClick={() => universeRepository.forceResonanceKindForDevelopment('resonant')}>Force Resonant</button>
          <button type="button" onClick={() => universeRepository.forceResonanceKindForDevelopment('divergent')}>Force Divergent</button>
        </div>
      </section>
      <section>
        <label>STAR WISH <output>{snapshot.starWishState.wishes.length}</output></label>
        <div className="developer-actions developer-actions--stacked">
          <button type="button" onClick={() => safe(() => universeRepository.createMockWishForDevelopment())}>Create Mock Wish</button>
          <button type="button" disabled={!wish} onClick={() => wish && universeRepository.sealStarWish(wish.id)}>Seal Wish</button>
          <label className="developer-date-input"><span>Set Reveal Date</span><input type="date" value={revealDate} onChange={(event) => setRevealDate(event.target.value)} /></label>
          <button type="button" disabled={!wish} onClick={() => wish && universeRepository.setWishRevealDateForDevelopment(wish.id, revealDate)}>Apply Reveal Date</button>
          <button type="button" disabled={!wish} onClick={() => wish && universeRepository.revealWishForDevelopment(wish.id)}>Reveal Wish</button>
          <button type="button" onClick={() => universeRepository.resetStarWishesForDevelopment()}>Reset Star Wishes</button>
        </div>
      </section>
      <section>
        <label>ZODIAC STRUCTURE <output>{snapshot.signatures.length ? 'ESTABLISHED' : 'QUIET'}</output></label>
        <div className="developer-actions developer-actions--stacked">
          <button type="button" onClick={() => universeRepository.resetZodiacMilestoneForDevelopment('ZODIAC_RESONANCE_ESTABLISHED')}>Reset Zodiac Transition</button>
          <button type="button" onClick={() => universeRepository.resetZodiacMilestoneForDevelopment('STAR_WISH_FIELD_ESTABLISHED')}>Reset Star Wish Transition</button>
        </div>
      </section>
      {result && <pre>{result}</pre>}
    </>
  )
}
