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
    <div className="space-y-1">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-text-primary">
          {label}
        </label>
      )}
      <select
        id={id}
        className={cn(
          'block w-full rounded-lg border bg-surface px-3 py-2 text-sm shadow-sm transition-colors text-text-primary',
          'focus:border-primary focus:ring-1 focus:ring-primary',
          error ? 'border-error' : 'border-border',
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
