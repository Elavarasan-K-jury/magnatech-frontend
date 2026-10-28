import { create } from 'zustand'
import { api } from '@/lib/api'

export type LicenseState = 'disabled' | 'normal' | 'grace' | 'locked' | 'unknown' | 'unreachable'

export interface LicenseSeats {
  limit: number
  used: number | null
  enforced: boolean
}

/** Shape of `GET /api/v1/license/status` (gateway — always HTTP 200). */
export interface LicenseStatus {
  enforced: boolean
  valid: boolean
  state: LicenseState
  code: string | null
  reason?: string | null
  inGrace: boolean
  expiresAt: string | null
  graceUntil: string | null
  features: string[] | null
  edition: string | null
  seats: LicenseSeats | null
  mcReachable?: boolean | null
  subscription?: {
    status: string
    expiryDate: string | null
    plan?: unknown
    inGrace?: boolean
  } | null
  license?: { status: string; expiresAt: string | null } | null
  /** Renewal guidance from MC — drives "contact admin" messaging when checkout is off. */
  renewal?: {
    onlinePaymentsEnabled: boolean
    contactEmail?: string | null
    contactPhone?: string | null
    contactMessage?: string | null
    portalUrl?: string | null
  } | null
  portalUrl: string | null
  installationId?: string | number | null
  lastRefreshAt?: string | null
}

/** 403/503 codes the gateway emits for licence blocks (all variants land on /license). */
export const LICENSE_BLOCK_CODES: readonly string[] = [
  'LICENSE_EXPIRED',
  'LICENSE_REVOKED',
  'LICENSE_SUSPENDED',
  'LICENSE_UNAVAILABLE',
  'LICENSE_KEY_MISMATCH',
  'LICENCE_FEATURE_NOT_ENTITLED',
  'LICENCE_SEAT_LIMIT',
]

/**
 * Codes that must HARD-REDIRECT the SPA to `/license` — the licence itself is
 * dead (expired/revoked/suspended/unavailable) or every seat is taken.
 *
 * `LICENCE_FEATURE_NOT_ENTITLED` is deliberately excluded: feature 403s fire
 * on ambient calls (dashboard stats, notifications poll, image loads), so a
 * redirect would hijack the whole app for any plan missing a module. The
 * Sidebar already hides un-entitled modules (licence.md §7H); the block state
 * is still recorded so `/license` can render the "Module not in your plan"
 * variant when reached.
 */
export const LICENSE_REDIRECT_CODES: readonly string[] = [
  'LICENSE_EXPIRED',
  'LICENSE_REVOKED',
  'LICENSE_SUSPENDED',
  'LICENSE_UNAVAILABLE',
  'LICENSE_KEY_MISMATCH',
  'LICENCE_SEAT_LIMIT',
]

export const isLicenseCode = (code?: string | null): boolean =>
  Boolean(code) && LICENSE_BLOCK_CODES.includes(code as string)

/** Shape of `GET /api/v1/lic/public-status` — MC direct, no local gateway. */
export interface McDirectStatus {
  state: 'normal' | 'grace' | 'locked'
  code: string | null
  reason?: string | null
  expiresAt: string | null
  graceUntil: string | null
  enforceRequired: boolean
  checkedAt: string
}

export interface McBlock {
  code: string
  reason: string | null
}

/** MC-direct block codes that the `/license` page must render on top of gateway state. */
export const MC_BLOCK_MESSAGES: Record<string, string> = {
  LICENSE_ENFORCEMENT_OFF:
    'Licence enforcement is not running on this installation. Restore the licence configuration or contact your vendor — this has been reported to your vendor.',
  LICENSE_MC_UNREACHABLE:
    'The licence controller could not be reached and no valid cached licence exists. Check network connectivity and retry.',
}

/** True when a403/503 with this code should navigate to `/license`. */
export const isRedirectCode = (code?: string | null): boolean =>
  Boolean(code) && LICENSE_REDIRECT_CODES.includes(code as string)

interface LicenseStore {
  status: LicenseStatus | null
  loading: boolean
  checked: boolean
  /**
   * Gateway status route answered 404 (GAP-1) — the guard wiring is stripped,
   * not a transient outage. `checkMc` treats this as "not enforcing" when MC
   * still requires enforcement (→ LICENSE_ENFORCEMENT_OFF + public-report).
   */
  statusMissing: boolean
  error: string | null
  /** Most recent blocking code (set by the api interceptor or a page check). */
  blockCode: string | null
  blockMessage: string | null
  blockFeature: string | null
  /**
   * MC-direct truth (frontend ↔ MC, independent of the local gateway).
   * Set when MC says the licence is dead, the gateway is not enforcing while
   * MC requires it, or MC is unreachable beyond the offline allowance.
   */
  mcBlock: McBlock | null

