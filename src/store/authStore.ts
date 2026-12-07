import { create } from 'zustand'
import type { AuthState, LoginResponse, User } from '@/types'
import { logout as apiLogout } from '@/lib/api'

const PLANT_DEFAULTS_VERSION = '2026-11-headquarters-default'

function defaultPlantId(user: User): string | null {
  const plants = user.plants || []
  if (user.primaryPlantId && plants.some((plant) => plant.id === user.primaryPlantId)) return user.primaryPlantId
  if (user.allPlants) {
    const headquarters = plants.find((plant) => plant.isHeadquarters)
    if (headquarters) return headquarters.id
    return 'all'
  }
  return plants[0]?.id || null
}

function resolveActivePlant(user: User | null, current: string | null): string | null {
  if (!user) return null
  const plants = user.plants || []
  if (current && current !== 'all' && (user.allPlants || plants.some((plant) => plant.id === current))) return current
  if (current === 'all' && user.allPlants) return 'all'
  return defaultPlantId(user)
}

function loadFromStorage(): Partial<AuthState> {
  if (typeof window === 'undefined') return {}
  try {
    const accessToken = localStorage.getItem('accessToken')
    const refreshToken = localStorage.getItem('refreshToken')
    const user = localStorage.getItem('user')
    const parsedUser = user ? JSON.parse(user) as User : null
    let activePlantId = localStorage.getItem('activePlantId')
    if (localStorage.getItem('plantDefaultsVersion') !== PLANT_DEFAULTS_VERSION) {
      activePlantId = null
      localStorage.removeItem('activePlantId')
      localStorage.setItem('plantDefaultsVersion', PLANT_DEFAULTS_VERSION)
    }
    return {
      accessToken,
      refreshToken,
      user: parsedUser,
      isAuthenticated: !!accessToken,
      activePlantId: resolveActivePlant(parsedUser, activePlantId),
    }
  } catch {
    return {}
  }
}

const SUPER_ADMIN_SLUG = 'system-admin'
const RBAC_PERMISSION = 'RBAC_MANAGE'

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  accessToken: null,
  refreshToken: null,
  isAuthenticated: false,
  activePlantId: null,
  ...loadFromStorage(),

  setAuth: (data: LoginResponse) => {
    const activePlantId = resolveActivePlant(data.user, null)
    localStorage.setItem('accessToken', data.accessToken)
    localStorage.setItem('refreshToken', data.refreshToken)
    localStorage.setItem('user', JSON.stringify(data.user))
    if (activePlantId) localStorage.setItem('activePlantId', activePlantId)
    else localStorage.removeItem('activePlantId')
    set({ user: data.user, accessToken: data.accessToken, refreshToken: data.refreshToken, isAuthenticated: true, activePlantId })
  },

  setTokens: (accessToken: string, refreshToken: string) => {
    localStorage.setItem('accessToken', accessToken)
    localStorage.setItem('refreshToken', refreshToken)
    set({ accessToken, refreshToken })
  },

  setActivePlant: (plantId: string | null) => {
    if (plantId) localStorage.setItem('activePlantId', plantId)
    else localStorage.removeItem('activePlantId')
    set({ activePlantId: plantId })
  },

  logout: async () => {
    try {
      await apiLogout()
    } catch {
    } finally {
      localStorage.removeItem('accessToken')
      localStorage.removeItem('refreshToken')
      localStorage.removeItem('user')
      localStorage.removeItem('activePlantId')
      set({ user: null, accessToken: null, refreshToken: null, isAuthenticated: false, activePlantId: null })
    }
  },

  can: (permission: string) => {
    const state = get()
    const perms = state.user?.permissions ?? []
    if (perms.includes('ALL_ACCESS') || perms.includes('SYSTEM_ADMIN')) return true
    return perms.includes(permission)
  },

  canManageRBAC: () => {
    const state = get()
    const perms = state.user?.permissions ?? []
    return perms.includes(RBAC_PERMISSION) || perms.includes('SYSTEM_ADMIN')
  },

  hasModuleAccess: (modulePrefix: string) => {
    const state = get()
    const perms = state.user?.permissions ?? []
    if (perms.includes('ALL_ACCESS') || perms.includes('SYSTEM_ADMIN')) return true
    return perms.some((p) => p.startsWith(modulePrefix + '_'))
  },

  isSuperAdmin: () => {
    const state = get()
    return state.user?.roleSlug === SUPER_ADMIN_SLUG
  },
}))

// Fired by the api refresh interceptor with a fresh /auth/me profile so a
// role/permission change reaches an open session without a re-login.
if (typeof window !== 'undefined') {
  window.addEventListener('auth:user-updated', ((e: Event) => {
    const detail = (e as CustomEvent).detail as User | undefined
    if (detail) {
      const activePlantId = resolveActivePlant(detail, useAuthStore.getState().activePlantId)
      if (activePlantId) localStorage.setItem('activePlantId', activePlantId)
      useAuthStore.setState({ user: detail, activePlantId })
    }
  }) as EventListener)

  window.addEventListener('auth:logout', () => {
    useAuthStore.setState({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
      activePlantId: null,
    })
  })
}
