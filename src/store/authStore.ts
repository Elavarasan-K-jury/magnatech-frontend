import { create } from 'zustand'
import type { AuthState, LoginResponse } from '@/types'
import { logout as apiLogout } from '@/lib/api'

function loadFromStorage(): Partial<AuthState> {
  if (typeof window === 'undefined') return {}
  try {
    const accessToken = localStorage.getItem('accessToken')
    const refreshToken = localStorage.getItem('refreshToken')
    const user = localStorage.getItem('user')
    return {
      accessToken,
      refreshToken,
      user: user ? JSON.parse(user) : null,
      isAuthenticated: !!accessToken,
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
  ...loadFromStorage(),

  setAuth: (data: LoginResponse) => {
    localStorage.setItem('accessToken', data.accessToken)
    localStorage.setItem('refreshToken', data.refreshToken)
    localStorage.setItem('user', JSON.stringify(data.user))
    set({ user: data.user, accessToken: data.accessToken, refreshToken: data.refreshToken, isAuthenticated: true })
  },

  setTokens: (accessToken: string, refreshToken: string) => {
    localStorage.setItem('accessToken', accessToken)
    localStorage.setItem('refreshToken', refreshToken)
    set({ accessToken, refreshToken })
  },

  logout: async () => {
    try {
      await apiLogout()
    } catch {
    } finally {
      localStorage.removeItem('accessToken')
      localStorage.removeItem('refreshToken')
      localStorage.removeItem('user')
      set({ user: null, accessToken: null, refreshToken: null, isAuthenticated: false })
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
    const detail = (e as CustomEvent).detail
    if (detail) useAuthStore.setState({ user: detail })
  }) as EventListener)
}
