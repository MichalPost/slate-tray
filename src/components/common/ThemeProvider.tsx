import { useEffect, type ReactNode } from 'react'
import { ThemeProvider as NextThemesProvider, useTheme } from 'next-themes'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useSettingsStore } from '../../stores/settingsStore'

function ThemeSettingsSynchronizer() {
  const themeSetting = useSettingsStore((s) => s.settings.theme)
  const colorblind = useSettingsStore((s) => s.settings.enableColorblindSupport)
  const { setTheme } = useTheme()

  useEffect(() => {
    const mapped =
      themeSetting === 'light'
        ? 'light'
        : themeSetting === 'system'
          ? 'system'
          : 'dark'
    setTheme(mapped)
  }, [themeSetting, setTheme])

  useEffect(() => {
    const root = document.documentElement
    if (colorblind) {
      root.setAttribute('data-colorblind', 'true')
    } else {
      root.removeAttribute('data-colorblind')
    }
  }, [colorblind])

  return null
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem
      disableTransitionOnChange
      storageKey="bg3mm-theme"
    >
      <TooltipProvider delayDuration={200}>
        <ThemeSettingsSynchronizer />
        {children}
      </TooltipProvider>
    </NextThemesProvider>
  )
}
