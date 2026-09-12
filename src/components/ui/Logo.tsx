'use client'

import { useState, useEffect } from 'react'
import { getCompany } from '@/lib/api'

export function Logo({ className = 'w-full' }: { className?: string }) {
  const [logoUrl, setLogoUrl] = useState<string | null>(null)

  useEffect(() => {
    getCompany().then((c) => {
      if (c?.logoUrl) setLogoUrl(c.logoUrl)
    }).catch(() => {})
  }, [])

  if (logoUrl) {
    return (
      <span className={`inline-block relative ${className}`}>
        <img src={logoUrl} alt="Company Logo" className="h-full w-auto object-contain" />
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
