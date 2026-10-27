'use client'

import { useEffect, useState } from 'react'
import type { CSSProperties, ImgHTMLAttributes } from 'react'
import { fetchBranding, getBranding } from '@/lib/api'
import { resolveFileUrl } from '@/lib/utils'
import type { CompanyBranding } from '@/types'

export function useBranding(): CompanyBranding | null {
  const [branding, setBranding] = useState<CompanyBranding | null>(null)

  useEffect(() => {
    let alive = true
    fetchBranding().then((b) => { if (alive) setBranding(b) })
    const onFocus = () => { getBranding().then(setBranding).catch(() => {}) }
    window.addEventListener('focus', onFocus)
    return () => { alive = false; window.removeEventListener('focus', onFocus) }
  }, [])

  return branding
}

function applyFavicon(href: string) {
  if (typeof document === 'undefined') return
  const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]'))
  if (links.length === 0) {
    const link = document.createElement('link')
    link.rel = 'icon'
    link.href = href
    document.head.appendChild(link)
    return
  }
  // Keep the type Next generated, only repoint the href.
  links.forEach((link) => { link.href = href })
}

/** Sets the tab title (and the favicon, when the company logo is icon-shaped). */
export function BrandingHead() {
  const branding = useBranding()

  useEffect(() => {
    if (!branding) return
    if (branding.name) document.title = branding.name
    const logo = branding.logoUrl || branding.logoUrlDark
    if (!logo) return
    const href = resolveFileUrl(logo)
    const img = new Image()
    img.onload = () => {
      // Wide logos (wordmark lockups) stay out of the tab bar — the static
      // emblem generated from the default logo remains the favicon.
      if (img.naturalWidth === img.naturalHeight) applyFavicon(href)
    }
    img.src = href
  }, [branding])

  return null
}

/** Company logo with the themed default as fallback (login/auth surfaces). */
export function CompanyLogo({
  fallback,
  variant = 'dark',
  className = 'h-20 w-auto max-w-full object-contain',
  ...rest
}: {
  fallback: string
  variant?: 'dark' | 'light'
  className?: string
} & ImgHTMLAttributes<HTMLImageElement>) {
  const branding = useBranding()
  const uploaded = variant === 'dark'
    ? branding?.logoUrlDark || branding?.logoUrl || null
    : branding?.logoUrl || branding?.logoUrlDark || null
  const src = uploaded ? resolveFileUrl(uploaded) : fallback
  const alt = rest.alt !== undefined ? rest.alt : (branding?.name || 'Company Logo')

  return <img {...rest} src={src} alt={alt} className={className} />
}

/** Footer line that shows the company name from settings when one is set. */
export function Copyright({
  fallback = 'Drishtam',
  className,
  style,
}: {
  fallback?: string
  className?: string
  style?: CSSProperties
}) {
  const branding = useBranding()
  return (
    <p className={className} style={style}>&copy; 2026 {branding?.name || fallback}. All rights reserved.</p>
  )
}
