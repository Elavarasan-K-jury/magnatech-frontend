'use client'

import { create } from 'zustand'
import { getInAppNotifications, markInAppNotificationRead, markAllInAppNotificationsRead } from '@/lib/api'
import type { InAppNotification } from '@/types'

const POLL_MS = 10000
const TOAST_QUEUE_MAX = 6

let timer: ReturnType<typeof setInterval> | null = null
const seenIds = new Set<string>()
let primed = false

interface NotificationState {
  enabled: boolean
  unreadCount: number
  notifications: InAppNotification[]
  toasts: InAppNotification[]
  fetch: () => Promise<void>
  startPolling: () => void
  stopPolling: () => void
  markRead: (id: string) => Promise<void>
  markAllRead: () => Promise<void>
  dismissToast: (id: string) => void
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  enabled: true,
  unreadCount: 0,
  notifications: [],
  toasts: [],

  fetch: async () => {
    try {
      const feed = await getInAppNotifications()
      if (!primed) {
        primed = true
        feed.notifications.forEach((n) => seenIds.add(n.id))
        set({ enabled: feed.enabled, unreadCount: feed.unreadCount, notifications: feed.notifications })
        return
      }
      const fresh = feed.enabled ? feed.notifications.filter((n) => !seenIds.has(n.id) && !n.readAt).reverse() : []
      fresh.forEach((n) => seenIds.add(n.id))
      set((s) => ({
        enabled: feed.enabled,
        unreadCount: feed.unreadCount,
        notifications: feed.notifications,
        toasts: feed.enabled ? [...fresh, ...s.toasts].slice(0, TOAST_QUEUE_MAX) : s.toasts,
      }))
    } catch {
      /* transient network error — keep last known state */
    }
  },

  startPolling: () => {
    if (timer) return
    get().fetch()
    timer = setInterval(() => get().fetch(), POLL_MS)
  },

  stopPolling: () => {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
    primed = false
    seenIds.clear()
  },

  markRead: async (id: string) => {
    try {
      await markInAppNotificationRead(id)
      set((s) => ({
        unreadCount: Math.max(0, s.unreadCount - 1),
        notifications: s.notifications.map((n) => (n.id === id && !n.readAt ? { ...n, readAt: new Date().toISOString() } : n)),
        toasts: s.toasts.filter((n) => n.id !== id),
      }))
    } catch {
      /* ignore */
    }
  },

  markAllRead: async () => {
    try {
      await markAllInAppNotificationsRead()
      const now = new Date().toISOString()
      set((s) => ({
        unreadCount: 0,
        notifications: s.notifications.map((n) => (n.readAt ? n : { ...n, readAt: now })),
        toasts: [],
      }))
    } catch {
      /* ignore */
    }
  },

  dismissToast: (id: string) => set((s) => ({ toasts: s.toasts.filter((n) => n.id !== id) })),
}))
