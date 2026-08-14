import { expect, test, type Page } from '@playwright/test'

const storageKey = 'my-universe.snapshot.v1'

async function reset(page: Page) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
}

async function setupOwner(page: Page, input: { name?: string; month?: number; day?: number } = {}) {
  const { name = '星轨观测者', month = 7, day = 4 } = input
  await page.getByTestId('create-universe').click()
  await page.getByTestId('owner-name').fill(name)
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('birth-month').fill(String(month))
  await page.getByTestId('birth-day').fill(String(day))
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('gender-prefer_not_to_say').click()
  await page.getByTestId('confirm-owner').click()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 8_000 })
}

async function seedEstablishedUniverse(page: Page) {
  await page.goto('/')
  await page.waitForFunction(() => Boolean((window as any).__universeEncounterTest))
  await page.evaluate(() => (window as any).__universeEncounterTest.seedWorldInteractionStage({ now: '2026-08-13T12:00:00' }))
  await page.reload()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 8_000 })
}

test.beforeEach(async ({ page }) => reset(page))

test('Observer Profile remains reachable from Planet and reflects an edited owner name', async ({ page }) => {
  await setupOwner(page, { name: '张臭蛋' })
  await page.getByRole('button', { name: '打开观测者档案' }).click()
  await expect(page.getByRole('heading', { name: '观测者档案' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '张臭蛋' })).toBeVisible()
  await expect(page.getByText('Cancer · 巨蟹座 ♋', { exact: true }).first()).toBeVisible()
  await expect(page.locator('.observer-identity strong')).toHaveText('Planet 07.04')
  await expect(page.getByRole('button', { name: '打开出生星图' })).toBeVisible()
  await expect(page.getByRole('button', { name: '返回 Planet', exact: true })).toBeVisible()

  await page.getByRole('button', { name: '编辑档案' }).click()
  const nameRow = page.locator('.owner-profile-panel dl > div').filter({ hasText: '姓名' })
  await nameRow.getByRole('button', { name: '修改' }).click()
  await page.locator('.profile-editor input').fill('新的观测者')
  await page.locator('.profile-editor').getByRole('button', { name: '保存' }).click()
  await page.getByRole('button', { name: '返回观测者档案' }).click()
  await page.getByRole('button', { name: '返回 Planet', exact: true }).click()
  await expect(page.getByRole('button', { name: '打开观测者档案' })).toContainText('Planet 07.04')
  expect((await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').owner.displayName, storageKey))).toBe('新的观测者')
})

test('Calibration keeps the Formation present while twelve spatial nodes light and connect', async ({ page }) => {
  await setupOwner(page)
  await page.getByRole('button', { name: '星图', exact: true }).click()
  await page.getByLabel('开始校准').click()

  const visitedPositions = new Set<string>()
  for (let index = 0; index < 12; index += 1) {
    const nodeView = page.getByTestId(`calibration-node-${index + 1}`)
    await expect(nodeView).toBeVisible()
    const formation = nodeView.locator('.calibration-observation-formation .calibration-star-map')
    await expect(formation).toBeVisible()
    await expect(formation.locator('.birth-constellation-field')).toBeVisible()
    const current = formation.locator('.calibration-map-node.is-current')
    await expect(current).toHaveCount(1)
    visitedPositions.add(await current.getAttribute('style') ?? '')
    await expect(formation.locator('.calibration-map-node.is-answered')).toHaveCount(index)
    await nodeView.locator('.calibration-option').first().click()
  }

  expect(visitedPositions.size).toBe(12)
  await expect(page.getByTestId('calibration-complete-event')).toBeVisible()
  await expect(page.getByTestId('calibration-complete-event').locator('.calibration-map-node.is-answered')).toHaveCount(12)
  await expect(page.getByTestId('calibration-complete-event').locator('.calibration-connections .is-active')).toHaveCount(12)
  await expect(page.getByText('星核档案', { exact: true })).toBeVisible({ timeout: 8_000 })
})

test('Daily Celestial puts the spatial phenomenon before its explanation and completes through the object', async ({ page }) => {
  await seedEstablishedUniverse(page)
  await page.getByRole('button', { name: '天象', exact: true }).click()
  const sky = page.getByLabel('今天的天空与异常轨迹')
  const reading = page.getByTestId('daily-observation')
  await expect(sky).toBeVisible()
  await expect(page.getByRole('button', { name: '追踪异常轨迹' })).toBeVisible()
  const positions = await Promise.all([sky, reading].map(async (locator) => (await locator.boundingBox())!.y))
  expect(positions[0]).toBeLessThan(positions[1])

  await page.getByRole('button', { name: '追踪异常轨迹' }).click()
  await expect(sky).toHaveAttribute('data-visual-phase', 'approaching', { timeout: 2_000 })
  await page.getByRole('button', { name: '轻触回收未知星体' }).click()
  await expect(sky).toHaveAttribute('data-visual-phase', 'recovered')
  await expect(page.getByText('今日天象已记录。')).toBeVisible()
  await expect(page.getByText('下一次观测 · 明日')).toBeVisible()
})

test('Timeline pages large history, keeps details collapsed, and exposes its echo link', async ({ page }) => {
  await seedEstablishedUniverse(page)
  await page.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key) ?? '{}')
    const moments = Array.from({ length: 52 }, (_, index) => {
      const day = String(1 + (index % 28)).padStart(2, '0')
      const occurredAt = `2026-07-${day}T12:00:00.000Z`
      return {
        id: `ux-moment-${index}`, sourceType: index % 9 === 0 ? 'first_future_beacon' : 'spectrum_stabilized', sourceId: `ux-source-${index}`,
        occurredAt, localDate: `2026-07-${day}`, datePrecision: 'instant', title: index % 9 === 0 ? `重要时刻 ${index}。` : `Planet 色谱稳定 ${index}。`,
        summary: `这是沿时间留下的第 ${index + 1} 段痕迹。`, privacy: 'private', createdAt: occurredAt, version: 1,
      }
    })
    state.universeMoments = moments
    state.universeEchoes = [{ id: 'ux-echo', momentId: 'ux-moment-51', coordinate: { latitude: 7, longitude: 4 }, state: 'revealed', glyphSeed: 'ux-echo-seed', revealedAt: '2026-08-13T12:00:00.000Z', privacy: 'private', version: 1 }]
    localStorage.setItem(key, JSON.stringify(state))
  }, storageKey)
  await page.reload()
  await page.getByRole('button', { name: '观测记录', exact: true }).click()
  await expect(page.getByRole('heading', { name: '时间星轨' })).toBeVisible()
  await expect(page.locator('.timeline-entry-summary')).toHaveCount(40)
  await expect(page.locator('.timeline-entry-detail')).toHaveCount(0)
  await page.locator('.timeline-entry-summary').first().click()
  await expect(page.locator('.timeline-entry-detail')).toHaveCount(1)
  await page.getByRole('button', { name: /继续沿星轨向过去/ }).click()
  expect(await page.locator('.timeline-entry-summary').count()).toBeGreaterThanOrEqual(52)
  const echoEntry = page.locator('.timeline-entry').filter({ hasText: '回声标记' }).first()
  await echoEntry.locator('.timeline-entry-summary').click()
  await expect(echoEntry.getByRole('button', { name: '重访这段回声 ›' })).toBeVisible()
})

test('Galaxy with no peer is still a spatial system with an owner Planet and empty orbits', async ({ page }) => {
  await seedEstablishedUniverse(page)
  await page.getByRole('button', { name: '进入我的星系' }).click()
  await expect(page.getByRole('heading', { name: '尚未发现其他宇宙' })).toBeVisible()
  await expect(page.locator('.galaxy-self')).toBeVisible()
  await expect(page.locator('.galaxy-ring')).toHaveCount(3)
  await expect(page.getByTestId('galaxy-view').locator('[data-birth-constellation-field="true"]')).toBeVisible()
  await expect(page.getByRole('button', { name: /发起相遇/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /接收相遇/ })).toBeVisible()
})
