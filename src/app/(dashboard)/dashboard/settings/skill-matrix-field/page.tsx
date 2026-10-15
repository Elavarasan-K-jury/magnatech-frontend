'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useSettingsStore } from '@/store/settingsStore'
import { useAuthStore } from '@/store/authStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { Eye, Plus, Pencil, Trash2, Layers } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import { toast } from '@/components/ui/Toast'
import type { SkillMatrixField } from '@/types'

interface FormData {
  name: string
  sortOrder: string
  isActive: boolean
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = { name: '', sortOrder: '0', isActive: true }

export default function MatrixSkillsPage() {
  const can = useAuthStore((s) => s.can)
  const { skillMatrixFields, fetchSkillMatrixFields, addSkillMatrixField, updateSkillMatrixField, deleteSkillMatrixField } = useSettingsStore()
  const { getName } = useFeatureNames()
  useEffect(() => { fetchSkillMatrixFields() }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  const statusFilterOpts = [
    { value: '', label: 'All Statuses' },
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Inactive' },
  ]

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return skillMatrixFields
      .slice()
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0) || new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
      .filter(
        (c) =>
          inDateRange(c.createdAt || '', dateFrom || fyStart, dateTo || fyEnd) &&
          (!statusFilter || (statusFilter === 'active' ? c.isActive : !c.isActive)) &&
          (!q || c.name.toLowerCase().includes(q))
      )
  }, [skillMatrixFields, search, dateFrom, dateTo, fyStart, fyEnd, statusFilter])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.name.trim()) e.name = 'Skill name is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm, sortOrder: String(skillMatrixFields.length + 1) })
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(item: SkillMatrixField) {
    setForm({ name: item.name, sortOrder: String(item.sortOrder ?? 0), isActive: item.isActive })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: SkillMatrixField) {
    openEdit(item)
    setMode('view')
  }

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        fieldType: 'number' as const,
        sortOrder: parseInt(form.sortOrder, 10) || 0,
        isActive: form.isActive,
      }
      if (editId) {
        await updateSkillMatrixField(editId, payload)
        toast.success('Skill updated')
      } else {
        await addSkillMatrixField(payload)
        toast.success('Skill created')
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
    if (!deleteId) return
    try {
      await deleteSkillMatrixField(deleteId)
      toast.success('Skill deleted')
      setDeleteId(null)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete')
    }
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Setting</span><span>/</span><span className="text-text-primary font-medium">{getName('skill_matrix_fields')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('skill_matrix_fields')}</h1><p className="text-sm text-text-muted mt-0.5">Manage the list of skills available in the Skill Matrix dropdown</p></div>
            {can('SETTINGS_SKILL_MATRIX_FIELD_MANAGE') && (
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search skills..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setStatusFilter('') }}
            count={filtered.length}
          >
            <select className="w-44 h-9 rounded-lg border border-border bg-surface px-3 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-primary" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              {statusFilterOpts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching skills found' : 'No skills yet. Click "Create New" to add a skill.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">#</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Skill Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Sort</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Created</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item, idx) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-muted">{(safePage - 1) * pageSize + idx + 1}</td>
                      <td className="px-3 py-2 text-text-primary font-medium">{item.name}</td>
                      <td className="px-3 py-2 text-text-muted">{item.sortOrder ?? 0}</td>
                      <td className="px-3 py-2">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${item.isActive ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'}`}>{item.isActive ? 'Active' : 'Inactive'}</span>
                      </td>
                      <td className="px-3 py-2 text-text-muted whitespace-nowrap">{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                          {can('SETTINGS_SKILL_MATRIX_FIELD_MANAGE') && (
                          <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                          )}
                          {can('SETTINGS_SKILL_MATRIX_FIELD_MANAGE') && (
                          <button onClick={() => setDeleteId(item.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} /></>
          )}
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => { setShowForm(false); setEditId(null) }}
        title={editId ? 'Edit Skill' : 'Add Skill'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <div className="col-span-2">
            <Input id="smfName" label="Skill Name *" placeholder="e.g. CNC Programming" value={form.name} onChange={(e) => setVal('name', e.target.value)} error={errors.name} disabled={mode === 'view'} />
          </div>
          <Input id="smfSort" label="Sort Order" type="number" value={form.sortOrder} onChange={(e) => setVal('sortOrder', e.target.value)} disabled={mode === 'view'} />
          <div className="flex items-center gap-2 pt-6">
            <input type="checkbox" id="smfActive" checked={form.isActive} onChange={(e) => setVal('isActive', e.target.checked)} disabled={mode === 'view'} className="w-4 h-4" />
            <label htmlFor="smfActive" className="text-sm text-text-primary">Active</label>
          </div>
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Skill" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this skill? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
