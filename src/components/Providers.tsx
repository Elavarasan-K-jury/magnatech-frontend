'use client'

import { useEffect } from 'react'
import { FeatureNamesProvider } from '@/hooks/useFeatureNames'
import { useThemeStore } from '@/store/themeStore'
import { useAuthStore } from '@/store/authStore'
import { useNotificationStore } from '@/store/notificationStore'
import { ToastContainer } from '@/components/ui/Toast'
import { ConfirmDialogHost } from '@/components/ui/ConfirmDialog'
import { NotificationToasts } from '@/components/ui/NotificationToasts'

export function Providers({ children }: { children: React.ReactNode }) {
  const loadTheme = useThemeStore((s) => s.loadFromProfile)
  const user = useAuthStore((s) => s.user)
  const startPolling = useNotificationStore((s) => s.startPolling)
  const stopPolling = useNotificationStore((s) => s.stopPolling)

  useEffect(() => {
    if (user) loadTheme()
  }, [user, loadTheme])

  useEffect(() => {
    if (user) startPolling()
    else stopPolling()
    return () => stopPolling()
  }, [user, startPolling, stopPolling])

  return (
    <FeatureNamesProvider>
      {children}
      <ToastContainer />
      <NotificationToasts />
      <ConfirmDialogHost />
    </FeatureNamesProvider>
  )
}
