import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })

async function enter(page: import('@playwright/test').Page) {
  await page.goto('/')
  await page.waitForFunction(() => Boolean((window as any).__universeEncounterTest))
  await page.evaluate(() => (window as any).__universeEncounterTest.seedWorldInteractionStage({ now: '2026-08-13T12:00:00' }))
  await page.reload()
  await page.getByTestId('planet-view').waitFor({ timeout: 8_000 })
}

test('record A daily anomaly opens today celestial', async ({ page }) => {
  await enter(page)
  await page.waitForTimeout(900)
  await page.getByRole('button', { name: '进入异常轨迹' }).click()
  await expect(page.getByTestId('phenomena-view')).toBeVisible()
  await page.waitForTimeout(1_200)
})

test('record B different Planet surface cells', async ({ page }) => {
  await enter(page)
  const planet = page.locator('.planet-shell').first()
  const bounds = await planet.boundingBox()
  if (!bounds) throw new Error('Planet bounds unavailable')
  await page.locator('.planet-echo-mark, .planet-anchor, .planet-hidden-signal, .planet-resonance-signal').evaluateAll((elements) => elements.forEach((element) => ((element as HTMLElement).style.pointerEvents = 'none')))
  for (const [x, y] of [[.4, .4], [.62, .4], [.42, .62]] as Array<[number, number]>) {
    await page.mouse.click(bounds.x + bounds.width * x, bounds.y + bounds.height * y)
    await expect(page.locator('.planet-observation-callout')).toBeVisible()
    await page.waitForTimeout(850)
  }
})

test('record C long press forms a Surface Glow', async ({ page }) => {
  await enter(page)
  const planet = page.locator('.planet-shell').first()
  const bounds = await planet.boundingBox()
  if (!bounds) throw new Error('Planet bounds unavailable')
  const point = { x: bounds.x + bounds.width * .4, y: bounds.y + bounds.height * .4 }
  await page.mouse.move(point.x, point.y)
  await page.mouse.down(); await page.waitForTimeout(650); await page.mouse.up()
  await expect(page.locator('.planet-context-actions')).toBeVisible()
  await page.waitForTimeout(700)
  await page.locator('.planet-context-actions div button').nth(1).click()
  await expect(page.locator('.planet-surface-glow')).toHaveCount(1)
  await page.waitForTimeout(1_300)
})

test('record D Micro Satellite persists around Planet', async ({ page }) => {
  await enter(page)
  await page.getByRole('button', { name: '打开星尘分布' }).click()
  await expect(page.getByRole('button', { name: '凝聚微星' })).toBeVisible()
  await page.getByRole('button', { name: '凝聚微星' }).click()
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: '返回星球' }).click()
  await expect(page.locator('.planet-micro-satellite')).toHaveCount(1)
  await page.waitForTimeout(1_500)
})

test('record E next local date changes the World Scene', async ({ page }) => {
  await enter(page)
  await page.evaluate(() => (window as any).__universeEncounterTest.prepareWorldRecording({ scene: 'surface' }))
  const before = await page.getByTestId('planet-view').getAttribute('data-daily-sky')
  await page.evaluate(() => (window as any).__universeEncounterTest.prepareWorldRecording({ scene: 'tomorrow' }))
  await page.reload()
  await page.getByTestId('planet-view').waitFor()
  await expect(page.getByRole('button', { name: '进入异常轨迹' })).toBeVisible()
  await expect.poll(() => page.getByTestId('planet-view').getAttribute('data-daily-sky')).not.toBe(before)
  await expect(page.locator('.planet-surface-glow')).toHaveCount(1)
  await page.waitForTimeout(1_500)
})
