'use client'

import { useState, useEffect } from 'react'
import { getCompany } from '@/lib/api'
import { resolveFileUrl } from '@/lib/utils'

export function Logo({ className = 'w-full' }: { className?: string }) {
  const [logoUrl, setLogoUrl] = useState<string | null>(null)

  useEffect(() => {
    const fetchLogo = () => {
      getCompany().then((c) => {
        if (c?.logoUrl) setLogoUrl(c.logoUrl)
      }).catch(() => {})
    }
    fetchLogo()
    const onFocus = () => fetchLogo()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [])

  if (logoUrl) {
    return (
      <span className={`inline-block relative ${className}`}>
        <img src={resolveFileUrl(logoUrl)} alt="Company Logo" className="h-full w-auto object-contain" />
      </span>
    )
  }

  return (
    <span className={`inline-block relative ${className}`}>
      <img
        src="/jury-aero.png"
        alt="Jury Aero"
        className="h-full w-auto hidden logo-theme-dark"
      />
      <img
        src="/logo-white-theme.png"
        alt="Jury Aero"
        className="h-full w-auto hidden logo-theme-light"
      />
    </span>
  )
}
