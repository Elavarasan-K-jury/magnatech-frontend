import axios, { AxiosError, AxiosResponse, InternalAxiosRequestConfig } from 'axios'

/**
 * Axios instance for the Master Controller (billing portal) API. Same-origin
 * (Next rewrite `/api/v1/mc/*` → gateway, see next.config.ts) so the httpOnly
 * refresh cookie (`mc_rt`, Path=/api/v1/mc/auth, SameSite=Strict) round-trips
 * without cross-origin CORS. The gateway proxies the prefix to MC.
 * - Access token lives in localStorage; on a 401 the client silently
 *   rotates the refresh cookie and retries once, then ends the session.
 */

const baseURL = (process.env.NEXT_PUBLIC_API_URL_MC || '/api/v1/mc').replace(/\/+$/, '')

const TOKEN_KEY = 'mc_portal_token'

export const getMcToken = (): string | null =>
  typeof window === 'undefined' ? null : window.localStorage.getItem(TOKEN_KEY)

export const setMcToken = (token: string | null) => {
  if (typeof window === 'undefined') return
  if (token) window.localStorage.setItem(TOKEN_KEY, token)
  else window.localStorage.removeItem(TOKEN_KEY)
}

const mc = axios.create({
  baseURL,
  timeout: 20000,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
})

mc.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = getMcToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

let refreshing: Promise<unknown> | null = null

/** Exchanges the httpOnly refresh cookie for a new access token. */
const refreshMcSession = () => {
  if (!refreshing) {
    refreshing = mc
      .post('/auth/refresh')
      .then((response: AxiosResponse) => {
        const token: string | null = response.data?.data?.token || null
        setMcToken(token)
        return token
      })
      .finally(() => {
        refreshing = null
      })
  }
  return refreshing
}

type McRequestConfig = InternalAxiosRequestConfig & { _mcAuthRetried?: boolean }

export class McApiError extends Error {
  status?: number
  code?: string
  sessionExpired?: boolean

  constructor(message: string, status?: number, code?: string, sessionExpired?: boolean) {
    super(message)
    this.name = 'McApiError'
    this.status = status
    this.code = code
    this.sessionExpired = sessionExpired
  }
}

interface McErrorBody {
  error?: { message?: string; code?: string }
  message?: string
  code?: string
}

mc.interceptors.response.use(
  (response: AxiosResponse) => response,
  async (error: AxiosError) => {
    const status: number | undefined = error.response?.status
    const original = (error.config || {}) as McRequestConfig
    const isAuthEndpoint = /\/auth\/(login|refresh|logout)/.test(original.url || '')

    if (status === 401 && !isAuthEndpoint && !original._mcAuthRetried) {
      try {
        original._mcAuthRetried = true
        await refreshMcSession()
        return mc(original)
      } catch {
        setMcToken(null)
      }
    } else if (status === 401 && !isAuthEndpoint) {
      setMcToken(null)
    }

    const body = error.response?.data as McErrorBody | undefined
    const message =
      body?.error?.message || body?.message || error.message || 'Request failed'
    return Promise.reject(
      new McApiError(message, status, body?.code || body?.error?.code, status === 401)
    )
  }
)

/** Extracts the `data` envelope returned by the MC backend. */
export const unwrapMc = <T>(response: { data: unknown }): T =>
  (response.data as { data: T }).data

/** Extracts the `meta` pagination envelope when present. */
export const metaMc = (
  response: { data: unknown }
): { page: number; pageSize: number; total: number; totalPages: number } | undefined =>
  (response.data as { meta?: { page: number; pageSize: number; total: number; totalPages: number } }).meta

export default mc
