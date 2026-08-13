import { defineConfig, devices } from '@playwright/test'

const usesExternalServer = process.env.PLAYWRIGHT_EXTERNAL_SERVER === '1'
const visualRecording = process.env.VISUAL_RECORDING === '1' || process.env.PLANET_VISUAL_RECORDING === '1'

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: visualRecording ? 'on' : 'off',
    ...devices['Pixel 7'],
  },
  webServer: usesExternalServer ? undefined : {
    command: 'node node_modules/vite/bin/vite.js --mode test --host 127.0.0.1 --port 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
