import { expect, test, type Page } from '@playwright/test'

const storageKey = 'my-universe.snapshot.v1'

async function seedFutureLayer(page: Page, birthday = false) {
  await page.goto('/')
  await page.waitForFunction(() => Boolean((window as any).__universeEncounterTest))
  await page.evaluate(({ isBirthday }) => (window as any).__universeEncounterTest.seedConvergenceStage({
    month: 8,
    day: 25,
    now: isBirthday ? '2026-08-25T12:00:00' : '2026-08-11T12:00:00',
  }), { isBirthday: birthday })
  await page.reload()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 8_000 })
  await expect.poll(() => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').futureLayer.status, storageKey)).toBe('established')
}

async function formCore(page: Page) {
  await page.getByRole('button', { name: '进入 Planet Core' }).click()
  await expect(page.getByTestId('universe-core-experience')).toContainText('Planet 内部出现稳定结构。')
  await page.getByRole('button', { name: '进入核心观测' }).click()
  await expect(page.getByRole('button', { name: '保留 Universe Core I' })).toBeVisible({ timeout: 4_000 })
  await page.getByRole('button', { name: '保留 Universe Core I' }).click()
  await expect(page.getByTestId('universe-core-experience')).toContainText('宇宙核心已稳定。')
  await page.getByRole('button', { name: '返回 Planet' }).click()
  await expect.poll(() => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').universeCore.status, storageKey)).toBe('stabilized')
}

async function stabilizeUnknown(page: Page) {
  await expect(page.getByRole('button', { name: '观测未知坐标' })).toBeVisible({ timeout: 4_000 })
  await page.getByRole('button', { name: '观测未知坐标' }).click()
  const experience = page.getByTestId('unknown-coordinate-experience')
  await expect(experience).toContainText('外围深空出现微弱信号。')
  const detect = page.getByRole('button', { name: '追踪未知坐标' })
  await expect(detect).toBeEnabled({ timeout: 4_000 })
  await detect.click()
  await page.getByRole('button', { name: '继续观测 1 / 3' }).click()
  await page.getByRole('button', { name: '继续观测 2 / 3' }).click()
  await page.getByRole('button', { name: '继续观测 3 / 3' }).click()
  await expect(experience).toContainText('Unknown Coordinate 001 已稳定。')
  await expect(experience).toContainText('当前没有更多可解析信息。')
  await expect(experience).not.toContainText('%')
}

test('Future Layer naturally forms Core I and Unknown Coordinate 001 in one session', async ({ page }) => {
  await seedFutureLayer(page)
  await formCore(page)
  let snapshot = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  expect(snapshot.schemaVersion).toBe(13)
  expect(snapshot.universeCoreSnapshots).toHaveLength(1)
  await stabilizeUnknown(page)
  snapshot = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  expect(snapshot.unknownCoordinates[0]).toMatchObject({ designation: 'Unknown Coordinate 001', state: 'stabilized', activity: 'quiet', trackingProgress: 3 })
  expect(snapshot.universe).not.toHaveProperty('completion')
  expect(snapshot.milestones.achieved.some((item: { id: string }) => item.id === 'UNIVERSE_CORE_ESTABLISHED')).toBe(true)
  expect(snapshot.milestones.achieved.some((item: { id: string }) => item.id === 'UNKNOWN_COORDINATE_ESTABLISHED')).toBe(true)
})

test('Core I stays frozen after the live Spectrum changes', async ({ page }) => {
  await seedFutureLayer(page)
  await formCore(page)
  const before = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').universeCoreSnapshots[0], storageKey)
  await page.evaluate(() => (window as any).__universeEncounterTest.changeLocalSpectrum(1))
  const after = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  expect(after.universeCoreSnapshots[0]).toEqual(before)
  expect(after.planetPersonalization.spectrum.spectrum).not.toEqual(before.planetSnapshot.spectrum)
})

test('birthday does not make an Unknown Coordinate final or ready', async ({ page }) => {
  await seedFutureLayer(page, true)
  await formCore(page)
  await stabilizeUnknown(page)
  const snapshot = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  expect(snapshot.unknownCoordinates[0]).toMatchObject({ state: 'stabilized', activity: 'quiet' })
  expect(snapshot.unknownCoordinates[0]).not.toHaveProperty('unlockRule')
  expect(JSON.stringify(snapshot.unknownCoordinates)).not.toContain('owner_birthday')
  expect(JSON.stringify(snapshot)).not.toContain('100.00')
})

test('Backup V1 round trip keeps Core geometry and Unknown Coordinate exactly', async ({ page }) => {
  await seedFutureLayer(page)
  await formCore(page)
  await stabilizeUnknown(page)
  await page.getByRole('button', { name: '返回 Planet' }).click()
  const before = await page.evaluate((key) => {
    const snapshot = JSON.parse(localStorage.getItem(key) ?? '{}')
    return { core: snapshot.universeCoreSnapshots[0], unknown: snapshot.unknownCoordinates[0] }
  }, storageKey)
  const result = await page.evaluate(() => (window as any).__universeEncounterTest.backupRoundTrip())
  expect(result.snapshot.schemaVersion).toBe(13)
  expect(result.snapshot.universeCoreSnapshots[0]).toEqual(before.core)
  expect(result.snapshot.unknownCoordinates[0]).toEqual(before.unknown)
})

test('V10 legacy completion migrates as metadata without inventing convergence systems', async ({ page }) => {
  await seedFutureLayer(page)
  await page.evaluate((key) => {
    const snapshot = JSON.parse(localStorage.getItem(key) ?? '{}')
    snapshot.schemaVersion = 10
    snapshot.universe.completion = 82.5
    delete snapshot.universe.legacyCompletion
    delete snapshot.universeCoreSnapshots
    delete snapshot.universeCore
    delete snapshot.unknownCoordinates
    localStorage.setItem(key, JSON.stringify(snapshot))
  }, storageKey)
  await page.reload()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 8_000 })
  const snapshot = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  expect(snapshot.schemaVersion).toBe(13)
  expect(snapshot.universe.legacyCompletion).toBe(82.5)
  expect(snapshot.universeCore).toEqual({ status: 'not_initialized', version: 1 })
  expect(snapshot.universeCoreSnapshots).toEqual([])
  expect(snapshot.unknownCoordinates).toEqual([])
})
