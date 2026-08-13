import { expect, test, type Page } from '@playwright/test'

const fieldSelector = '[data-birth-constellation-field="true"]'

async function reset(page: Page) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
}

async function beginIntro(page: Page, month: number, day: number) {
  await page.getByTestId('create-universe').click()
  await page.getByTestId('owner-name').fill('星域观测者')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('birth-month').fill(String(month))
  await page.getByTestId('birth-day').fill(String(day))
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('gender-prefer_not_to_say').click()
  await page.getByTestId('confirm-owner').click()
  await expect(page.getByTestId('intro-sequence')).toBeVisible()
}

for (const input of [
  { zodiac: 'cancer', month: 7, day: 2, points: 9 },
  { zodiac: 'virgo', month: 8, day: 25, points: 8 },
  { zodiac: 'capricorn', month: 1, day: 8, points: 8 },
]) {
  test(`${input.zodiac} keeps one Formation instance and geometry from first star into the Planet background`, async ({ page }) => {
    await reset(page)
    await beginIntro(page, input.month, input.day)
    const field = page.locator(fieldSelector)
    await expect(field).toHaveCount(1)
    await expect(field).toHaveAttribute('data-geometry-id', `formation-${input.zodiac}`)
    await page.evaluate((selector) => {
      const element = document.querySelector(selector)
      if (!element) throw new Error('Birth Constellation Field was not mounted')
      ;(window as Window & { __birthField?: Element; __birthPhases?: string[]; __birthGeometry?: string[] }).__birthField = element
      const state = window as Window & { __birthPhases?: string[]; __birthGeometry?: string[] }
      state.__birthPhases = [element.getAttribute('data-phase') ?? '']
      state.__birthGeometry = [element.getAttribute('data-geometry-id') ?? '']
      new MutationObserver(() => {
        state.__birthPhases?.push(element.getAttribute('data-phase') ?? '')
        state.__birthGeometry?.push(element.getAttribute('data-geometry-id') ?? '')
      }).observe(element, { attributes: true, attributeFilter: ['data-phase', 'data-geometry-id'] })
    }, fieldSelector)

    await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 6_000 })
    const trace = await page.evaluate((selector) => {
      const state = window as Window & { __birthField?: Element; __birthPhases?: string[]; __birthGeometry?: string[] }
      const current = document.querySelector(selector)
      return {
        sameInstance: current === state.__birthField,
        phases: state.__birthPhases,
        geometries: state.__birthGeometry,
        fieldCount: document.querySelectorAll(selector).length,
        pointCount: current?.querySelectorAll('.birth-constellation-stars circle').length,
        originCount: current?.querySelectorAll('[data-origin-star="true"]').length,
        preludeCount: document.querySelectorAll('.intro-first-star').length,
      }
    }, fieldSelector)
    expect(trace.sameInstance).toBe(true)
    expect(trace.fieldCount).toBe(1)
    expect(trace.pointCount).toBe(input.points)
    expect(trace.originCount).toBe(1)
    expect(trace.preludeCount).toBe(0)
    expect(trace.phases).toEqual(expect.arrayContaining(['primary', 'points', 'edges', 'label', 'retreat', 'background']))
    expect(new Set(trace.geometries)).toEqual(new Set([`formation-${input.zodiac}`]))

    await page.getByRole('button', { name: '星图', exact: true }).click()
    const mapField = page.locator('.calibration-star-map [data-birth-constellation-field="true"]')
    await expect(mapField).toHaveAttribute('data-geometry-id', `formation-${input.zodiac}`)
    expect(await mapField.locator('.birth-constellation-stars circle').count()).toBe(input.points)
  })
}
