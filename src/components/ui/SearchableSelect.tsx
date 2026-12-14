'use client'

import { useMemo, useRef, useState, useEffect, useId } from 'react'
import { cn } from '@/lib/utils'
import { Search } from 'lucide-react'

interface Option {
  value: string
  label: string
}

interface SearchableSelectProps {
  label?: string
  error?: string
  options: Option[]
  value: string
  onChange: (value: string) => void
  placeholder?: string
  maxResults?: number
  id?: string
  disabled?: boolean
  entity?: string
  openOnFocus?: boolean
}

export function SearchableSelect({
  label, error, options, value, onChange,
  placeholder = 'Type to search...', maxResults = 20, id, disabled, entity = 'customer', openOnFocus = true,
}: SearchableSelectProps) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ left: number; width: number; top: number | null; bottom: number | null } | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listboxId = useId()

  const selected = options.find((o) => o.value === value)

  const matched = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter((o) => o.label.toLowerCase().includes(q))
  }, [options, query])

  const results = matched.slice(0, maxResults)

  function updatePos() {
    const el = inputRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const spaceBelow = window.innerHeight - rect.bottom
    const spaceAbove = rect.top
    const openUp = spaceBelow < 240 && spaceAbove > spaceBelow
    setPos({
      left: rect.left,
      width: rect.width,
      top: openUp ? null : rect.bottom + 4,
      bottom: openUp ? window.innerHeight - rect.top + 4 : null,
    })
  }

  function openDropdown() {
    setQuery('')
    updatePos()
    setOpen(true)
  }

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  useEffect(() => {
    function closeDropdown() {
      setOpen(false)
    }
    function onVisibilityChange() {
      if (document.hidden) setOpen(false)
    }
    window.addEventListener('blur', closeDropdown)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.removeEventListener('blur', closeDropdown)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [])

  // keep the menu anchored while open (scroll/resize repositions; closes if input scrolls out of view)
  useEffect(() => {
    if (!open) return
    function onMove() {
      const el = inputRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      if (rect.bottom < 0 || rect.top > window.innerHeight) { setOpen(false); return }
      updatePos()
    }
    window.addEventListener('scroll', onMove, true)
    window.addEventListener('resize', onMove)
    return () => {
      window.removeEventListener('scroll', onMove, true)
      window.removeEventListener('resize', onMove)
    }
  }, [open])

  return (
    <div className="space-y-1 group relative" ref={containerRef}>
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-text-primary group-has-[:disabled]:text-text-muted">
          {label}
        </label>
      )}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={open ? listboxId : undefined}
          autoComplete="off"
          className={cn(
            'block w-full rounded-lg border pl-9 pr-3 py-2 text-sm shadow-sm transition-colors',
            'bg-surface text-text-primary border-border focus:border-primary focus:ring-1 focus:ring-primary',
            'disabled:border-transparent disabled:bg-transparent disabled:text-text-primary disabled:cursor-default',
            error ? 'border-error' : ''
          )}
          placeholder={placeholder}
          value={open ? query : selected ? selected.label : value}
          disabled={disabled}
          onFocus={openOnFocus ? openDropdown : undefined}
          onClick={openDropdown}
          onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
          onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false) }}
        />
        {open && query.trim() !== '' && matched.length > 0 && (
          <p className="mt-1 text-xs text-text-muted">
            {matched.length} {entity}{matched.length !== 1 && 's'} found
          </p>
        )}
        {open && pos && (
          <ul
            id={listboxId}
            style={{ position: 'fixed', left: pos.left, width: pos.width, top: pos.top ?? undefined, bottom: pos.bottom ?? undefined }}
            className="z-[100] max-h-60 overflow-y-auto overscroll-contain rounded-lg border border-border bg-surface shadow-lg"
          >
            {query.trim() === '' ? (
              <>
                <li className="px-3 py-1.5 text-[11px] font-medium text-text-muted border-b border-border sticky top-0 bg-surface">
                  {matched.length} {entity}{matched.length !== 1 && 's'} available — type to narrow down
                </li>
                {matched.slice(0, maxResults).map((o) => (
                  <li key={o.value}>
                    <button
                      type="button"
                      className={cn(
                        'w-full text-left px-3 py-2 text-sm hover:bg-sidebar-hover',
                        o.value === value && 'bg-primary/10 text-primary'
                      )}
                      onMouseDown={(e) => { e.preventDefault(); onChange(o.value); setOpen(false); setQuery('') }}
                    >
                      {o.label}
                    </button>
                  </li>
                ))}
                {matched.length > maxResults && (
                  <li className="px-3 py-1.5 text-[11px] text-text-muted border-t border-border sticky bottom-0 bg-surface">
                    Showing {maxResults} of {matched.length}. Type to refine.
                  </li>
                )}
              </>
            ) : results.length === 0 ? (
              <li className="px-3 py-2 text-xs text-text-muted">No {entity}s found</li>
            ) : (
              <>
                <li className="px-3 py-1.5 text-[11px] font-medium text-text-muted border-b border-border sticky top-0 bg-surface">
                  {matched.length > maxResults ? `Showing ${results.length} of ${matched.length} matches` : `${matched.length} match${matched.length !== 1 && 'es'}`}
                </li>
                {results.map((o) => (
                  <li key={o.value}>
                    <button
                      type="button"
                      className={cn(
                        'w-full text-left px-3 py-2 text-sm hover:bg-sidebar-hover',
                        o.value === value && 'bg-primary/10 text-primary'
                      )}
                      onMouseDown={(e) => { e.preventDefault(); onChange(o.value); setOpen(false); setQuery('') }}
                    >
                      {o.label}
                    </button>
                  </li>
                ))}
              </>
            )}
          </ul>
        )}
      </div>
      {error && <p className="text-sm text-error">{error}</p>}
    </div>
  )
}
