import { create } from 'zustand'
import type { ThemeMode } from '@/types'
import { updateTheme as apiUpdateTheme, getMe } from '@/lib/api'

const ALL_COLORS = ['gold', 'blue', 'green', 'purple', 'rose', 'ocean'] as const
export type ThemeColor = typeof ALL_COLORS[number]

function applyTheme(mode: ThemeMode, color: ThemeColor) {
  const effective = mode === 'system' ? 'light' : mode
  document.documentElement.setAttribute('data-theme', effective)
  document.documentElement.setAttribute('data-color', color)
}

interface ThemeState {
  mode: ThemeMode
  color: ThemeColor
  savedMode: ThemeMode
  savedColor: ThemeColor
  loaded: boolean
  previewMode: (mode: ThemeMode) => void
  previewColor: (color: ThemeColor) => void
  save: () => Promise<void>
  discard: () => void
  loadFromProfile: () => Promise<void>
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  mode: 'dark',
  color: 'gold',
  savedMode: 'dark',
  savedColor: 'gold',
  loaded: false,

  loadFromProfile: async () => {
    try {
      const profile: any = await getMe()
      const mode = (profile.themeMode as ThemeMode) || 'dark'
      const color = (profile.themeColor as ThemeColor) || 'gold'
      applyTheme(mode, color)
      localStorage.setItem('theme-mode', mode)
      localStorage.setItem('theme-color', color)
      set({ mode, color, savedMode: mode, savedColor: color, loaded: true })
    } catch {
      const mode = (localStorage.getItem('theme-mode') as ThemeMode) || 'dark'
      const color = (localStorage.getItem('theme-color') as ThemeColor) || 'gold'
      applyTheme(mode, color)
      set({ mode, color, savedMode: mode, savedColor: color, loaded: true })
    }
  },

  previewMode: (mode: ThemeMode) => {
    const { color } = get()
    applyTheme(mode, color)
    set({ mode })
  },

  previewColor: (color: ThemeColor) => {
    const { mode } = get()
    applyTheme(mode, color)
    set({ color })
  },

  save: async () => {
    const { mode, color } = get()
    localStorage.setItem('theme-mode', mode)
    localStorage.setItem('theme-color', color)
    await apiUpdateTheme(mode, color)
    set({ savedMode: mode, savedColor: color })
  },

  discard: () => {
    const { savedMode, savedColor } = get()
    applyTheme(savedMode, savedColor)
    set({ mode: savedMode, color: savedColor })
  },
}))
