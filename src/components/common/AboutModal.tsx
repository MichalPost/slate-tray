import { useEffect, useState } from 'react'
import { Modal } from './Modal'
import { settingsApi } from '../../api/tauri-api'
import { useUIStore } from '../../stores/uiStore'

export function AboutModal() {
  const { aboutOpen, closeAbout } = useUIStore()
  const [version, setVersion] = useState('2.0.0')

  useEffect(() => {
    if (aboutOpen) {
      settingsApi
        .getAppVersion()
        .then(setVersion)
        .catch(() => {})
    }
  }, [aboutOpen])

  return (
    <Modal title="关于 BG3 模组管理器" open={aboutOpen} onClose={closeAbout} width="max-w-sm">
      <div className="flex flex-col items-center gap-4 py-2">
        <div className="w-16 h-16 bg-accent rounded-xl flex items-center justify-center text-2xl font-bold text-accent-fg">
          BG3
        </div>
        <div className="text-center">
          <h2 className="text-lg font-semibold text-text">BG3 模组管理器</h2>
          <p className="text-sm text-text-muted">版本 {version}</p>
        </div>
        <p className="text-xs text-text-faint text-center leading-relaxed">
          基于 Tauri + React 的本地 BG3 模组管理器。
          <br />
          当前构建已针对本项目的工作流做了定制。
        </p>
      </div>
    </Modal>
  )
}
