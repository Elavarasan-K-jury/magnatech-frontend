'use client'

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import {
  ShieldCheck, Clock3, RefreshCw, ExternalLink,
  WifiOff, Ban, Lock, PackageX, Users, ArrowLeft, Loader2, Mail, AlertTriangle,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useAuthStore } from '@/store/authStore'
import { useLicenseStore } from '@/store/licenseStore'
import type { Company } from '@/types'
import { api } from '@/lib/api'

const DAY_MS = 86_400_000

const emptySubscribe = () => () => {}

function countdown(target: string | null): string | null {
  if (!target) return null
  const ms = new Date(target).getTime() - Date.now()
  if (!Number.isFinite(ms)) return null
  if (ms <= 0) return 'now'
  const days = Math.floor(ms / DAY_MS)
  const hours = Math.floor((ms % DAY_MS) / 3_600_000)
  const minutes = Math.floor((ms % 3_600_000) / 60_000)
  const parts: string[] = []
  if (days > 0) parts.push(`${days}d`)
  if (hours > 0 || days > 0) parts.push(`${hours}h`)
  parts.push(`${minutes}m`)
  return parts.join(' ')
}

/**
 * Branded licence status page (licence.md #23) — the single screen for every
 * licence outcome: active / grace / expired / revoked / suspended / feature /
 * seat / unreachable. Public (works while locked); never touches credentials.
 */
