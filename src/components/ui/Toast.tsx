'use client'

import { create } from 'zustand'
import { useEffect } from 'react'
import { CheckCircle2, XCircle, AlertTriangle, Info, X } from 'lucide-react'
import { cn } from '@/lib/utils'

type ToastKind = 'success' | 'error' | 'warning' | 'info'

interface ToastItem {
  id: string
  kind: ToastKind
  message: string
  duration: number
}

interface ToastState {
  toasts: ToastItem[]
  push: (kind: ToastKind, message: string, duration?: number) => void
  dismiss: (id: string) => void
}

const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  push: (kind, message, duration = 3500) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    set((s) => ({ toasts: [...s.toasts, { id, kind, message, duration }] }))
    return id
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))

export const toast = {
  success: (message: string, duration?: number) => useToastStore.getState().push('success', message, duration),
  error: (message: string, duration?: number) => useToastStore.getState().push('error', message, duration),
  warning: (message: string, duration?: number) => useToastStore.getState().push('warning', message, duration),
  info: (message: string, duration?: number) => useToastStore.getState().push('info', message, duration),
}

const kindStyle: Record<ToastKind, { bg: string; icon: React.ReactNode }> = {
  success: { bg: 'bg-success text-white border-success', icon: <CheckCircle2 className="w-4 h-4" /> },
  error: { bg: 'bg-error text-white border-error', icon: <XCircle className="w-4 h-4" /> },
  warning: { bg: 'bg-warning text-background border-warning', icon: <AlertTriangle className="w-4 h-4" /> },
  info: { bg: 'bg-secondary text-white border-secondary', icon: <Info className="w-4 h-4" /> },
}

function ToastItemView({ item, onDismiss }: { item: ToastItem; onDismiss: (id: string) => void }) {
  useEffect(() => {
    if (item.duration <= 0) return
    const t = setTimeout(() => onDismiss(item.id), item.duration)
    return () => clearTimeout(t)
  }, [item.id, item.duration, onDismiss])

  const style = kindStyle[item.kind]

  return (
    <div
      role="status"
      className={cn(
        'flex items-center gap-2 px-4 py-3 rounded-lg border shadow-lg text-xs font-medium min-w-[260px] max-w-[420px] animate-slide-in-right',
        style.bg
      )}
    >
      <span className="shrink-0">{style.icon}</span>
      <span className="flex-1">{item.message}</span>
      <button onClick={() => onDismiss(item.id)} className="shrink-0 opacity-80 hover:opacity-100 transition-opacity" aria-label="Dismiss">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  )
}

export function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts)
  const dismiss = useToastStore((s) => s.dismiss)
  if (toasts.length === 0) return null
  return (
    <div className="fixed top-4 right-4 z-[200] flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto">
          <ToastItemView item={t} onDismiss={dismiss} />
        </div>
      ))}
    </div>
  )
}