  checkLicense: (opts?: { force?: boolean }) => Promise<LicenseStatus | null>
  /** Direct MC check; blocked when `NEXT_PUBLIC_INSTALL_UID` is not configured (fail-closed). */
  checkMc: () => Promise<{ blocked: boolean } | null>
  setBlock: (code: string, message?: string | null, feature?: string | null) => void
  clearBlock: () => void
  /** Plan feature gating: null features = gating OFF → always entitled. */
  hasFeature: (feature: string) => boolean
}

/* ── frontend ↔ MC direct check (independent of the local gateway) ─────────
 * Next.js rewrites `/api/v1/lic/*` → `NEXT_PUBLIC_LICENSE_CHECK_URL` + MC's
 * `/api/license/*`. Used when the gateway guard could be stripped/disabled:
 * MC is the source of truth, the frontend still renders the licence screen.
 * Unreachable MC → tolerate up to `NEXT_PUBLIC_LICENSE_OFFLINE_DAYS`
 * (mirrors the gateway's offline allowance) using the last cached answer.
 */
const MC_CHECK_PATH = '/api/v1/lic/public-status'
const MC_REPORT_PATH = '/api/v1/lic/public-report'
const MC_CACHE_KEY = 'mc_lic_direct_v1'
const MC_REPORT_KEY = 'mc_lic_report_v1'
const MC_REPORT_THROTTLE_MS = 60 * 60 * 1000

/** Shared in-flight status request (GAP-2) — concurrent callers await it. */
let statusInflight: Promise<LicenseStatus | null> | null = null
/** One-shot console error when the install uid is missing (GAP-3). */
let uidWarned = false

const installUid = (): string => process.env.NEXT_PUBLIC_INSTALL_UID || ''
const offlineDays = (): number => {
  const n = Number(process.env.NEXT_PUBLIC_LICENSE_OFFLINE_DAYS || '7')
  return Number.isFinite(n) && n > 0 ? n : 7
}

interface McCacheEntry {
  mc: McDirectStatus
  at: number
}

