import { execSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const includeBuild = process.argv.includes('--with-build')

const commands = [
  'bun test ./src',
  'bun run sidecar:build',
  'bun run sidecar:smoke',
  'bun run test:tauri',
]

if (includeBuild) {
  commands.push('bun run tauri:build')
}

for (const command of commands) {
  console.log(`\n==> 执行校验步骤: ${command}`)
  execSync(command, { stdio: 'inherit' })
}

if (includeBuild) {
  const bundleRoot = join(process.cwd(), 'src-tauri', 'target', 'release', 'bundle')
  if (!existsSync(bundleRoot)) {
    throw new Error(`未找到安装包输出目录: ${bundleRoot}`)
  }
  const nsisDir = join(bundleRoot, 'nsis')
  const msiDir = join(bundleRoot, 'msi')
  const nsisFiles = existsSync(nsisDir) ? readdirSync(nsisDir).filter((f) => f.endsWith('.exe')) : []
  const msiFiles = existsSync(msiDir) ? readdirSync(msiDir).filter((f) => f.endsWith('.msi')) : []
  console.log(`==> NSIS 安装包: ${nsisFiles.join(', ') || '无'}`)
  console.log(`==> WiX MSI 安装包: ${msiFiles.join(', ') || '无'}`)
  if (nsisFiles.length === 0 && msiFiles.length === 0) {
    throw new Error('构建完成但未生成任何 .exe 或 .msi Windows 安装包')
  }
}

console.log('\n==> BG3模组管理器 v3.0 全链路发布校验通过！')
