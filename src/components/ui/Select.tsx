'use client'

import { cn } from '@/lib/utils'

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  error?: string
  options: { value: string; label: string }[]
  placeholder?: string
}

export function Select({ label, error, options, placeholder, className, id, ...props }: SelectProps) {
  return (
    <div className="space-y-1 group">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-text-primary group-has-[:disabled]:text-text-muted">
          {label}
        </label>
      )}
      <select
        id={id}
        className={cn(
          'block w-full rounded-lg border px-3 py-2 text-sm shadow-sm transition-colors',
          'bg-surface text-text-primary border-border focus:border-primary focus:ring-1 focus:ring-primary',
          'disabled:border-transparent disabled:bg-transparent disabled:text-text-primary disabled:cursor-default',
          error ? 'border-error' : '',
          className
        )}
        {...props}
      >
        {placeholder && <option value="" className="bg-surface">{placeholder}</option>}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} className="bg-surface">{opt.label}</option>
        ))}
      </select>
      {error && <p className="text-sm text-error">{error}</p>}
    </div>
  )
}