const readMcCache = (): McCacheEntry | null => {
  try {
    const raw = window.localStorage.getItem(MC_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as McCacheEntry
    return parsed && parsed.mc && typeof parsed.at === 'number' ? parsed : null
  } catch {
    return null
  }
}

const writeMcCache = (mc: McDirectStatus): void => {
  try {
    window.localStorage.setItem(MC_CACHE_KEY, JSON.stringify({ mc, at: Date.now() }))
  } catch {
    /* storage unavailable — offline tolerance degrades to "no cache" */
  }
}

export const useLicenseStore = create<LicenseStore>((set, get) => ({
  status: null,
  loading: false,
  checked: false,
  statusMissing: false,
  error: null,
  blockCode: null,
  blockMessage: null,
  blockFeature: null,
  mcBlock: null,

  checkLicense: async ({ force = false } = {}) => {
    // Shared in-flight promise (GAP-2): the layout and the /license page both
    // fire on entry — they await the SAME request, so `checked`/`statusMissing`
    // are settled exactly once instead of racing.
    if (statusInflight) return statusInflight
    const run = (async () => {
      set({ loading: true })
      try {
        const { data } = await api.get(force ? '/license/status?refresh=1' : '/license/status')
        const status = data.data as LicenseStatus
        // Unlocked again → clear any stale block reason.
        set({
          status,
          error: null,
          statusMissing: false,
          checked: true,
          loading: false,
          ...(status.valid ? { blockCode: null, blockMessage: null, blockFeature: null } : {}),
        })
        return status
      } catch (err) {
        // 404 = the status route itself is gone (guard wiring stripped, GAP-1)
        // → drop the stale verdict and flag it. Any other error is transient
        // (gateway restarting/unreachable) and must NOT read as tampering.
        const http = (err as { response?: { status?: number } })?.response?.status
        const missing = http === 404
        set({
          error: (err as Error)?.message || 'Licence status is unreachable',
          statusMissing: missing,
          ...(missing ? { status: null } : {}),
          checked: true,
          loading: false,
        })
        return get().status
      } finally {
        statusInflight = null
      }
    })()
    statusInflight = run
    return run
  },

  setBlock: (code, message = null, feature = null) =>
    set({ blockCode: code, blockMessage: message, blockFeature: feature }),

  clearBlock: () => set({ blockCode: null, blockMessage: null, blockFeature: null }),

  checkMc: async () => {
    if (typeof window === 'undefined') return null
    const uid = installUid()
    const checkUrl = process.env.NEXT_PUBLIC_LICENSE_CHECK_URL || ''
    if (!uid && !checkUrl) {
      // No-MC build: neither the install uid nor the direct-check URL is
      // configured → the direct check is not part of this installation
      // (.env.example: "leave UID empty to disable the direct check").
      return { blocked: false }
    }
    if (!uid) {
      // GAP-3: direct check IS configured but the uid was stripped —
      // fail closed loudly instead of silently disabling the tamper guard.
      if (!uidWarned) {
        console.error(
          '[license] NEXT_PUBLIC_INSTALL_UID is not set — direct MC licence check is disabled; failing closed'
        )
        uidWarned = true
      }
      set({ mcBlock: { code: 'LICENSE_MC_UNREACHABLE', reason: 'missing_install_uid' } })
      return { blocked: true }
    }

    // GAP-2: the gateway verdict must be settled before judging it (the
    // /license page fires both checks without awaiting the first one).
    if (!get().checked) {
      try {
        await get().checkLicense()
      } catch {
        /* the store records its own error/statusMissing */
      }
    }

    try {
      const res = await fetch(`${MC_CHECK_PATH}?uid=${encodeURIComponent(uid)}`, {
        cache: 'no-store',
      })
      if (!res.ok) throw new Error(`public-status ${res.status}`)
      const body = (await res.json()) as { data?: McDirectStatus } | McDirectStatus
      const mc = (('data' in body && body.data ? body.data : body) || null) as McDirectStatus | null
      if (!mc || typeof mc.state !== 'string') throw new Error('bad public-status payload')
      writeMcCache(mc)

      const gateway = get().status
      const gatewayEnforced = gateway ? gateway.enforced !== false && gateway.state !== 'disabled' : true
      // Status route gone (404) = wiring stripped (GAP-1) — same as disabled.
      const gatewayOff = get().statusMissing || (Boolean(gateway) && !gatewayEnforced)

      if (mc.state === 'locked' && mc.code) {
        set({ mcBlock: { code: mc.code, reason: mc.reason ?? null } })
        return { blocked: true }
      }

      // Gateway stripped/disabled while MC still requires enforcement →
      // render the licence screen + report "not enforcing" (throttled 1 h).
      if (mc.enforceRequired && gatewayOff) {
        set({
          mcBlock: {
            code: 'LICENSE_ENFORCEMENT_OFF',
            reason: get().statusMissing ? 'gateway_status_missing' : 'gateway_disabled',
          },
        })
        try {
          const last = Number(window.localStorage.getItem(MC_REPORT_KEY) || 0)
          if (Date.now() - last > MC_REPORT_THROTTLE_MS) {
            window.localStorage.setItem(MC_REPORT_KEY, String(Date.now()))
            void fetch(MC_REPORT_PATH, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                uid,
                reason: 'gateway_not_enforcing',
                gatewayState: gateway ? gateway.state : 'missing',
              }),
            }).catch(() => undefined)
          }
        } catch {
          /* report is best-effort */
        }
        return { blocked: true }
      }

      if (get().mcBlock) set({ mcBlock: null })
      return { blocked: false }
    } catch {
      // MC unreachable → mirror the gateway's offline allowance from cache.
      const cached = readMcCache()
      const maxAgeMs = offlineDays() * 86_400_000
      if (cached?.mc?.state === 'locked' && cached.mc.code) {
        set({ mcBlock: { code: cached.mc.code, reason: cached.mc.reason ?? null } })
        return { blocked: true }
      }
      const expired =
        !cached ||
        Date.now() - cached.at > maxAgeMs ||
        (cached.mc.expiresAt &&
          Date.now() > Date.parse(cached.mc.expiresAt) &&
          !(cached.mc.graceUntil && Date.now() <= Date.parse(cached.mc.graceUntil)))
      if (expired) {
        set({ mcBlock: { code: 'LICENSE_MC_UNREACHABLE', reason: 'unreachable' } })
        return { blocked: true }
      }
      if (get().mcBlock) set({ mcBlock: null })
      return { blocked: false }
    }
  },

  hasFeature: (feature) => {
    const features = get().status?.features
    if (!Array.isArray(features)) return true
    return features.includes(feature)
  },
}))
