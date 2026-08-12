'use client'

import { useEffect } from 'react'
import { X, FileText, ExternalLink } from 'lucide-react'
import { resolveFileUrl } from '@/lib/utils'

function fileType(url: string): 'pdf' | 'image' | 'other' {
  const ext = url.split(/[?#]/)[0].toLowerCase()
  if (ext.endsWith('.pdf')) return 'pdf'
  if (/\.(png|jpe?g|gif|webp|bmp|svg)$/.test(ext)) return 'image'
  return 'other'
}

interface DocumentViewerProps {
  open: boolean
  url: string | null | undefined
  title?: string
  onClose: () => void
}

export function DocumentViewer({ open, url, title = 'Document', onClose }: DocumentViewerProps) {
  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => { document.body.style.overflow = '' }
  }, [open])

  if (!open || !url) return null

  const src = resolveFileUrl(url)
  const type = fileType(src)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="fixed inset-0 bg-black/80" onClick={onClose} />
      <div className="relative bg-surface rounded-xl shadow-xl w-full h-[92vh] max-w-[95vw] mx-4 flex flex-col border border-border">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
          <h2 className="text-sm font-semibold text-text-primary truncate">{title}</h2>
          <div className="flex items-center gap-2">
            <a
              href={src}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 p-1.5 text-xs text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"
            >
              <ExternalLink className="w-4 h-4" /> Open in new tab
            </a>
            <button onClick={onClose} className="p-1 text-text-muted hover:text-text-primary rounded-lg hover:bg-sidebar-hover">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 min-h-0 overflow-auto bg-background rounded-b-xl">
          {type === 'pdf' && (
            <iframe src={src} title={title} className="w-full h-full" />
          )}
          {type === 'image' && (
            <div className="h-full w-full flex items-center justify-center p-4">
              <img src={src} alt={title} className="max-w-full max-h-full object-contain rounded-lg" />
            </div>
          )}
          {type === 'other' && (
            <div className="h-full flex flex-col items-center justify-center gap-3 p-6">
              <FileText className="w-10 h-10 text-text-muted" />
              <p className="text-sm text-text-muted">This file type cannot be previewed.</p>
              <a href={src} target="_blank" rel="noreferrer" className="text-sm text-primary hover:underline">Download / Open file</a>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}