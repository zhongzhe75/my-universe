import { expect, test, type Page } from '@playwright/test'

async function createLocalUniverse(page: Page) {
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
  await page.waitForFunction(() => Boolean((window as unknown as { __universeEncounterTest?: unknown }).__universeEncounterTest))
  await page.evaluate(() => (window as any).__universeEncounterTest.createRemote({ displayName: 'Blue', month: 3, day: 12 }))
}

async function local(page: Page) { return page.evaluate(() => (window as any).__universeEncounterTest.localSnapshot()) }
async function remote(page: Page) { return page.evaluate(() => (window as any).__universeEncounterTest.remoteSnapshot()) }

test.beforeEach(async ({ page }) => createLocalUniverse(page))

test('my galaxy is a planetary space and browser mode never pretends native success', async ({ page }) => {
  await page.getByRole('button', { name: '进入我的星系' }).click()
  await expect(page.getByRole('heading', { name: '我的星系' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '尚未发现其他宇宙' })).toBeVisible()
  await page.getByRole('button', { name: /发起相遇/ }).click()
  await expect(page.getByText('宇宙相遇需要在 Android APK 中使用。浏览器仅供协议模拟测试。')).toBeVisible()
})

test('simulation E2E 1: first encounter accepts a partner orbit on both devices', async ({ page }) => {
  const result = await page.evaluate(() => (window as any).__universeEncounterTest.encounter({ relationship: { kind: 'partner' } }))
  expect(result).toMatchObject({ status: 'completed', mode: 'new_relationship' })
  expect((await local(page)).peers[0].relationship).toMatchObject({ kind: 'partner', status: 'accepted' })
  expect((await remote(page)).peers[0].relationship).toMatchObject({ kind: 'partner', status: 'accepted' })
})

test('simulation E2E 2: decline leaves both galaxies clean', async ({ page }) => {
  const result = await page.evaluate(() => (window as any).__universeEncounterTest.encounter({ relationship: { kind: 'friend' }, accept: false }))
  expect(result.status).toBe('declined')
  expect((await local(page)).peers).toEqual([])
  expect((await remote(page)).peers).toEqual([])
})

test('simulation E2E 3: local remark is displayed locally and never reaches the peer', async ({ page }) => {
  await page.evaluate(() => (window as any).__universeEncounterTest.encounter({ relationship: { kind: 'bestie' } }))
  await page.evaluate(() => (window as any).__universeEncounterTest.setLocalRemark('825'))
  const a = await local(page); const b = await remote(page)
  expect(a.peers[0].localMetadata.localRemark).toBe('825')
  expect(b.peers[0].remoteProfile).not.toHaveProperty('localRemark')
  expect(b.peers[0].remoteProfile.displayName).toBe('Aster')
})

test('simulation E2E 4: a second encounter refreshes Planet Snapshot V3 and keeps the remark', async ({ page }) => {
  await page.evaluate(() => (window as any).__universeEncounterTest.encounter({ relationship: { kind: 'friend' } }))
  await page.evaluate(() => (window as any).__universeEncounterTest.setLocalRemark('蓝星'))
  await page.evaluate(() => (window as any).__universeEncounterTest.setRemoteDisplayName('Blue II'))
  const spectrum = await page.evaluate(() => (window as any).__universeEncounterTest.setRemoteSpectrum(1))
  const result = await page.evaluate(() => (window as any).__universeEncounterTest.encounter())
  expect(result.status).toBe('updated')
  expect((await local(page)).peers[0]).toMatchObject({
    lastReceivedRevision: spectrum.revision,
    remoteProfile: { displayName: 'Blue II', planet: { snapshotVersion: 3, spectrum: { id: spectrum.spectrumId } } },
    localMetadata: { localRemark: '蓝星' },
  })
})

test('simulation E2E 5: a withdrawn birthday is deleted by full snapshot replacement', async ({ page }) => {
  await page.evaluate(() => (window as any).__universeEncounterTest.encounter({ relationship: { kind: 'family' } }))
  expect((await local(page)).peers[0].remoteProfile.birthday).toEqual({ month: 3, day: 12 })
  await page.evaluate(() => (window as any).__universeEncounterTest.setRemotePublicSetting('birthday', false))
  await page.evaluate(() => (window as any).__universeEncounterTest.encounter())
  expect((await local(page)).peers[0].remoteProfile.birthday).toBeUndefined()
})

