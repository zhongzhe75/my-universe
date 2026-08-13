import { expect, test, type Page } from '@playwright/test'

async function createUniverseWithStarWishField(page: Page) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.getByTestId('create-universe').click()
  await page.getByTestId('owner-name').fill('塑形者')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('birth-month').fill('8')
  await page.getByTestId('birth-day').fill('25')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('gender-female').click()
  await page.getByTestId('confirm-owner').click()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 6_000 })
  await page.evaluate(() => {
    const key = 'my-universe.snapshot.v1'
    const snapshot = JSON.parse(localStorage.getItem(key) ?? '{}')
    const now = new Date().toISOString()
    snapshot.starWishState.initializedAt = now
    snapshot.starWishState.initializedLocalDate = now.slice(0, 10)
    snapshot.milestones = { achieved: [{ id: 'STAR_WISH_FIELD_ESTABLISHED', establishedAt: now }], pending: [] }
    localStorage.setItem(key, JSON.stringify(snapshot))
  })
  await page.reload()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 6_000 })
}

test('Star Wish Field naturally leads to spectrum and three persistent surface anchors', async ({ page }) => {
  await createUniverseWithStarWishField(page)
  await page.getByRole('button', { name: '检测到星体色谱尚未稳定。' }).click()
  await expect(page.getByTestId('spectrum-observation')).toBeVisible()
  const planet = page.locator('.spectrum-stage .planet-shell')
  const firstHue = await planet.evaluate((element) => element.style.getPropertyValue('--spectrum-primary-hue'))
  await page.getByRole('button', { name: '下一种光谱' }).click()
  await expect.poll(() => planet.evaluate((element) => element.style.getPropertyValue('--spectrum-primary-hue'))).not.toBe(firstHue)
  await page.getByTestId('keep-spectrum').click()
  let snapshot = await page.evaluate(() => JSON.parse(localStorage.getItem('my-universe.snapshot.v1') ?? '{}'))
  expect(snapshot.planetPersonalization.status).toBe('spectrum_stable')
  const spectrumId = snapshot.planetPersonalization.spectrum.spectrum.id

  await page.getByRole('button', { name: '尚未定义的地表区域。' }).click()
  await page.getByRole('button', { name: '海', exact: true }).click()
  await page.getByRole('button', { name: '森林', exact: true }).click()
  await page.getByRole('button', { name: '城市灯光', exact: true }).click()
  await expect(page.locator('.surface-preview .planet-shell')).toHaveAttribute('data-surface-motifs', 'ocean,forest,city_lights')
  const previewFeatures = page.locator('.surface-preview [data-sphere-feature^="motif-"]')
  await expect(previewFeatures).toHaveCount(3)
  const projectedMotifs = await previewFeatures.evaluateAll((features) => features.map((feature) => ({
    type: feature.getAttribute('data-feature-type'),
    latitude: feature.getAttribute('data-latitude'),
    longitude: feature.getAttribute('data-longitude'),
    depth: feature.getAttribute('data-projection-depth'),
  })))
  expect(projectedMotifs.map((item) => item.type)).toEqual(['ocean', 'forest', 'city_lights'])
  expect(projectedMotifs.every((item) => item.latitude && item.longitude && item.depth)).toBe(true)
  await page.getByTestId('keep-surface').click()
  snapshot = await page.evaluate(() => JSON.parse(localStorage.getItem('my-universe.snapshot.v1') ?? '{}'))
  expect(snapshot.planetPersonalization.status).toBe('surface_anchored')
  expect(snapshot.planetLocations.filter((item: { kind: string }) => item.kind === 'surface_anchor')).toHaveLength(3)

  await page.getByRole('button', { name: '观测海地表锚点' }).click()
  await expect(page.getByTestId('anchor-detail')).toBeVisible()
  await page.getByRole('button', { name: '为这里命名' }).click()
  await page.getByRole('textbox', { name: '地点名称' }).fill('摸鱼海')
  await page.getByRole('button', { name: '保存名称' }).click()
  await page.reload()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 6_000 })
  const restored = await page.evaluate(() => JSON.parse(localStorage.getItem('my-universe.snapshot.v1') ?? '{}'))
  expect(restored.planetPersonalization.spectrum.spectrum.id).toBe(spectrumId)
  expect(restored.planetLocations.find((item: { motifId: string }) => item.motifId === 'ocean').localName).toBe('摸鱼海')
})

test('zero Surface Motifs remains a valid unknown surface state', async ({ page }) => {
  await createUniverseWithStarWishField(page)
  await page.getByRole('button', { name: '检测到星体色谱尚未稳定。' }).click()
  await page.getByRole('button', { name: '保留当前状态' }).click()
  await page.getByRole('button', { name: '尚未定义的地表区域。' }).click()
  await expect(page.getByTestId('keep-surface')).toHaveText('保持未知地表')
  await page.getByTestId('keep-surface').click()
  const snapshot = await page.evaluate(() => JSON.parse(localStorage.getItem('my-universe.snapshot.v1') ?? '{}'))
  expect(snapshot.planetPersonalization.status).toBe('surface_anchored')
  expect(snapshot.planetPersonalization.surfaceMotifs).toEqual([])
  expect(snapshot.planetLocations.filter((item: { kind: string }) => item.kind === 'surface_anchor')).toEqual([])
  await expect(page.getByRole('button', { name: '当前地表保持未知' })).toBeVisible()
})
