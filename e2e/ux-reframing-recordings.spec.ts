import { expect, test, type Page } from '@playwright/test'

test.skip(process.env.VISUAL_RECORDING !== '1', 'Dedicated 0.11.1 UX acceptance recordings')
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })

const storageKey = 'my-universe.snapshot.v1'

async function reset(page: Page) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
}

async function setup(page: Page, name = '我的宇宙') {
  await page.getByTestId('create-universe').click()
  await page.waitForTimeout(350)
  await page.getByTestId('owner-name').fill(name)
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('birth-month').fill('7')
  await page.getByTestId('birth-day').fill('4')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('gender-prefer_not_to_say').click()
  await page.getByTestId('confirm-owner').click()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 8_000 })
}

async function bridge(page: Page, convergence = false) {
  await page.goto('/')
  await page.waitForFunction(() => Boolean((window as any).__universeEncounterTest))
  if (convergence) await page.evaluate(() => (window as any).__universeEncounterTest.seedConvergenceStage({ month: 7, day: 4, now: '2026-08-13T12:00:00' }))
  else await page.evaluate(() => (window as any).__universeEncounterTest.seedWorldInteractionStage({ now: '2026-08-13T12:00:00' }))
  await page.reload()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 8_000 })
}

test('A Setup to Observer Profile', async ({ page }) => {
  await reset(page)
  await setup(page, '星轨主人')
  await page.waitForTimeout(650)
  await page.getByRole('button', { name: '打开观测者档案' }).click()
  await expect(page.getByRole('heading', { name: '观测者档案' })).toBeVisible()
  await page.waitForTimeout(1_600)
})

test('B Calibration nodes 1 to 12 build one persistent Formation', async ({ page }) => {
  await reset(page)
  await setup(page)
  await page.getByRole('button', { name: '星图', exact: true }).click()
  await page.getByLabel('开始校准').click()
  for (let index = 0; index < 12; index += 1) {
    await expect(page.getByTestId(`calibration-node-${index + 1}`)).toBeVisible()
    await page.waitForTimeout(280)
    await page.getByTestId(`calibration-node-${index + 1}`).locator('.calibration-option').nth(index % 3).click()
    if (index < 11) await page.waitForTimeout(420)
  }
  await expect(page.getByTestId('calibration-complete-event')).toBeVisible()
  await page.waitForTimeout(260)
  await expect(page.getByText('星核档案', { exact: true })).toBeVisible({ timeout: 8_000 })
  await page.waitForTimeout(1_200)
})

test('C Daily Celestial discovery tracking approach and recovery', async ({ page }) => {
  await reset(page)
  await bridge(page)
  await page.getByRole('button', { name: '天象', exact: true }).click()
  await expect(page.getByRole('button', { name: '追踪异常轨迹' })).toBeVisible()
  await page.waitForTimeout(900)
  await page.getByRole('button', { name: '追踪异常轨迹' }).click()
  await page.waitForTimeout(1_050)
  await page.getByRole('button', { name: '轻触回收未知星体' }).click()
  await expect(page.getByText('今日天象已记录。')).toBeVisible()
  await page.waitForTimeout(1_500)
})

test('D Planet shows prioritized world objects', async ({ page }) => {
  await reset(page)
  await bridge(page, true)
  await page.evaluate(async () => {
    const testBridge = (window as any).__universeEncounterTest
    testBridge.addRecordingStardust(120)
    testBridge.prepareWorldRecording({ scene: 'surface' })
    testBridge.prepareWorldRecording({ scene: 'daily' })
    testBridge.createRemote({ displayName: 'Nova', month: 10, day: 6 })
    await testBridge.encounter({ relationship: { kind: 'friend' } })
  })
  await page.reload()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 8_000 })
  await expect(page.getByRole('button', { name: '进入异常轨迹' })).toBeVisible()
  await expect(page.locator('[data-world-priority]')).not.toHaveCount(0)
  await page.waitForTimeout(2_400)
})

test('E Timeline scrolls through more than thirty Moments', async ({ page }) => {
  await reset(page)
  await bridge(page)
  await page.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key) ?? '{}')
    state.universeMoments = Array.from({ length: 48 }, (_, index) => {
      const date = new Date(Date.UTC(2026, 7, 12 - index))
      const localDate = date.toISOString().slice(0, 10)
      const occurredAt = `${localDate}T12:00:00.000Z`
      return { id: `recording-moment-${index}`, sourceType: index % 7 === 0 ? 'first_future_beacon' : 'spectrum_stabilized', sourceId: `recording-source-${index}`, occurredAt, localDate, datePrecision: 'instant', title: index % 7 === 0 ? `宇宙结构发生变化 ${index}。` : `Planet 色谱稳定 ${index}。`, summary: `沿时间轨迹留下的第 ${index + 1} 个节点。`, privacy: 'private', createdAt: occurredAt, version: 1 }
    })
    localStorage.setItem(key, JSON.stringify(state))
  }, storageKey)
  await page.reload()
  await page.getByRole('button', { name: '观测记录', exact: true }).click()
  await expect(page.getByRole('heading', { name: '时间星轨' })).toBeVisible()
  await page.waitForTimeout(700)
  for (let index = 0; index < 5; index += 1) {
    await page.mouse.wheel(0, 540)
    await page.waitForTimeout(420)
  }
  await page.getByRole('button', { name: /继续沿星轨向过去/ }).click()
  await page.waitForTimeout(900)
})

test('F Galaxy with zero peers remains a spatial galaxy', async ({ page }) => {
  await reset(page)
  await bridge(page)
  await page.getByRole('button', { name: '进入我的星系' }).click()
  await expect(page.getByRole('heading', { name: '尚未发现其他宇宙' })).toBeVisible()
  await page.waitForTimeout(2_200)
})
