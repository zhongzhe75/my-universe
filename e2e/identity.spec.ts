import { expect, test, type Page } from '@playwright/test'

const storageKey = 'my-universe.snapshot.v1'

async function reset(page: Page) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
}

async function createOwner(page: Page, input: { name?: string; month?: number; day?: number; gender?: 'female' | 'male' | 'prefer_not_to_say' } = {}) {
  const { name = 'Aster', month = 8, day = 25, gender = 'female' } = input
  await page.getByTestId('create-universe').click()
  await page.getByTestId('owner-name').fill(name)
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('birth-month').fill(String(month))
  await page.getByTestId('birth-day').fill(String(day))
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId(`gender-${gender}`).click()
  await page.getByTestId('confirm-owner').click()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 6_000 })
}

async function snapshot(page: Page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey)
}

async function openArchive(page: Page) {
  await page.getByRole('button', { name: '打开观测者档案' }).click()
  await expect(page.getByRole('heading', { name: '观测者档案' })).toBeVisible()
}

async function openDeveloperPanel(page: Page) {
  await page.getByRole('button', { name: '打开宇宙档案' }).click()
  const version = page.getByRole('button', { name: /v0\.11\.2-preview/ })
  for (let index = 0; index < 7; index += 1) await version.click()
  await expect(page.getByRole('complementary', { name: '观测校准台' })).toBeVisible()
}

test.beforeEach(async ({ page }) => reset(page))

test('a fresh setup birthday draft starts at 01 / 01 with one aligned wizard footer', async ({ page }) => {
  await page.getByTestId('create-universe').click()
  await page.getByTestId('owner-name').fill('元初')
  await page.getByRole('button', { name: '继续' }).click()
  await expect(page.getByTestId('birth-month')).toHaveValue('01')
  await expect(page.getByTestId('birth-day')).toHaveValue('01')
  await expect(page.getByText('Capricorn')).toBeVisible()
  const buttons = page.getByTestId('setup-wizard-footer').getByRole('button')
  await expect(buttons).toHaveCount(2)
  const boxes = await buttons.evaluateAll((items) => items.map((item) => {
    const box = item.getBoundingClientRect()
    return { top: box.top, bottom: box.bottom, height: box.height }
  }))
  expect(boxes[0].top).toBeCloseTo(boxes[1].top, 1)
  expect(boxes[0].bottom).toBeCloseTo(boxes[1].bottom, 1)
  expect(boxes[0].height).toBeGreaterThanOrEqual(44)
  expect(boxes[1].height).toBeGreaterThanOrEqual(44)
})

test('new 08.25 observer receives Virgo and Planet 08.25 from identity data', async ({ page }) => {
  await expect(page.getByText('未检测到观测者档案')).toBeVisible()
  await createOwner(page)
  const state = await snapshot(page)
  expect(state.owner).toMatchObject({ displayName: 'Aster', birthDate: { month: 8, day: 25 }, gender: 'female', zodiacId: 'virgo', setupCompleted: true })
  expect(state.owner.universeId).toMatch(/^[0-9a-f-]{36}$/)
  expect(state.universe.planetState.designation).toBe('Planet 08.25')
  await expect(page.getByRole('heading', { name: 'Planet 08.25' })).toBeVisible()
})

test('a 03.12 observer receives Pisces, Planet 03.12 and a Pisces star field', async ({ page }) => {
  await createOwner(page, { name: '海蓝', month: 3, day: 12, gender: 'prefer_not_to_say' })
  let state = await snapshot(page)
  expect(state.owner.zodiacId).toBe('pisces')
  expect(state.universe.planetState.designation).toBe('Planet 03.12')
  await expect(page.getByRole('heading', { name: 'Planet 03.12' })).toBeVisible()
  await page.getByRole('button', { name: '星图', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Pisces 星域' })).toBeVisible()
  await expect(page.getByText('Virgo 星域')).toHaveCount(0)
  state = await snapshot(page)
  expect(state.owner.universeId).not.toBe('Universe-0825')
})

test('Cancer intro uses one zodiac snapshot for name, symbol, geometry and palette', async ({ page }) => {
  await page.getByTestId('create-universe').click()
  await page.getByTestId('owner-name').fill('潮汐')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('birth-month').fill('7')
  await page.getByTestId('birth-day').fill('2')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('gender-female').click()
  await page.getByTestId('confirm-owner').click()
  const formation = page.locator('.zodiac-formation')
  await expect(formation).toHaveAttribute('data-zodiac-id', 'cancer')
  await expect(formation).toHaveAttribute('data-geometry-id', 'formation-cancer')
  await expect(formation).toHaveAttribute('data-zodiac-field', 'CANCER_FORMATION_FIELD')
  await expect(formation).toContainText('CANCER · 巨蟹座')
  await expect(formation).toContainText('♋')
  await expect(formation).not.toHaveClass(/virgo/)
  expect(await formation.locator('.zodiac-stars circle').count()).toBe(9)
  expect(await formation.locator('.zodiac-stars circle[data-primary-star="true"]').count()).toBe(3)
  const visualSource = await formation.evaluate((element) => ({
    hue: getComputedStyle(element).getPropertyValue('--zodiac-hue').trim(),
    geometry: element.getAttribute('data-geometry-id'),
  }))
  expect(visualSource).toEqual({ hue: '194', geometry: 'formation-cancer' })
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 6_000 })
  expect((await snapshot(page)).owner).toMatchObject({ zodiacId: 'cancer', birthDate: { month: 7, day: 2 } })
})

