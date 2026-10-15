'use client'

import { useState, Fragment, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useSettingsStore } from '@/store/settingsStore'
import { useAuthStore } from '@/store/authStore'
import { Eye, Plus, Pencil, Trash2, Lock } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import { toast } from '@/components/ui/Toast'

interface FormData {
  name: string
  description: string
  isActive: boolean
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = { name: '', description: '', isActive: true }

export default function SupplierScopePage() {
  const can = useAuthStore((s) => s.can)
  const { supplierScopes, addSupplierScope, updateSupplierScope, deleteSupplierScope, fetchSupplierScopes } = useSettingsStore()
  useEffect(() => { fetchSupplierScopes() }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [scopeFilter, setScopeFilter] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  const activeFilterOpts = [
    { value: '', label: 'All Statuses' },
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Inactive' },
  ]

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return supplierScopes.filter(
      (s) =>
        inDateRange(s.createdAt || '', dateFrom || fyStart, dateTo || fyEnd) &&
        (!scopeFilter || (scopeFilter === 'active' ? s.isActive : !s.isActive)) &&
        (!q || s.name.toLowerCase().includes(q) || (s.description || '').toLowerCase().includes(q))
    )
  }, [supplierScopes, search, dateFrom, dateTo, fyStart, fyEnd, scopeFilter])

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

  function openEdit(item: typeof supplierScopes[0]) {
    setForm({ name: item.name, description: item.description || '', isActive: item.isActive })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: typeof supplierScopes[0]) {
    setForm({ name: item.name, description: item.description || '', isActive: item.isActive })
    setErrors({})
    setEditId(item.id)
    setMode('view')
    setShowForm(true)
  }

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      const payload = { name: form.name.trim(), description: form.description.trim() || null, isActive: form.isActive }
      if (editId) await updateSupplierScope(editId, payload)
      else await addSupplierScope(payload)
      setShowForm(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  function handleDelete() {
    if (!deleteId) return
    deleteSupplierScope(deleteId)
    setDeleteId(null)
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
        <span>Dashboard</span><span>/</span><span>Setting</span><span>/</span><span className="text-text-primary font-medium">Supplier Scope</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Supplier Scope</h1><p className="text-sm text-text-muted mt-0.5">Manage supplier scope master data</p></div>
            {can('SETTINGS_SUPPLIER_SCOPE_MANAGE') && (
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search scopes..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setScopeFilter('') }}
            count={filtered.length}
          >
            <select className="w-44 h-9 rounded-lg border border-border bg-surface px-3 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-primary" value={scopeFilter} onChange={(e) => setScopeFilter(e.target.value)}>
              {activeFilterOpts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching supplier scopes found' : 'No records yet. Click "Create New" to add a supplier scope.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Created</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => {
                    const locked = !!item.locked
                    return (
                      <Fragment key={item.id}>
                        {locked && (
                          <tr>
                            <td colSpan={5} className="px-3 pt-3">
                              <div className="border-t-2 border-dashed border-border" />
                              <p className="mt-1.5 text-[10px] font-medium uppercase tracking-wide text-text-muted">System Scope — Not Editable / Deletable</p>
                            </td>
                          </tr>
                        )}
                        <tr className={`transition-colors ${locked ? 'bg-secondary/10' : 'hover:bg-sidebar-hover'}`}>
                          <td className="px-3 py-2 text-text-primary font-medium">
                            <span className="inline-flex items-center gap-1.5">
                              {locked && <Lock className="w-3.5 h-3.5 text-secondary" />}
                              {item.name}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-text-muted">{item.description || '-'}</td>
                          <td className="px-3 py-2">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${item.isActive ? 'bg-primary/10 text-primary' : 'bg-muted/50 text-text-muted'}`}>{item.isActive ? 'Active' : 'Inactive'}</span>
                          </td>
                      <td className="px-3 py-2 text-text-muted whitespace-nowrap">{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}</td>
                          <td className="px-3 py-2 text-right">
                            {locked ? (
                              <span className="inline-flex items-center gap-1 text-[10px] text-text-muted"><Lock className="w-3 h-3" />Locked</span>
                            ) : (
                              <div className="flex items-center justify-end gap-1">
                                <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                                {can('SETTINGS_SUPPLIER_SCOPE_MANAGE') && (
                                <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                                )}
                                {can('SETTINGS_SUPPLIER_SCOPE_MANAGE') && (
                                <button onClick={() => setDeleteId(item.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} /></>
          )}
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Supplier Scope' : 'Add Supplier Scope'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <div className="col-span-2">
            <Input id="scName" label="Name *" placeholder="e.g. Raw Material" value={form.name} onChange={(e) => setVal('name', e.target.value)} error={errors.name} />
          </div>
          <div className="col-span-2">
            <Input id="scDescription" label="Description" placeholder="Short description..." value={form.description} onChange={(e) => setVal('description', e.target.value)} />
          </div>
          <Select id="scIsActive" label="Status" options={[{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }]} value={String(form.isActive)} onChange={(e) => setVal('isActive', e.target.value === 'true')} disabled={mode === 'view'} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Supplier Scope" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this supplier scope? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}