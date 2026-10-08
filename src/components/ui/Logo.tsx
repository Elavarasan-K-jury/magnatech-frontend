'use client'

import { useState, useEffect } from 'react'
import { getCompany } from '@/lib/api'
import { resolveFileUrl } from '@/lib/utils'

function useThemeName() {
  const [theme, setTheme] = useState<string>('dark')
  useEffect(() => {
    const read = () => setTheme(document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark')
    read()
    const mo = new MutationObserver(read)
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => mo.disconnect()
  }, [])
  return theme
}

export function Logo({ className = 'h-14 w-56' }: { className?: string }) {
  const [urls, setUrls] = useState<{ light: string | null; dark: string | null }>({ light: null, dark: null })
  const theme = useThemeName()

  useEffect(() => {
    const fetchLogo = () => {
      getCompany()
        .then((c) => setUrls({ light: c.logoUrl || null, dark: c.logoUrlDark || null }))
        .catch(() => {})
    }
    fetchLogo()
    const onFocus = () => fetchLogo()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [])

  const uploaded = theme === 'light'
    ? (urls.light || urls.dark)
    : (urls.dark || urls.light)
  const src = uploaded
    ? resolveFileUrl(uploaded)
    : theme === 'light' ? '/logo-white-theme.png' : '/logo-dark-theme.png'

  return (
    <span className={`inline-flex items-center ${className}`}>
      <img src={src} alt="Company Logo" className="max-h-full max-w-full object-contain" />
    </span>
  )
}
