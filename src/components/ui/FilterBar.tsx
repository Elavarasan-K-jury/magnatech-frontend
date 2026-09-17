'use client'

import { Search, CalendarRange, X } from 'lucide-react'

interface FilterBarProps {
  searchPlaceholder?: string
  searchValue: string
  onSearchChange: (v: string) => void
  dateFrom?: string
  dateTo?: string
  onDateFromChange?: (v: string) => void
  onDateToChange?: (v: string) => void
  onReset?: () => void
  count?: number
  countLabel?: string
  children?: React.ReactNode
}

const inputCls =
  'w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary'

export function FilterBar({
  searchPlaceholder = 'Search...',
  searchValue, onSearchChange,
  dateFrom = '', dateTo = '', onDateFromChange, onDateToChange,
  onReset, count, countLabel = 'record', children,
}: FilterBarProps) {
  const showDates = !!onDateFromChange && !!onDateToChange
  const safeSearch = searchValue ?? ''
  const safeDateFrom = dateFrom ?? ''
  const safeDateTo = dateTo ?? ''
  const hasFilters = safeSearch.trim() !== '' || safeDateFrom !== '' || safeDateTo !== ''

  return (
    <div className="flex flex-wrap items-end gap-2 mb-3 p-3 rounded-lg border border-border bg-surface-muted">
      <div className="relative w-full max-w-xs">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
        <input
          className={inputCls.replace('px-3', 'pl-9 pr-3')}
          placeholder={searchPlaceholder}
          value={safeSearch}
          autoComplete="off"
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </div>

      {showDates && (
        <>
          <div>
            <label className="block text-[11px] font-medium text-text-muted mb-1">Date From</label>
            <div className="relative">
              <CalendarRange className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-muted pointer-events-none" />
              <input type="date" className={inputCls.replace('px-3', 'pl-9 pr-3 w-40')} value={safeDateFrom} onChange={(e) => onDateFromChange?.(e.target.value)} />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-text-muted mb-1">Date To</label>
            <div className="relative">
              <CalendarRange className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-muted pointer-events-none" />
              <input type="date" className={inputCls.replace('px-3', 'pl-9 pr-3 w-40')} value={safeDateTo} onChange={(e) => onDateToChange?.(e.target.value)} />
            </div>
          </div>
        </>
      )}

      {children}

      {hasFilters && onReset && (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1 px-2 py-2 text-xs text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"
        >
          <X className="w-3.5 h-3.5" /> Reset
        </button>
      )}

      <div className="ml-auto text-xs text-text-muted whitespace-nowrap">
        {count} {countLabel}{count !== 1 && 's'}
      </div>
    </div>
  )
}
