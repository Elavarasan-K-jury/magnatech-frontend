'use client'

import { useAuthStore } from '@/store/authStore'
import { useThemeStore } from '@/store/themeStore'
import { useFYStore, useFY } from '@/store/fyStore'
import { useNotificationStore } from '@/store/notificationStore'
import { LogOut, Sun, Moon, ChevronDown, Bell, X } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { useState, useRef, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { GlobalSearch } from '@/components/layout/GlobalSearch'
import { SupportWidget } from '@/components/support/SupportWidget'
import { getFinancialYear, resolveFileUrl, timeAgo } from '@/lib/utils'
import type { ThemeMode } from '@/types'

const THEME_OPTIONS: { mode: ThemeMode; label: string; icon: typeof Sun }[] = [
  { mode: 'light', label: 'Light', icon: Sun },
  { mode: 'dark', label: 'Dark', icon: Moon },
]

export function Header() {
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const { mode: themeMode, previewMode, save } = useThemeStore()
  const fyStartYear = useFYStore((s) => s.startYear)
  const setFY = useFYStore((s) => s.setFY)
  const fy = useFY()
  const router = useRouter()
  const notifEnabled = useNotificationStore((s) => s.enabled)
  const unreadCount = useNotificationStore((s) => s.unreadCount)
  const notifications = useNotificationStore((s) => s.notifications)
  const markRead = useNotificationStore((s) => s.markRead)
  const markAllRead = useNotificationStore((s) => s.markAllRead)
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)
  const [showThemeMenu, setShowThemeMenu] = useState(false)
  const [showFYMenu, setShowFYMenu] = useState(false)
  const [showBellMenu, setShowBellMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const fyMenuRef = useRef<HTMLDivElement>(null)
  const bellMenuRef = useRef<HTMLDivElement>(null)

  const fyOptions: number[] = []
  const currentFY = getFinancialYear().startYear
  for (let y = currentFY - 5; y <= currentFY + 1; y++) fyOptions.push(y)

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowThemeMenu(false)
      }
      if (fyMenuRef.current && !fyMenuRef.current.contains(e.target as Node)) {
        setShowFYMenu(false)
      }
      if (bellMenuRef.current && !bellMenuRef.current.contains(e.target as Node)) {
        setShowBellMenu(false)
      }
    }
    if (showThemeMenu || showFYMenu || showBellMenu) document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [showThemeMenu, showFYMenu, showBellMenu])

  function openNotification(n: { id: string; link: string | null }) {
    markRead(n.id)
    setShowBellMenu(false)
    if (n.link) router.push(n.link)
  }

  return (
    <header className="h-11 bg-surface border-b border-border flex items-center justify-between px-4 sticky top-0 z-40 shadow-[0_1px_2px_rgba(0,0,0,0.12),0_10px_28px_-24px_rgba(0,0,0,0.5)]">
      <GlobalSearch />
      <div className="flex items-center gap-3">
        <div className="relative" ref={fyMenuRef}>
          <button
            onClick={() => setShowFYMenu(!showFYMenu)}
            className="hidden sm:flex items-center gap-1 px-2.5 h-7 bg-primary/10 text-primary rounded-md text-[11px] font-semibold hover:bg-primary/20 transition-colors"
            title="Select Financial Year (applies to date filters across the ERP)"
          >
            FY {fy.label} <ChevronDown className="w-3 h-3" />
          </button>
          {showFYMenu && (
            <div className="absolute right-0 top-full mt-1 w-48 bg-surface border border-border rounded-lg shadow-lg overflow-hidden">
              <div className="px-3 py-1.5 text-[10px] font-semibold text-text-muted uppercase tracking-wide border-b border-border">Financial Year</div>
              {fyOptions.map((y) => {
                const label = `Apr ${y} - Mar ${y + 1}`
                return (
                  <button
                    key={y}
                    onClick={() => { setFY(y); setShowFYMenu(false) }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 text-xs transition-colors ${fyStartYear === y ? 'text-primary bg-primary/10' : 'text-text-muted hover:text-text-primary hover:bg-sidebar-hover'}`}
                  >
                    {label}
                    {fyStartYear === y && <span className="text-[9px] font-semibold bg-primary text-white rounded px-1 py-0.5">Current</span>}
                  </button>
                )
              })}
            </div>
          )}
        </div>
        <div className="relative" ref={menuRef}>
            <button
              onClick={() => setShowThemeMenu(!showThemeMenu)}
              className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover transition-colors"
              title="Theme"
            >
            {themeMode === 'dark' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
          </button>
          {showThemeMenu && (
            <div className="absolute right-0 top-full mt-1 w-28 bg-surface border border-border rounded-lg shadow-lg overflow-hidden">
              {THEME_OPTIONS.map(({ mode, label, icon: Icon }) => (
                <button
                  key={mode}
                  onClick={() => { previewMode(mode); save(); setShowThemeMenu(false) }}
                  className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs transition-colors ${themeMode === mode ? 'text-primary bg-primary/10' : 'text-text-muted hover:text-text-primary hover:bg-sidebar-hover'}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        <SupportWidget />
        {notifEnabled && (
          <div className="relative" ref={bellMenuRef}>
            <button
              onClick={() => setShowBellMenu(!showBellMenu)}
              className="relative p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover transition-colors"
              title="Notifications"
            >
              <Bell className="w-3.5 h-3.5" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-primary text-[9px] font-bold text-white flex items-center justify-center">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
            {showBellMenu && (
              <>
                <div className="fixed inset-0 bg-black/30 z-40" onClick={() => setShowBellMenu(false)} />
                <aside className="fixed right-0 top-0 h-full w-96 max-w-[92vw] bg-surface border-l border-border shadow-2xl z-50 flex flex-col animate-drawer-in">
                  <div
                    className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0"
                    style={{ backgroundImage: 'linear-gradient(90deg, color-mix(in srgb, var(--color-primary) 10%, transparent), transparent)' }}
                  >
                    <div className="flex items-center gap-2">
                      <Bell className="w-4 h-4 text-primary" />
                      <span className="text-sm font-bold text-text-primary">Notifications</span>
                      {unreadCount > 0 && (
                        <span className="min-w-[16px] h-4 px-1 rounded-full bg-primary text-[9px] font-bold text-white flex items-center justify-center">
                          {unreadCount}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => markAllRead()}
                        disabled={unreadCount === 0}
                        className="text-[10px] text-primary hover:underline disabled:opacity-40 disabled:no-underline"
                      >
                        Mark all read
                      </button>
                      <button
                        onClick={() => setShowBellMenu(false)}
                        className="p-1 text-text-muted hover:text-text-primary rounded hover:bg-sidebar-hover transition-colors"
                        aria-label="Close notifications"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-10 text-center text-xs text-text-muted">No notifications yet</div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          onClick={() => openNotification(n)}
                          className={`w-full flex items-start gap-2.5 px-4 py-3 text-left hover:bg-sidebar-hover transition-colors border-b border-border/50 ${n.readAt ? 'opacity-60' : 'bg-primary/5'}`}
                        >
                          <span className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${n.readAt ? 'bg-border' : 'bg-primary'}`} />
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs font-medium text-text-primary">{n.title}</span>
                            {n.body && <span className="block text-[11px] text-text-muted mt-0.5">{n.body}</span>}
                            <span className="block text-[10px] text-text-muted mt-1">{timeAgo(n.createdAt)}</span>
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                  <div className="px-4 py-2 border-t border-border text-[10px] text-text-muted shrink-0">
                    Click a notification to open it
                  </div>
                </aside>
              </>
            )}
          </div>
        )}
        <Link href="/dashboard/profile" className="flex items-center gap-2 text-xs text-text-muted hover:text-text-primary transition-colors px-1.5 py-1 rounded-lg hover:bg-sidebar-hover">
          {user?.avatarUrl ? (
            <img src={resolveFileUrl(user.avatarUrl)} alt="" className="w-6 h-6 rounded-full object-cover border border-border" />
          ) : (
            <div className="w-6 h-6 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-[10px] font-bold text-primary">
              {user?.firstName?.charAt(0)}{user?.lastName?.charAt(0)}
            </div>
          )}
          <span className="hidden sm:inline font-medium">{user?.firstName} {user?.lastName}</span>
        </Link>
        <button
          onClick={() => setShowLogoutConfirm(true)}
          className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover transition-colors"
          title="Sign Out"
        >
          <LogOut className="w-3.5 h-3.5" />
        </button>
      </div>

      <Modal open={showLogoutConfirm} onClose={() => setShowLogoutConfirm(false)} title="Sign Out">
        <p className="text-xs text-text-muted mb-4">Are you sure you want to sign out?</p>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setShowLogoutConfirm(false)}>Cancel</Button>
          <Button variant="danger" onClick={async () => { setShowLogoutConfirm(false); await logout(); window.location.href = '/login' }}>Sign Out</Button>
        </div>
      </Modal>
    </header>
  )
}
