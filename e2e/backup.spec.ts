import { expect, test, type Download, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const mimeType = 'application/vnd.my-universe.backup+json'

async function enterFreshUniverse(page: Page) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.getByTestId('create-universe').click()
  await page.getByTestId('owner-name').fill('Aster')
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByRole('button', { name: '继续' }).click()
  await page.getByTestId('gender-female').click()
  await page.getByTestId('confirm-owner').click()
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 6_000 })
}

async function waitForPlanet(page: Page) {
  await expect(page.getByTestId('planet-view')).toBeVisible({ timeout: 6_000 })
}

async function seedRichUniverse(page: Page, legacyCompletion = 16.5) {
  await page.evaluate((importedLegacyCompletion) => {
    const key = 'my-universe.snapshot.v1'
    const snapshot = JSON.parse(localStorage.getItem(key) ?? '{}')
    const localDate = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
    const now = new Date().toISOString()
    snapshot.schemaVersion = 7
    snapshot.app.hasCompletedIntro = true
    snapshot.app.openCount = 23
    snapshot.app.developerMode = false
    snapshot.app.debugDateOverride = null
    snapshot.app.pendingRestoreConnection = false
    snapshot.backup = { formatVersion: 1, lastBackupExportAt: null, lastBackupImportAt: null, safetyBackupCount: 0 }
    snapshot.calibration = {
      status: 'completed', currentNodeIndex: 11, startedAt: now, completedAt: now, resultVersion: 1,
      answers: Array.from({ length: 12 }, (_, index) => ({
        nodeId: `node-${String(index + 1).padStart(2, '0')}`, optionId: 'b', value: 0.65, answeredAt: now,
      })),
      axisResults: [
        { axisId: 'structure', value: .65 }, { axisId: 'exploration', value: .65 }, { axisId: 'detail', value: .65 },
        { axisId: 'expression', value: .65 }, { axisId: 'connection', value: .65 }, { axisId: 'intuition', value: .65 },
      ],
    }
    snapshot.profile.traits = { structure: .65, exploration: .65, detail: .65, expression: .65, connection: .65, intuition: .65 }
    snapshot.universe.completion = importedLegacyCompletion
    snapshot.universe.stardust = 146
    snapshot.dailyObservations = [{
      id: `daily:${localDate}`, localDate, seed: 'historical-seed', engineVersion: 1,
      skyState: { starDensityModifier: 1.01, dustActivityModifier: 1.02, auroraModifier: 1.03, cloudDriftModifier: 1, distantLightModifier: 1, meteorActivityModifier: 1, atmospherePulseModifier: 1 },
      primarySignalId: 'history-signal', primarySignal: '过去的天象不会被新模板改写。', goodFor: [{ id: 'history-guidance', text: '让已经发生的内容留在原处。' }],
      sourceTraitIds: ['detail'], usedTemplateIds: ['history-signal'], generatedAt: now, firstViewedAt: now, completedAt: now,
    }]
    snapshot.celestialEvents = [{
      id: 'event:gift', observationId: `daily:${localDate}`, localDate, seed: 'gift-seed', type: 'gift_token', level: 'III', status: 'recovered',
      contentId: 'gift:archive', title: '一份补给（历史快照）', description: '生成时的内容已经固化。', redeemable: true,
      generatedAt: now, detectedAt: now, recoveredAt: now, redeemedAt: now,
    }, {
      id: 'event:artifact', observationId: `daily:${localDate}`, localDate, seed: 'artifact-seed', type: 'artifact', level: 'II', status: 'recovered',
      contentId: 'artifact:archive', title: '一片极光碎片', description: '保存在宇宙历史里的微光。', generatedAt: now, detectedAt: now, recoveredAt: now,
    }]
    snapshot.collections = {
      artifacts: [{ id: 'artifact:archive', eventId: 'event:artifact', title: '一片极光碎片', description: '保存在宇宙历史里的微光。', obtainedAt: now }],
      giftTokens: [{ id: 'gift:archive', eventId: 'event:gift', title: '一份补给（历史快照）', description: '生成时的内容已经固化。', redeemable: true, obtainedAt: now, redeemedAt: now }],
    }
    snapshot.milestones = {
      achieved: [
        { id: 'CALIBRATION_COMPLETE', value: 8.25, achievedAt: now },
        { id: 'FIRST_CELESTIAL_CYCLE', value: 16.5, achievedAt: now },
      ],
      pending: [],
    }
    localStorage.setItem(key, JSON.stringify(snapshot))
  }, legacyCompletion)
  await page.reload()
  await waitForPlanet(page)
}

async function openArchive(page: Page) {
  await page.locator('.universe-id-trigger').click()
  await expect(page.getByRole('heading', { name: '宇宙存档' })).toBeVisible()
}

async function exportBackup(page: Page): Promise<{ download: Download; buffer: Buffer; parsed: Record<string, any> }> {
  await openArchive(page)
  const downloadPromise = page.waitForEvent('download')
  await page.getByTestId('export-universe').click()
  const download = await downloadPromise
  const path = await download.path()
  if (!path) throw new Error('Playwright download path unavailable')
  const buffer = await readFile(path)
  return { download, buffer, parsed: JSON.parse(buffer.toString('utf8')) }
}

