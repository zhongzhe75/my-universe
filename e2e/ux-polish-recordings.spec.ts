import { expect, test, type Page } from '@playwright/test'

test.skip(process.env.VISUAL_RECORDING !== '1', 'Dedicated 0.11.2 UX polish recordings')
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })

async function reset(page: Page) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
}

async function setupOwner(page: Page) {
  await page.getByTestId('create-universe').click()
  await page.getByTestId('owner-name').fill('星轨主人')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('birth-month').fill('7')
  await page.getByTestId('birth-day').fill('4')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('gender-prefer_not_to_say').click()
  await page.getByTestId('confirm-owner').click()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 8_000 })
}

async function seedWorld(page: Page) {
  await page.goto('/')
  await page.waitForFunction(() => Boolean((window as any).__universeEncounterTest))
  await page.evaluate(() => {
    const bridge = (window as any).__universeEncounterTest
    bridge.seedConvergenceStage({ month: 7, day: 4, now: '2026-08-13T12:00:00' })
    bridge.addRecordingStardust(160)
    bridge.prepareWorldRecording({ scene: 'surface' })
    bridge.prepareWorldRecording({ scene: 'daily' })
  })
  await page.reload()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 8_000 })
}

test('A Stardust Shaping enters and exits Focus Mode', async ({ page }) => {
  await reset(page)
  await seedWorld(page)
  await page.waitForTimeout(900)
  await page.getByRole('button', { name: /打开星尘分布/ }).click()
  await expect(page.getByTestId('stardust-focus-stage')).toBeVisible()
  await page.waitForTimeout(1_500)
  await page.getByRole('button', { name: '返回星球' }).click()
  await expect(page.getByTestId('planet-view')).toBeVisible()
  await page.waitForTimeout(1_300)
})

test('B Incomplete Calibration opens from the quiet Daily Birth Field', async ({ page }) => {
  await reset(page)
  await setupOwner(page)
  await page.getByRole('button', { name: '天象', exact: true }).click()
  await expect(page.getByRole('heading', { name: '星域仍未稳定。' })).toBeVisible()
  await page.waitForTimeout(1_400)
  await page.getByRole('button', { name: '触碰未稳定星图进入宇宙校准' }).click()
  await expect(page.getByTestId('calibration-map-view')).toBeVisible()
  await page.waitForTimeout(1_300)
})

test('C Calibration nodes 6 to 8 preserve reading focus', async ({ page }) => {
  await reset(page)
  await setupOwner(page)
  await page.getByRole('button', { name: '星图', exact: true }).click()
  await page.getByLabel('开始校准').click()
  for (let index = 0; index < 5; index += 1) {
    await page.getByTestId(`calibration-node-${index + 1}`).locator('.calibration-option').nth(index % 4).click()
  }
  for (let index = 5; index < 8; index += 1) {
    await expect(page.getByTestId(`calibration-node-${index + 1}`)).toBeVisible()
    await page.waitForTimeout(900)
    await page.getByTestId(`calibration-node-${index + 1}`).locator('.calibration-option').nth(index % 4).click()
  }
  await expect(page.getByTestId('calibration-node-9')).toBeVisible()
  await page.waitForTimeout(700)
})

test('D Observer Profile opens Public Observation Scope and returns', async ({ page }) => {
  await reset(page)
  await setupOwner(page)
  await page.getByRole('button', { name: '打开观测者档案' }).click()
  await page.waitForTimeout(900)
  await page.getByRole('button', { name: /对外观测范围/ }).click()
  await expect(page.getByTestId('public-observation-scope')).toBeVisible()
  await page.waitForTimeout(1_200)
  await page.getByRole('button', { name: '返回观测者档案' }).click()
  await expect(page.getByTestId('observer-profile-view')).toBeVisible()
  await page.waitForTimeout(900)
})

test('E Daily Event resolves into a compact Recovery Summary', async ({ page }) => {
  await reset(page)
  await seedWorld(page)
  await page.getByRole('button', { name: '天象', exact: true }).click()
  await page.waitForTimeout(800)
  await page.getByRole('button', { name: '追踪异常轨迹' }).click()
  await expect(page.getByLabel('今天的天空与异常轨迹')).toHaveAttribute('data-visual-phase', 'approaching', { timeout: 2_000 })
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: '轻触回收未知星体' }).click()
  await expect(page.getByTestId('recovered-signal')).toBeVisible()
  await page.waitForTimeout(1_700)
})
