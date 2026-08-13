import { expect, test, type Page } from '@playwright/test'

test.use({ viewport: { width: 390, height: 844 } })

async function createPlanet(page: Page) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.getByTestId('create-universe').click()
  await page.getByTestId('owner-name').fill('直接操纵者')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('birth-month').fill('7')
  await page.getByTestId('birth-day').fill('2')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('gender-female').click()
  await page.getByTestId('confirm-owner').click()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 6_000 })
}

async function projectedPosition(page: Page) {
  return page.locator('[data-sphere-feature="terrain-prime"]').evaluate((feature) => ({
    x: Number.parseFloat(getComputedStyle(feature).getPropertyValue('--sphere-x')),
    y: Number.parseFloat(getComputedStyle(feature).getPropertyValue('--sphere-y')),
  }))
}

async function drag(page: Page, deltaX: number, deltaY: number, steps = 8) {
  const shell = page.locator('.planet-stage .planet-shell')
  const box = await shell.boundingBox()
  if (!box) throw new Error('Planet shell is not visible')
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + deltaX, y + deltaY, { steps })
  await page.mouse.up()
}

test('known surface feature follows all four pointer directions in screen space', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await createPlanet(page)
  const initial = await projectedPosition(page)
  await drag(page, 34, 0)
  const right = await projectedPosition(page)
  expect(right.x).toBeGreaterThan(initial.x)
  await drag(page, -68, 0)
  const left = await projectedPosition(page)
  expect(left.x).toBeLessThan(initial.x)
  await drag(page, 34, 0)
  await drag(page, 0, -42)
  const up = await projectedPosition(page)
  expect(up.y).toBeLessThan(initial.y)
  await drag(page, 0, 84)
  const down = await projectedPosition(page)
  expect(down.y).toBeGreaterThan(initial.y)
})

test('release inertia continues in the final rightward pointer direction', async ({ page }) => {
  await createPlanet(page)
  const before = await projectedPosition(page)
  await drag(page, 28, 0, 2)
  const released = await projectedPosition(page)
  await page.waitForTimeout(140)
  const inertial = await projectedPosition(page)
  expect(released.x).toBeGreaterThan(before.x)
  expect(inertial.x).toBeGreaterThan(released.x)
})
