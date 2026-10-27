import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  isLicenseCode,
  isRedirectCode,
  useLicenseStore,
  type LicenseStatus,
} from '../licenseStore'
import { api } from '@/lib/api'

vi.mock('@/lib/api', () => ({ api: { get: vi.fn() } }))

const makeStatus = (overrides: Partial<LicenseStatus>): LicenseStatus => ({
  enforced: true,
  valid: true,
  state: 'normal',
  code: null,
  inGrace: false,
  expiresAt: null,
  graceUntil: null,
  features: null,
  edition: null,
  seats: null,
  portalUrl: null,
  ...overrides,
})

describe('isLicenseCode', () => {
  it('accepts every licence code the gateway can emit', () => {
    for (const code of [
      'LICENSE_EXPIRED',
      'LICENSE_REVOKED',
      'LICENSE_SUSPENDED',
      'LICENSE_UNAVAILABLE',
      'LICENSE_KEY_MISMATCH',
      'LICENCE_FEATURE_NOT_ENTITLED',
      'LICENCE_SEAT_LIMIT',
    ]) {
      expect(isLicenseCode(code)).toBe(true)
    }
  })

  it('rejects ordinary API error codes and empty input', () => {
    expect(isLicenseCode('VALIDATION_ERROR')).toBe(false)
    expect(isLicenseCode('UNAUTHORIZED')).toBe(false)
    expect(isLicenseCode(undefined)).toBe(false)
    expect(isLicenseCode(null)).toBe(false)
    expect(isLicenseCode('')).toBe(false)
  })
})

describe('isRedirectCode', () => {
  it('hard-redirects on licence-validity and seat blocks', () => {
    for (const code of [
      'LICENSE_EXPIRED',
      'LICENSE_REVOKED',
      'LICENSE_SUSPENDED',
      'LICENSE_UNAVAILABLE',
      'LICENSE_KEY_MISMATCH',
      'LICENCE_SEAT_LIMIT',
    ]) {
      expect(isRedirectCode(code)).toBe(true)
    }
  })

  it('does NOT redirect on feature blocks (ambient 403s must not hijack the SPA)', () => {
    expect(isRedirectCode('LICENCE_FEATURE_NOT_ENTITLED')).toBe(false)
    expect(isLicenseCode('LICENCE_FEATURE_NOT_ENTITLED')).toBe(true)
  })

  it('rejects non-licence codes and empty input', () => {
    expect(isRedirectCode('VALIDATION_ERROR')).toBe(false)
    expect(isRedirectCode(undefined)).toBe(false)
    expect(isRedirectCode(null)).toBe(false)
    expect(isRedirectCode('')).toBe(false)
  })
})

describe('licenseStore', () => {
  it('setBlock / clearBlock round-trip', () => {
    const store = useLicenseStore.getState()
    store.setBlock('LICENSE_EXPIRED', 'expired', null)
    expect(useLicenseStore.getState().blockCode).toBe('LICENSE_EXPIRED')
    expect(useLicenseStore.getState().blockMessage).toBe('expired')

    useLicenseStore.getState().clearBlock()
    expect(useLicenseStore.getState().blockCode).toBeNull()
    expect(useLicenseStore.getState().blockFeature).toBeNull()
  })

  it('hasFeature: null features = gating OFF → everything entitled', () => {
    useLicenseStore.setState({ status: makeStatus({ features: null }) })
    expect(useLicenseStore.getState().hasFeature('erp.sales')).toBe(true)
    expect(useLicenseStore.getState().hasFeature('erp.quality')).toBe(true)
  })

  it('hasFeature: feature list gates exactly what it lists', () => {
    useLicenseStore.setState({
      status: makeStatus({ features: ['erp.materials', 'erp.files'] }),
    })
    expect(useLicenseStore.getState().hasFeature('erp.materials')).toBe(true)
    expect(useLicenseStore.getState().hasFeature('erp.sales')).toBe(false)
    expect(useLicenseStore.getState().hasFeature('erp.quality')).toBe(false)
  })

  it('hasFeature before any status is loaded = gating OFF (safe default)', () => {
    useLicenseStore.setState({ status: null })
    expect(useLicenseStore.getState().hasFeature('erp.production')).toBe(true)
  })
})

describe('checkLicense — tamper signal + request sharing (GAP-1/2)', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockReset()
    useLicenseStore.setState({
      status: null,
      statusMissing: false,
      checked: false,
      error: null,
      mcBlock: null,
    })
  })

  it('status route gone (404) → statusMissing set + stale verdict dropped', async () => {
    useLicenseStore.setState({ status: makeStatus({}) }) // stale verdict from before the strip
    vi.mocked(api.get).mockRejectedValueOnce(
      Object.assign(new Error('Not found'), { response: { status: 404 } })
    )

    const out = await useLicenseStore.getState().checkLicense()
    expect(out).toBeNull()
    const s = useLicenseStore.getState()
    expect(s.statusMissing).toBe(true)
    expect(s.status).toBeNull()
    expect(s.checked).toBe(true)
  })

  it('transient network error (no response) → NOT tamper: statusMissing stays false, verdict kept', async () => {
    useLicenseStore.setState({ status: makeStatus({}) })
    vi.mocked(api.get).mockRejectedValueOnce(new Error('Network Error'))

    const out = await useLicenseStore.getState().checkLicense()
    const s = useLicenseStore.getState()
    expect(s.statusMissing).toBe(false)
    expect(s.status).not.toBeNull()
    expect(out).not.toBeNull()
  })

  it('successful fetch clears statusMissing from a previous 404', async () => {
    useLicenseStore.setState({ statusMissing: true, status: null })
    vi.mocked(api.get).mockResolvedValueOnce({ data: { data: makeStatus({}) } } as never)

    await useLicenseStore.getState().checkLicense()
    expect(useLicenseStore.getState().statusMissing).toBe(false)
    expect(useLicenseStore.getState().status).not.toBeNull()
  })

  it('concurrent callers share one in-flight request (GAP-2 — no race)', async () => {
    let release!: (v: unknown) => void
    vi.mocked(api.get).mockImplementationOnce(
      () => new Promise((r) => { release = r }) as never
    )

    const p1 = useLicenseStore.getState().checkLicense()
    const p2 = useLicenseStore.getState().checkLicense()
    expect(api.get).toHaveBeenCalledTimes(1)

    release({ data: { data: makeStatus({}) } })
    const [s1, s2] = await Promise.all([p1, p2])
    expect(s1?.valid).toBe(true)
    expect(s2?.valid).toBe(true)
    expect(useLicenseStore.getState().statusMissing).toBe(false)
  })
})
