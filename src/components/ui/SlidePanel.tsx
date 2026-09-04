'use client'

import { X } from 'lucide-react'
import { useEffect } from 'react'
import { Badge } from './Badge'

interface SlidePanelProps {
  open: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
  footer?: React.ReactNode
  width?: 'md' | 'lg' | 'xl' | '2xl' | 'full'
  mode?: 'create' | 'edit' | 'view' | 'qa'
}

const modeBadge: Record<string, { label: string; variant: 'success' | 'danger' | 'warning' | 'info' | 'default' }> = {
  create: { label: 'Creating', variant: 'default' },
  edit: { label: 'Editing', variant: 'warning' },
  view: { label: 'Viewing', variant: 'info' },
  qa: { label: 'QA', variant: 'warning' },
}

export function SlidePanel({ open, onClose, title, children, footer, width = 'md', mode }: SlidePanelProps) {
  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => { document.body.style.overflow = '' }
  }, [open])

  if (!open) return null

  const badge = mode ? modeBadge[mode] : null

  const wrappedChildren = mode === 'view' ? (
    <fieldset disabled className="contents">
      {children}
    </fieldset>
  ) : children

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/70" onClick={onClose} />
      <div
        className={`relative bg-surface shadow-xl border-l border-border h-full flex flex-col animate-slide-in ${width === 'full' ? 'w-full' : width === '2xl' ? 'w-4/5' : width === 'xl' ? 'w-3/5' : width === 'lg' ? 'w-[720px]' : 'w-[560px]'}`}
        style={width === 'full' ? undefined : { maxWidth: 'calc(100vw - 3rem)' }}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-surface-muted shrink-0">
          <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
            {title}
            {badge && <Badge variant={badge.variant}>{badge.label}</Badge>}
          </h2>
          <button onClick={onClose} className="p-1.5 text-text-muted hover:text-text-primary rounded-lg hover:bg-sidebar-hover">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {wrappedChildren}
        </div>
        {footer && (
          <div className="px-5 py-4 border-t border-border shrink-0">
            {footer}
          </div>
        )}
      </div>
      <style jsx global>{`
        @keyframes slideIn {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }
        .animate-slide-in {
          animation: slideIn 0.2s ease-out;
        }
      `}</style>
    </div>
  )
}
