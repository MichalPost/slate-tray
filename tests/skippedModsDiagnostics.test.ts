import assert from 'node:assert/strict'
import { buildSkippedModsDiagnostics } from '../src/lib/skippedModsDiagnostics'

{
  const diagnostics = buildSkippedModsDiagnostics([])

  assert.equal(diagnostics.summary, '当前没有被跳过的模组文件。')
  assert.equal(diagnostics.report.includes('文件列表：\n- 无'), true)
}

{
  const diagnostics = buildSkippedModsDiagnostics([
    { fileName: 'BrokenMeta.pak', reason: 'Invalid meta.lsx' },
    { fileName: 'LockedFile.pak', reason: 'Access denied while parsing pak' },
  ])

  assert.equal(diagnostics.summary, '共有 2 个 .pak 文件未能加载，它们不会出现在当前模组列表中。')
  assert.equal(
    diagnostics.suggestions.some((item) => item.includes('meta.lsx')),
    true,
  )
  assert.equal(
    diagnostics.suggestions.some((item) => item.includes('权限')),
    true,
  )
  assert.equal(diagnostics.report.includes('BrokenMeta.pak: Invalid meta.lsx'), true)
  assert.equal(diagnostics.report.includes('LockedFile.pak: Access denied while parsing pak'), true)
}
