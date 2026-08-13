import { expect, test, type Page } from '@playwright/test'

const storageKey = 'my-universe.snapshot.v1'

async function seedV8AtFortyNine(page: Page, motifs: 'zero' | 'multiple' = 'zero') {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.getByTestId('create-universe').click()
  await page.getByTestId('owner-name').fill('时间观测者')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('birth-month').fill('8')
  await page.getByTestId('birth-day').fill('25')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('gender-prefer_not_to_say').click()
  await page.getByTestId('confirm-owner').click()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 6_000 })

  await page.evaluate(({ key, motifMode }) => {
    const snapshot = JSON.parse(localStorage.getItem(key) ?? '{}')
    const now = '2026-08-11T04:25:00.000Z'
    const traits = { structure: .7, exploration: .55, detail: .68, expression: .42, connection: .61, intuition: .58 }
    snapshot.schemaVersion = 8
    snapshot.profile.traits = traits
    snapshot.calibration = {
      status: 'completed', currentNodeIndex: 11, answers: [],
      axisResults: Object.entries(traits).map(([axisId, value]) => ({ axisId, value })),
      startedAt: now, completedAt: now, resultVersion: 1,
    }
    snapshot.universe.completion = 49.5
    snapshot.universe.planetState.mood = 'luminous'
    snapshot.universe.planetState.appearance.calibratedAxisCount = 6
    snapshot.milestones = {
      achieved: [
        { id: 'CALIBRATION_COMPLETE', value: 8.25, achievedAt: now },
        { id: 'ZODIAC_RESONANCE_COMPLETE', value: 24.75, achievedAt: now },
        { id: 'FIRST_STAR_WISH_NODE', value: 33, achievedAt: now },
        { id: 'PLANET_SPECTRUM_STABILIZED', value: 41.25, achievedAt: now },
        { id: 'PLANET_SURFACE_ANCHORED', value: 49.5, achievedAt: now },
      ],
      pending: [],
    }
    snapshot.signatures = [{
      id: 'signature-v8', version: 1, algorithmVersion: 2, generatedAt: now, seed: 'v8-signature',
      traitSnapshot: traits, geometry: {}, checksum: 'V8-FROZEN-CHECKSUM', zodiacId: 'virgo',
      birthDateSnapshot: { month: 8, day: 25 }, status: 'current',
    }]
    snapshot.starWishState = { initializedAt: now, initializedLocalDate: '2026-08-11', wishes: [] }
    const spectrum = {
      id: 'spectrum:v8:frozen', primaryHue: 207, secondaryHue: 239,
      saturationRange: [28, 46], luminosityRange: [34, 68], atmosphereTemperature: .2,
      auroraBias: .45, surfaceGlowBias: .5, dustTintBias: .38, label: 'V8 FROZEN',
    }
    const selections = motifMode === 'multiple' ? [
      { motifId: 'ocean', coordinate: { latitude: 12, longitude: -28 }, visual: { scale: 1, rotation: -8, intensity: .74, hueShift: 0 }, algorithmVersion: 'surface-v1', selectedAt: now },
      { motifId: 'forest', coordinate: { latitude: -18, longitude: 36 }, visual: { scale: .94, rotation: 12, intensity: .7, hueShift: -4 }, algorithmVersion: 'surface-v1', selectedAt: now },
    ] : []
    snapshot.planetPersonalization = {
      status: 'surface_anchored', spectrum: { spectrum, source: 'candidate', candidateIndex: 0, algorithmVersion: 'palette-v1', selectedAt: now },
      surfaceMotifs: selections, initializedAt: now, spectrumStabilizedAt: now, surfaceAnchoredAt: now, version: 3,
    }
    snapshot.planetLocations = selections.map((selection: { motifId: string; coordinate: { latitude: number; longitude: number } }) => ({
      id: `surface-anchor:${selection.motifId}:v8`, label: selection.motifId, latitude: selection.coordinate.latitude,
      longitude: selection.coordinate.longitude, kind: 'surface_anchor', status: 'unlocked', memoryFragmentIds: [],
      motifId: selection.motifId, isPublic: false, createdAt: now,
    }))
    snapshot.dailyObservations = []
    snapshot.celestialEvents = []
    delete snapshot.universeMoments
    delete snapshot.universeEchoes
    delete snapshot.hiddenSignals
    delete snapshot.temporalLayer
    delete snapshot.echoScheduler
    localStorage.setItem(key, JSON.stringify(snapshot))
  }, { key: storageKey, motifMode: motifs })
  await page.reload()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 6_000 })
}

