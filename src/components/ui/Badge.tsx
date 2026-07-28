import { cn } from '@/lib/utils'

interface BadgeProps {
  children: React.ReactNode
  variant?: 'success' | 'danger' | 'warning' | 'info' | 'default'
  className?: string
}

export function Badge({ children, variant = 'default', className }: BadgeProps) {
  const variants = {
    success: 'bg-success/15 text-success',
    danger: 'bg-error/15 text-error',
    warning: 'bg-warning/15 text-warning',
    info: 'bg-secondary/15 text-secondary',
    default: 'bg-sidebar-hover text-text-muted',
  }

  return (
    <span className={cn('inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium', variants[variant], className)}>
      {children}
    </span>
  )
}
