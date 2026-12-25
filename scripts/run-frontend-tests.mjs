import { readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

function run(command, args) {
  const result = spawnSync(command, args, {
    stdio: 'inherit',
  })
  if (result.error) {
    console.error(result.error)
    process.exit(1)
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1)
  }
}

const tests = readdirSync('tests')
  .filter((file) => file.endsWith('.test.ts'))
  .sort()

for (const test of tests) {
  if (process.platform === 'win32') {
    run('cmd.exe', ['/d', '/s', '/c', `pnpm exec jiti tests/${test}`])
  } else {
    run('pnpm', ['exec', 'jiti', `tests/${test}`])
  }
}
