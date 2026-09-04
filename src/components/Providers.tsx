'use client'

import { useEffect } from 'react'
import { FeatureNamesProvider } from '@/hooks/useFeatureNames'
import { useThemeStore } from '@/store/themeStore'
import { useAuthStore } from '@/store/authStore'
import { ToastContainer } from '@/components/ui/Toast'
import { ConfirmDialogHost } from '@/components/ui/ConfirmDialog'

export function Providers({ children }: { children: React.ReactNode }) {
  const loadTheme = useThemeStore((s) => s.loadFromProfile)
  const user = useAuthStore((s) => s.user)

  useEffect(() => {
    if (user) loadTheme()
  }, [user, loadTheme])

  return (
    <FeatureNamesProvider>
      {children}
      <ToastContainer />
      <ConfirmDialogHost />
    </FeatureNamesProvider>
  )
}
