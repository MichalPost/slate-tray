export function describeRecoveryOperationFeedback(input: {
  tone: 'muted' | 'warning' | 'ok'
  title: string
  detail: string
  recommendedAction:
    | 'none'
    | 'restore-last-deployed-order'
    | 'restore-latest-order-snapshot'
    | 'rollback-or-backup'
    | 'rebuild-recovery-chain'
}) {
  if (input.tone === 'ok' && input.recommendedAction === 'none') {
    return {
      level: 'success' as const,
      message: '当前界面顺序已回到可信状态。',
      followUpAction: 'none' as const,
    }
  }

  if (input.tone === 'ok' && input.recommendedAction === 'restore-latest-order-snapshot') {
    return {
      level: 'success' as const,
      message:
        '当前界面顺序已经和游戏实际顺序对齐；如果还想撤销更早之前的界面操作，可继续恢复最近顺序快照。',
      followUpAction: 'restore-latest-order-snapshot' as const,
    }
  }

  if (input.recommendedAction === 'restore-last-deployed-order') {
    return {
      level: 'warning' as const,
      message:
        '当前界面顺序仍不同于游戏实际顺序；如果目标是回到游戏当前正在使用的顺序，继续恢复最近已部署顺序最稳妥。',
      followUpAction: 'restore-last-deployed-order' as const,
    }
  }

  if (input.recommendedAction === 'restore-latest-order-snapshot') {
    return {
      level: 'warning' as const,
      message:
        '当前界面顺序仍已偏离最近恢复点；如果问题发生在刚才的导入、切换或批量调整之后，继续恢复最近顺序快照通常最直接。',
      followUpAction: 'restore-latest-order-snapshot' as const,
    }
  }

  if (input.recommendedAction === 'rollback-or-backup') {
    return {
      level: 'warning' as const,
      message:
        '当前恢复链路里还缺少可信的游戏侧锚点；建议继续回滚最近部署或恢复 modsettings 备份，先回到已知稳定状态。',
      followUpAction: 'rollback-or-backup' as const,
    }
  }

  if (input.recommendedAction === 'rebuild-recovery-chain') {
    return {
      level: 'warning' as const,
      message:
        '当前顺序大概率仍然正确，但恢复链还不完整；建议先创建一份备份，再重新导出到游戏补齐最近部署快照。',
      followUpAction: 'rebuild-recovery-chain' as const,
    }
  }

  return {
    level: input.tone === 'warning' ? ('warning' as const) : ('info' as const),
    message: input.detail,
    followUpAction: 'none' as const,
  }
}
