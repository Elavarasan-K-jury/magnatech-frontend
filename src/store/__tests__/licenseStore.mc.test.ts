// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { useLicenseStore, type LicenseStatus, type McDirectStatus } from '../licenseStore'
import { api } from '@/lib/api'

vi.mock('@/lib/api', () => ({ api: { get: vi.fn() } }))

const UID = 'inst-test-123'
const DAY = 86_400_000

const mcStatus = (overrides: Partial<McDirectStatus> = {}): McDirectStatus => ({
  state: 'normal',
  code: null,
  reason: null,
  expiresAt: new Date(Date.now() + 300 * DAY).toISOString(),
  graceUntil: new Date(Date.now() + 303 * DAY).toISOString(),
  enforceRequired: true,
  checkedAt: new Date().toISOString(),
  ...overrides,
})

const gatewayStatus = (enforced: boolean): LicenseStatus => ({
  enforced,
  valid: enforced,
  state: enforced ? 'normal' : 'disabled',
  code: null,
  inGrace: false,
  expiresAt: null,
  graceUntil: null,
  features: null,
  edition: null,
  seats: null,
  portalUrl: null,
})

/** Simple fetch stub: status route replies 200/`mc`, report route records the call. */
const stubFetch = (mc: McDirectStatus | null, statusOk = true) => {
  const reports: unknown[] = []
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url)
    if (u.includes('/public-report')) {
      reports.push(JSON.parse(String(init?.body)))
      return { ok: true, status: 200, json: async () => ({ success: true, data: { reported: true } }) }
    }
    if (!statusOk) return { ok: false, status: 503, json: async () => ({}) }
    return {
      ok: true,
      status: 200,
      json: async () => ({ success: true, data: mc }),
    }
  })
  vi.stubGlobal('fetch', fn)
  return { fn, reports }
}

beforeEach(() => {
  process.env.NEXT_PUBLIC_INSTALL_UID = UID
  process.env.NEXT_PUBLIC_LICENSE_CHECK_URL = 'https://mc.test'
  process.env.NEXT_PUBLIC_LICENSE_OFFLINE_DAYS = '7'
  localStorage.clear()
  useLicenseStore.setState({ status: null, statusMissing: false, mcBlock: null, blockCode: null, checked: true })
})

afterEach(() => {
  vi.unstubAllGlobals()
  delete process.env.NEXT_PUBLIC_INSTALL_UID
  delete process.env.NEXT_PUBLIC_LICENSE_CHECK_URL
})

