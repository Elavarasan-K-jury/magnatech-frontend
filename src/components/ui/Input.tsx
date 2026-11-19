'use client'

import { cn } from '@/lib/utils'

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  helperText?: string
}

export function Input({ label, error, helperText, className, id, ...props }: InputProps) {
  return (
    <div className="space-y-1 group">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-text-primary group-has-[:disabled]:text-text-muted group-has-[:read-only]:text-text-muted">
          {label}
        </label>
      )}
      <input
        id={id}
        autoComplete="off"
        className={cn(
          'block w-full rounded-lg border px-3 py-2 text-sm shadow-sm transition-colors placeholder:text-text-muted/40',
          'bg-surface text-text-primary border-border focus:border-primary focus:ring-1 focus:ring-primary',
          'disabled:bg-surface-muted disabled:text-text-muted disabled:cursor-default disabled:placeholder:text-text-muted/30',
          'read-only:bg-surface-muted read-only:text-text-muted read-only:cursor-default read-only:placeholder:text-text-muted/30',
          error ? 'border-error' : '',
          className
        )}
        {...props}
      />
      {error ? <p className="text-sm text-error">{error}</p> : helperText ? <p className="text-xs text-text-muted">{helperText}</p> : null}
    </div>
  )
}
