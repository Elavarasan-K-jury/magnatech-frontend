'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { ChevronDown } from 'lucide-react'

interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'options'> {
  label?: string
  error?: string
  options: SelectOption[]
  placeholder?: string
  onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void
}

export function Select({ label, error, options, placeholder, className, id, value, disabled, onChange }: SelectProps) {
  const [open, setOpen] = useState(false)
  const [highlight, setHighlight] = useState(-1)
  const [menuStyle, setMenuStyle] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  const isDisabled = disabled
  const selected = options.find((o) => o.value === value)
  const hasMatch = options.some((o) => o.value === value)
  const displayValue = value !== undefined && value !== '' && !hasMatch ? String(value) : (selected?.label ?? '')

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        const target = e.target as Node
        if (buttonRef.current && buttonRef.current.contains(target)) return
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  useEffect(() => {
    if (!open) return
    function reposition() {
      if (!buttonRef.current) return
      const rect = buttonRef.current.getBoundingClientRect()
      const viewportH = window.innerHeight
      const spaceBelow = viewportH - rect.bottom - 8
      const spaceAbove = rect.top - 8
      const desiredHeight = Math.min(240, options.length * 40 + (placeholder ? 40 : 0) + 8)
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
  }, [open, options.length, placeholder])

  function pick(v: string) {
    onChange?.({ target: { value: v } } as unknown as React.ChangeEvent<HTMLSelectElement>)
    setOpen(false)
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (isDisabled) return
    if (e.key === 'Escape') {
      setOpen(false)
      return
    }
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault()
        setHighlight(-1)
        setOpen(true)
      }
      return
    }
    const items = placeholder ? options.length + 1 : options.length
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlight((h) => (h + 1) % items)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlight((h) => (h <= 0 ? items - 1 : h - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (highlight === -1) {
        setOpen(false)
      } else if (placeholder && highlight === 0) {
        pick('')
      } else {
        const opt = options[highlight - (placeholder ? 1 : 0)]
        if (opt && !opt.disabled) pick(opt.value)
      }
    }
  }

  return (
    <div className="space-y-1 group" ref={containerRef}>
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-text-primary group-has-[:disabled]:text-text-muted group-has-[:read-only]:text-text-muted">
          {label}
        </label>
      )}
      <div className="relative">
        <button
          type="button"
          ref={buttonRef}
          id={id}
          aria-expanded={open}
          aria-haspopup="listbox"
          disabled={isDisabled}
          onClick={() => { if (!isDisabled) { setOpen((o) => !o); setHighlight(-1) } }}
          onKeyDown={onKeyDown}
          className={cn(
            'block w-full rounded-lg border px-3 py-2 text-sm shadow-sm transition-colors text-left',
            'bg-surface text-text-primary border-border focus:border-primary focus:ring-1 focus:ring-primary',
            'disabled:bg-surface-muted disabled:text-text-muted disabled:cursor-default',
            error ? 'border-error' : '',
            className
          )}
        >
          <span className={cn('block truncate pr-6', displayValue ? '' : 'text-text-muted/60')}>{displayValue || placeholder || 'Select...'}</span>
          <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
        </button>
        {open && !isDisabled && menuStyle && (
          <ul
            className="fixed z-[100] overflow-y-auto overscroll-contain rounded-lg border border-border bg-surface shadow-lg py-1"
            style={{ top: menuStyle.top, left: menuStyle.left, width: menuStyle.width, maxHeight: menuStyle.maxHeight }}
            role="listbox"
          >
            {placeholder && (
              <li>
                <button
                  type="button"
                  onClick={() => pick('')}
                  onMouseEnter={() => setHighlight(0)}
                  className={cn(
                    'w-full text-left px-3 py-2 text-sm hover:bg-sidebar-hover',
                    (!value || value === '') ? 'bg-primary/10 text-primary' : 'text-text-muted/70',
                    highlight === 0 && 'bg-sidebar-hover'
                  )}
                >
                  {placeholder}
                </button>
              </li>
            )}
            {options.map((opt, i) => (
              <li key={opt.value}>
                <button
                  type="button"
                  disabled={opt.disabled}
                  onClick={() => pick(opt.value)}
                  onMouseEnter={() => setHighlight(i + (placeholder ? 1 : 0))}
                  className={cn(
                    'w-full text-left px-3 py-2 text-sm hover:bg-sidebar-hover disabled:opacity-50 disabled:cursor-default',
                    opt.value === value ? 'bg-primary/10 text-primary' : 'text-text-primary',
                    highlight === i + (placeholder ? 1 : 0) && 'bg-sidebar-hover'
                  )}
                >
                  {opt.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {error && <p className="text-sm text-error">{error}</p>}
    </div>
  )
}