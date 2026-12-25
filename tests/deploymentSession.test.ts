import assert from 'node:assert/strict'
import {
  buildLastDeploymentSession,
  canRollbackLastDeployment,
  describeLastDeploymentSessionContext,
  formatLastDeploymentSummary,
  isLastDeploymentSessionForProfile,
} from '../src/lib/deploymentSession'

{
  const session = buildLastDeploymentSession({
    profilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
    backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
    exportedModCount: 42,
    loadOrderName: 'Party Setup',
    loadOrderSignature: 'mod-a\nmod-b',
    deployedAt: 1718800000000,
  })

  assert.equal(session.profilePath, 'C:\\Profiles\\Public\\modsettings.lsx')
  assert.equal(session.backupPath, 'C:\\Profiles\\Public\\modsettings.lsx.123.bak')
  assert.equal(session.exportedModCount, 42)
  assert.equal(session.loadOrderName, 'Party Setup')
  assert.equal(session.loadOrderSignature, 'mod-a\nmod-b')
  assert.equal(session.deployedAt, 1718800000000)
}

{
  assert.equal(
    canRollbackLastDeployment({
      profilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
      exportedModCount: 10,
      loadOrderName: 'Example',
      loadOrderSignature: 'mod-a',
      deployedAt: 1718800000000,
    }),
    true,
  )

  assert.equal(
    canRollbackLastDeployment({
      profilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      backupPath: '',
      exportedModCount: 10,
      loadOrderName: 'Example',
      loadOrderSignature: 'mod-a',
      deployedAt: 1718800000000,
    }),
    false,
  )

  assert.equal(
    canRollbackLastDeployment({
      profilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
      exportedModCount: 10,
      loadOrderName: 'Example',
      loadOrderSignature: 'mod-a',
      deployedAt: Number.NaN,
    }),
    false,
  )
}

{
  assert.equal(
    canRollbackLastDeployment({
      profilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
      exportedModCount: 10,
      loadOrderName: 'Example',
      loadOrderSignature: 'mod-a',
      deployedAt: Date.now() + 60_000,
    }),
    false,
  )
}

{
  const summary = formatLastDeploymentSummary({
    profilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
    backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
    exportedModCount: 3,
    loadOrderName: 'Coop',
    loadOrderSignature: 'mod-a\nmod-b\nmod-c',
    deployedAt: 1718800000000,
  })

  assert.equal(summary.includes('Coop'), true)
  assert.equal(summary.includes('3'), true)
  assert.equal(summary.includes('Public'), true)
}

{
  const session = buildLastDeploymentSession({
    profilePath: '  C:\\Profiles\\Public\\modsettings.lsx  ',
    backupPath: '  C:\\Profiles\\Public\\modsettings.lsx.123.bak  ',
    exportedModCount: 0,
    loadOrderName: '  Imported Order  ',
    loadOrderSignature: '  mod-a  \nmod-b  ',
    deployedAt: 1718800000000,
  })

  assert.equal(session.exportedModCount, 0)
  assert.equal(session.loadOrderName, 'Imported Order')
  assert.equal(session.loadOrderSignature, 'mod-a\nmod-b')
  assert.equal(canRollbackLastDeployment(session), true)
}

{
  assert.equal(formatLastDeploymentSummary(null), '还没有成功部署记录')
}

{
  const summary = formatLastDeploymentSummary({
    profilePath:
      "  C:\\Users\\Player\\AppData\\Local\\Larian Studios\\Baldur's Gate 3\\PlayerProfiles\\Public\\modsettings.lsx  ",
    backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
    exportedModCount: 7,
    loadOrderName: '   ',
    loadOrderSignature: 'mod-a',
    deployedAt: 1718800000000,
  })

  assert.equal(summary, 'Public · 当前顺序 · 7 个模组')
}

{
  const summary = formatLastDeploymentSummary({
    profilePath: 'modsettings.lsx',
    backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
    exportedModCount: Number.NaN,
    loadOrderName: 'Fallback Test',
    loadOrderSignature: 'mod-a',
    deployedAt: 1718800000000,
  })

  assert.equal(summary, '未知 Profile · Fallback Test · 模组数未知')
}

{
  const session = buildLastDeploymentSession({
    profilePath: ' /tmp/bg3/profile/modsettings.lsx ',
    backupPath: ' /tmp/bg3/profile/modsettings.lsx.123.bak ',
    exportedModCount: -4.8,
    loadOrderName: '  Stable Order  ',
    loadOrderSignature: '  MOD-A  \n  mod-b  ',
    deployedAt: 1718800000000,
  })

  assert.equal(session.exportedModCount, 0)
  assert.equal(session.loadOrderSignature, 'mod-a\nmod-b')
}

{
  const summary = formatLastDeploymentSummary({
    profilePath: 'C:\\Profiles\\modsettings.lsx',
    backupPath: 'C:\\Profiles\\modsettings.lsx.123.bak',
    exportedModCount: -1,
    loadOrderName: 'Weird Count',
    loadOrderSignature: 'mod-a',
    deployedAt: 1718800000000,
  })

  assert.equal(summary, 'Profiles · Weird Count · 模组数未知')
}

