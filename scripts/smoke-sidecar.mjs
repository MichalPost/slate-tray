import { spawn } from 'node:child_process'
import { access } from 'node:fs/promises'
import { constants } from 'node:fs'
import { join } from 'node:path'

const sidecarPath = join(
  process.cwd(),
  'src-tauri',
  'binaries',
  'bg3mm-sidecar-x86_64-pc-windows-msvc.exe',
)

await access(sidecarPath, constants.X_OK)

const child = spawn(sidecarPath, {
  cwd: join(process.cwd(), 'src-tauri', 'binaries'),
  stdio: ['pipe', 'pipe', 'pipe'],
  windowsHide: true,
})

let stdout = ''
let stderr = ''
let settled = false

const timeout = setTimeout(() => {
  fail(`Timed out waiting for sidecar response. stdout=${stdout} stderr=${stderr}`)
}, 10000)

child.stdout.on('data', (chunk) => {
  stdout += chunk.toString()
  const line = stdout
    .split(/\r?\n/)
    .map((value) => value.trim())
    .find(Boolean)
  if (!line || settled) return

  try {
    const response = JSON.parse(line)
    if (response.success !== false || typeof response.error !== 'string') {
      fail(`Unexpected sidecar smoke response: ${line}`)
      return
    }
    if (!response.error.includes('pak_path') && !response.error.includes('required')) {
      fail(`Sidecar responded, but not with the expected validation error: ${line}`)
      return
    }
    settled = true
    clearTimeout(timeout)
    child.kill()
    console.log('Sidecar smoke test passed')
  } catch (error) {
    fail(`Invalid JSON from sidecar: ${line}\n${error}`)
  }
})

child.stderr.on('data', (chunk) => {
  stderr += chunk.toString()
})

child.on('error', (error) => fail(`Failed to start sidecar: ${error}`))
child.on('exit', (code) => {
  if (!settled) {
    fail(`Sidecar exited before responding. code=${code} stdout=${stdout} stderr=${stderr}`)
  }
})

child.stdin.write(JSON.stringify({ command: 'validate_pak', args: {} }) + '\n')

function fail(message) {
  if (settled) return
  settled = true
  clearTimeout(timeout)
  child.kill()
  console.error(message)
  process.exit(1)
}
