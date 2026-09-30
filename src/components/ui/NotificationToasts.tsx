'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Bell, X } from 'lucide-react'
import { useNotificationStore } from '@/store/notificationStore'
import { timeAgo } from '@/lib/utils'
import type { InAppNotification } from '@/types'

const TOAST_LIFETIME_MS = 10000
const MAX_VISIBLE = 3

function NotificationToastItem({ item, onClose }: { item: InAppNotification; onClose: (id: string) => void }) {
  const router = useRouter()
  const markRead = useNotificationStore((s) => s.markRead)

  useEffect(() => {
    const t = setTimeout(() => onClose(item.id), TOAST_LIFETIME_MS)
    return () => clearTimeout(t)
  }, [item.id, onClose])

  function handleClick() {
    markRead(item.id)
    onClose(item.id)
    if (item.link) router.push(item.link)
  }

  return (
    <div
      role="status"
      onClick={handleClick}
      className="pointer-events-auto w-80 bg-surface border border-border rounded-lg shadow-lg cursor-pointer animate-slide-in-right overflow-hidden"
    >
      <div className="flex items-start gap-2.5 p-3">
        <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
          <Bell className="w-3.5 h-3.5 text-primary" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-text-primary truncate">{item.title}</p>
          {item.body && <p className="text-[11px] text-text-muted mt-0.5 line-clamp-2">{item.body}</p>}
          <p className="text-[10px] text-text-muted mt-1">{timeAgo(item.createdAt)}</p>
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation()
            onClose(item.id)
          }}
          className="shrink-0 p-0.5 text-text-muted hover:text-text-primary rounded"
          aria-label="Close notification"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="h-0.5 bg-border/50">
        <div className="h-full bg-primary animate-notif-shrink" />
      </div>
    </div>
  )
}

export function NotificationToasts() {
  const toasts = useNotificationStore((s) => s.toasts)
  const enabled = useNotificationStore((s) => s.enabled)
  const dismissToast = useNotificationStore((s) => s.dismissToast)

  if (!enabled || toasts.length === 0) return null

  return (
    <div className="fixed right-4 top-16 z-[150] flex flex-col gap-2 pointer-events-none">
      {toasts.slice(0, MAX_VISIBLE).map((item) => (
        <NotificationToastItem key={item.id} item={item} onClose={dismissToast} />
      ))}
    </div>
  )
}
