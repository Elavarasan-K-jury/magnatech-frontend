'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useTrainingStore } from '@/store/trainingStore'
import { useAuthStore } from '@/store/authStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'
import { Plus, Pencil, Trash2, Tag } from 'lucide-react'
import { toast } from '@/components/ui/Toast'
import { confirmDialog } from '@/components/ui/ConfirmDialog'
import { Pagination } from '@/components/ui/Pagination'
import type { TrainingCategory } from '@/types'

interface FormData {
  name: string
  description: string
  color: string
  sortOrder: string
  isActive: boolean
}

const emptyForm: FormData = {
  name: '', description: '', color: '#3B82F6', sortOrder: '0', isActive: true,
}

const PRESET_COLORS = [
  '#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4', '#84CC16',
]

export default function TrainingCategoriesPage() {
  const can = useAuthStore((s) => s.can)
  const { categories, fetchCategories, addCategory, updateCategory, deleteCategory } = useTrainingStore()
  const { getName } = useFeatureNames()
  useEffect(() => { fetchCategories() }, [])
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const del = useDeleteConfirmation({ service: 'training', model: 'trainingcategory', recordName: '', recordType: 'Training Category' })
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Partial<Record<keyof FormData, string>>>({})
  const [saving, setSaving] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const filtered = categories.slice().sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function openCreate() {
    setForm({ ...emptyForm, sortOrder: String(categories.length + 1) })
    setEditId(null)
    setMode('create')
    setShowForm(true)
    setErrors({})
  }

  function openEdit(c: TrainingCategory) {
    setForm({
      name: c.name || '',
      description: c.description || '',
      color: c.color || '#3B82F6',
      sortOrder: String(c.sortOrder ?? 0),
      isActive: c.isActive ?? true,
    })
    setEditId(c.id)
    setMode('edit')
    setShowForm(true)
    setErrors({})
  }

  function openView(c: TrainingCategory) {
    openEdit(c)
    setMode('view')
  }

  async function handleSave() {
    const e: Partial<Record<keyof FormData, string>> = {}
    if (!form.name.trim()) e.name = 'Name is required'
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        color: form.color,
        sortOrder: parseInt(form.sortOrder, 10) || 0,
        isActive: form.isActive,
      }
      if (editId) {
        await updateCategory(editId, payload)
        toast.success('Category updated')
      } else {
        await addCategory(payload)
        toast.success('Category created')
      }
      setShowForm(false)
      setEditId(null)
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save category')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    await del.confirmDelete(async (id) => {
      await deleteCategory(id)
      toast.success('Category deleted')
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{getName('training_categories')}</h1>
        {can('TRAINING_CATEGORY_CREATE') && (
        <Button onClick={openCreate} size="sm"><Plus className="w-4 h-4 mr-1" />New Category</Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <h2 className="text-sm font-semibold flex items-center gap-2"><Tag className="w-4 h-4" />Training Categories ({categories.length})</h2>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full">
            <thead>
              <tr className="text-left text-xs font-semibold text-text-muted border-b border-border">
                <th className="px-4 py-3">Color</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Sort</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
<th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-text-muted">No categories yet. Click "New Category" to create one.</td>
                </tr>
              )}
              {paged.map((c) => (
                <tr key={c.id} className="border-b border-border hover:bg-sidebar-hover/40">
                  <td className="px-4 py-3">
                    <span className="inline-block w-6 h-6 rounded border border-border" style={{ backgroundColor: c.color || '#3B82F6' }} />
                  </td>
                  <td className="px-4 py-3 text-sm font-medium text-text-primary cursor-pointer" onClick={() => openView(c)}>{c.name}</td>
                  <td className="px-4 py-3 text-sm text-text-muted">{c.description || '-'}</td>
                  <td className="px-4 py-3 text-sm text-text-muted">{c.sortOrder ?? 0}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${c.isActive ? 'bg-success/10 text-success' : 'bg-text-muted/10 text-text-muted'}`}>
                      {c.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-text-muted whitespace-nowrap">{c.createdAt ? new Date(c.createdAt).toLocaleDateString() : '-'}</td>
<td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      {can('TRAINING_CATEGORY_EDIT') && (
                      <button onClick={() => openView(c)} className="p-1.5 rounded hover:bg-sidebar-hover text-text-muted hover:text-text-primary transition-colors" title="View"><Pencil size={14} /></button>
                      )}
                      {can('TRAINING_CATEGORY_DELETE') && (
                      <button onClick={() => del.openDeleteModal(c.id, c.name)} className="p-1.5 rounded hover:bg-sidebar-hover text-red-500 hover:text-red-700 transition-colors" title="Delete"><Trash2 size={14} /></button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />

      <DeleteConfirmModal open={del.showDeleteModal} onClose={del.closeDeleteModal} onConfirm={handleDelete} recordName={del.recordName} recordType={del.recordType} dependencies={del.dependencies} loading={del.loadingDeps || del.deleting} />

      <SlidePanel
        open={showForm}
        onClose={() => { setShowForm(false); setEditId(null) }}
        title={mode === 'view' ? 'View Category' : editId ? 'Edit Category' : 'New Category'}
        mode={mode === 'view' ? undefined : mode === 'edit' ? 'edit' : 'create'}
        width="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => { setShowForm(false); setEditId(null) }}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Name *</label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} disabled={mode === 'view'} placeholder="e.g. Safety Procedures" />
            {errors.name && <p className="text-error text-xs mt-1">{errors.name}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Description</label>
            <textarea className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-surface" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} disabled={mode === 'view'} placeholder="Optional description..." />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Color</label>
            <div className="flex items-center gap-2 flex-wrap">
              {PRESET_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setForm({ ...form, color })}
                  disabled={mode === 'view'}
                  className={`w-7 h-7 rounded border-2 transition-all ${form.color === color ? 'border-text-primary scale-110' : 'border-border'}`}
                  style={{ backgroundColor: color }}
                  title={color}
                />
              ))}
              <input
                type="color"
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
                disabled={mode === 'view'}
                className="w-7 h-7 rounded border border-border cursor-pointer"
                title="Custom color"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Sort Order</label>
              <Input type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} disabled={mode === 'view'} />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Status</label>
              <div className="flex items-center gap-2 pt-2">
                <input type="checkbox" id="catActive" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} disabled={mode === 'view'} className="w-4 h-4" />
                <label htmlFor="catActive" className="text-sm">Active</label>
              </div>
            </div>
          </div>
        </div>
      </SlidePanel>
    </div>
  )
}