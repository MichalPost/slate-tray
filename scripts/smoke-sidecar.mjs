import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const binariesDir = join(process.cwd(), 'src-tauri', 'binaries')
const sidecarExe = join(binariesDir, 'bg3mm-sidecar-x86_64-pc-windows-msvc.exe')

if (!existsSync(sidecarExe)) {
  throw new Error(`未找到已构建的 Sidecar 可执行文件: ${sidecarExe}，请先运行 bun run sidecar:build`)
}

function invokeSidecarLine(proc, payload) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Sidecar 命令响应超时: ${payload.command}`))
    }, 10000)

    const onData = (chunk) => {
      const lines = chunk.toString('utf8').split(/\r?\n/).filter(Boolean)
      if (lines.length === 0) return
      clearTimeout(timer)
      proc.stdout.off('data', onData)
      try {
        resolve(JSON.parse(lines[0]))
      } catch (err) {
        reject(err)
      }
    }

    proc.stdout.on('data', onData)
    proc.stdin.write(`${JSON.stringify(payload)}\n`)
  })
}

const child = spawn(sidecarExe, [], {
  cwd: binariesDir,
  stdio: ['pipe', 'pipe', 'pipe'],
})

try {
  // 1. 验证 LSLib 路径校验
  const pakRes = await invokeSidecarLine(child, { command: 'validate_pak', args: {} })
  if (pakRes.success !== false || !String(pakRes.error || '').includes('pak_path')) {
    throw new Error(`validate_pak 冒烟返回不符合预期: ${JSON.stringify(pakRes)}`)
  }

  // 2. 验证 SharpCompress 多格式压缩包路由
  const arcRes = await invokeSidecarLine(child, { command: 'inspect_archive', args: {} })
  if (arcRes.success !== false || !String(arcRes.error || '').includes('archive_path')) {
    throw new Error(`inspect_archive 冒烟返回不符合预期: ${JSON.stringify(arcRes)}`)
  }

  console.log('==> Sidecar 冒烟测试通过 (LSLib + SharpCompress 双引擎已就绪)')
} finally {
  child.stdin.end()
  child.kill()
}