{
  assert.equal(
    isLastDeploymentSessionForProfile(
      {
        profilePath: ' C:/Profiles/Public/modsettings.lsx ',
        backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
        exportedModCount: 3,
        loadOrderName: 'Same',
        loadOrderSignature: 'mod-a',
        deployedAt: 1718800000000,
      },
      'c:\\profiles\\public\\modsettings.lsx',
    ),
    true,
  )

  assert.equal(
    isLastDeploymentSessionForProfile(
      {
        profilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
        backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
        exportedModCount: 3,
        loadOrderName: 'Same',
        loadOrderSignature: 'mod-a',
        deployedAt: 1718800000000,
      },
      'C:\\Profiles\\Honour\\modsettings.lsx',
    ),
    false,
  )
}

{
  assert.equal(
    isLastDeploymentSessionForProfile(
      {
        profilePath: 'C:\\Profiles\\Public\\modsettings.lsx\\',
        backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
        exportedModCount: 3,
        loadOrderName: 'Same',
        loadOrderSignature: 'mod-a',
        deployedAt: 1718800000000,
      },
      'C:/Profiles/Public/modsettings.lsx',
    ),
    true,
  )
}

{
  assert.equal(
    isLastDeploymentSessionForProfile(
      {
        profilePath: 'C:\\Profiles\\Public\\',
        backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
        exportedModCount: 3,
        loadOrderName: 'Directory Session',
        loadOrderSignature: 'mod-a',
        deployedAt: 1718800000000,
      },
      'C:\\Profiles\\Public\\modsettings.lsx',
    ),
    true,
  )
}

{
  assert.equal(
    isLastDeploymentSessionForProfile(
      {
        profilePath: 'C:\\Profiles\\Public\\profile8.lsx',
        backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
        exportedModCount: 3,
        loadOrderName: 'Wrong Filename',
        loadOrderSignature: 'mod-a',
        deployedAt: 1718800000000,
      },
      'C:\\Profiles\\Public\\modsettings.lsx',
    ),
    false,
  )
}

{
  assert.equal(
    canRollbackLastDeployment({
      profilePath: 'C:\\Profiles\\Public\\',
      backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
      exportedModCount: 10,
      loadOrderName: 'Directory Session',
      loadOrderSignature: 'mod-a',
      deployedAt: 1718800000000,
    }),
    true,
  )
}

{
  assert.equal(
    canRollbackLastDeployment({
      profilePath: 'C:\\Profiles\\Public\\profile8.lsx',
      backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
      exportedModCount: 10,
      loadOrderName: 'Wrong Filename',
      loadOrderSignature: 'mod-a',
      deployedAt: 1718800000000,
    }),
    false,
  )
}

{
  const context = describeLastDeploymentSessionContext({
    session: {
      profilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
      exportedModCount: 3,
      loadOrderName: 'Same',
      loadOrderSignature: 'mod-a',
      deployedAt: 1718800000000,
    },
    currentProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
  })

  assert.equal(context.tone, 'ok')
  assert.match(context.detail, /当前选中的 Public 一致/)
}

{
  const context = describeLastDeploymentSessionContext({
    session: {
      profilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
      exportedModCount: 3,
      loadOrderName: 'Same',
      loadOrderSignature: 'mod-a',
      deployedAt: 1718800000000,
    },
    currentProfilePath: 'C:\\Profiles\\Honour\\modsettings.lsx',
  })

  assert.equal(context.tone, 'warning')
  assert.match(context.detail, /已禁止直接回滚最近部署/)
}

{
  const context = describeLastDeploymentSessionContext({
    session: {
      profilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
      exportedModCount: 3,
      loadOrderName: 'Same',
      loadOrderSignature: 'mod-a',
      deployedAt: Date.now() + 60_000,
    },
    currentProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
  })

  assert.equal(context.tone, 'warning')
  assert.match(context.title, /记录无效|记录异常/)
  assert.doesNotMatch(context.detail, /可以安全使用“回滚最近部署”/)
}

{
  const summary = formatLastDeploymentSummary({
    profilePath:
      "  C:\\Users\\Player\\AppData\\Local\\Larian Studios\\Baldur's Gate 3\\PlayerProfiles\\Public\\  ",
    backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
    exportedModCount: 5,
    loadOrderName: 'Folder Path',
    loadOrderSignature: 'mod-a',
    deployedAt: 1718800000000,
  })

  assert.equal(summary, 'Public · Folder Path · 5 个模组')
}

{
  const summary = formatLastDeploymentSummary({
    profilePath: 'C:\\Profiles\\Public\\profile8.lsx',
    backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
    exportedModCount: 5,
    loadOrderName: 'Wrong Filename',
    loadOrderSignature: 'mod-a',
    deployedAt: 1718800000000,
  })

  assert.equal(summary, 'Public（路径异常） · Wrong Filename · 5 个模组')
}

{
  const context = describeLastDeploymentSessionContext({
    session: {
      profilePath: 'C:\\Profiles\\Public\\',
      backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
      exportedModCount: 3,
      loadOrderName: 'Directory Session',
      loadOrderSignature: 'mod-a',
      deployedAt: 1718800000000,
    },
    currentProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
  })

  assert.equal(context.tone, 'ok')
  assert.match(context.detail, /当前选中的 Public 一致/)
}

{
  const context = describeLastDeploymentSessionContext({
    session: {
      profilePath: 'C:\\Profiles\\Public\\profile8.lsx',
      backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
      exportedModCount: 3,
      loadOrderName: 'Wrong Filename',
      loadOrderSignature: 'mod-a',
      deployedAt: 1718800000000,
    },
    currentProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
  })

  assert.equal(context.tone, 'warning')
  assert.match(context.title, /记录无效|记录异常/)
  assert.match(context.detail, /路径|modsettings/i)
}
