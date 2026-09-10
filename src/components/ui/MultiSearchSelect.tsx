'use client'

import { useState, useRef, useEffect } from 'react'
import { Search, X } from 'lucide-react'

interface Props {
  id?: string
  label?: string
  options: { value: string; label: string }[]
  value: string[]
  onChange: (v: string[]) => void
  placeholder?: string
  searchPlaceholder?: string
  disabled?: boolean
  maxResults?: number
  className?: string
  error?: string
  allowCustom?: boolean
}

export function MultiSearchSelect({ id, label, options, value, onChange, placeholder = 'Select...', searchPlaceholder = 'Search...', disabled, maxResults = 50, className = '', error, allowCustom }: Props) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  const query = q.trim().toLowerCase()
  const available = options
    .filter((o) => !value.includes(o.value))
    .filter((o) => !query || o.label.toLowerCase().includes(query))
    .slice(0, maxResults)

  const selected = value.map((v) => options.find((o) => o.value === v) || { value: v, label: v })

  function toggle(val: string) {
    onChange(value.includes(val) ? value.filter((v) => v !== val) : [...value, val])
  }

  function addCustom() {
    const trimmed = q.trim()
    if (trimmed && !value.includes(trimmed)) {
      onChange([...value, trimmed])
    }
    setQ('')
  }

  return (
    <div ref={rootRef} className={className}>
      {label && <label htmlFor={id} className="block text-sm font-medium text-text-primary mb-1">{label}</label>}
      <div className={`rounded-lg border border-border bg-surface focus-within:border-primary focus-within:ring-1 focus-within:ring-primary ${disabled ? 'opacity-60 pointer-events-none' : ''}`}>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 text-sm text-text-muted"
        >
          <span className="truncate">
            {value.length === 0
              ? placeholder
              : `${value.length} selected`}
          </span>
          <Search className="w-3.5 h-3.5 shrink-0" />
        </button>
      </div>

      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {selected.map((o) => (
            <span key={o.value} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-primary/10 text-primary text-xs font-medium">
              {o.label}
              {!disabled && (
                <button type="button" onClick={() => toggle(o.value)} className="hover:text-error"><X className="w-3 h-3" /></button>
              )}
            </span>
          ))}
        </div>
      )}

      {open && (
        <div className="mt-1 rounded-lg border border-border bg-surface shadow-lg overflow-hidden">
          <div className="flex items-center gap-2 px-2 border-b border-border">
            <Search className="w-3.5 h-3.5 text-text-muted shrink-0" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (allowCustom && e.key === 'Enter') { e.preventDefault(); addCustom() } }}
              placeholder={allowCustom ? (searchPlaceholder || 'Type and press Enter to add...') : searchPlaceholder}
              className="w-full bg-transparent px-1 py-2 text-sm text-text-primary outline-none placeholder:text-text-muted"
            />
          </div>
          <div className="max-h-48 overflow-y-auto">
            {available.length === 0 && !allowCustom ? (
              <p className="px-3 py-2 text-xs text-text-muted">No options found</p>
            ) : (
              <>
                {available.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => toggle(o.value)}
                    className="w-full text-left px-3 py-1.5 text-sm text-text-primary hover:bg-sidebar-hover flex items-center gap-2"
                  >
                    <span className={`w-3.5 h-3.5 rounded border shrink-0 flex items-center justify-center text-[10px] ${value.includes(o.value) ? 'bg-primary border-primary text-white' : 'border-border'}`}>
                      {value.includes(o.value) ? '✓' : ''}
                    </span>
                    {o.label}
                  </button>
                ))}
                {allowCustom && query && !options.some((o) => o.value.toLowerCase() === query) && !value.includes(query) && (
                  <button
                    type="button"
                    onClick={addCustom}
                    className="w-full text-left px-3 py-1.5 text-sm text-primary hover:bg-sidebar-hover flex items-center gap-2"
                  >
                    <span className="w-3.5 h-3.5 rounded border border-primary shrink-0 flex items-center justify-center text-[10px]">+</span>
                    Add &quot;{q.trim()}&quot;
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
      {error && <p className="text-sm text-error mt-1">{error}</p>}
    </div>
  )
}