export default function LicensePage() {
  const router = useRouter()
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const status = useLicenseStore((s) => s.status)
  const loading = useLicenseStore((s) => s.loading)
  const checked = useLicenseStore((s) => s.checked)
  const error = useLicenseStore((s) => s.error)
  const blockCode = useLicenseStore((s) => s.blockCode)
  const blockMessage = useLicenseStore((s) => s.blockMessage)
  const blockFeature = useLicenseStore((s) => s.blockFeature)
  const mcBlock = useLicenseStore((s) => s.mcBlock)
  const checkLicense = useLicenseStore((s) => s.checkLicense)
  const checkMc = useLicenseStore((s) => s.checkMc)

  const [company, setCompany] = useState<{ name: string | null; logo: string | null } | null>(null)
  const [renewing, setRenewing] = useState(false)
  const [renewNotice, setRenewNotice] = useState<string | null>(null)
  const [, tick] = useState(0)
  // Auth-dependent text must match the server render during hydration
  // (SSR has no localStorage → 'login'); flip to the real target only after mount.
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false)

  useEffect(() => {
    let cancelled = false
    // Branding is best-effort: the settings API may itself be feature-gated.
    api
      .get('/settings/company')
      .then((res: { data: { data?: Company } }) => {
        if (cancelled) return
        const c = res.data?.data ?? null
        setCompany({ name: c?.name ?? null, logo: c?.logoUrlDark || c?.logoUrl || null })
      })
      .catch(() => undefined)
    checkLicense()
    // Direct MC truth (independent of the local gateway — tamper guard).
    void checkMc()
    const id = setInterval(() => tick((n) => n + 1), 30_000)
    return () => {
      cancelled = true
      clearInterval(id)
    }
  }, [checkLicense, checkMc])

  const retry = useCallback(async () => {
    const mc = await checkMc()
    if (mc?.blocked) return
    const fresh = await checkLicense({ force: true })
    if (fresh?.valid) {
      router.push(isAuthenticated ? '/dashboard' : '/login')
    }
  }, [checkLicense, checkMc, router, isAuthenticated])

  /**
   * Renew from this page must NEVER expose the MC console (internal-only).
   * Ask the gateway for a customer pay link (`/license/renew-link` → MC
   * pay page → Razorpay when online payments are enabled); when checkout
   * is off, MC answers with contact details → show "contact administrator".
   */
  const handleRenew = useCallback(async () => {
    setRenewNotice(null)
    setRenewing(true)
    try {
      const res = await api.post('/license/renew-link', {
        // Pay page returns here after the payment completes.
        returnUrl: window.location.href,
      })
      const payload = res.data?.data as
        | { onlinePaymentsEnabled?: boolean; url?: string; contactEmail?: string | null; contactPhone?: string | null }
        | undefined
      if (!payload || payload.onlinePaymentsEnabled === false) {
        setRenewNotice(
          payload?.contactEmail
            ? `Online payment is not available. Please contact ${payload.contactEmail} to renew.`
            : 'Online payment is not available. Please contact your administrator to renew.'
        )
        return
      }
      if (!payload.url) throw new Error('Could not start online payment')
      window.open(payload.url, '_blank', 'noopener,noreferrer')
      const onFocus = () => {
        window.removeEventListener('focus', onFocus)
        checkLicense({ force: true })
      }
      window.addEventListener('focus', onFocus)
    } catch (err) {
      const e = err as {
        response?: { data?: { error?: unknown; message?: string } }
        message?: string
      }
      const data = e.response?.data
      const raw =
        (typeof data?.error === 'string' ? data.error : (data?.error as { message?: string } | undefined)?.message) ||
        data?.message ||
        e.message ||
        'Could not open online payment'
      setRenewNotice(
        /contact your administrator/i.test(raw) ? raw : `Could not start online payment — ${raw}`
      )
    } finally {
      setRenewing(false)
    }
  }, [checkLicense])

  const backHref = mounted && isAuthenticated ? '/dashboard' : '/login'
  const brandName = company?.name || 'Aerospace ERP'
  const brandLogo = company?.logo || '/logo-dark-theme.png'

  /* ── derive the variant ─────────────────────────────────────────────── */
  const featureCode =
    blockCode === 'LICENCE_FEATURE_NOT_ENTITLED'
      ? blockFeature
      : null
  const seatsBlocked = blockCode === 'LICENCE_SEAT_LIMIT'
  const state = status?.state ?? (checked ? 'unknown' : null)
  const lockedCode = status?.code && !featureCode && !seatsBlocked ? status.code : null

  type Variant =
    | 'loading' | 'active' | 'grace' | 'expired' | 'revoked' | 'suspended'
    | 'unavailable' | 'feature' | 'seats' | 'disabled' | 'mismatch' | 'account'
    | 'enforcement_off'

  // Account-level suspension (Milestone K): the whole customer was suspended
  // by the operator — distinct from a payment-driven licence suspension.
  const accountSuspended = lockedCode === 'LICENSE_SUSPENDED' && status?.reason === 'account_suspended'

  let variant: Variant = 'loading'
  // MC direct truth (frontend ↔ MC) overrides the local gateway — this is the
  // tamper guard: a stripped/disabled gateway can't make a dead licence look ok.
  if (mcBlock) {
    variant =
      mcBlock.code === 'LICENSE_REVOKED'
        ? 'revoked'
        : mcBlock.code === 'LICENSE_SUSPENDED'
          ? mcBlock.reason === 'account_suspended'
            ? 'account'
            : 'suspended'
          : mcBlock.code === 'LICENSE_EXPIRED'
            ? 'expired'
            : mcBlock.code === 'LICENSE_MC_UNREACHABLE'
              ? 'unavailable'
              : 'enforcement_off'
  } else if (checked && !loading && !status) variant = 'unavailable'
  else if (status) {
    if (featureCode) variant = 'feature'
    else if (seatsBlocked) variant = 'seats'
    else if (state === 'disabled' || !status.enforced) variant = 'disabled'
    else if (state === 'unreachable' || lockedCode === 'LICENSE_UNAVAILABLE') variant = 'unavailable'
    else if (lockedCode === 'LICENSE_KEY_MISMATCH') variant = 'mismatch'
    else if (lockedCode === 'LICENSE_REVOKED') variant = 'revoked'
    else if (accountSuspended) variant = 'account'
    else if (lockedCode === 'LICENSE_SUSPENDED') variant = 'suspended'
    else if (lockedCode === 'LICENSE_EXPIRED') variant = 'expired'
    else if (status.inGrace || state === 'grace') variant = 'grace'
    else if (status.valid) variant = 'active'
    else variant = 'unavailable'
  }

  const copy: Record<Variant, { icon: typeof ShieldCheck; title: string; tone: 'ok' | 'warn' | 'bad'; body: string }> = {
    loading: { icon: Loader2, title: 'Checking licence…', tone: 'ok', body: 'Verifying this installation against the licence controller.' },
    active: { icon: ShieldCheck, title: 'Licence active', tone: 'ok', body: 'This installation is fully licensed and entitled.' },
    grace: { icon: Clock3, title: 'Licence grace period', tone: 'warn', body: 'The renewal is overdue — everything still works, but only until the grace window closes.' },
    expired: { icon: Clock3, title: 'Licence expired', tone: 'bad', body: 'This licence has expired and passed its grace window. Renew to restore access.' },
    revoked: { icon: Ban, title: 'Licence revoked', tone: 'bad', body: 'This licence has been revoked by the vendor. Contact your administrator or vendor to resolve this.' },
    suspended: { icon: Lock, title: 'Licence suspended', tone: 'bad', body: 'This licence is suspended (usually a payment issue). Resolve the payment to resume service.' },
    mismatch: { icon: AlertTriangle, title: 'Licence key mismatch', tone: 'bad', body: 'This deployment is running a different licence than it was built for (installation key mismatch). Contact your vendor — renewing will not fix this.' },
    account: { icon: Lock, title: 'Account suspended', tone: 'bad', body: 'This account has been suspended by the vendor. Contact your vendor or your administrator to restore access — renewing will not fix this.' },
    unavailable: { icon: WifiOff, title: 'Licence status unavailable', tone: 'bad', body: 'The licence controller could not be reached and no valid cached licence exists. Check network connectivity and retry.' },
    enforcement_off: { icon: AlertTriangle, title: 'Licence enforcement disabled', tone: 'bad', body: 'Licence checks are not running on this installation. Restore the licence configuration or contact your vendor — this has been reported to your vendor.' },
    feature: { icon: PackageX, title: 'Module not in your plan', tone: 'bad', body: 'Your current plan does not include this module. Upgrade or contact your administrator to enable it.' },
    seats: { icon: Users, title: 'All seats in use', tone: 'bad', body: 'Every licensed concurrent seat is occupied. Sign out on another workstation or contact your administrator.' },
    disabled: { icon: ShieldCheck, title: 'Licence enforcement off', tone: 'ok', body: 'Licence enforcement is not active on this deployment.' },
  }
  const meta = copy[variant]
  const Icon = meta.icon

  const toneCls =
    meta.tone === 'ok' ? 'text-success' : meta.tone === 'warn' ? 'text-warning' : 'text-error'
  const iconBg =
    meta.tone === 'ok' ? 'bg-success/10 border-success/30' : meta.tone === 'warn' ? 'bg-warning/10 border-warning/30' : 'bg-error/10 border-error/30'

  const expiresAt = status?.expiresAt || status?.license?.expiresAt || null
  const graceUntil = status?.graceUntil || null
  // Online checkout off in MC → never open any payment window; tell the
  // user to contact the admin instead. `portalUrl` (the MC console base)
  // is deliberately unused here: the console is internal-only — renewal
  // goes through the customer pay page fetched by handleRenew().
  const paymentsOff = status?.renewal?.onlinePaymentsEnabled === false
  const renewContact = status?.renewal?.contactEmail || null
  const renewContactPhone = status?.renewal?.contactPhone || null
  const renewContactMessage = status?.renewal?.contactMessage || null

  return (
    <div className="w-full">
      <div className="text-center mb-6">
        <img
          src={brandLogo}
          alt={brandName}
          className="mx-auto h-16 w-auto max-w-full object-contain"
          onError={(e) => { (e.currentTarget as HTMLImageElement).src = '/logo-dark-theme.png' }}
        />
      </div>

      <div
        className="relative bg-surface/85 backdrop-blur-xl rounded-3xl border border-border p-8 sm:p-10 overflow-hidden"
        style={{ boxShadow: '0 30px 70px -28px rgba(0,0,0,0.7), 0 0 0 1px rgba(212,175,55,0.07)' }}
      >
        <div
          className="absolute top-0 left-0 right-0 h-px"
          style={{ background: 'linear-gradient(90deg, transparent, rgba(212,175,55,0.7), transparent)' }}
        />

        <div className="text-center">
          <div className={`mx-auto mb-5 w-14 h-14 rounded-2xl border flex items-center justify-center ${iconBg}`}>
            <Icon className={`w-7 h-7 ${toneCls} ${variant === 'loading' ? 'animate-spin' : ''}`} />
          </div>
          <h1 className="text-xl font-bold text-text-primary">{meta.title}</h1>
          <p className="text-sm text-text-muted mt-2 leading-relaxed">{meta.body}</p>

          {featureCode && (
            <p className="mt-3 text-xs font-mono bg-background border border-border rounded-lg px-3 py-2 text-text-primary inline-block">
              {featureCode}
            </p>
          )}

          {seatsBlocked && status?.seats && (
            <p className="mt-3 text-xs text-text-muted">
              {status.seats.used ?? '?'} / {status.seats.limit} seats in use
            </p>
          )}

          {blockMessage && variant !== 'feature' && variant !== 'seats' && (
            <p className="mt-3 text-xs text-text-muted">{blockMessage}</p>
          )}
          {!blockMessage && status?.reason && variant === 'unavailable' && (
            <p className="mt-3 text-xs text-text-muted">Reason: {status.reason}</p>
          )}

          {/* live detail rows */}
          {(variant === 'active' || variant === 'grace') && (
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
              <div className="bg-background border border-border rounded-xl p-3">
                <p className="text-[10px] uppercase tracking-wide text-text-muted">Expires</p>
                <p className="text-sm font-semibold text-text-primary mt-0.5">
                  {expiresAt ? new Date(expiresAt).toLocaleString() : '—'}
                  {expiresAt && countdown(expiresAt) && (
                    <span className="block text-[11px] font-normal text-text-muted">
                      in {countdown(expiresAt)}
                    </span>
                  )}
                </p>
              </div>
              {variant === 'grace' && graceUntil && (
                <div className="bg-background border border-warning/40 rounded-xl p-3">
                  <p className="text-[10px] uppercase tracking-wide text-warning">Grace ends</p>
                  <p className="text-sm font-semibold text-text-primary mt-0.5">
                    {new Date(graceUntil).toLocaleString()}
                    <span className="block text-[11px] font-normal text-warning">
                      in {countdown(graceUntil)}
                    </span>
                  </p>
                </div>
              )}
              {variant === 'active' && status?.seats && (
                <div className="bg-background border border-border rounded-xl p-3">
                  <p className="text-[10px] uppercase tracking-wide text-text-muted">Seats</p>
                  <p className="text-sm font-semibold text-text-primary mt-0.5">
                    {status.seats.enforced
                      ? `${status.seats.used ?? 0} / ${status.seats.limit} in use`
                      : `${status.seats.limit} licensed`}
                  </p>
                </div>
              )}
              {variant === 'active' && status?.features && (
                <div className="bg-background border border-border rounded-xl p-3 sm:col-span-2">
                  <p className="text-[10px] uppercase tracking-wide text-text-muted">Entitled modules</p>
                  <p className="text-xs text-text-primary mt-1">{status.features.join(', ')}</p>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mt-7 flex flex-col sm:flex-row gap-3 justify-center">
          {(variant === 'unavailable' || variant === 'loading' || variant === 'enforcement_off') && (
            <Button onClick={retry} loading={loading} className="py-3 rounded-xl text-sm font-semibold">
              <RefreshCw className="w-4 h-4 mr-2" />
              Retry
            </Button>
          )}
          {variant !== 'active' && variant !== 'disabled' && variant !== 'loading' && variant !== 'mismatch' && variant !== 'account' && variant !== 'enforcement_off' && paymentsOff && (
            renewContact ? (
              <a href={`mailto:${renewContact}?subject=Licence%20renewal`}>
                <Button variant="secondary" className="py-3 rounded-xl text-sm font-semibold w-full">
                  <Mail className="w-4 h-4 mr-2" />
                  Contact admin to renew
                </Button>
              </a>
            ) : (
              <Button variant="secondary" disabled className="py-3 rounded-xl text-sm font-semibold w-full">
                <Mail className="w-4 h-4 mr-2" />
                Contact admin to renew
              </Button>
            )
          )}
          {variant !== 'active' && variant !== 'disabled' && variant !== 'loading' && variant !== 'mismatch' && variant !== 'account' && variant !== 'enforcement_off' && !paymentsOff && (
            <Button
              onClick={handleRenew}
              loading={renewing}
              variant="secondary"
              className="py-3 rounded-xl text-sm font-semibold w-full"
            >
              {!renewing && <ExternalLink className="w-4 h-4 mr-2" />}
              Renew licence
            </Button>
          )}
          {variant === 'feature' || variant === 'seats' ? (
            <Button variant="secondary" onClick={retry} loading={loading} className="py-3 rounded-xl text-sm font-semibold">
              <RefreshCw className="w-4 h-4 mr-2" />
              Re-check
            </Button>
          ) : null}
          {(variant === 'active' || variant === 'disabled' || variant === 'grace' || variant === 'loading') && (
            <Button variant="ghost" onClick={() => router.push(backHref)} className="py-3 rounded-xl text-sm font-semibold">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to {mounted && isAuthenticated ? 'dashboard' : 'login'}
            </Button>
          )}
        </div>

        {error && !status && (
          <p className="mt-4 text-center text-xs text-text-muted">
            {error}
          </p>
        )}

        {(paymentsOff || renewNotice) && variant !== 'active' && variant !== 'disabled' && variant !== 'loading' && variant !== 'mismatch' && variant !== 'account' && variant !== 'enforcement_off' && (
          <p className="mt-4 text-center text-xs text-warning">
            {renewNotice || (
              <>
                Online payment is not available.
                {renewContact ? (
                  <>
                    {' '}Please contact{' '}
                    <span className="font-semibold text-text-primary">{renewContact}</span>
                    {renewContactPhone ? ` (${renewContactPhone})` : ''} to renew.
                  </>
                ) : (
                  <> Please contact your administrator to renew.</>
                )}
              </>
            )}
          </p>
        )}

        {!renewNotice && paymentsOff && renewContactMessage && variant !== 'active' && variant !== 'disabled' && variant !== 'loading' && variant !== 'mismatch' && variant !== 'account' && variant !== 'enforcement_off' && (
          <p className="mt-2 text-center text-xs text-text-muted">{renewContactMessage}</p>
        )}

        <p className="mt-6 text-center text-[11px] text-text-muted">
          {brandName} · installation {status?.installationId ? `#${status.installationId}` : ''}
          {status?.lastRefreshAt ? ` · last verified ${new Date(status.lastRefreshAt).toLocaleString()}` : ''}
        </p>
      </div>
    </div>
  )
}
