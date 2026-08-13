import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const storageKey = 'my-universe.snapshot.v1'
const backupMime = 'application/vnd.my-universe.backup+json'

async function seedCalibratedUniverse(page: Page) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.getByTestId('create-universe').click()
  await page.getByTestId('owner-name').fill('Aster')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('birth-month').fill('8')
  await page.getByTestId('birth-day').fill('25')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('gender-female').click()
  await page.getByTestId('confirm-owner').click()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 6_000 })
  await page.evaluate((key) => {
    const snapshot = JSON.parse(localStorage.getItem(key) ?? '{}')
    const now = new Date().toISOString()
    const values = [.76, .64, .82, .38, .7, .57]
    const axes = ['structure', 'exploration', 'detail', 'expression', 'connection', 'intuition']
    snapshot.schemaVersion = 7
    snapshot.app.hasCompletedIntro = true
    snapshot.app.debugDateOverride = null
    snapshot.calibration = {
      status: 'completed', currentNodeIndex: 11, startedAt: now, completedAt: now, resultVersion: 1,
      answers: Array.from({ length: 12 }, (_, index) => ({
        nodeId: `node-${String(index + 1).padStart(2, '0')}`,
        optionId: index % 2 === 0 ? 'b' : 'c', value: values[Math.floor(index / 2)], answeredAt: now,
      })),
      axisResults: axes.map((axisId, index) => ({ axisId, value: values[index] })),
    }
    snapshot.profile.traits = Object.fromEntries(axes.map((axis, index) => [axis, values[index]]))
    snapshot.universe.completion = 16.5
    snapshot.milestones = {
      achieved: [
        { id: 'CALIBRATION_COMPLETE', value: 8.25, achievedAt: now },
        { id: 'FIRST_CELESTIAL_CYCLE', value: 16.5, achievedAt: now },
      ],
      pending: [],
    }
    snapshot.signatures = []
    snapshot.resonanceComparisons = []
    snapshot.starWishState = { wishes: [] }
    localStorage.setItem(key, JSON.stringify(snapshot))
  }, storageKey)
  await page.reload()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 6_000 })
}

async function openStarMap(page: Page) {
  await page.getByRole('button', { name: '星图', exact: true }).click()
  await expect(page.getByTestId('calibration-map-view')).toBeVisible()
}

async function establishResonance(page: Page, acknowledge = false) {
  await openStarMap(page)
  await page.getByTestId('start-zodiac-resonance').click()
  await expect(page.getByTestId('zodiac-resonance')).toBeVisible()
  await expect(page.getByText('星域共鸣已建立。')).toBeVisible({ timeout: 4_000 })
  const signature = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').signatures[0], storageKey)
  if (acknowledge) {
    await page.getByTestId('resonance-return-planet').click()
    await expect(page.getByText('星域连接已建立。')).toBeVisible({ timeout: 4_000 })
    await expect(page.getByTestId('sync-milestone')).toBeHidden({ timeout: 4_000 })
  }
  return signature
}

async function openWish(page: Page) {
  if (!await page.getByTestId('calibration-map-view').isVisible().catch(() => false)) await openStarMap(page)
  await page.getByTestId('unnamed-star-entry').click()
  await expect(page.getByTestId('star-wish-view')).toBeVisible()
}

async function setDebugDateOverride(page: Page, year: number, monthIndex: number, day: number) {
  await page.evaluate(({ key, value }) => {
    const snapshot = JSON.parse(localStorage.getItem(key) ?? '{}')
    snapshot.app.debugDateOverride = value
    localStorage.setItem(key, JSON.stringify(snapshot))
  }, { key: storageKey, value: new Date(year, monthIndex, day, 12).toISOString() })
  await page.reload()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 6_000 })
}

test.beforeEach(async ({ page }) => seedCalibratedUniverse(page))

test('established calibration forms dynamic zodiac resonance and Signature I', async ({ page }) => {
  const signature = await establishResonance(page)
  expect(signature.version).toBe(1)
  expect(signature.geometry.outerNodes).toHaveLength(8)
  expect(signature.geometry.microNodes).toHaveLength(25)
  expect(signature.geometry.foundationNodes).toHaveLength(12)
  const snapshot = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  expect(snapshot.resonanceComparisons).toHaveLength(3)
  expect(snapshot.milestones.achieved.filter((item: { id: string }) => item.id === 'ZODIAC_RESONANCE_ESTABLISHED')).toHaveLength(1)
  await page.getByRole('button', { name: '返回星图', exact: true }).click()
  await page.getByRole('button', { name: 'Virgo 星域档案', exact: true }).click()
  await expect(page.getByRole('button', { name: /Spica \/ 角宿一/ })).toBeVisible()
  await page.getByRole('button', { name: /Spica \/ 角宿一/ }).click()
  await expect(page.getByText('Spica（角宿一）是 Virgo 星座的重要恒星之一。')).toBeVisible()
  await page.getByRole('button', { name: /土象/ }).click()
  await expect(page.getByText(/在西方占星传统中/)).toBeVisible()
  const viewport = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth }))
  expect(viewport.scrollWidth).toBeLessThanOrEqual(viewport.width)
})

