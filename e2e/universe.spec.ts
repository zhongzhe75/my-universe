import { expect, test } from '@playwright/test'

async function resetUniverse(page: import('@playwright/test').Page) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
}

async function createOwner(page: import('@playwright/test').Page, month = 8, day = 25) {
  await page.getByTestId('create-universe').click()
  await page.getByTestId('owner-name').fill('Aster')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('birth-month').fill(String(month))
  await page.getByTestId('birth-day').fill(String(day))
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('gender-female').click()
  await page.getByTestId('confirm-owner').click()
}

async function enterUniverse(page: import('@playwright/test').Page) {
  await resetUniverse(page)
  await createOwner(page)
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 5_000 })
}

async function openCalibration(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: '星图' }).click()
  await expect(page.getByTestId('calibration-map-view')).toBeVisible()
  await page.getByRole('button', { name: '开始校准' }).last().click()
  await expect(page.getByTestId('calibration-node-1')).toBeVisible()
}

async function completeCalibration(page: import('@playwright/test').Page) {
  await openCalibration(page)
  for (let index = 0; index < 12; index += 1) {
    await expect(page.getByTestId(`calibration-node-${index + 1}`)).toBeVisible()
    await page.locator('.calibration-option').nth(index % 4).click()
  }
  await expect(page.getByTestId('calibration-complete-event')).toBeVisible({ timeout: 5_000 })
  await expect(page.getByTestId('star-core-profile')).toBeVisible({ timeout: 5_000 })
}

async function prepareDailyUniverse(page: import('@playwright/test').Page) {
  await enterUniverse(page)
  await completeCalibration(page)
  await page.getByRole('button', { name: '返回 Planet 08.25' }).click()
  await expect(page.getByTestId('world-transition')).toBeHidden({ timeout: 5_000 })
  await expect(page.getByTestId('planet-view')).toBeVisible()
}

async function recoverTodaySignal(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: '天象', exact: true }).click()
  await expect(page.getByTestId('daily-observation')).toBeVisible()
  await page.getByRole('button', { name: '追踪异常轨迹' }).click()
  await expect(page.getByTestId('celestial-event-detected')).toBeVisible()
  await page.getByRole('button', { name: '轻触回收未知星体' }).click()
  await expect(page.getByTestId('recovered-signal')).toBeVisible()
}

async function openDeveloperPanel(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: '打开宇宙档案' }).click()
  const version = page.getByRole('button', { name: /v0\.11\.2-preview/ })
  for (let index = 0; index < 7; index += 1) await version.click()
  await expect(page.getByRole('complementary', { name: '观测校准台' })).toBeVisible()
}

test('first launch reveals the title before entering Planet 08.25', async ({ page }) => {
  await resetUniverse(page)
  await expect(page.getByText('未检测到观测者档案')).toBeVisible()
  await createOwner(page)
  await expect(page.getByTestId('intro-sequence')).toBeVisible()
  await expect(page.getByRole('heading', { name: '我的宇宙' })).toBeVisible({ timeout: 5_000 })
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 5_000 })
  const snapshot = await page.evaluate(() => JSON.parse(localStorage.getItem('my-universe.snapshot.v1') ?? '{}'))
  expect(snapshot.app.hasCompletedIntro).toBe(true)
})

test('returning launch uses the short path', async ({ page }) => {
  await enterUniverse(page)
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 5_000 })
  await page.reload()
  await expect(page.getByTestId('short-launch')).toBeVisible()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 5_000 })
})

test('orbit navigation stays inside the universe world', async ({ page }) => {
  await enterUniverse(page)
  await page.getByRole('button', { name: '星图' }).click()
  await expect(page.getByText('十二个观测节点仍等待被看见。')).toBeVisible()
  await page.getByRole('button', { name: '天象', exact: true }).click()
  await expect(page.getByText('星域仍未稳定。')).toBeVisible()
  await expect(page.getByRole('button', { name: '触碰未稳定星图进入宇宙校准' })).toBeVisible()
  await page.getByRole('button', { name: '观测记录' }).click()
  await expect(page.getByText('当前观测记录不足')).toBeVisible()
  await expect(page.getByText('沿着轨迹往回走，查看这个 Universe 曾经发生的变化。')).toBeVisible()
})

