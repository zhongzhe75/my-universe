import { expect, test } from '@playwright/test'

const storageKey = 'my-universe.snapshot.v1'

async function enterExistingUniverse(page: import('@playwright/test').Page) {
  await page.goto('/')
  await page.waitForFunction(() => Boolean((window as any).__universeEncounterTest))
  await page.evaluate(() => (window as any).__universeEncounterTest.seedWorldInteractionStage({ now: '2026-08-13T12:00:00' }))
  await page.reload()
  await page.getByTestId('planet-view').waitFor({ timeout: 8_000 })
}

test('Planet makes galaxy, real status, and gesture hierarchy explicit', async ({ page }) => {
  await enterExistingUniverse(page)
  const galaxy = page.getByRole('button', { name: '进入我的星系' })
  await expect(galaxy).toContainText('等待新的相遇')
  await expect(page.getByLabel('宇宙当前状态')).toContainText('今天有新的异常轨迹')
  await expect(page.getByText('轻触观测 · 长按塑形 · 拖动星体')).toBeVisible()
  await expect(page.getByText('持续观测')).toHaveCount(0)
  await galaxy.click()
  await expect(page.getByText('这里是与其他宇宙相遇、建立轨道并查看好友 Planet 的地方。')).toBeVisible()
  await expect(page.getByRole('heading', { name: '等待新的相遇' })).toBeVisible()
})

test('Planet observations differ by cell and remain stable at the same position', async ({ page }) => {
  await enterExistingUniverse(page)
  const planet = page.locator('.planet-shell').first()
  const bounds = await planet.boundingBox()
  if (!bounds) throw new Error('Planet bounds unavailable')
  const clearPoint = async (candidates: Array<[number, number]>) => {
    for (const point of candidates) {
      const clear = await page.evaluate(({ x, y }) => {
        const target = document.elementFromPoint(x, y)
        return Boolean(target?.closest('.planet-shell') && !target.closest('.planet-echo-mark, .planet-anchor, .planet-hidden-signal, .planet-resonance-signal'))
      }, { x: bounds.x + bounds.width * point[0], y: bounds.y + bounds.height * point[1] })
      if (clear) return point
    }
    throw new Error('No clear observation point')
  }
  const tap = async (x: number, y: number) => {
    await page.mouse.click(bounds.x + bounds.width * x, bounds.y + bounds.height * y)
    const callout = page.locator('.planet-observation-callout')
    await expect(callout).toBeVisible()
    return { cell: await callout.getAttribute('data-observation-cell'), text: await callout.innerText() }
  }
  const firstPoint = await clearPoint([[.4, .4], [.62, .4], [.42, .62], [.6, .62]])
  const first = await tap(...firstPoint)
  const repeat = await tap(...firstPoint)
  expect(repeat).toEqual(first)
  const secondPoint = await clearPoint([[.62, .4], [.42, .62]])
  const thirdPoint = await clearPoint([[.6, .62], [.35, .52]])
  const others = [await tap(...secondPoint), await tap(...thirdPoint)]
  expect(new Set([first.cell, ...others.map((item) => item.cell)]).size).toBeGreaterThan(1)
})

test('long press shapes a persistent surface glow', async ({ page }) => {
  await enterExistingUniverse(page)
  const planet = page.locator('.planet-shell').first()
  const bounds = await planet.boundingBox()
  if (!bounds) throw new Error('Planet bounds unavailable')
  const candidates: Array<[number, number]> = [[.4, .4], [.62, .4], [.42, .62], [.6, .62]]
  let point: [number, number] | undefined
  for (const candidate of candidates) {
    const clear = await page.evaluate(({ x, y }) => {
      const target = document.elementFromPoint(x, y)
      return Boolean(target?.closest('.planet-shell') && !target.closest('.planet-echo-mark, .planet-hidden-signal, .planet-resonance-signal'))
    }, { x: bounds.x + bounds.width * candidate[0], y: bounds.y + bounds.height * candidate[1] })
    if (clear) { point = candidate; break }
  }
  if (!point) throw new Error('No clear shaping point')
  await page.mouse.move(bounds.x + bounds.width * point[0], bounds.y + bounds.height * point[1])
  await page.mouse.down(); await page.waitForTimeout(650); await page.mouse.up()
  await expect(page.locator('.planet-context-actions')).toBeVisible()
  await page.locator('.planet-context-actions div button').first().click()
  await expect(page.locator('.planet-surface-glow')).toHaveCount(1)
  const before = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').stardustShaping.allocations, storageKey)
  await page.reload(); await page.getByTestId('planet-view').waitFor()
  const after = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').stardustShaping.allocations, storageKey)
  expect(after).toEqual(before)
  await expect(page.locator('.planet-surface-glow')).toHaveCount(1)
})

test('recovered daily event explains continuity and freezes residual stardust', async ({ page }) => {
  await enterExistingUniverse(page)
  await page.getByRole('button', { name: '天象', exact: true }).click()
  await expect(page.getByText('这里显示今天的宇宙变化与当前主要信号。')).toBeVisible()
  await expect(page.getByLabel('今日天象场')).toBeVisible()
  await expect(page.getByLabel('今日事件')).toBeVisible()
  const undiscovered = page.getByRole('button', { name: '追踪异常轨迹' })
  await expect(undiscovered).toBeVisible()
  await undiscovered.click()
  await expect(page.getByTestId('celestial-event-detected')).toBeVisible()
  await page.getByRole('button', { name: '轻触回收未知星体' }).click()
  await expect(page.getByText('新的天象会在下一次日期变化后形成。')).toBeVisible()
  const event = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').celestialEvents.at(-1), storageKey)
  expect(event.residualStardust).toBeGreaterThanOrEqual(6)
  expect(event.residualClaimedAt).toBeTruthy()
})