async function chooseBackup(page: Page, buffer: Buffer, name = '我的宇宙-archive.myuniverse') {
  if (!await page.getByTestId('backup-file-input').isVisible().catch(() => false)) await openArchive(page)
  await page.getByTestId('backup-file-input').setInputFiles({ name, mimeType, buffer })
}

async function confirmRestore(page: Page) {
  await expect(page.getByTestId('backup-preview')).toBeVisible()
  await page.getByTestId('confirm-restore').click()
}

test.beforeEach(async ({ page }) => {
  await enterFreshUniverse(page)
  await seedRichUniverse(page)
})

test('complete archive migration restores calibration, sky history, collections and stardust', async ({ page }) => {
  const backup = await exportBackup(page)
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.getByTestId('restore-from-start').click()
  await chooseBackup(page, backup.buffer)
  await expect(page.getByText('已形成结构').last()).toBeVisible()
  await confirmRestore(page)
  await expect(page.getByTestId('restore-connection')).toBeVisible()
  const restored = await page.evaluate(() => JSON.parse(localStorage.getItem('my-universe.snapshot.v1') ?? '{}'))
  expect(restored.calibration.status).toBe('completed')
  expect(restored.dailyObservations).toHaveLength(1)
  expect(restored.collections.artifacts).toHaveLength(1)
  expect(restored.collections.giftTokens[0].redeemedAt).toBeTruthy()
  expect(restored.universe.stardust).toBe(146)
  expect(restored.universe.legacyCompletion).toBe(16.5)
  expect(restored.universe).not.toHaveProperty('completion')
})

test('corrupted payload fails checksum and leaves the current universe unchanged', async ({ page }) => {
  const backup = await exportBackup(page)
  const before = await page.evaluate(() => localStorage.getItem('my-universe.snapshot.v1'))
  backup.parsed.payload.universe.stardust = 99999
  await chooseBackup(page, Buffer.from(JSON.stringify(backup.parsed)))
  await expect(page.getByText('存档似乎已经损坏或不完整。')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('my-universe.snapshot.v1'))).toBe(before)
})

test('restoring an older time point creates a safety backup before replacement', async ({ page }) => {
  const backup = await exportBackup(page)
  await page.evaluate(() => {
    const key = 'my-universe.snapshot.v1'
    const snapshot = JSON.parse(localStorage.getItem(key) ?? '{}')
    snapshot.universe.legacyCompletion = 41.25
    snapshot.universe.stardust = 500
    localStorage.setItem(key, JSON.stringify(snapshot))
  })
  await page.reload(); await waitForPlanet(page); await openArchive(page)
  await chooseBackup(page, backup.buffer)
  await confirmRestore(page)
  const result = await page.evaluate(() => ({
    current: JSON.parse(localStorage.getItem('my-universe.snapshot.v1') ?? '{}'),
    safety: JSON.parse(localStorage.getItem('my-universe.pre-import-backups.v1') ?? '[]'),
  }))
  expect(result.current.universe.legacyCompletion).toBe(16.5)
  expect(result.safety[0].snapshot.universe.legacyCompletion).toBe(41.25)
  expect(result.safety[0].snapshot.universe.stardust).toBe(500)
})

test('a simulated storage commit failure rolls back without leaving a partial universe', async ({ page }) => {
  const backup = await exportBackup(page)
  await page.evaluate(() => {
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key === 'my-universe.snapshot.v1' && value.includes('"pendingRestoreConnection":true')) throw new Error('simulated commit failure')
      return original.call(this, key, value)
    }
  })
  const before = await page.evaluate(() => localStorage.getItem('my-universe.snapshot.v1'))
  await chooseBackup(page, backup.buffer)
  await confirmRestore(page)
  await expect(page.getByText('无法恢复这个存档。')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('my-universe.snapshot.v1'))).toBe(before)
})

test('imported DailyObservation and private reward snapshots remain historically frozen', async ({ page }) => {
  const backup = await exportBackup(page)
  await page.evaluate(() => {
    const key = 'my-universe.snapshot.v1'
    const snapshot = JSON.parse(localStorage.getItem(key) ?? '{}')
    snapshot.dailyObservations[0].primarySignal = '新版模板临时文字'
    snapshot.celestialEvents[0].title = '新版私人配置标题'
    localStorage.setItem(key, JSON.stringify(snapshot))
  })
  await page.reload(); await waitForPlanet(page); await openArchive(page)
  await chooseBackup(page, backup.buffer)
  await confirmRestore(page)
  const restored = await page.evaluate(() => JSON.parse(localStorage.getItem('my-universe.snapshot.v1') ?? '{}'))
  expect(restored.dailyObservations[0].primarySignal).toBe('过去的天象不会被新模板改写。')
  expect(restored.celestialEvents[0].title).toBe('一份补给（历史快照）')
})

test('file interaction exposes the formal filename, MIME and Android-compatible picker filter', async ({ page }) => {
  const backup = await exportBackup(page)
  expect(backup.download.suggestedFilename()).toMatch(/^我的宇宙-\d{4}-\d{2}-\d{2}\.myuniverse$/)
  expect(backup.parsed.format).toBe('my-universe-backup')
  expect(backup.parsed.checksumAlgorithm).toBe('SHA-256')
  expect(await page.getByTestId('backup-file-input').getAttribute('accept')).toContain('.myuniverse')
})
