import { expect, test, type Page } from '@playwright/test'

const storageKey = 'my-universe.snapshot.v1'

async function seedV9AtSixtySix(page: Page, options: { anchor?: boolean; artifact?: boolean; sealedWish?: boolean } = {}) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.getByTestId('create-universe').click()
  await page.getByTestId('owner-name').fill('共振观测者')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('birth-month').fill('8')
  await page.getByTestId('birth-day').fill('25')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('gender-prefer_not_to_say').click()
  await page.getByTestId('confirm-owner').click()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 6_000 })

  await page.evaluate(({ key, seedOptions }) => {
    const snapshot = JSON.parse(localStorage.getItem(key) ?? '{}')
    const now = new Date().toISOString()
    const date = new Date()
    const localDate = `${date.getFullYear()}-${`${date.getMonth() + 1}`.padStart(2, '0')}-${`${date.getDate()}`.padStart(2, '0')}`
    const traits = { structure: .7, exploration: .55, detail: .68, expression: .42, connection: .61, intuition: .58 }
    const skyState = { starDensityModifier: 1.08, dustActivityModifier: 1.14, auroraModifier: 1.2, cloudDriftModifier: .96, distantLightModifier: 1.1, meteorActivityModifier: 1.02, atmospherePulseModifier: 1.12 }
    snapshot.schemaVersion = 9
    snapshot.app.hasCompletedIntro = true
    snapshot.profile.traits = traits
    snapshot.calibration = { status: 'completed', currentNodeIndex: 11, answers: [], axisResults: Object.entries(traits).map(([axisId, value]) => ({ axisId, value })), startedAt: now, completedAt: now, resultVersion: 1 }
    snapshot.universe.completion = 66
    snapshot.universe.planetState.mood = 'luminous'
    snapshot.universe.planetState.appearance = { orbitStability: .71, outerActivity: .58, surfaceDetail: .72, auraExpression: .64, companionPresence: .6, flowPredictability: .67, calibratedAxisCount: 6 }
    snapshot.milestones = { achieved: [
      ['CALIBRATION_COMPLETE', 8.25], ['FIRST_CELESTIAL_CYCLE', 16.5], ['ZODIAC_RESONANCE_COMPLETE', 24.75], ['FIRST_STAR_WISH_NODE', 33],
      ['PLANET_SPECTRUM_STABILIZED', 41.25], ['PLANET_SURFACE_ANCHORED', 49.5], ['FIRST_UNIVERSE_ECHO', 57.75], ['FIRST_HIDDEN_SIGNAL_DECODED', 66],
    ].map(([id, value]) => ({ id, value, achievedAt: now })), pending: [] }
    snapshot.dailyObservations = [{ id: `daily:${localDate}`, localDate, seed: `daily-seed:${localDate}`, engineVersion: 1, skyState, primarySignalId: 'resonance-daily', primarySignal: '今日天空正在靠近地表。', goodFor: [], sourceTraitIds: ['detail'], usedTemplateIds: ['resonance-daily'], generatedAt: now, firstViewedAt: now, completedAt: now }]
    snapshot.celestialEvents = [{ id: `event:${localDate}`, observationId: `daily:${localDate}`, localDate, seed: `event-seed:${localDate}`, type: 'message', level: 'I', status: 'recovered', contentId: 'message:resonance', title: '同步前兆', description: '今日天空留下的微光。', generatedAt: now, detectedAt: now, recoveredAt: now }]
    snapshot.signatures = [{ id: 'signature-e2e', version: 1, algorithmVersion: 2, generatedAt: now, seed: 'signature-e2e-seed', traitSnapshot: traits, geometry: {}, checksum: 'E2E-SIGNATURE-CHECKSUM', zodiacId: snapshot.owner.zodiacId, birthDateSnapshot: { month: 8, day: 25 }, status: 'current' }]
    snapshot.resonanceComparisons = []
    snapshot.starWishState = seedOptions.sealedWish ? { initializedAt: now, initializedLocalDate: localDate, wishes: [{ id: 'star-wish:e2e-sealed', createdAt: now, localDate, content: '这段星愿正文不能被 Beacon 提前揭示。', status: 'sealed', revealRule: { kind: 'next_birthday', sealedAt: now, revealOnLocalDate: '2099-08-25' }, starCoordinate: { x: 18, y: 82, angle: 225, distance: .82 } }] } : { initializedAt: now, initializedLocalDate: localDate, skippedAt: now, wishes: [] }
    const spectrum = { id: 'spectrum:e2e', primaryHue: 207, secondaryHue: 239, saturationRange: [28, 46], luminosityRange: [34, 68], atmosphereTemperature: .2, auroraBias: .45, surfaceGlowBias: .5, dustTintBias: .38, label: 'E2E SPECTRUM' }
    const selections = seedOptions.anchor ? [{ motifId: 'ocean', coordinate: { latitude: 12, longitude: -28 }, visual: { scale: 1, rotation: -8, intensity: .74, hueShift: 0 }, algorithmVersion: 'surface-v1', selectedAt: now }] : []
    snapshot.planetPersonalization = { status: 'surface_anchored', spectrum: { spectrum, source: 'candidate', candidateIndex: 0, algorithmVersion: 'palette-v1', selectedAt: now }, surfaceMotifs: selections, initializedAt: now, spectrumStabilizedAt: now, surfaceAnchoredAt: now, version: 3 }
    snapshot.planetLocations = selections.map((selection: { motifId: string; coordinate: { latitude: number; longitude: number } }) => ({ id: `surface-anchor:${selection.motifId}:e2e`, label: '共振海', latitude: selection.coordinate.latitude, longitude: selection.coordinate.longitude, kind: 'surface_anchor', status: 'unlocked', memoryFragmentIds: ['fragment:e2e'], motifId: selection.motifId, isPublic: false, createdAt: now }))
    snapshot.collections.artifacts = seedOptions.artifact ? [{ id: 'artifact:e2e-prism', eventId: 'event:artifact:e2e', title: '极光棱镜', description: '只产生响应。', obtainedAt: now }] : []
    snapshot.universeMoments = [{ id: 'moment:e2e-origin', sourceType: 'calibration_complete', sourceId: 'calibration-v1', occurredAt: now, localDate, datePrecision: 'instant', title: '星图第一次稳定下来。', summary: 'E2E origin', privacy: 'private', createdAt: now, version: 1 }]
    snapshot.universeEchoes = [{ id: 'echo:e2e', momentId: 'moment:e2e-origin', coordinate: { latitude: -11, longitude: 47 }, state: 'revealed', glyphSeed: 'echo:e2e:glyph', revealedAt: now, privacy: 'private', version: 1 }]
    snapshot.hiddenSignals = [{ id: 'hidden-signal:e2e', seed: 'hidden:e2e', version: 1, sourceEchoIds: ['echo:e2e'], originCoordinate: { latitude: -11, longitude: 47 }, targetCoordinate: { latitude: 12, longitude: -28 }, ...(seedOptions.anchor ? { attachedAnchorId: 'surface-anchor:ocean:e2e' } : {}), state: 'decoded', trackingProgress: 3, fragment: { id: 'fragment:e2e', sourceType: 'calibration_complete', sourceLabel: '星图校准', firstObserved: localDate, originCompletion: 49.5, echoCompletion: 57.75, statement: '过去仍在产生响应。', glyphSeed: 'fragment:e2e:glyph', createdAt: now, privacy: 'private', version: 1 }, privacy: 'private', createdAt: now, detectedAt: now, decodedAt: now }]
    snapshot.temporalLayer = { enabled: true, echoDensityLevel: 2, temporalGlowSeed: 'temporal:e2e', glyphs: [{ id: 'temporal-glyph:e2e', signalId: 'hidden-signal:e2e', seed: 'fragment:e2e:glyph', coordinate: { latitude: 12, longitude: -28 }, ...(seedOptions.anchor ? { attachedAnchorId: 'surface-anchor:ocean:e2e' } : {}), formedAt: now }], formedAt: now, version: 2 }
    snapshot.echoScheduler = { primaryEchoId: 'echo:e2e', activeEchoIds: ['echo:e2e'], maxVisibleEchoes: 3, lastScheduledAt: now, version: 1 }
    delete snapshot.resonanceEvents; delete snapshot.resonanceTraces; delete snapshot.resonanceEngine
    delete snapshot.futureBeacons; delete snapshot.futureLayer
    localStorage.setItem(key, JSON.stringify(snapshot))
  }, { key: storageKey, seedOptions: options })
  await page.reload()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 6_000 })
  await expect(page.getByRole('button', { name: '观测同步波动' })).toBeVisible({ timeout: 4_000 })
}

