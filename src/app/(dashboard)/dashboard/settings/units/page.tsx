'use client'

import { useState, useMemo, useEffect } from 'react'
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
import { UNIT_CATEGORIES } from '@/lib/units'
import { toast } from '@/components/ui/Toast'

interface FormData {
  code: string
  name: string
  symbol: string
  category: string
  sortOrder: string
  isActive: boolean
}
type Errors = Partial<Record<keyof FormData, string>>

function errorMessage(err: unknown, fallback: string) {
  const error = err as { response?: { data?: { message?: string } }; message?: string }
  return error?.response?.data?.message || error?.message || fallback
}

const emptyForm: FormData = {
  code: '',
  name: '',
  symbol: '',
  category: 'Quantity',
  sortOrder: '0',
  isActive: true,
}

export default function UnitsPage() {
  const can = useAuthStore((s) => s.can)
  const { units, addUnit, updateUnit, deleteUnit, fetchUnits } = useSettingsStore()
  useEffect(() => { fetchUnits() }, [fetchUnits])
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  const editing = units.find((unit) => unit.id === editId)

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return units.filter(
      (unit) =>
        inDateRange(unit.createdAt || '', dateFrom, dateTo) &&
        (!statusFilter || (statusFilter === 'active' ? unit.isActive : !unit.isActive)) &&
        (!categoryFilter || unit.category === categoryFilter) &&
        (!q || unit.code.toLowerCase().includes(q) || unit.name.toLowerCase().includes(q) || (unit.symbol || '').toLowerCase().includes(q))
    )
  }, [units, search, dateFrom, dateTo, statusFilter, categoryFilter])

  function validate(): Errors {
    const next: Errors = {}
    if (!form.code.trim()) next.code = 'Code is required'
    if (!form.name.trim()) next.name = 'Name is required'
    if (!form.category) next.category = 'Category is required'
    return next
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(unit: typeof units[0]) {
    setForm({
      code: unit.code,
      name: unit.name,
      symbol: unit.symbol || '',
      category: unit.category,
      sortOrder: String(unit.sortOrder ?? 0),
      isActive: unit.isActive,
    })
    setErrors({})
    setEditId(unit.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(unit: typeof units[0]) {
    openEdit(unit)
    setMode('view')
  }

  async function handleSave() {
    const nextErrors = validate()
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    setSaving(true)
    try {
      const payload = {
        code: form.code.trim(),
        name: form.name.trim(),
        symbol: form.symbol.trim() || null,
        category: form.category,
        sortOrder: Number(form.sortOrder) || 0,
        isActive: form.isActive,
      }
      if (editId) await updateUnit(editId, payload)
      else await addUnit(payload)
      toast.success(editId ? 'Unit updated' : 'Unit created')
      setShowForm(false)
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to save'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deleteUnit(deleteId)
      toast.success('Unit deleted')
      setDeleteId(null)
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to delete'))
    }
  }

  function setVal<K extends keyof FormData>(key: K, value: FormData[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
    if (errors[key]) setErrors((prev) => { const next = { ...prev }; delete next[key]; return next })
  }

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Setting</span><span>/</span><span className="text-text-primary font-medium">Units</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-bold text-text-primary">Units</h1>
              <p className="text-sm text-text-muted mt-0.5">Manage global units used across procurement, engineering, quality, and maintenance</p>
            </div>
            {can('SETTINGS_UNIT_MANAGE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search units..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setStatusFilter(''); setCategoryFilter('') }}
            count={filtered.length}
          >
            <select className="w-44 h-9 rounded-lg border border-border bg-surface px-3 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-primary" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="">All Categories</option>
              {UNIT_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
            <select className="w-36 h-9 rounded-lg border border-border bg-surface px-3 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-primary" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching units found' : 'No units yet. Click "Create New" to add a unit.'}</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Symbol</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Category</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Order</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Type</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Created</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {paged.map((unit) => (
                      <tr key={unit.id} className="hover:bg-sidebar-hover transition-colors">
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-1.5">
                            {unit.isSystem && <Lock className="w-3.5 h-3.5 text-secondary" />}
                            <span className="font-medium text-text-primary">{unit.code}</span>
                            <span className="text-text-muted">{unit.name}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-text-muted">{unit.symbol || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{unit.category}</td>
                        <td className="px-3 py-2 text-text-muted">{unit.sortOrder}</td>
                        <td className="px-3 py-2">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${unit.isActive ? 'bg-primary/10 text-primary' : 'bg-muted/50 text-text-muted'}`}>{unit.isActive ? 'Active' : 'Inactive'}</span>
                        </td>
                        <td className="px-3 py-2 text-text-muted">{unit.isSystem ? 'System' : 'Custom'}</td>
                        <td className="px-3 py-2 text-text-muted whitespace-nowrap">{unit.createdAt ? new Date(unit.createdAt).toLocaleDateString() : '-'}</td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={() => openView(unit)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                            {can('SETTINGS_UNIT_MANAGE') && (
                              <button onClick={() => openEdit(unit)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                            )}
                            {can('SETTINGS_UNIT_MANAGE') && !unit.isSystem && (
                              <button onClick={() => setDeleteId(unit.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1) }} />
            </>
          )}
        </CardContent>
      </Card>

      <SlidePanel
        mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Unit' : 'Add Unit'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <div className="col-span-2">
            <Input
              id="unitCode"
              label="Code *"
              placeholder="e.g. pcs, kg, mm, Ra"
              value={form.code}
              onChange={(e) => setVal('code', e.target.value)}
              error={errors.code}
              disabled={mode === 'view' || (!!editing?.isSystem && mode !== 'create')}
            />
            <p className="mt-1 text-[10px] text-text-muted">Stored value on records. System unit codes are locked.</p>
          </div>
          <div className="col-span-2">
            <Input id="unitName" label="Name *" placeholder="e.g. Pieces, Kilogram, Millimetre" value={form.name} onChange={(e) => setVal('name', e.target.value)} error={errors.name} disabled={mode === 'view'} />
          </div>
          <Input id="unitSymbol" label="Symbol" placeholder="e.g. pcs, kg, mm, Ra" value={form.symbol} onChange={(e) => setVal('symbol', e.target.value)} disabled={mode === 'view'} />
          <Select
            id="unitCategory"
            label="Category *"
            options={UNIT_CATEGORIES.map((category) => ({ value: category, label: category }))}
            value={form.category}
            onChange={(e) => setVal('category', e.target.value)}
            error={errors.category}
            disabled={mode === 'view'}
          />
          <Input id="unitSortOrder" label="Sort Order" type="number" min={0} value={form.sortOrder} onChange={(e) => setVal('sortOrder', e.target.value)} disabled={mode === 'view'} />
          <Select id="unitIsActive" label="Status" options={[{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }]} value={String(form.isActive)} onChange={(e) => setVal('isActive', e.target.value === 'true')} disabled={mode === 'view'} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Unit" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Delete this custom unit? Existing records keep their stored unit value, but the unit will no longer be offered in dropdowns.</p>
      </Modal>
    </div>
  )
}
