'use client'

import { useState, useEffect, useMemo } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { Pagination } from '@/components/ui/Pagination'
import { useTrainingStore } from '@/store/trainingStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'
import { getRoles } from '@/lib/api'
import { Plus, Pencil, Trash2, CheckCircle2 } from 'lucide-react'
import { toast } from '@/components/ui/Toast'
import type { Competency } from '@/types'

interface FormData {
  name: string
  description: string
  category: string
  roleId: string
  eligibility: string
  basicSkill: string
  sortOrder: string
  isActive: boolean
}

const emptyForm: FormData = { name: '', description: '', category: '', roleId: '', eligibility: '', basicSkill: '', sortOrder: '0', isActive: true }

export default function CompetencyPage() {
  const { competencies, fetchCompetencies, addCompetency, updateCompetency, deleteCompetency } = useTrainingStore()
  const { getName } = useFeatureNames()
  useEffect(() => { fetchCompetencies() }, [])

  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const del = useDeleteConfirmation({ service: 'training', model: 'competency', recordName: '', recordType: 'Competency' })
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Partial<Record<keyof FormData, string>>>({})
  const [saving, setSaving] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [roleOptions, setRoleOptions] = useState<{ value: string; label: string }[]>([])

  useEffect(() => {
    getRoles().then((r) => setRoleOptions(r.map((x) => ({ value: x.id, label: x.name })))).catch(() => {})
  }, [])

  const roleName = (id: string | null) =>
    id ? roleOptions.find((r) => r.value === id)?.label || '-' : '-'

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return competencies
      .slice()
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0) || a.name.localeCompare(b.name))
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          (c.description || '').toLowerCase().includes(q) ||
          (c.category || '').toLowerCase().includes(q)
      )
  }, [competencies, search])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function openCreate() {
    setForm({ ...emptyForm, sortOrder: String(competencies.length + 1) })
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(c: Competency) {
    setForm({
      name: c.name,
      description: c.description || '',
      category: c.category || '',
      roleId: c.roleId || '',
      eligibility: c.eligibility || '',
      basicSkill: c.basicSkill || '',
      sortOrder: String(c.sortOrder ?? 0),
      isActive: c.isActive ?? true,
    })
    setErrors({})
    setEditId(c.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(c: Competency) {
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
        category: form.category.trim() || null,
        roleId: form.roleId || null,
        eligibility: form.eligibility.trim() || null,
        basicSkill: form.basicSkill.trim() || null,
        sortOrder: parseInt(form.sortOrder, 10) || 0,
        isActive: form.isActive,
      }
      if (editId) {
        await updateCompetency(editId, payload)
        toast.success('Competency updated')
      } else {
        await addCompetency(payload)
        toast.success('Competency created')
      }
      setShowForm(false)
      setEditId(null)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    await del.confirmDelete(async (id) => {
      await deleteCompetency(id)
      toast.success('Competency deleted')
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-text-muted mb-1">
            <span>Dashboard</span><span>/</span><span>Training</span><span>/</span><span className="text-text-primary font-medium">{getName('competency')}</span>
          </div>
          <h1 className="text-2xl font-bold">{getName('competency')}</h1>
        </div>
        <Button onClick={openCreate} size="sm"><Plus className="w-4 h-4 mr-1" />New Competency</Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between w-full">
            <h2 className="text-sm font-semibold flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />Competencies ({filtered.length})</h2>
            <input
              className="w-64 h-9 rounded-lg border border-border bg-surface px-3 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="Search competencies..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full">
            <thead>
              <tr className="text-left text-xs font-semibold text-text-muted border-b border-border">
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Sort</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-text-muted">No competencies yet. Click &quot;New Competency&quot; to create one.</td>
                </tr>
              )}
              {paged.map((c) => (
                <tr key={c.id} className="border-b border-border hover:bg-sidebar-hover/40">
                  <td className="px-4 py-3 text-sm font-medium text-text-primary cursor-pointer" onClick={() => openView(c)}>{c.name}</td>
                  <td className="px-4 py-3 text-sm text-text-muted">{roleName(c.roleId)}</td>
                  <td className="px-4 py-3 text-sm text-text-muted">{c.category || '-'}</td>
                  <td className="px-4 py-3 text-sm text-text-muted max-w-[280px] truncate">{c.description || '-'}</td>
                  <td className="px-4 py-3 text-sm text-text-muted">{c.sortOrder ?? 0}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${c.isActive ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'}`}>
                      {c.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => openView(c)} className="p-1.5 rounded hover:bg-sidebar-hover text-text-muted hover:text-text-primary transition-colors" title="View"><Pencil size={14} /></button>
                      <button onClick={() => del.openDeleteModal(c.id, c.name)} className="p-1.5 rounded hover:bg-sidebar-hover text-red-500 hover:text-red-700 transition-colors" title="Delete"><Trash2 size={14} /></button>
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
        title={mode === 'view' ? 'View Competency' : editId ? 'Edit Competency' : 'New Competency'}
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
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} disabled={mode === 'view'} placeholder="e.g. CNC Programming" />
            {errors.name && <p className="text-error text-xs mt-1">{errors.name}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Description</label>
            <textarea
              className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-surface text-text-primary"
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              disabled={mode === 'view'}
              placeholder="Optional description..."
            />
          </div>
          <div>
            <SearchableSelect
              id="compRole"
              label="Select Role"
              placeholder="Select role..."
              options={roleOptions}
              value={form.roleId}
              onChange={(v) => setForm({ ...form, roleId: v })}
              disabled={mode === 'view'}
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Eligibility</label>
            <textarea
              className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-surface text-text-primary"
              rows={3}
              value={form.eligibility}
              onChange={(e) => setForm({ ...form, eligibility: e.target.value })}
              disabled={mode === 'view'}
              placeholder="Eligibility criteria..."
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Basic Skill</label>
            <textarea
              className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-surface text-text-primary"
              rows={3}
              value={form.basicSkill}
              onChange={(e) => setForm({ ...form, basicSkill: e.target.value })}
              disabled={mode === 'view'}
              placeholder="Required basic skills..."
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Category</label>
              <Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} disabled={mode === 'view'} placeholder="e.g. Technical" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Sort Order</label>
              <Input type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} disabled={mode === 'view'} />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="compActive" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} disabled={mode === 'view'} className="w-4 h-4" />
            <label htmlFor="compActive" className="text-sm text-text-primary">Active</label>
          </div>
        </div>
      </SlidePanel>
    </div>
  )
}