test('V8 surface facts migrate into Primary Echo and Hidden Signal world states', async ({ page }) => {
  await seedV8AtFortyNine(page)
  let snapshot = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  expect(snapshot.schemaVersion).toBe(13)
  expect(snapshot.universeMoments.length).toBeGreaterThanOrEqual(5)
  expect(snapshot.echoScheduler.primaryEchoId).toBeTruthy()
  expect(snapshot.planetPersonalization.surfaceMotifs).toEqual([])

  await page.getByRole('button', { name: '检测旧信号' }).first().click()
  await expect(page.getByTestId('echo-experience')).toContainText('检测到旧信号。')
  await page.getByRole('button', { name: '继续定位' }).click()
  await expect(page.getByTestId('echo-experience')).toContainText('信号似乎来自这颗星球本身。')
  await page.getByRole('button', { name: '接近坐标' }).click()
  await expect(page.getByTestId('echo-experience')).toContainText('星图第一次稳定下来。')
  await expect(page.getByTestId('echo-experience')).not.toContainText('完整度')
  await page.getByRole('button', { name: '重放旧观测回声' }).click()
  await expect(page.getByTestId('echo-experience')).toContainText('旧观测回声')
  await expect(page.getByRole('button', { name: '返回现在' })).toBeVisible({ timeout: 4_000 })
  await page.getByRole('button', { name: '返回现在' }).click()

  snapshot = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  expect(snapshot.temporalLayer.formedAt).toBeTruthy()
  expect(snapshot.universeEchoes.find((echo: { id: string }) => echo.id === snapshot.echoScheduler.primaryEchoId).state).toBe('revealed')
  expect(snapshot.hiddenSignals).toHaveLength(1)

  await page.reload()
  await expect(page.getByRole('button', { name: '追踪隐藏信号' })).toBeVisible({ timeout: 4_000 })
  snapshot = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  expect(snapshot.milestones.achieved.filter((item: { id: string }) => item.id === 'TEMPORAL_LAYER_ESTABLISHED')).toHaveLength(1)

  await page.getByRole('button', { name: '追踪隐藏信号' }).click()
  await expect(page.getByTestId('hidden-signal-experience')).toContainText('检测到持续信号。')
  await page.getByRole('button', { name: '确认来源' }).click()
  await expect(page.getByTestId('hidden-signal-experience')).toContainText('信号来源似乎不是今天。')
  await page.getByRole('button', { name: '开始追踪' }).click()
  for (let index = 0; index < 3; index += 1) await page.getByRole('button', { name: '跟随信号' }).click()
  await page.getByRole('button', { name: '解析信号' }).click()
  await expect(page.getByTestId('echo-fragment')).toContainText('星图校准')
  await expect(page.getByTestId('echo-fragment')).not.toContainText('%')
  await page.getByRole('button', { name: '固定 Echo Fragment' }).click()
  await expect(page.getByRole('button', { name: '返回 Planet' })).toBeVisible({ timeout: 4_000 })
  await page.getByRole('button', { name: '返回 Planet' }).click()

  snapshot = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  expect(snapshot.universe).not.toHaveProperty('completion')
  expect(snapshot.hiddenSignals[0].state).toBe('decoded')
  expect(snapshot.temporalLayer.glyphs).toHaveLength(1)
})

test('multiple anchors bind Echo and Signal deterministically and preserve the frozen Spectrum snapshot', async ({ page }) => {
  await seedV8AtFortyNine(page, 'multiple')
  const first = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  const primary = first.universeEchoes.find((echo: { id: string }) => echo.id === first.echoScheduler.primaryEchoId)
  expect(primary.anchorId).toMatch(/^surface-anchor:(ocean|forest):v8$/)
  const spectrumMoment = first.universeMoments.find((moment: { sourceType: string }) => moment.sourceType === 'spectrum_stabilized')
  expect(spectrumMoment.planetSnapshot.spectrum.id).toBe('spectrum:v8:frozen')

  await page.evaluate((key) => {
    const snapshot = JSON.parse(localStorage.getItem(key) ?? '{}')
    snapshot.planetPersonalization.spectrum.spectrum.id = 'spectrum:current:changed'
    snapshot.planetPersonalization.spectrum.spectrum.primaryHue = 42
    localStorage.setItem(key, JSON.stringify(snapshot))
  }, storageKey)
  await page.reload()
  const second = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  const restoredPrimary = second.universeEchoes.find((echo: { id: string }) => echo.id === second.echoScheduler.primaryEchoId)
  const restoredSpectrumMoment = second.universeMoments.find((moment: { sourceType: string }) => moment.sourceType === 'spectrum_stabilized')
  expect(restoredPrimary.coordinate).toEqual(primary.coordinate)
  expect(restoredPrimary.anchorId).toBe(primary.anchorId)
  expect(restoredSpectrumMoment.planetSnapshot.spectrum.id).toBe('spectrum:v8:frozen')
})