async function completeResonance(page: Page) {
  await page.getByRole('button', { name: '观测同步波动' }).click()
  await expect(page.getByTestId('resonance-experience')).toBeVisible()
  await expect(page.getByTestId('resonance-experience')).toContainText('星体共振已稳定。', { timeout: 4_000 })
  await page.getByRole('button', { name: '返回 Planet' }).click()
  await expect.poll(() => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').resonanceEngine.status, storageKey)).toBe('stabilized')
}

async function createPureBeacon(page: Page, linkWish = false, note?: string) {
  await expect(page.getByRole('button', { name: '建立尚未确定的未来坐标' })).toBeVisible({ timeout: 4_000 })
  await page.getByRole('button', { name: '建立尚未确定的未来坐标' }).click()
  await expect(page.getByTestId('future-beacon-creator')).toContainText('这枚信标什么时候重新亮起？')
  if (linkWish) await page.getByRole('button', { name: '与这枚信标连接' }).click()
  if (note) await page.locator('.beacon-note textarea').fill(note)
  await page.getByRole('button', { name: '建立时间坐标' }).click()
  await expect(page.getByTestId('future-beacon-launch')).toContainText('未来坐标已建立。', { timeout: 4_000 })
  await page.getByRole('button', { name: '返回 Planet' }).click()
  await expect.poll(() => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').futureLayer.status, storageKey)).toBe('established')
}

test('Temporal Layer naturally forms Primary Resonance and a pure-time Future Beacon without Artifact', async ({ page }) => {
  await seedV9AtSixtySix(page)
  let snapshot = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  expect(snapshot.schemaVersion).toBe(13)
  expect(snapshot.collections.artifacts).toEqual([])
  await completeResonance(page)
  snapshot = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  expect(snapshot.resonanceTraces).toHaveLength(1)
  expect(snapshot.resonanceEvents[0].artifactId).toBeUndefined()
  await createPureBeacon(page)
  snapshot = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  expect(snapshot.futureBeacons[0].note).toBeUndefined()
  expect(snapshot.futureBeacons[0].linkedStarWishId).toBeUndefined()
  expect(snapshot.milestones.achieved.some((item: { id: string }) => item.id === 'FUTURE_LAYER_ESTABLISHED')).toBe(true)
})

test('Artifact and Surface Anchor both respond while Artifact count and history remain unchanged', async ({ page }) => {
  await seedV9AtSixtySix(page, { anchor: true, artifact: true })
  const before = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  expect(before.resonanceEvents[0]).toMatchObject({ anchorId: 'surface-anchor:ocean:e2e', artifactId: 'artifact:e2e-prism' })
  await completeResonance(page)
  const after = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  expect(after.collections.artifacts).toEqual(before.collections.artifacts)
  expect(after.dailyObservations).toEqual(before.dailyObservations)
  expect(after.resonanceTraces[0].coordinate).toBeTruthy()
})

test('arrived Beacon replays its frozen Planet and never reveals a still-sealed Star Wish', async ({ page }) => {
  await seedV9AtSixtySix(page, { anchor: true, sealedWish: true })
  await completeResonance(page)
  await createPureBeacon(page, true, '这是一条只属于未来的私人记录。')
  const created = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  const frozenSnapshot = created.futureBeacons[0].sourcePlanetSnapshot
  await page.evaluate((key) => {
    const snapshot = JSON.parse(localStorage.getItem(key) ?? '{}')
    snapshot.futureBeacons[0].revealAt = new Date(Date.now() - 86_400_000).toISOString()
    snapshot.futureBeacons[0].state = 'active'
    snapshot.universe.planetState.appearance.surfaceDetail = .01
    localStorage.setItem(key, JSON.stringify(snapshot))
  }, storageKey)
  await page.reload()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 6_000 })
  await page.getByRole('button', { name: '未来坐标已抵达' }).click()
  await expect(page.getByTestId('future-beacon-viewer')).toContainText('未来坐标已经抵达。')
  await page.getByRole('button', { name: '重新观测这枚信标' }).click()
  await expect(page.getByTestId('future-beacon-viewer')).toContainText('这是建立信标时的 Planet。')
  await expect(page.getByTestId('future-beacon-viewer')).toContainText('一条已封存的星愿。')
  await expect(page.getByTestId('future-beacon-viewer')).not.toContainText('这段星愿正文不能被 Beacon 提前揭示。')
  const opened = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  expect(opened.futureBeacons[0].sourcePlanetSnapshot).toEqual(frozenSnapshot)
  expect(opened.starWishState.wishes[0].status).toBe('sealed')
})

test('Backup V1 round trip restores the Resonance Trace and Future Beacon exactly', async ({ page }) => {
  await seedV9AtSixtySix(page, { anchor: true, sealedWish: true })
  await completeResonance(page)
  await createPureBeacon(page, true, '备份后仍然保持不变。')
  const before = await page.evaluate((key) => {
    const snapshot = JSON.parse(localStorage.getItem(key) ?? '{}')
    return { events: snapshot.resonanceEvents, traces: snapshot.resonanceTraces, beacons: snapshot.futureBeacons }
  }, storageKey)
  await page.waitForFunction(() => Boolean((window as unknown as { __universeEncounterTest?: unknown }).__universeEncounterTest))
  const result = await page.evaluate(() => (window as any).__universeEncounterTest.backupRoundTrip())
  expect(result.snapshot.schemaVersion).toBe(13)
  expect(result.snapshot.resonanceEvents).toEqual(before.events)
  expect(result.snapshot.resonanceTraces).toEqual(before.traces)
  expect(result.snapshot.futureBeacons).toEqual(before.beacons)
})
