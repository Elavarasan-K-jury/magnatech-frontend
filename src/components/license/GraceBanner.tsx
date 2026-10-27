'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { useLicenseStore } from '@/store/licenseStore'

/**
 * Non-blocking grace strip (licence.md #24): shown while the licence is
 * still honoured but the grace window is counting down. Locked/unreachable
 * states never reach here — they own /license outright.
 *
 * The remaining-time value lives in state (updated by a timer) so the render
 * itself stays pure — no clock reads during render.
 */
export function GraceBanner() {
  const status = useLicenseStore((s) => s.status)
  const graceUntil =
    status?.enforced && status.inGrace && status.graceUntil ? status.graceUntil : null
  const [msLeft, setMsLeft] = useState<number | null>(null)

  useEffect(() => {
    if (!graceUntil) return
    const update = () => setMsLeft(new Date(graceUntil).getTime() - Date.now())
    const first = setTimeout(update, 0)
    const id = setInterval(update, 60_000)
    return () => {
      clearTimeout(first)
      clearInterval(id)
    }
  }, [graceUntil])

  if (!graceUntil || msLeft === null || !Number.isFinite(msLeft) || msLeft <= 0) return null

  const days = Math.ceil(msLeft / 86_400_000)
  const hours = Math.ceil((msLeft % 86_400_000) / 3_600_000)
  const left = days >= 1 ? `${days} day${days === 1 ? '' : 's'}` : `${Math.max(1, hours)} hour${hours === 1 ? '' : 's'}`

  return (
    <div className="bg-warning/15 border-b border-warning/40 text-warning text-xs px-4 py-2 flex items-center justify-between gap-3 shrink-0">
      <div className="flex items-center gap-2 min-w-0">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">
          Licence grace period — full operation ends in <strong>{left}</strong>. Renew to avoid interruption.
        </span>
      </div>
      {/* Always the in-app page — it owns renewal UX (portal link vs contact-admin). */}
      <a
        href="/license"
        className="shrink-0 font-semibold underline underline-offset-2 hover:opacity-80"
      >
        Renew now
      </a>
    </div>
  )
}
