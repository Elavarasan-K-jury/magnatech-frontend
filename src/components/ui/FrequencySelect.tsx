'use client'

import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { FREQUENCY_OPTIONS, normalizeFrequency } from '@/lib/frequencyOptions'

interface FrequencySelectProps {
  label?: string
  value: string
  onChange: (value: string) => void
  error?: string
  id?: string
  disabled?: boolean
  placeholder?: string
}

export function FrequencySelect({
  label, value, onChange, error, id, disabled = false, placeholder = 'Select / type frequency...',
}: FrequencySelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [pos, setPos] = useState<{ top: number; left: number; below: boolean } | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const selected = FREQUENCY_OPTIONS.find((o) => o.value === value) || (value ? { value, label: value } : null)

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node) && triggerRef.current && !triggerRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  useEffect(() => {
    if (!open || !triggerRef.current) return
    const rect = triggerRef.current.getBoundingClientRect()
    const panelH = 320
    const below = rect.bottom + panelH < window.innerHeight - 8
    setPos({
      left: Math.min(rect.left, window.innerWidth - 340),
      top: below ? rect.bottom + 4 : Math.max(8, rect.top - panelH - 4),
      below,
    })
  }, [open])

  function pick(v: string) {
    const n = normalizeFrequency(v)
    onChange(n)
    setOpen(false)
    setQuery('')
  }

  const q = query.trim()
  const filtered = FREQUENCY_OPTIONS.filter((o) => !q || o.label.toLowerCase().includes(q.toLowerCase()))
  const isNumber = /^\d+$/.test(q)
  const exactMatch = FREQUENCY_OPTIONS.some((o) => o.label.toLowerCase() === q.toLowerCase())
  const customAllowed = q.length > 0 && !exactMatch && !isNumber

  return (
    <div className="space-y-1">
      {label && <label htmlFor={id} className="block text-sm font-medium text-text-primary">{label}</label>}
      <button
        type="button"
        id={id}
        ref={triggerRef}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'flex h-10 w-full items-center justify-between gap-2 rounded-lg border px-3 text-left text-sm shadow-sm transition-colors',
          disabled ? 'cursor-default border-transparent bg-transparent text-text-primary' : 'border-border bg-surface text-text-primary hover:border-primary',
          error ? 'border-error' : ''
        )}
      >
        <span className={cn('truncate', value ? 'text-text-primary' : 'text-text-muted')}>{selected ? selected.label : placeholder}</span>
        <ChevronDown className={cn('w-4 h-4 shrink-0 text-text-muted transition-transform', open ? 'rotate-180' : '')} />
      </button>
      {open && pos && createPortal(
        <div
          ref={panelRef}
          className={cn('fixed z-[100] w-[320px] rounded-lg border border-border bg-surface-muted shadow-xl flex flex-col', pos.below ? '' : 'flex-col-reverse')}
          style={{ top: pos.top, left: pos.left }}
        >
          <div className="relative p-2 border-b border-border shrink-0">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-muted pointer-events-none" />
            <input
              type="text"
              autoFocus
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && isNumber) pick(q)
                else if (e.key === 'Enter' && customAllowed) pick(q)
                else if (e.key === 'Escape') setOpen(false)
              }}
              placeholder={isNumber ? `Enter → ${q} month${q === '1' ? '' : 's'}` : 'Type a number or search...'}
              className="w-full rounded-md border border-border bg-background pl-8 pr-2 py-1.5 text-xs text-text-primary outline-none focus:border-primary focus:ring-1 focus:ring-primary/40"
            />
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto">
            <ul className="py-1">
              {filtered.length === 0 && !isNumber && !customAllowed ? (
                <li className="px-3 py-2 text-xs text-text-muted">No frequencies found</li>
              ) : (
                filtered.map((o) => (
                  <li key={o.value}>
                    <button
                      type="button"
                      className={cn(
                        'w-full text-left px-3 py-2 text-sm hover:bg-sidebar-hover',
                        o.value === value && 'bg-primary/10 text-primary'
                      )}
                      onClick={() => pick(o.value)}
                    >
                      {o.label}
                    </button>
                  </li>
                ))
              )}
            </ul>
            {isNumber && (
              <button
                type="button"
                className="w-full text-left px-3 py-2 text-sm text-primary bg-primary/5 border-t border-border hover:bg-primary/10 font-medium"
                onClick={() => pick(q)}
              >
                Use {q === '1' ? '1 Month' : `${q} Months`}
              </button>
            )}
            {customAllowed && (
              <button
                type="button"
                className="w-full text-left px-3 py-2 text-sm text-primary bg-primary/5 border-t border-border hover:bg-primary/10 font-medium"
                onClick={() => pick(q)}
              >
                Use "{q}"
              </button>
            )}
          </div>
        </div>,
        document.body
      )}
      {error && <p className="text-sm text-error">{error}</p>}
    </div>
  )
}