test('partial calibration survives leaving the star map and resumes at the next node', async ({ page }) => {
  await enterUniverse(page)
  await openCalibration(page)
  await page.locator('.calibration-option').nth(0).click()
  await expect(page.getByTestId('calibration-node-2')).toBeVisible()
  await page.locator('.calibration-option').nth(1).click()
  await expect(page.getByTestId('calibration-node-3')).toBeVisible()
  await page.getByRole('button', { name: '星球' }).click()
  await expect(page.getByTestId('planet-view')).toBeVisible()
  await page.getByRole('button', { name: '星图' }).click()
  await expect(page.getByText('2 个节点已有观测')).toBeVisible()
  await page.getByRole('button', { name: '继续观测' }).last().click()
  await expect(page.getByTestId('calibration-node-3')).toBeVisible()
})

test('twelve observations establish the star-core profile without a completion score', async ({ page }) => {
  await enterUniverse(page)
  await completeCalibration(page)
  await expect(page.getByText('这里汇总十二个观测节点形成的六轴结构。')).toBeVisible()
  const snapshot = await page.evaluate(() => JSON.parse(localStorage.getItem('my-universe.snapshot.v1') ?? '{}'))
  expect(snapshot.calibration.status).toBe('completed')
  expect(snapshot.calibration.axisResults).toHaveLength(6)
  expect(Object.keys(snapshot.profile.traits)).toHaveLength(6)
  expect(snapshot.universe).not.toHaveProperty('completion')
  await page.getByRole('button', { name: '返回 Planet 08.25' }).click()
  await expect(page.getByTestId('world-transition')).toBeVisible()
  await expect(page.getByText('第一组观测参数已确认。')).toBeVisible({ timeout: 5_000 })
  await expect(page.getByLabel('宇宙当前状态')).toBeVisible()
  await expect(page.getByTestId('planet-view')).not.toContainText('%')
})

test('completed star map opens the established profile without recalibration', async ({ page }) => {
  await enterUniverse(page)
  await completeCalibration(page)
  await page.getByRole('button', { name: '返回 Planet 08.25' }).click()
  await expect(page.getByTestId('world-transition')).toBeHidden({ timeout: 5_000 })
  await page.getByRole('button', { name: '星图' }).click()
  await expect(page.getByText('12 个观测节点已形成')).toBeVisible()
  await expect(page.getByText('这里记录这个宇宙已经形成的核心结构。')).toBeVisible()
  await expect(page.getByLabel('星图结构说明')).toContainText('观测节点')
  await expect(page.getByRole('button', { name: '开始校准' })).toHaveCount(0)
  await page.getByRole('button', { name: '进入星核档案' }).click()
  await expect(page.getByTestId('star-core-profile')).toBeVisible()
})

test('an interrupted first profile reveal resumes before the sync milestone', async ({ page }) => {
  await enterUniverse(page)
  await completeCalibration(page)
  await page.reload()
  await expect(page.getByTestId('star-core-profile')).toBeVisible({ timeout: 5_000 })
  await expect(page.getByRole('button', { name: '返回 Planet 08.25' })).toBeVisible()
})

test('today sky leads from a visible planet difference to one recovered record', async ({ page }) => {
  await prepareDailyUniverse(page)
  const skySignature = await page.getByTestId('planet-view').getAttribute('data-daily-sky')
  expect(Number(skySignature)).not.toBe(1)
  await recoverTodaySignal(page)
  const recoveredSnapshot = await page.evaluate(() => JSON.parse(localStorage.getItem('my-universe.snapshot.v1') ?? '{}'))
  expect(recoveredSnapshot.dailyObservations).toHaveLength(1)
  expect(recoveredSnapshot.celestialEvents[0].status).toBe('recovered')
  await page.getByRole('button', { name: '观测记录' }).click()
  await expect(page.locator('.observation-timeline article')).toHaveCount(1)
  await expect(page.locator('.timeline-entry--event')).toBeVisible()
  await expect(page.getByRole('heading', { name: '时间星轨' })).toBeVisible()
})

