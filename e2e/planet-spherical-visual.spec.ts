import { expect, test } from '@playwright/test'

test.use({
  viewport: { width: 390, height: 844 },
})

async function establishPlanet(page: import('@playwright/test').Page) {
  await page.goto('/')
  const create = page.getByTestId('create-universe')
  if (await create.isVisible()) {
    await create.click()
    await page.getByTestId('owner-name').fill('球面观测者')
    await page.getByRole('button', { name: '继续' }).click()
    await page.getByTestId('birth-month').fill('7')
    await page.getByTestId('birth-day').fill('2')
    await page.getByRole('button', { name: '继续' }).click()
    await page.getByTestId('gender-prefer_not_to_say').click()
    await page.getByTestId('confirm-owner').click()
  }
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 10_000 })
}

async function dragAcrossPlanet(page: import('@playwright/test').Page, slow = true, direction = 1, travel = .84) {
  const box = await page.locator('.planet-stage .planet-shell').boundingBox()
  if (!box) throw new Error('Planet shell is not visible')
  const startX = box.x + box.width * (.5 - direction * travel / 2)
  const endX = box.x + box.width * (.5 + direction * travel / 2)
  const y = box.y + box.height * .5
  await page.mouse.move(startX, y)
  await page.mouse.down()
  if (slow) {
    for (let step = 1; step <= 24; step += 1) {
      await page.mouse.move(startX + (endX - startX) * step / 24, y)
      await page.waitForTimeout(28)
    }
  } else {
    await page.mouse.move(endX, y, { steps: 3 })
  }
  await page.mouse.up()
  await page.waitForTimeout(slow ? 320 : 900)
}

test('390x844 surface feature compresses at the limb, hides, and returns around the sphere', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await establishPlanet(page)
  const shell = page.locator('.planet-stage .planet-shell')
  const feature = shell.locator('[data-sphere-feature="terrain-prime"]')
  const bodyBefore = await shell.locator('.planet-body').boundingBox()
  expect(Number(await feature.getAttribute('data-projection-depth'))).toBeGreaterThan(.8)

  const initialScale = Number(await feature.evaluate((element) => getComputedStyle(element).getPropertyValue('--sphere-scale-x')))
  await dragAcrossPlanet(page, true, -1, .5)
  const compressedScale = Number(await feature.evaluate((element) => getComputedStyle(element).getPropertyValue('--sphere-scale-x')))
  expect(compressedScale).toBeGreaterThan(0)
  expect(compressedScale).toBeLessThan(initialScale)

  await dragAcrossPlanet(page, true, -1, .68)
  expect(await feature.getAttribute('data-projection-visible')).toBe('false')
  expect(Number(await feature.evaluate((element) => getComputedStyle(element).getPropertyValue('--sphere-scale-x')))).toBe(0)

  await dragAcrossPlanet(page, true, -1)
  await dragAcrossPlanet(page, true, -1)
  expect(await feature.getAttribute('data-projection-visible')).toBe('true')
  // The release inertia is frame-rate dependent under the full mobile suite. A depth
  // above .30 proves the feature has returned from the hidden hemisphere and cleared
  // the compressed limb without coupling the assertion to one animation frame.
  expect(Number(await feature.getAttribute('data-projection-depth'))).toBeGreaterThan(.3)

  const bodyAfter = await shell.locator('.planet-body').boundingBox()
  expect(bodyAfter?.x).toBeCloseTo(bodyBefore!.x, 0)
  expect(bodyAfter?.width).toBeCloseTo(bodyBefore!.width, 0)
})

test('390x844 recording path covers a slow 360-degree observation and a fast inertial flick', async ({ page }) => {
  await establishPlanet(page)
  await page.waitForTimeout(1_000)
  await dragAcrossPlanet(page)
  await dragAcrossPlanet(page)
  await dragAcrossPlanet(page)
  await dragAcrossPlanet(page)
  const shell = page.locator('.planet-stage .planet-shell')
  const beforeFlick = Number(await shell.getAttribute('data-rotation-longitude'))
  await dragAcrossPlanet(page, false)
  const afterFlick = Number(await shell.getAttribute('data-rotation-longitude'))
  expect(afterFlick).not.toBe(beforeFlick)
  await page.waitForTimeout(700)
})
