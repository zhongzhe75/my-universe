import { expect, test, type Page } from '@playwright/test'

test.skip(process.env.VISUAL_RECORDING !== '1', 'Dedicated manual visual acceptance recording')
test.use({ viewport: { width: 390, height: 844 } })

async function reset(page: Page) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
}

async function setup(page: Page, month: number, day: number) {
  await page.getByTestId('create-universe').click()
  await page.getByTestId('owner-name').fill('视觉验收')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('birth-month').fill(String(month))
  await page.getByTestId('birth-day').fill(String(day))
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('gender-prefer_not_to_say').click()
  await page.getByTestId('confirm-owner').click()
}

for (const input of [
  { zodiac: 'cancer', month: 7, day: 2 },
  { zodiac: 'virgo', month: 8, day: 25 },
  { zodiac: 'capricorn', month: 1, day: 8 },
]) {
  test(`record ${input.zodiac} Formation reveal and continuous retreat`, async ({ page }) => {
    await reset(page)
    await setup(page, input.month, input.day)
    const field = page.locator('[data-birth-constellation-field="true"]')
    await expect(field).toHaveAttribute('data-geometry-id', `formation-${input.zodiac}`)
    await expect(field).toHaveAttribute('data-phase', 'primary', { timeout: 2_500 })
    await expect(field).toHaveAttribute('data-phase', 'points', { timeout: 3_000 })
    await expect(field).toHaveAttribute('data-phase', 'edges', { timeout: 3_800 })
    await expect(field).toHaveAttribute('data-phase', 'label', { timeout: 3_800 })
    await expect(field).toHaveAttribute('data-phase', 'retreat', { timeout: 4_200 })
    await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 14_000 })
    await expect(field).toHaveAttribute('data-phase', 'background')
    await page.waitForTimeout(1_500)
  })
}

async function drag(page: Page, deltaX: number, deltaY: number, durationSteps: number) {
  const box = await page.locator('.planet-stage .planet-shell').boundingBox()
  if (!box) throw new Error('Planet shell is not visible')
  const startX = box.x + box.width / 2
  const startY = box.y + box.height / 2
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  for (let step = 1; step <= durationSteps; step += 1) {
    await page.mouse.move(startX + deltaX * step / durationSteps, startY + deltaY * step / durationSteps)
    await page.waitForTimeout(durationSteps > 5 ? 26 : 4)
  }
  await page.mouse.up()
  await page.waitForTimeout(durationSteps > 5 ? 380 : 900)
}

test('record direct-manipulation horizontal, vertical and inertial Planet motion', async ({ page }) => {
  await reset(page)
  await setup(page, 7, 2)
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 22_000 })
  await page.waitForTimeout(900)
  await drag(page, 72, 0, 18)
  await drag(page, -132, 0, 24)
  await drag(page, 60, 0, 18)
  await drag(page, 0, -62, 18)
  await drag(page, 0, 118, 24)
  await drag(page, 0, -56, 18)
  await drag(page, 92, 0, 2)
  await page.waitForTimeout(1_200)
})