test('Planet drag rotates surface coordinates without translating the sphere shell', async ({ page }) => {
  await createOwner(page, { month: 7, day: 2 })
  const shell = page.locator('.planet-stage .planet-shell')
  const body = shell.locator('.planet-body')
  const primeFeature = shell.locator('[data-sphere-feature="terrain-prime"]')
  const shellBefore = await shell.boundingBox()
  const bodyBefore = await body.boundingBox()
  const before = await shell.evaluate((element) => element.getAttribute('data-rotation-longitude'))
  const featureBefore = await primeFeature.evaluate((element) => ({ x: getComputedStyle(element).getPropertyValue('--sphere-x'), depth: element.getAttribute('data-projection-depth') }))
  if (!shellBefore) throw new Error('Planet shell is not visible')
  await page.mouse.move(shellBefore.x + shellBefore.width * .35, shellBefore.y + shellBefore.height * .5)
  await page.mouse.down()
  await page.mouse.move(shellBefore.x + shellBefore.width * .7, shellBefore.y + shellBefore.height * .43, { steps: 8 })
  await page.mouse.up()
  const immediatelyAfter = await shell.getAttribute('data-rotation-longitude')
  const featureAfter = await primeFeature.evaluate((element) => ({ x: getComputedStyle(element).getPropertyValue('--sphere-x'), depth: element.getAttribute('data-projection-depth') }))
  await page.waitForTimeout(120)
  const inertialLongitude = Number(await shell.getAttribute('data-rotation-longitude'))
  const shellAfter = await shell.boundingBox()
  const bodyAfter = await body.boundingBox()
  expect(immediatelyAfter).not.toBe(before)
  expect(featureAfter).not.toEqual(featureBefore)
  expect(inertialLongitude).not.toBe(Number(immediatelyAfter))
  expect(shellAfter?.x).toBeCloseTo(shellBefore.x, 0)
  expect(shellAfter?.y).toBeCloseTo(shellBefore.y, 0)
  expect(bodyAfter?.x).toBeCloseTo(bodyBefore!.x, 0)
  await expect(shell).toHaveAttribute('data-projection-mode', 'orthographic-surface-features')
})

test('a V5 universe migrates once, keeps its history and asks only for missing owner fields', async ({ page }) => {
  await createOwner(page)
  await page.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key) ?? '{}')
    state.schemaVersion = 5
    state.universe.legacyCompletion = 33
    state.universe.stardust = 88
    state.dailyObservations = [{ id: 'legacy-day', localDate: '2026-08-10', primarySignal: '已经发生的历史。', generatedAt: new Date().toISOString() }]
    delete state.owner
    delete state.publicProfileSettings
    delete state.peers
    delete state.galaxy
    delete state.app.installationId
    localStorage.setItem(key, JSON.stringify(state))
  }, storageKey)
  await page.reload()
  await expect(page.getByRole('heading', { name: '怎么称呼你？' })).toBeVisible()
  expect((await snapshot(page)).owner.setupCompleted).toBe(false)
  const migratedId = (await snapshot(page)).owner.universeId
  await page.reload()
  expect((await snapshot(page)).owner.universeId).toBe(migratedId)
  await page.getByTestId('owner-name').fill('旧宇宙观测者')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('gender-female').click()
  await page.getByTestId('confirm-owner').click()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 6_000 })
  const restored = await snapshot(page)
  expect(restored.owner.universeId).toBe(migratedId)
  expect(restored.owner.birthDate).toMatchObject({ month: 1, day: 1 })
  expect(restored.owner.zodiacId).toBe('capricorn')
  expect(restored.universe.planetState.designation).toBe('Planet 01.01')
  expect(restored.universe.legacyCompletion).toBe(33)
  expect(restored.universe.stardust).toBe(88)
  expect(restored.dailyObservations[0].primarySignal).toBe('已经发生的历史。')
})

