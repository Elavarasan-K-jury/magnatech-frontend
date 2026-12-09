'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Select } from '@/components/ui/Select'

interface PaginationProps {
  total: number
  page: number
  pageSize: number
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
  pageSizeOptions?: number[]
  alwaysShow?: boolean
}

const DEFAULT_PAGE_SIZE_OPTIONS = [10, 25, 50, 100]

export function Pagination({
  total, page, pageSize, onPageChange, onPageSizeChange,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS, alwaysShow = false,
}: PaginationProps) {
  if (total === 0 || (!alwaysShow && total <= pageSize)) return null
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const current = Math.min(page, pages)
  const start = (current - 1) * pageSize + 1
  const end = Math.min(current * pageSize, total)
  const pageNumbers: (number | '...')[] = []
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - current) <= 1) pageNumbers.push(i)
    else if (pageNumbers[pageNumbers.length - 1] !== '...') pageNumbers.push('...')
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 border-t border-border">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Rows per page</span>
        <Select
          value={String(pageSize)}
          onChange={(e) => onPageSizeChange(Number(e.target.value))}
          options={pageSizeOptions.map((n) => ({ value: String(n), label: String(n) }))}
          className="w-20 h-8 text-xs"
        />
        <span>
          {start}-{end} of {total}
        </span>
      </div>
      <div className="flex items-center gap-1">
        <button
          onClick={() => onPageChange(current - 1)}
          disabled={current <= 1}
          className="p-1.5 rounded-lg text-text-muted hover:text-primary hover:bg-sidebar-hover disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        {pageNumbers.map((p, i) =>
          p === '...' ? (
            <span key={`e-${i}`} className="px-1 text-text-muted">…</span>
          ) : (
            <button
              key={p}
              onClick={() => onPageChange(p)}
              className={`min-w-7 h-7 px-1.5 rounded-lg text-xs font-medium ${
                p === current ? 'bg-primary text-white' : 'text-text-muted hover:bg-sidebar-hover'
              }`}
            >
              {p}
            </button>
          )
        )}
        <button
          onClick={() => onPageChange(current + 1)}
          disabled={current >= pages}
          className="p-1.5 rounded-lg text-text-muted hover:text-primary hover:bg-sidebar-hover disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}