test('Signature I stays byte-for-byte identical after reopening', async ({ page }) => {
  const before = await establishResonance(page)
  await page.reload()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 6_000 })
  await openStarMap(page)
  await page.getByRole('button', { name: '查看 Signature I' }).click()
  await expect(page.getByTestId('signature-view')).toHaveAttribute('data-signature-seed', before.seed)
  const after = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').signatures[0], storageKey)
  expect(after).toEqual(before)
})

test('saving a Star Wish leaves a persistent star and forms its field once', async ({ page }) => {
  await establishResonance(page, true)
  await openWish(page)
  await page.getByLabel('星愿内容').fill('希望明年的自己仍然会为喜欢的事情停一会儿。')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByTestId('visible-star-wish')).toContainText('希望明年的自己')
  const snapshot = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  expect(snapshot.starWishState.wishes).toHaveLength(1)
  expect(snapshot.milestones.achieved.filter((item: { id: string }) => item.id === 'STAR_WISH_FIELD_ESTABLISHED')).toHaveLength(1)
  await page.reload(); await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 6_000 })
  expect((await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)).starWishState.wishes).toHaveLength(1)
})

test('choosing later initializes the star-wish region without requiring private text', async ({ page }) => {
  await establishResonance(page, true)
  await openWish(page)
  await page.getByRole('button', { name: '以后再写', exact: true }).click()
  await expect(page.getByText('未命名星体已保留。以后仍可以回来。')).toBeVisible()
  let snapshot = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  expect(snapshot.starWishState.wishes).toEqual([])
  expect(snapshot.starWishState.initializedAt).toBeTruthy()
  expect(snapshot.starWishState.initializedAt).toBeTruthy()
  await page.getByText('Virgo 星图').click()
  await page.getByTestId('unnamed-star-entry').click()
  await page.getByLabel('星愿内容').fill('后来补上的一句话。')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  snapshot = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  expect(snapshot.starWishState.wishes[0].content).toBe('后来补上的一句话。')
})

test('a sealed wish stays hidden on 08.24 and can be rediscovered on 08.25', async ({ page }) => {
  await establishResonance(page, true)
  await openWish(page)
  await page.getByLabel('星愿内容').fill('只在下一次生日重新出现。')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await page.getByRole('button', { name: '封存至下一次生日' }).click()
  await page.getByTestId('confirm-seal-wish').click()

  await setDebugDateOverride(page, 2026, 7, 24)
  await openStarMap(page); await openWish(page)
  await expect(page.getByTestId('sealed-star-wish')).toBeVisible()
  await expect(page.getByText('只在下一次生日重新出现。')).toHaveCount(0)

  await setDebugDateOverride(page, 2026, 7, 25)
  await openStarMap(page); await openWish(page)
  await expect(page.getByTestId('reveal-star-wish')).toBeVisible()
  await expect(page.getByText('只在下一次生日重新出现。')).toHaveCount(0)
  await page.getByTestId('reveal-star-wish').click()
  await expect(page.getByTestId('visible-star-wish')).toContainText('只在下一次生日重新出现。')
})

test('Schema V13 backup round trip restores identity, signature, wish, seal state and transitions', async ({ page }) => {
  const signature = await establishResonance(page, true)
  await openWish(page)
  await page.getByLabel('星愿内容').fill('跟随宇宙存档一起回来。')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await page.getByRole('button', { name: '封存至下一次生日' }).click()
  await page.getByTestId('confirm-seal-wish').click()
  await page.getByRole('button', { name: '查看 Planet 08.25' }).click()

  await page.getByRole('button', { name: '打开宇宙档案' }).click()
  const downloadPromise = page.waitForEvent('download')
  await page.getByTestId('export-universe').click()
  const download = await downloadPromise
  const path = await download.path()
  if (!path) throw new Error('Backup download path unavailable')
  const buffer = await readFile(path)
  const originalIdentity = await page.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key) ?? '{}')
    return { universeId: state.owner.universeId, installationId: state.app.installationId }
  }, storageKey)

  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.getByTestId('restore-from-start').click()
  await page.getByTestId('backup-file-input').setInputFiles({ name: '我的宇宙-v5.myuniverse', mimeType: backupMime, buffer })
  await expect(page.getByTestId('backup-preview')).toBeVisible()
  await page.getByTestId('confirm-restore').click()
  await expect(page.getByTestId('restore-connection')).toBeVisible()
  const restored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
  expect(restored.schemaVersion).toBe(13)
  expect(restored.owner.universeId).toBe(originalIdentity.universeId)
  expect(restored.app.installationId).not.toBe(originalIdentity.installationId)
  expect(restored.signatures[0].checksum).toBe(signature.checksum)
  expect(restored.starWishState.wishes[0].content).toBe('跟随宇宙存档一起回来。')
  expect(restored.starWishState.wishes[0].status).toBe('sealed')
  expect(restored.universe.legacyCompletion).toBe(16.5)
  expect(restored.milestones.achieved.map((item: { id: string }) => item.id)).toContain('STAR_WISH_FIELD_ESTABLISHED')
})