test('reopening on the same day reuses the observation and never repeats its reward', async ({ page }) => {
  await prepareDailyUniverse(page)
  await recoverTodaySignal(page)
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('my-universe.snapshot.v1') ?? '{}'))
  const primarySignal = before.dailyObservations[0].primarySignal
  const stardust = before.universe.stardust
  await page.reload()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 5_000 })
  await page.getByRole('button', { name: '天象', exact: true }).click()
  await expect(page.getByText(primarySignal)).toHaveCount(0)
  await expect(page.getByText('异常已经消失，只留下一点微光。')).toBeVisible()
  await expect(page.getByTestId('recovered-signal')).toBeVisible()
  await expect(page.getByRole('button', { name: '轻触回收未知星体' })).toHaveCount(0)
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('my-universe.snapshot.v1') ?? '{}'))
  expect(after.dailyObservations).toHaveLength(1)
  expect(after.celestialEvents).toHaveLength(1)
  expect(after.universe.stardust).toBe(stardust)
})

test('developer date override creates tomorrow while preserving yesterday in history', async ({ page }) => {
  await prepareDailyUniverse(page)
  await recoverTodaySignal(page)
  const first = await page.evaluate(() => JSON.parse(localStorage.getItem('my-universe.snapshot.v1') ?? '{}'))
  const firstDate = first.dailyObservations[0].localDate
  await page.getByRole('button', { name: '星球' }).click()
  await openDeveloperPanel(page)
  await page.getByRole('button', { name: 'Next Day' }).click()
  await page.getByRole('button', { name: '关闭' }).click()
  await page.getByRole('button', { name: '天象', exact: true }).click()
  await expect(page.getByTestId('daily-observation')).toBeVisible()
  const second = await page.evaluate(() => JSON.parse(localStorage.getItem('my-universe.snapshot.v1') ?? '{}'))
  expect(second.dailyObservations).toHaveLength(2)
  expect(second.celestialEvents).toHaveLength(2)
  expect(second.dailyObservations[1].localDate).not.toBe(firstDate)
  expect(second.dailyObservations[1].primarySignalId).not.toBe(first.dailyObservations[0].primarySignalId)
  await page.getByRole('button', { name: '观测记录' }).click()
  await expect(page.locator('.observation-timeline article')).toHaveCount(2)
})

test('the first celestial cycle records its world transition only once', async ({ page }) => {
  await prepareDailyUniverse(page)
  await recoverTodaySignal(page)
  await page.getByRole('button', { name: '让星光返回 Planet 08.25' }).click()
  await expect(page.getByTestId('celestial-sync-milestone')).toBeVisible()
  await expect(page.getByText('天象循环已建立。')).toBeVisible({ timeout: 5_000 })
  await expect(page.getByLabel('宇宙当前状态')).toBeVisible()
  await expect(page.getByTestId('celestial-sync-milestone')).toBeHidden({ timeout: 5_000 })
  const beforeReload = await page.evaluate(() => JSON.parse(localStorage.getItem('my-universe.snapshot.v1') ?? '{}'))
  expect(beforeReload.universe).not.toHaveProperty('completion')
  expect(beforeReload.milestones.achieved.filter((item: { id: string }) => item.id === 'DAILY_CELESTIAL_ESTABLISHED')).toHaveLength(1)
  await page.reload()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 5_000 })
  await expect(page.getByTestId('celestial-sync-milestone')).toHaveCount(0)
  await expect(page.getByLabel('宇宙当前状态')).toBeVisible()
})
