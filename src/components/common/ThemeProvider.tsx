import { useEffect } from 'react'
import { useSettingsStore } from '../../stores/settingsStore'

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSettingsStore((s) => s.settings.theme)

  // 每次主题变化立即同步到 <html data-theme="...">
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  // 初始同步（store 加载前先用默认值，避免短暂无主题）
  if (typeof document !== 'undefined') {
    const current = document.documentElement.getAttribute('data-theme')
    if (!current) document.documentElement.setAttribute('data-theme', theme)
  }

  return <>{children}</>
}
