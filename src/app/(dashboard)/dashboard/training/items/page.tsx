'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useTrainingStore } from '@/store/trainingStore'
import { useAuthStore } from '@/store/authStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { toast } from '@/components/ui/Toast'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { Pagination } from '@/components/ui/Pagination'

interface FormData {
  name: string
  description: string
  categoryId: string
  durationMinutes: string
  documentUrl: string
  documentName: string
  videoUrl: string
  videoTitle: string
  tags: string
  status: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  name: '', description: '', categoryId: '', durationMinutes: '',
  documentUrl: '', documentName: '', videoUrl: '', videoTitle: '',
  tags: '', status: 'active',
}

const statusOpts = [
  { value: 'active', label: 'Active' },
  { value: 'draft', label: 'Draft' },
  { value: 'archived', label: 'Archived' },
]

export default function TrainingItemsPage() {
  const can = useAuthStore((s) => s.can)
  const { categories, items, fetchCategories, fetchItems, addItem, updateItem, deleteItem } = useTrainingStore()
  const { getName } = useFeatureNames()
  useEffect(() => { fetchCategories(); fetchItems() }, [])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  useEffect(() => { setPage(1) }, [search])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return items.filter((i) =>
      !q ||
      i.itemId.toLowerCase().includes(q) ||
      i.name.toLowerCase().includes(q) ||
      (i.description || '').toLowerCase().includes(q)
    )
  }, [items, search])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function validate(): Errors {
    const e: Errors = {}
    if (!form.name.trim()) e.name = 'Name is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(item: typeof items[0]) {
    setForm({
      name: item.name || '',
      description: item.description || '',
      categoryId: item.categoryId || '',
      durationMinutes: item.durationMinutes ? String(item.durationMinutes) : '',
      documentUrl: item.documentUrl || '',
      documentName: item.documentName || '',
      videoUrl: item.videoUrl || '',
      videoTitle: item.videoTitle || '',
      tags: (item.tags || []).join(', '),
      status: item.status || 'Active',
    })
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: typeof items[0]) {
    setForm({
      name: item.name || '',
      description: item.description || '',
      categoryId: item.categoryId || '',
      durationMinutes: item.durationMinutes ? String(item.durationMinutes) : '',
      documentUrl: item.documentUrl || '',
      documentName: item.documentName || '',
      videoUrl: item.videoUrl || '',
      videoTitle: item.videoTitle || '',
      tags: (item.tags || []).join(', '),
      status: item.status || 'Active',
    })
    setMode('view')
    setShowForm(true)
  }

  async function handleSave() {
    const v = validate()
    setErrors(v)
    if (Object.keys(v).length > 0) return
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        categoryId: form.categoryId || null,
        durationMinutes: form.durationMinutes ? parseInt(form.durationMinutes) : null,
        documentUrl: form.documentUrl.trim() || null,
        documentName: form.documentName.trim() || null,
        videoUrl: form.videoUrl.trim() || null,
        videoTitle: form.videoTitle.trim() || null,
        tags: form.tags ? form.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
        status: form.status,
      }
      if (editId) {
        await updateItem(editId, payload)
      } else {
        await addItem(payload)
      }
      setShowForm(false)
      setEditId(null)
      toast.success(editId ? 'Training item updated' : 'Training item created')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save training item')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deleteItem(deleteId)
      setDeleteId(null)
      toast.success('Training item deleted')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete training item')
    }
  }

  const catOpts = categories.map((c) => ({ value: c.id, label: c.name }))

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{getName('training_items')}</h1>
        {can('TRAINING_ITEM_CREATE') && (
        <Button onClick={openCreate} size="sm"><Plus className="w-4 h-4 mr-1" />Add Training Item</Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-4">
            <Input placeholder="Search training items..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />
            <span className="text-sm text-text-muted">{filtered.length} items</span>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase">Name</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase">Category</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase">Duration</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase">Status</th>
                <th className="px-4 py-3">Created</th>
<th className="px-4 py-3 text-right text-xs font-medium text-text-muted uppercase">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.map((item) => (
                <tr key={item.id} className="border-b border-border hover:bg-surface-secondary/50 cursor-pointer" onClick={() => openView(item)}>
                  <td className="px-4 py-3 text-sm font-medium">{item.name}</td>
                  <td className="px-4 py-3 text-sm text-text-muted">{item.category?.name || '-'}</td>
                  <td className="px-4 py-3 text-sm text-text-muted">{item.durationMinutes ? `${item.durationMinutes} min` : '-'}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${item.status === 'active' ? 'bg-success/10 text-success' : item.status === 'draft' ? 'bg-warning/10 text-warning' : 'bg-text-muted/10 text-text-muted'}`}>
                      {item.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-text-muted whitespace-nowrap">{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}</td>
<td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                      {can('TRAINING_ITEM_EDIT') && (
                      <Button variant="ghost" size="sm" onClick={() => openEdit(item)}><Pencil className="w-4 h-4" /></Button>
                      )}
                      {can('TRAINING_ITEM_DELETE') && (
                      <Button variant="ghost" size="sm" onClick={() => setDeleteId(item.id)}><Trash2 className="w-4 h-4 text-error" /></Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-12 text-center text-text-muted">No training items found</td></tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />

      <SlidePanel open={showForm} onClose={() => setShowForm(false)} title={mode === 'create' ? 'Add Training Item' : mode === 'edit' ? 'Edit Training Item' : 'View Training Item'}>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Name *</label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} disabled={mode === 'view'} />
            {errors.name && <p className="text-error text-xs mt-1">{errors.name}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Description</label>
            <textarea className="w-full border border-border rounded-lg px-3 py-2 text-sm" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} disabled={mode === 'view'} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Category</label>
              <Select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} options={[{ value: '', label: 'None' }, ...catOpts]} disabled={mode === 'view'} />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Duration (minutes)</label>
              <Input type="number" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} disabled={mode === 'view'} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Document URL</label>
              <Input value={form.documentUrl} onChange={(e) => setForm({ ...form, documentUrl: e.target.value })} disabled={mode === 'view'} placeholder="https://..." />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Document Name</label>
              <Input value={form.documentName} onChange={(e) => setForm({ ...form, documentName: e.target.value })} disabled={mode === 'view'} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Video URL</label>
              <Input value={form.videoUrl} onChange={(e) => setForm({ ...form, videoUrl: e.target.value })} disabled={mode === 'view'} placeholder="https://youtube.com/..." />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Video Title</label>
              <Input value={form.videoTitle} onChange={(e) => setForm({ ...form, videoTitle: e.target.value })} disabled={mode === 'view'} />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Tags (comma separated)</label>
            <Input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} disabled={mode === 'view'} placeholder="safety, onboarding, tool" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Status</label>
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} options={statusOpts} disabled={mode === 'view'} />
          </div>
          {mode !== 'view' && (
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save'}</Button>
            </div>
          )}
          {mode === 'view' && (
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="secondary" onClick={() => setShowForm(false)}>Close</Button>
              <Button onClick={() => { setMode('edit') }}>Edit</Button>
            </div>
          )}
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Training Item">
        <p className="text-sm text-text-muted mb-4">Are you sure you want to delete this training item? This action cannot be undone.</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button>
          <Button variant="danger" onClick={handleDelete}>Delete</Button>
        </div>
      </Modal>
    </div>
  )
}