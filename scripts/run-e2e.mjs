import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { createServer } from 'vite'

const root = resolve(import.meta.dirname, '..')
process.env.VITE_MOTION_SCALE ??= '0.08'
const server = await createServer({
  root,
  mode: 'test',
  server: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
  },
})

let exitCode = 1
try {
  await server.listen()
  const playwrightCli = resolve(root, 'node_modules', '@playwright', 'test', 'cli.js')
  exitCode = await new Promise((resolveExit, reject) => {
    const child = spawn(process.execPath, [playwrightCli, 'test', ...process.argv.slice(2)], {
      cwd: root,
      env: { ...process.env, PLAYWRIGHT_EXTERNAL_SERVER: '1' },
      stdio: 'inherit',
    })
    child.once('error', reject)
    child.once('exit', (code) => resolveExit(code ?? 1))
  })
} finally {
  await server.close()
}

process.exitCode = exitCode
