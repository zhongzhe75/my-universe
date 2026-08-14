import { expect, test, type Page } from '@playwright/test'

const storageKey = 'my-universe.snapshot.v1'

async function reset(page: Page) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
}

async function setupOwner(page: Page) {
  await page.getByTestId('create-universe').click()
  await page.getByTestId('owner-name').fill('星轨观测者')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('birth-month').fill('7')
  await page.getByTestId('birth-day').fill('4')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('gender-prefer_not_to_say').click()
  await page.getByTestId('confirm-owner').click()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 8_000 })
}

async function seedWorld(page: Page, withPeer = false) {
  await page.goto('/')
  await page.waitForFunction(() => Boolean((window as any).__universeEncounterTest))
  await page.evaluate(async ({ peer }) => {
    const bridge = (window as any).__universeEncounterTest
    bridge.seedConvergenceStage({ month: 7, day: 4, now: '2026-08-13T12:00:00' })
    bridge.addRecordingStardust(160)
    bridge.prepareWorldRecording({ scene: 'surface' })
    bridge.prepareWorldRecording({ scene: 'daily' })
    if (peer) {
      bridge.createRemote({ displayName: 'Nova', month: 10, day: 6 })
      await bridge.encounter({ relationship: { kind: 'friend' } })
    }
  }, { peer: withPeer })
  await page.reload()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 8_000 })
}

test.beforeEach(async ({ page }) => reset(page))

test('E2E 1 — Stardust Focus Mode suspends and restores the populated world scene', async ({ page }) => {
  await seedWorld(page, true)
  const root = page.locator('.universe-shell')
  const home = page.locator('.world-mode-scene')
  const worldObjects = home.locator('[data-world-priority]')
  const before = await worldObjects.count()
  expect(before).toBeGreaterThan(0)

  await page.getByRole('button', { name: /打开星尘分布/ }).click()
  await expect(root).toHaveAttribute('data-world-scene-mode', 'focus')
  await expect(root).toHaveAttribute('data-focus-context', 'stardust')
  await expect(page.getByTestId('stardust-focus-stage')).toBeVisible()
  await expect(home).toBeHidden()
  await expect(page.getByTestId('planet-view')).toBeHidden()
  await expect(worldObjects).toHaveCount(before)
  expect(await worldObjects.first().isVisible()).toBe(false)

  await page.getByRole('button', { name: '返回星球' }).click()
  await expect(root).toHaveAttribute('data-world-scene-mode', 'world')
  await expect(page.getByTestId('planet-view')).toBeVisible()
  await expect(worldObjects).toHaveCount(before)
  await expect(worldObjects.first()).toBeVisible()
})

test('E2E 2 — Daily before Calibration exposes a touchable unstable Birth Field and returns to Daily', async ({ page }) => {
  await setupOwner(page)
  await page.getByRole('button', { name: '天象', exact: true }).click()
  await expect(page.getByRole('heading', { name: '星域仍未稳定。' })).toBeVisible()
  await expect(page.getByText('有一组观测节点尚未确认。')).toBeVisible()
  await page.getByRole('button', { name: '触碰未稳定星图进入宇宙校准' }).click()
  await expect(page.getByTestId('calibration-map-view')).toBeVisible()
  await page.getByLabel('开始校准').click()
  for (let index = 0; index < 12; index += 1) {
    await page.getByTestId(`calibration-node-${index + 1}`).locator('.calibration-option').nth(index % 4).click()
  }
  await expect(page.getByTestId('star-core-profile')).toBeVisible({ timeout: 8_000 })
  await page.getByRole('button', { name: '返回 今日天象' }).click()
  await expect(page.getByLabel('今天的天空与异常轨迹')).toBeVisible({ timeout: 8_000 })
})

test('E2E 3 — Calibration exposes explicit focus hierarchy and readable answers through all nodes', async ({ page }) => {
  await setupOwner(page)
  await page.getByRole('button', { name: '星图', exact: true }).click()
  await page.getByLabel('开始校准').click()

  for (let index = 0; index < 12; index += 1) {
    const view = page.getByTestId(`calibration-node-${index + 1}`)
    const map = view.locator('[data-focus-hierarchy="calibration"]')
    await expect(map.locator('[data-calibration-state="current"]')).toHaveCount(1)
    await expect(map.locator('[data-calibration-state="completed"]')).toHaveCount(index)
    await expect(map.locator('[data-calibration-state="unanswered"]')).toHaveCount(11 - index)
    if ([2, 6, 10].includes(index)) {
      const styles = await view.locator('.calibration-option').first().evaluate((element) => {
        const style = getComputedStyle(element)
        const rect = element.getBoundingClientRect()
        return { height: rect.height, fontSize: getComputedStyle(element.querySelector('span')!).fontSize, color: style.color }
      })
      expect(styles.height).toBeGreaterThanOrEqual(54)
      expect(Number.parseFloat(styles.fontSize)).toBeGreaterThanOrEqual(15)
      expect(styles.color).not.toBe('rgba(0, 0, 0, 0)')
    }
    await view.locator('.calibration-option').nth(index % 4).click()
  }
  await expect(page.getByTestId('calibration-complete-event').locator('.calibration-connections .is-active')).toHaveCount(12)
})

test('E2E 4 — Observer Profile keeps identity separate from Public Observation Scope', async ({ page }) => {
  await setupOwner(page)
  await page.getByRole('button', { name: '打开观测者档案' }).click()
  await expect(page.getByTestId('observer-profile-view')).toBeVisible()
  await expect(page.getByTestId('observer-profile-view').locator('input[type="checkbox"]')).toHaveCount(0)
  await page.getByRole('button', { name: /对外观测范围/ }).click()
  await expect(page.getByTestId('public-observation-scope')).toBeVisible()
  await expect(page.getByTestId('public-observation-scope').locator('input[type="checkbox"]')).toHaveCount(7)
  await page.getByRole('button', { name: '返回观测者档案' }).click()
  await expect(page.getByTestId('observer-profile-view')).toBeVisible()
  await page.getByRole('button', { name: '返回 Planet', exact: true }).click()
  await expect(page.getByTestId('planet-view')).toBeVisible()
})

test('E2E 5 — Daily Recovery only keeps result, reward and next observation', async ({ page }) => {
  await seedWorld(page)
  await page.getByRole('button', { name: '天象', exact: true }).click()
  const primarySignal = await page.getByTestId('daily-observation').locator('.daily-primary-signal').textContent()
  await page.getByRole('button', { name: '追踪异常轨迹' }).click()
  await expect(page.getByLabel('今天的天空与异常轨迹')).toHaveAttribute('data-visual-phase', 'approaching', { timeout: 2_000 })
  await page.getByRole('button', { name: '轻触回收未知星体' }).click()
  await expect(page.getByTestId('recovered-signal')).toContainText('异常已经消失，只留下一点微光。')
  await expect(page.getByText('今日天象已记录。')).toBeVisible()
  await expect(page.getByText('下一次观测 · 明日')).toBeVisible()
  await expect(page.getByTestId('daily-observation')).toHaveCount(0)
  await expect(page.locator('.daily-guidance-grid')).toHaveCount(0)
  expect(await page.getByTestId('recovered-signal').textContent()).not.toContain(primarySignal ?? '__missing__')
  const state = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  expect(state.dailyObservations).toHaveLength(1)
})