describe('checkMc — MC direct is the source of truth', () => {
  it('no direct-check config (no-MC build) → check disabled, not blocked', async () => {
    delete process.env.NEXT_PUBLIC_INSTALL_UID
    delete process.env.NEXT_PUBLIC_LICENSE_CHECK_URL
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    expect(await useLicenseStore.getState().checkMc()).toEqual({ blocked: false })
    expect(useLicenseStore.getState().mcBlock).toBeNull()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('no install uid configured → fail-closed block (GAP-3, never silent)', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    delete process.env.NEXT_PUBLIC_INSTALL_UID
    stubFetch(mcStatus())
    expect(await useLicenseStore.getState().checkMc()).toEqual({ blocked: true })
    expect(useLicenseStore.getState().mcBlock).toEqual({
      code: 'LICENSE_MC_UNREACHABLE',
      reason: 'missing_install_uid',
    })
    expect(errSpy).toHaveBeenCalledWith(expect.stringContaining('NEXT_PUBLIC_INSTALL_UID'))
    errSpy.mockRestore()
  })

  it('MC says locked → mcBlock set with MC code (overrides a healthy gateway)', async () => {
    stubFetch(mcStatus({ state: 'locked', code: 'LICENSE_EXPIRED', reason: 'expired' }))
    useLicenseStore.setState({ status: gatewayStatus(true) })
    const result = await useLicenseStore.getState().checkMc()
    expect(result).toEqual({ blocked: true })
    expect(useLicenseStore.getState().mcBlock).toEqual({ code: 'LICENSE_EXPIRED', reason: 'expired' })
  })

  it('MC normal + enforcing gateway → no block, stale mcBlock cleared', async () => {
    stubFetch(mcStatus())
    useLicenseStore.setState({ status: gatewayStatus(true), mcBlock: { code: 'LICENSE_EXPIRED', reason: null } })
    const result = await useLicenseStore.getState().checkMc()
    expect(result).toEqual({ blocked: false })
    expect(useLicenseStore.getState().mcBlock).toBeNull()
  })

  it('gateway disabled while MC requires enforcement → LICENSE_ENFORCEMENT_OFF + one report/hour', async () => {
    const { reports } = stubFetch(mcStatus())
    useLicenseStore.setState({ status: gatewayStatus(false) })

    expect(await useLicenseStore.getState().checkMc()).toEqual({ blocked: true })
    expect(useLicenseStore.getState().mcBlock?.code).toBe('LICENSE_ENFORCEMENT_OFF')
    expect(reports).toHaveLength(1)
    expect(reports[0]).toMatchObject({ uid: UID, reason: 'gateway_not_enforcing', gatewayState: 'disabled' })

    // Second check within the hour must NOT re-report (throttle).
    useLicenseStore.setState({ mcBlock: null })
    await useLicenseStore.getState().checkMc()
    expect(reports).toHaveLength(1)
  })

  it('gateway disabled but enforceRequired=false (vendor §12 mode) → allowed', async () => {
    stubFetch(mcStatus({ enforceRequired: false }))
    useLicenseStore.setState({ status: gatewayStatus(false) })
    expect(await useLicenseStore.getState().checkMc()).toEqual({ blocked: false })
    expect(useLicenseStore.getState().mcBlock).toBeNull()
  })

  it('status route GONE (404 → statusMissing) while MC requires enforcement → enforcement off + report (GAP-1)', async () => {
    const { reports } = stubFetch(mcStatus())
    useLicenseStore.setState({ status: null, statusMissing: true })

    expect(await useLicenseStore.getState().checkMc()).toEqual({ blocked: true })
    expect(useLicenseStore.getState().mcBlock).toEqual({
      code: 'LICENSE_ENFORCEMENT_OFF',
      reason: 'gateway_status_missing',
    })
    expect(reports).toHaveLength(1)
    expect(reports[0]).toMatchObject({
      uid: UID,
      reason: 'gateway_not_enforcing',
      gatewayState: 'missing',
    })
  })

  it('status route gone but enforceRequired=false (vendor §12 mode) → allowed', async () => {
    stubFetch(mcStatus({ enforceRequired: false }))
    useLicenseStore.setState({ status: null, statusMissing: true })
    expect(await useLicenseStore.getState().checkMc()).toEqual({ blocked: false })
    expect(useLicenseStore.getState().mcBlock).toBeNull()
  })

  it('gateway verdict unsettled → checkMc settles checkLicense first (GAP-2)', async () => {
    stubFetch(mcStatus())
    vi.mocked(api.get).mockRejectedValueOnce(new Error('gateway restarting'))
    useLicenseStore.setState({ status: null, statusMissing: false, checked: false })

    expect(await useLicenseStore.getState().checkMc()).toEqual({ blocked: false })
    const s = useLicenseStore.getState()
    expect(s.checked).toBe(true) // verdict settled before judging enforcement
    expect(s.statusMissing).toBe(false) // transient error ≠ tamper
  })
})

describe('checkMc — offline tolerance (mirrors the gateway allowance)', () => {
  it('MC unreachable + fresh cached answer within 7 days → allowed', async () => {
    stubFetch(null, false)
    localStorage.setItem(
      'mc_lic_direct_v1',
      JSON.stringify({ mc: mcStatus(), at: Date.now() - DAY })
    )
    expect(await useLicenseStore.getState().checkMc()).toEqual({ blocked: false })
    expect(useLicenseStore.getState().mcBlock).toBeNull()
  })

  it('MC unreachable + no cache → LICENSE_MC_UNREACHABLE block', async () => {
    stubFetch(null, false)
    expect(await useLicenseStore.getState().checkMc()).toEqual({ blocked: true })
    expect(useLicenseStore.getState().mcBlock?.code).toBe('LICENSE_MC_UNREACHABLE')
  })

  it('MC unreachable + cache older than the allowance → blocked', async () => {
    stubFetch(null, false)
    localStorage.setItem(
      'mc_lic_direct_v1',
      JSON.stringify({ mc: mcStatus(), at: Date.now() - 8 * DAY })
    )
    expect(await useLicenseStore.getState().checkMc()).toEqual({ blocked: true })
    expect(useLicenseStore.getState().mcBlock?.code).toBe('LICENSE_MC_UNREACHABLE')
  })

  it('MC unreachable + cached LOCKED answer → stays blocked with that code', async () => {
    stubFetch(null, false)
    localStorage.setItem(
      'mc_lic_direct_v1',
      JSON.stringify({ mc: mcStatus({ state: 'locked', code: 'LICENSE_REVOKED' }), at: Date.now() - DAY })
    )
    expect(await useLicenseStore.getState().checkMc()).toEqual({ blocked: true })
    expect(useLicenseStore.getState().mcBlock?.code).toBe('LICENSE_REVOKED')
  })
})