test('a local peer remark changes the local display name and never enters the remote public profile', async ({ page }) => {
  await createOwner(page)
  await openDeveloperPanel(page)
  await page.getByRole('button', { name: 'Create Mock Peer' }).click()
  await expect(page.getByText(/Mock peer/)).toBeVisible()
  await page.getByRole('button', { name: 'Edit Local Remark' }).click()
  await expect(page.getByText(/"displayedAs": "825"/)).toBeVisible()
  const state = await snapshot(page)
  expect(state.peers[0].remoteProfile.displayName).toBe('Alice')
  expect(state.peers[0].localMetadata.localRemark).toBe('825')
  expect(state.peers[0].remoteProfile).not.toHaveProperty('localRemark')
})

test('birthday correction keeps the Universe ID and history while updating future identity rules', async ({ page }) => {
  await createOwner(page)
  await page.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key) ?? '{}')
    const now = new Date().toISOString()
    state.dailyObservations = [{ id: 'history', localDate: '2026-08-10', primarySignal: '旧天象', generatedAt: now }]
    state.starWishState = { initializedAt: now, initializedLocalDate: '2026-08-11', wishes: [{ id: 'wish', createdAt: now, localDate: '2026-08-11', content: '保留的星愿', status: 'sealed', revealRule: { kind: 'next_birthday', sealedAt: now, revealOnLocalDate: '2027-08-25' }, starCoordinate: { x: .4, y: .3, angle: 1, distance: .7 } }] }
    localStorage.setItem(key, JSON.stringify(state))
  }, storageKey)
  await page.reload()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 6_000 })
  const before = await snapshot(page)
  await openArchive(page)
  await page.getByRole('button', { name: '编辑档案' }).click()
  await page.getByRole('button', { name: '校正生日' }).click()
  const fields = page.locator('.profile-editor .birth-fields input')
  await fields.nth(0).fill('3')
  await fields.nth(1).fill('12')
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByTestId('confirm-birthday-correction').click()
  const after = await snapshot(page)
  expect(after.owner.universeId).toBe(before.owner.universeId)
  expect(after.owner.zodiacId).toBe('pisces')
  expect(after.universe.planetState.designation).toBe('Planet 03.12')
  expect(after.dailyObservations[0].primarySignal).toBe('旧天象')
  expect(after.starWishState.wishes[0].content).toBe('保留的星愿')
  expect(after.starWishState.wishes[0].revealRule.revealOnLocalDate).toBe('2027-03-12')
})

test('public profile changes increment revision and a peer revision can be detected without touching local metadata', async ({ page }) => {
  await createOwner(page)
  const initialRevision = (await snapshot(page)).owner.profileRevision
  await openArchive(page)
  await page.getByRole('button', { name: '编辑档案' }).click()
  const nameRow = page.locator('.owner-profile-panel dl > div').filter({ hasText: '姓名' })
  await nameRow.getByRole('button', { name: '修改' }).click()
  await page.locator('.profile-editor input').fill('公开的新名字')
  await page.locator('.profile-editor').getByRole('button', { name: '保存' }).click()
  expect((await snapshot(page)).owner.profileRevision).toBe(initialRevision + 1)

  await page.getByRole('button', { name: '返回观测者档案' }).click()
  await page.getByRole('button', { name: '返回 Planet', exact: true }).click()
  await page.getByRole('button', { name: '打开宇宙档案' }).click()
  const version = page.getByRole('button', { name: /v0\.11\.2-preview/ })
  for (let index = 0; index < 7; index += 1) await version.click()
  await page.getByRole('button', { name: 'Create Mock Peer' }).click()
  await expect(page.getByText(/Mock peer/)).toBeVisible()
  const before = await snapshot(page)
  await page.getByRole('button', { name: 'Mock Remote Profile Revision' }).click()
  const after = await snapshot(page)
  expect(after.peers[0].lastReceivedRevision).toBe(before.peers[0].lastReceivedRevision + 1)
  expect(after.peers[0].localMetadata).toEqual(before.peers[0].localMetadata)
})
