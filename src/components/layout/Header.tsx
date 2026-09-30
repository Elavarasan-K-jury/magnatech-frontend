'use client'

import { useAuthStore } from '@/store/authStore'
import { useThemeStore } from '@/store/themeStore'
import { useFYStore, useFY } from '@/store/fyStore'
import { LogOut, Sun, Moon, ChevronDown } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { useState, useRef, useEffect } from 'react'
import Link from 'next/link'
import { GlobalSearch } from '@/components/layout/GlobalSearch'
import { getFinancialYear, resolveFileUrl } from '@/lib/utils'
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
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)
  const [showThemeMenu, setShowThemeMenu] = useState(false)
  const [showFYMenu, setShowFYMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const fyMenuRef = useRef<HTMLDivElement>(null)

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
    }
    if (showThemeMenu || showFYMenu) document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [showThemeMenu, showFYMenu])

  return (
    <header className="h-11 bg-surface border-b border-border flex items-center justify-between px-4 sticky top-0 z-40">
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
            className="p-1.5 text-text-muted hover:text-text-primary rounded-lg hover:bg-sidebar-hover transition-colors"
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
        <Link href="/dashboard/profile" className="flex items-center gap-1.5 text-xs text-text-muted hover:text-text-primary transition-colors">
          {user?.avatarUrl ? (
            <img src={resolveFileUrl(user.avatarUrl)} alt="" className="w-5 h-5 rounded-full object-cover" />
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
