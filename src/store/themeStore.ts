import { create } from 'zustand'
import type { ThemeMode } from '@/types'

const STORAGE_KEY = 'theme-mode'

function getSystemPref(): 'dark' | 'light' {
  if (typeof window === 'undefined') return 'dark'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function getStoredMode(): ThemeMode {
  if (typeof window === 'undefined') return 'dark'
  return (localStorage.getItem(STORAGE_KEY) as ThemeMode) || 'dark'
}

function applyTheme(mode: ThemeMode) {
  const effective = mode === 'system' ? getSystemPref() : mode
  document.documentElement.setAttribute('data-theme', effective)
}

function listenSystem(callback: () => void) {
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  mq.addEventListener('change', callback)
  return () => mq.removeEventListener('change', callback)
}

interface ThemeState {
  mode: ThemeMode
  setMode: (mode: ThemeMode) => void
}

export const useThemeStore = create<ThemeState>((set, get) => {
  const initial = getStoredMode()
  let unsubscribe: (() => void) | null = null

  if (typeof window !== 'undefined') {
    applyTheme(initial)
    if (initial === 'system') {
      const handler = () => applyTheme('system')
      unsubscribe = listenSystem(handler)
    }
  }

  return {
    mode: initial,
    setMode: (mode: ThemeMode) => {
      localStorage.setItem(STORAGE_KEY, mode)
      applyTheme(mode)
      if (unsubscribe) {
        unsubscribe()
        unsubscribe = null
      }
      if (mode === 'system') {
        const handler = () => applyTheme('system')
        unsubscribe = listenSystem(handler)
      }
      set({ mode })
    },
  }
})
