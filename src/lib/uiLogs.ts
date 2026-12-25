import type { LogEntry } from '../stores/uiStore'

const levelLabels: Record<LogEntry['level'], string> = {
  info: '信息',
  success: '成功',
  warning: '警告',
  error: '错误',
}

export function formatLogTimestamp(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString()
}

export function serializeLogs(logs: LogEntry[]) {
  return logs
    .map((log) => {
      const head = `[${formatLogTimestamp(log.timestamp)}] [${levelLabels[log.level]}] ${log.message}`
      return log.details ? `${head}\n${log.details}` : head
    })
    .join('\n\n')
}
