'use client'

import { cn } from '@/lib/utils'

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string
  error?: string
}

export function Textarea({ label, error, className, id, ...props }: TextareaProps) {
  return (
    <div className="space-y-1 group">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-text-primary group-has-[:disabled]:text-text-muted">
          {label}
        </label>
      )}
      <textarea
        id={id}
        className={cn(
          'block w-full rounded-lg border px-3 py-2 text-sm shadow-sm transition-colors placeholder:text-text-muted resize-none',
          'bg-surface text-text-primary border-border focus:border-primary focus:ring-1 focus:ring-primary',
          'disabled:border-transparent disabled:bg-transparent disabled:text-text-primary disabled:cursor-default disabled:placeholder:text-text-muted/30',
          error ? 'border-error' : '',
          className
        )}
        {...props}
      />
      {error && <p className="text-sm text-error">{error}</p>}
    </div>
  )
}
