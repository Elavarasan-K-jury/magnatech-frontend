'use client'

import { useEffect } from 'react'
import { useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { Sidebar } from '@/components/layout/Sidebar'
import { Header } from '@/components/layout/Header'
import { GraceBanner } from '@/components/license/GraceBanner'
import { useAuthStore } from '@/store/authStore'
import { useLicenseStore } from '@/store/licenseStore'
import { useCapabilityStore } from '@/store/capabilityStore'
import { loadDocumentSeries } from '@/lib/documentSeries'

const RECHECK_MS = 5 * 60 * 1000

const subscribeNoop = () => () => {}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const checkLicense = useLicenseStore((s) => s.checkLicense)
  const checkMc = useLicenseStore((s) => s.checkMc)
  const capabilitiesLoaded = useCapabilityStore((s) => s.loaded)
  const loadCapabilities = useCapabilityStore((s) => s.load)
  // SSR-safe hydration flag (false on server + first client paint, then true).
  const hydrated = useSyncExternalStore(subscribeNoop, () => true, () => false)

  useEffect(() => {
    if (hydrated) loadCapabilities()
  }, [hydrated, loadCapabilities])

  useEffect(() => {
    if (hydrated && isAuthenticated) loadDocumentSeries()
  }, [hydrated, isAuthenticated])

  useEffect(() => {
    if (hydrated && !isAuthenticated) {
      router.push('/login')
    }
  }, [hydrated, isAuthenticated, router])

  // Licence hydration (licence.md #20): verify on entry — blocked → /license —
  // then re-check every 5 minutes so a renewal on the controller recovers the
  // session without a manual reload (gateway cache ≤60s + this poll).
  useEffect(() => {
    if (!hydrated || !isAuthenticated) return
    let cancelled = false

    const run = async () => {
      const status = await checkLicense()
      if (cancelled) return
      if (status?.enforced && !status.valid && !status.inGrace) {
        router.replace('/license')
        return
      }
      // Direct MC truth (independent of the gateway): a dead licence or a
      // stripped/disabled guard must still land the user on /license.
      const mc = await checkMc()
      if (!cancelled && mc?.blocked) router.replace('/license')
    }
    run()
    const id = setInterval(run, RECHECK_MS)
    return () => {
      cancelled = true
      clearInterval(id)
    }
  }, [hydrated, isAuthenticated, checkLicense, checkMc, router])

  if (!hydrated || !isAuthenticated || !capabilitiesLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex items-center gap-3 text-sm text-text-muted">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          <span>
            {!hydrated
              ? 'Loading…'
              : !isAuthenticated
                ? 'Redirecting to sign in…'
                : 'Loading workspace…'}
          </span>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        <GraceBanner />
        <Header />
        <main className="flex-1 overflow-y-auto p-4 md:p-5 bg-background text-xs route-enter">
          {children}
        </main>
      </div>
    </div>
  )
}
