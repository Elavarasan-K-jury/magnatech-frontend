'use client'

import { useMemo, useRef, useState, useEffect } from 'react'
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
}

export function SearchableSelect({
  label, error, options, value, onChange,
  placeholder = 'Type to search...', maxResults = 20, id, disabled, entity = 'customer',
}: SearchableSelectProps) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [menuStyle, setMenuStyle] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const selected = options.find((o) => o.value === value)

  const matched = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter((o) => o.label.toLowerCase().includes(q))
  }, [options, query])

  const results = matched.slice(0, maxResults)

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
    if (!open) return
    function reposition() {
      if (!inputRef.current) return
      const rect = inputRef.current.getBoundingClientRect()
      const viewportH = window.innerHeight
      const spaceBelow = viewportH - rect.bottom - 8
      const spaceAbove = rect.top - 8
      const desiredHeight = Math.min(240, results.length * 40 + 48)
      const useAbove = spaceBelow < desiredHeight && spaceAbove > spaceBelow
      const maxHeight = Math.max(120, useAbove ? spaceAbove : spaceBelow)
      setMenuStyle({
        top: useAbove ? rect.top - Math.min(desiredHeight, maxHeight) - 4 : rect.bottom + 4,
        left: rect.left,
        width: rect.width,
        maxHeight,
      })
    }
    reposition()
    window.addEventListener('resize', reposition)
    window.addEventListener('scroll', reposition, true)
    return () => {
      window.removeEventListener('resize', reposition)
      window.removeEventListener('scroll', reposition, true)
    }
  }, [open, results.length])

  return (
    <div className="space-y-1 group" ref={containerRef}>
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
          className={cn(
            'block w-full rounded-lg border pl-9 pr-3 py-2 text-sm shadow-sm transition-colors',
            'bg-surface text-text-primary border-border focus:border-primary focus:ring-1 focus:ring-primary',
            'disabled:border-transparent disabled:bg-transparent disabled:text-text-primary disabled:cursor-default',
            error ? 'border-error' : ''
          )}
          placeholder={placeholder}
          value={open ? query : selected ? selected.label : ''}
          disabled={disabled}
          onFocus={() => { setQuery(''); setOpen(true) }}
          onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
          onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false) }}
        />
        {open && query.trim() !== '' && matched.length > 0 && (
          <p className="mt-1 text-xs text-text-muted">
            {matched.length} {entity}{matched.length !== 1 && 's'} found
          </p>
        )}
        {open && menuStyle && (
          <ul
            className="fixed z-[100] overflow-y-auto overscroll-contain rounded-lg border border-border bg-surface shadow-lg"
            style={{ top: menuStyle.top, left: menuStyle.left, width: menuStyle.width, maxHeight: menuStyle.maxHeight }}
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
