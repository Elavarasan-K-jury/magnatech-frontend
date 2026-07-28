'use client'

import { useAuthStore } from '@/store/authStore'
import { useThemeStore } from '@/store/themeStore'
import { LogOut, Sun, Moon, Monitor } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { useState, useRef, useEffect } from 'react'
import Link from 'next/link'
import { GlobalSearch } from '@/components/layout/GlobalSearch'
import type { ThemeMode } from '@/types'

const THEME_OPTIONS: { mode: ThemeMode; label: string; icon: typeof Sun }[] = [
  { mode: 'dark', label: 'Dark', icon: Moon },
  { mode: 'light', label: 'Light', icon: Sun },
  { mode: 'system', label: 'System', icon: Monitor },
]

export function Header() {
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const { mode: themeMode, setMode: setThemeMode } = useThemeStore()
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)
  const [showThemeMenu, setShowThemeMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowThemeMenu(false)
      }
    }
    if (showThemeMenu) document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [showThemeMenu])

  return (
    <header className="h-11 bg-surface border-b border-border flex items-center justify-between px-4 sticky top-0 z-40">
      <GlobalSearch />
      <div className="flex items-center gap-3">
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setShowThemeMenu(!showThemeMenu)}
            className="p-1.5 text-text-muted hover:text-text-primary rounded-lg hover:bg-sidebar-hover transition-colors"
            title="Theme"
          >
            {themeMode === 'light' ? <Sun className="w-3.5 h-3.5" /> : themeMode === 'system' ? <Monitor className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
          {showThemeMenu && (
            <div className="absolute right-0 top-full mt-1 w-28 bg-surface border border-border rounded-lg shadow-lg overflow-hidden">
              {THEME_OPTIONS.map(({ mode, label, icon: Icon }) => (
                <button
                  key={mode}
                  onClick={() => { setThemeMode(mode); setShowThemeMenu(false) }}
                  className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs transition-colors ${themeMode === mode ? 'text-primary bg-primary/10' : 'text-text-muted hover:text-text-primary hover:bg-sidebar-hover'}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        <Link href="/dashboard/profile" className="flex items-center gap-1.5 text-xs text-text-muted hover:text-text-primary transition-colors">
          {user?.avatarUrl ? (
            <img src={user.avatarUrl} alt="" className="w-5 h-5 rounded-full object-cover" />
          ) : (
            <div className="w-5 h-5 rounded-full bg-secondary/20 flex items-center justify-center text-[10px] font-bold text-secondary">
              {user?.firstName?.charAt(0)}{user?.lastName?.charAt(0)}
            </div>
          )}
          <span>{user?.firstName} {user?.lastName}</span>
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
