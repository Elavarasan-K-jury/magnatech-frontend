'use client'

import { useState, useEffect } from 'react'
import { Modal } from './Modal'
import { Button } from './Button'
import { AlertTriangle, Trash2 } from 'lucide-react'

export interface Dependency {
  model: string
  count: number
  description: string
}

interface DeleteConfirmModalProps {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  recordName: string
  recordType: string
  dependencies: Dependency[]
  loading?: boolean
  deleting?: boolean
}

export function DeleteConfirmModal({ open, onClose, onConfirm, recordName, recordType, dependencies, loading, deleting }: DeleteConfirmModalProps) {
  const [confirmed, setConfirmed] = useState(false)

  useEffect(() => {
    if (open) setConfirmed(false)
  }, [open])

  const hasDependencies = dependencies.length > 0 && dependencies.some((d) => d.count > 0)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Delete ${recordType}`}
      size="lg"
      footer={
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            variant="danger"
            onClick={onConfirm}
            disabled={!confirmed || loading || deleting}
          >
            <Trash2 className="w-3.5 h-3.5 mr-1" />
            {deleting ? 'Deleting...' : 'Delete'}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 p-3 rounded-lg bg-warning/10 border border-warning/20">
          <AlertTriangle className="w-5 h-5 text-warning shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-text-primary">
              Are you sure you want to delete <span className="font-bold">{recordName}</span>?
            </p>
            <p className="text-xs text-text-muted mt-1">
              This is a soft delete. The record can be restored from the database if needed.
            </p>
          </div>
        </div>

        {hasDependencies && (
          <div>
            <p className="text-xs font-semibold text-text-primary mb-2">
              This {recordType.toLowerCase()} has connected data that may be affected:
            </p>
            <div className="space-y-1.5">
              {dependencies.filter((d) => d.count > 0).map((dep) => (
                <div key={dep.model} className="flex items-center justify-between p-2.5 rounded-lg bg-error/5 border border-error/10">
                  <div>
                    <span className="text-xs font-medium text-text-primary">{dep.description}</span>
                    <span className="text-xs text-text-muted ml-1">({dep.model})</span>
                  </div>
                  <span className="text-xs font-bold text-error">{dep.count} record{dep.count !== 1 ? 's' : ''}</span>
                </div>
              ))}
            </div>
            <p className="text-xs text-text-muted mt-2">
              Deleting this record will leave these references intact but orphaned. Review before proceeding.
            </p>
          </div>
        )}

        {!hasDependencies && !loading && (
          <p className="text-xs text-success">No connected data found. Safe to delete.</p>
        )}

        <label className="flex items-center gap-2 cursor-pointer p-2 rounded-lg border border-border hover:bg-sidebar-hover transition-colors">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            className="w-4 h-4 accent-[var(--color-primary)]"
          />
          <span className="text-xs text-text-primary">I understand the consequences and want to proceed with deletion</span>
        </label>
      </div>
    </Modal>
  )
}
