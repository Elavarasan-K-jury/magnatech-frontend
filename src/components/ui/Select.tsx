'use client'

import { cn } from '@/lib/utils'

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  error?: string
  options: { value: string; label: string }[]
  placeholder?: string
}

export function Select({ label, error, options, placeholder, className, id, value, ...props }: SelectProps) {
  const hasMatch = options.some((o) => o.value === value)
  return (
    <div className="space-y-1 group">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-text-primary group-has-[:disabled]:text-text-muted group-has-[:read-only]:text-text-muted">
          {label}
        </label>
      )}
      <select
        id={id}
        value={value}
        className={cn(
          'block w-full rounded-lg border px-3 py-2 text-sm shadow-sm transition-colors',
          'bg-surface text-text-primary border-border focus:border-primary focus:ring-1 focus:ring-primary',
          'disabled:bg-surface-muted disabled:text-text-muted disabled:cursor-default',
          'read-only:bg-surface-muted read-only:text-text-muted read-only:cursor-default',
          error ? 'border-error' : '',
          className
        )}
        {...props}
      >
        {placeholder && <option value="" className="bg-surface">{placeholder}</option>}
        {value !== undefined && value !== '' && !hasMatch && (
          <option value={value} className="bg-surface">{value}</option>
        )}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} className="bg-surface">{opt.label}</option>
        ))}
      </select>
      {error && <p className="text-sm text-error">{error}</p>}
    </div>
  )
}
