'use client'

import { useEffect } from 'react'

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-md rounded-xl border border-border bg-surface p-6 text-center shadow-sm">
        <h2 className="text-base font-bold text-text-primary">Something went wrong</h2>
        <p className="mt-2 text-xs text-text-muted">
          This page could not be displayed. Try again; if it keeps happening, refresh the page.
        </p>
        <div className="mt-5 flex justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-white hover:opacity-90"
          >
            Try again
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-lg border border-border px-4 py-2 text-xs font-medium text-text-primary hover:bg-sidebar-hover"
          >
            Refresh
          </button>
        </div>
      </div>
    </div>
  )
}
