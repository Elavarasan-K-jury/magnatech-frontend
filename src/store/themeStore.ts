import { create } from 'zustand'
import type { ThemeMode } from '@/types'

const STORAGE_KEY = 'theme-mode'

function getStoredMode(): ThemeMode {
  if (typeof window === 'undefined') return 'light'
  try {
    const stored = localStorage.getItem(STORAGE_KEY) as ThemeMode
    if (stored === 'light' || stored === 'dark') return stored
  } catch {
  }
  return 'light'
}

function applyTheme(mode: ThemeMode) {
  const effective = mode === 'system' ? 'light' : mode
  document.documentElement.setAttribute('data-theme', effective)
}

interface ThemeState {
  mode: ThemeMode
  setMode: (mode: ThemeMode) => void
}

export const useThemeStore = create<ThemeState>((set) => {
  const initial = getStoredMode()

  if (typeof window !== 'undefined') {
    applyTheme(initial)
  }

  return {
    mode: initial,
    setMode: (mode: ThemeMode) => {
      localStorage.setItem(STORAGE_KEY, mode)
      applyTheme(mode)
      set({ mode })
    },
  }
})
