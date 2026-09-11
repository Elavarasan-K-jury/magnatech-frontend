'use client'

import { useState } from 'react'
import { checkDependencies } from '@/lib/api'
import type { Dependency } from '@/components/ui/DeleteConfirmModal'

interface UseDeleteConfirmationOptions {
  service: string
  model: string
  recordName: string
  recordType: string
}

export function useDeleteConfirmation({ service, model, recordName, recordType }: UseDeleteConfirmationOptions) {
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null)
  const [dependencies, setDependencies] = useState<Dependency[]>([])
  const [loadingDeps, setLoadingDeps] = useState(false)
  const [deleting, setDeleting] = useState(false)

  async function openDeleteModal(id: string, name: string) {
    setDeleteTarget({ id, name })
    setShowDeleteModal(true)
    setLoadingDeps(true)
    try {
      const result = await checkDependencies(service, model, id)
      setDependencies(result.dependencies || [])
    } catch {
      setDependencies([])
    } finally {
      setLoadingDeps(false)
    }
  }

  function closeDeleteModal() {
    setShowDeleteModal(false)
    setDeleteTarget(null)
    setDependencies([])
  }

  async function confirmDelete(onDelete: (id: string) => Promise<void>) {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await onDelete(deleteTarget.id)
      closeDeleteModal()
    } finally {
      setDeleting(false)
    }
  }

  return {
    showDeleteModal,
    deleteTarget,
    dependencies,
    loadingDeps,
    deleting,
    openDeleteModal,
    closeDeleteModal,
    confirmDelete,
    recordName: deleteTarget?.name || recordName,
    recordType,
  }
}
