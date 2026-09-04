'use client'

import { create } from 'zustand'
import { AlertTriangle } from 'lucide-react'
import { Modal } from './Modal'
import { Button } from './Button'

interface ConfirmState {
  open: boolean
  title: string
  message: string
  confirmLabel: string
  cancelLabel: string
  variant: 'default' | 'danger'
  resolve: ((v: boolean) => void) | null
  ask: (opts: ConfirmOptions) => Promise<boolean>
  close: (v: boolean) => void
}

interface ConfirmOptions {
  title?: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'default' | 'danger'
}

export const confirmDialog = {
  ask: (opts: ConfirmOptions) => useConfirmStore.getState().ask(opts),
}

const useConfirmStore = create<ConfirmState>((set, get) => ({
  open: false,
  title: 'Confirm',
  message: '',
  confirmLabel: 'Confirm',
  cancelLabel: 'Cancel',
  variant: 'default',
  resolve: null,
  ask: (opts) => {
    return new Promise<boolean>((resolve) => {
      set({
        open: true,
        title: opts.title ?? 'Confirm',
        message: opts.message,
        confirmLabel: opts.confirmLabel ?? 'Confirm',
        cancelLabel: opts.cancelLabel ?? 'Cancel',
        variant: opts.variant ?? 'default',
        resolve,
      })
    })
  },
  close: (v) => {
    const r = get().resolve
    set({ open: false, resolve: null })
    r?.(v)
  },
}))

export function ConfirmDialogHost() {
  const open = useConfirmStore((s) => s.open)
  const title = useConfirmStore((s) => s.title)
  const message = useConfirmStore((s) => s.message)
  const confirmLabel = useConfirmStore((s) => s.confirmLabel)
  const cancelLabel = useConfirmStore((s) => s.cancelLabel)
  const variant = useConfirmStore((s) => s.variant)
  const close = useConfirmStore((s) => s.close)

  return (
    <Modal
      open={open}
      onClose={() => close(false)}
      title={title}
      size="md"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => close(false)}>{cancelLabel}</Button>
          <Button
            variant={variant === 'danger' ? 'primary' : 'primary'}
            className={variant === 'danger' ? 'bg-error hover:bg-error text-white' : ''}
            onClick={() => close(true)}
          >
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <div className="flex items-start gap-3">
        <div className={`shrink-0 w-9 h-9 rounded-full flex items-center justify-center ${variant === 'danger' ? 'bg-error/15 text-error' : 'bg-primary/15 text-primary'}`}>
          <AlertTriangle className="w-5 h-5" />
        </div>
        <p className="text-sm text-text-primary leading-relaxed pt-1">{message}</p>
      </div>
    </Modal>
  )
}