test('simulation E2E 6: relationship update requires acceptance on both repositories', async ({ page }) => {
  await page.evaluate(() => (window as any).__universeEncounterTest.encounter({ relationship: { kind: 'friend' } }))
  await page.evaluate(() => (window as any).__universeEncounterTest.updateRelationship({ kind: 'partner' }, true))
  expect((await local(page)).peers[0].relationship).toMatchObject({ kind: 'partner', revision: 2 })
  expect((await remote(page)).peers[0].relationship.kind).toBe('partner')
})

test('simulation E2E 7: copied Universe ID with a different installation is not added as a friend', async ({ page }) => {
  const result = await page.evaluate(() => (window as any).__universeEncounterTest.sameUniverseEncounter())
  expect(result).toMatchObject({ status: 'rejected', errorCode: 'same_universe' })
  expect((await local(page)).peers).toEqual([])
})

test('simulation E2E 8: interrupted commit resumes without a duplicate peer', async ({ page }) => {
  const interrupted = await page.evaluate(() => (window as any).__universeEncounterTest.interrupt('commit_interrupted'))
  expect(interrupted.status).toBe('interrupted')
  expect((await local(page)).encounters.pendingCommits).toHaveLength(1)
  expect(await page.evaluate(() => (window as any).__universeEncounterTest.resumePending())).toBe(true)
  expect((await local(page)).peers).toHaveLength(1)
  expect((await remote(page)).peers).toHaveLength(1)
})

test('simulation E2E 9: backup restores peer, remark, auth and galaxy with a new installation', async ({ page }) => {
  await page.evaluate(() => (window as any).__universeEncounterTest.encounter({ relationship: { kind: 'partner' } }))
  await page.evaluate(() => (window as any).__universeEncounterTest.setLocalRemark('825'))
  const result = await page.evaluate(() => (window as any).__universeEncounterTest.backupRoundTrip())
  expect(result.afterRestore).toBe(result.afterClear)
  expect(result.afterRestore).not.toBe(result.before)
  expect(result.snapshot.peers[0]).toMatchObject({ authState: 'verified', localMetadata: { localRemark: '825' } })
  expect(result.snapshot.peers[0].authentication.relationshipSecret).toBeTruthy()
  expect(result.snapshot.galaxy.peerOrbitOrder).toHaveLength(1)
})

test('simulation E2E 10: a restored relationship secret authenticates the next encounter', async ({ page }) => {
  await page.evaluate(() => (window as any).__universeEncounterTest.encounter({ relationship: { kind: 'friend' } }))
  await page.evaluate(() => (window as any).__universeEncounterTest.backupRoundTrip())
  await page.evaluate(() => (window as any).__universeEncounterTest.setRemoteDisplayName('Blue Restored'))
  const result = await page.evaluate(() => (window as any).__universeEncounterTest.encounter())
  expect(result.status).toBe('updated')
  expect((await local(page)).peers[0].remoteProfile.displayName).toBe('Blue Restored')
})

test('native lifecycle simulation gates BLE behind a validated APDU bootstrap', async ({ page }) => {
  const missing = await page.evaluate(() => (window as any).__universeEncounterTest.nativeLifecycleSimulation({ bootstrapValid: false }))
  expect(missing.readerReady).toBe(true)
  expect(missing.bleStarted).toBe(false)
  expect(missing.events).toEqual(['NFC_READER_ENABLED', 'NFC_TAG_DISCOVERED', 'ISODEP_CONNECTED', 'SELECT_AID_SENT', 'SELECT_AID_RESPONSE_RECEIVED', 'AID_VALIDATED', 'BOOTSTRAP_RECEIVED'])
  const valid = await page.evaluate(() => (window as any).__universeEncounterTest.nativeLifecycleSimulation())
  expect(valid.bleStarted).toBe(true)
  expect(valid.events.at(-1)).toBe('BLE_SCAN_STARTED')
})
