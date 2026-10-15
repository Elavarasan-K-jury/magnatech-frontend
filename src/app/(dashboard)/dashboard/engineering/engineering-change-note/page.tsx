'use client'

import { Fragment, useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useAuthStore } from '@/store/authStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { getUserOptions } from '@/lib/api'
import { Eye, Plus, Pencil, Trash2, X, ChevronDown, ChevronRight } from 'lucide-react'
import { toast } from '@/components/ui/Toast'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import type { EngineeringChangeNote, EngineeringChangeAction, EngineeringChangeNoteInput, User } from '@/types'

interface ActionBox {
  key: string
  action: string
  employeeId: string
  employeeName: string
  employeeDepartment: string
  employeeRole: string
  targetDate: string
  status: string
}

interface FormData {
  ecnNo: string
  date: string
  productId: string
  productNo: string
  name: string
  revision: string
  ecnDetails: string
  actions: ActionBox[]
}
type Errors = Partial<Record<'ecnNo' | 'productId', string>>

const emptyForm: FormData = {
  ecnNo: '', date: new Date().toISOString().slice(0, 10), productId: '', productNo: '',
  name: '', revision: '', ecnDetails: '', actions: [],
}

let boxKey = 0

export default function EngineeringChangeNotePage() {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const { products, ecns, addECN, updateECN, deleteECN, fetchProducts, fetchEcns } = useEngineeringStore()
  useEffect(() => { fetchProducts(); fetchEcns() }, [])
  const [users, setUsers] = useState<User[]>([])
  useEffect(() => {
    getUserOptions().then((u) => setUsers(u as unknown as User[])).catch(() => setUsers([]))
  }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [searchProduct, setSearchProduct] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [boxErrors, setBoxErrors] = useState<Record<number, { action?: string; employeeId?: string }>>({})
  const [saving, setSaving] = useState(false)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set())
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const productOpts = products
    .filter((p) => p.status !== 'Inactive')
    .map((p) => ({ value: p.id, label: `${p.productNo} - ${p.name}` }))
  const employeeOpts = useMemo(() =>
    users.map((u) => {
      const dept = u.department?.name
      const role = u.role?.name
      const meta = [dept, role].filter(Boolean).join(' - ')
      return {
        value: u.id,
        label: `${u.firstName} ${u.lastName}${meta ? ` (${meta})` : ''}`,
      }
    }), [users])

  function toggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  const filtered = useMemo(() => {
    let data = ecns.filter((e) => inDateRange(e.date, dateFrom || fyStart, dateTo || fyEnd))
    if (search) {
      const q = search.toLowerCase()
      data = data.filter(
        (e) =>
          e.ecnNo.toLowerCase().includes(q) ||
          (e.productNo || '').toLowerCase().includes(q) ||
          (e.name || '').toLowerCase().includes(q) ||
          (e.ecnDetails || '').toLowerCase().includes(q)
      )
    }
    if (searchProduct) {
      data = data.filter((e) => e.productId === searchProduct)
    }
    return data
  }, [ecns, search, searchProduct, dateFrom, dateTo, fyStart, fyEnd])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function validate(): Errors {
    const e: Errors = {}
    if (!form.ecnNo.trim()) e.ecnNo = 'ECN No is required'
    if (!form.productId) e.productId = 'Product No is required'
    return e
  }

  function validateBoxes(): boolean {
    const be: Record<number, { action?: string; employeeId?: string }> = {}
    form.actions.forEach((a, i) => {
      if (!a.action.trim()) be[i] = { ...be[i], action: 'Action is required' }
      if (!a.employeeId) be[i] = { ...be[i], employeeId: 'Employee is required' }
    })
    setBoxErrors(be)
    return Object.keys(be).length === 0
  }

  function resolveNames(box: ActionBox) {
    const u = users.find((x) => x.id === box.employeeId)
    return {
      employeeName: box.employeeName || (u ? `${u.firstName} ${u.lastName}` : null),
      employeeDepartment: box.employeeDepartment || (u?.department?.name || null),
      employeeRole: box.employeeRole || (u?.role?.name || null),
    }
  }

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0 || !validateBoxes()) return
    setSaving(true)
    try {
      const payload: EngineeringChangeNoteInput = {
        ecnNo: form.ecnNo, date: form.date || null,
        productId: form.productId, productNo: form.productNo,
        name: form.name || null, revision: form.revision || null,
        ecnDetails: form.ecnDetails || null,
        actions: form.actions.map((a) => ({ action: a.action, employeeId: a.employeeId, targetDate: a.targetDate || null, status: a.status || 'Pending', ...resolveNames(a) })),
      }
      if (editId) {
        await updateECN(editId, payload)
      } else {
        await addECN(payload)
      }
      toast.success(editId ? 'ECN updated' : 'ECN created')
      setShowForm(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save ECN')
    } finally {
      setSaving(false)
    }
  }

  function openCreate() {
    setForm({ ...emptyForm, actions: [] })
    setErrors({})
    setBoxErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(item: EngineeringChangeNote) {
    setForm({
      ecnNo: item.ecnNo, date: item.date || new Date().toISOString().slice(0, 10),
      productId: item.productId, productNo: item.productNo || '',
      name: item.name || '', revision: item.revision || '',
      ecnDetails: item.ecnDetails || '',
      actions: (item.actions || []).map((a) => ({
        key: a.id, action: a.action, employeeId: a.employeeId,
        employeeName: a.employeeName || '', employeeDepartment: a.employeeDepartment || '',
        employeeRole: a.employeeRole || '', targetDate: a.targetDate || '',
        status: a.status || 'Pending',
      })),
    })
    setErrors({})
    setBoxErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: EngineeringChangeNote) {
    openEdit(item)
    setMode('view')
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deleteECN(deleteId)
      setDeleteId(null)
      toast.success('ECN deleted')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete ECN')
    }
  }

  function handleProductChange(id: string) {
    const p = products.find((x) => x.id === id)
    setForm((prev) => ({
      ...prev, productId: id,
      productNo: p ? p.productNo : '',
      name: p ? p.name : '',
      revision: p ? p.revision || '' : '',
    }))
    if (errors.productId) setErrors((prev) => { const n = { ...prev }; delete n.productId; return n })
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k as keyof Errors]) setErrors((prev) => { const n = { ...prev }; delete n[k as keyof Errors]; return n })
  }

  function addActionBox() {
    setForm((prev) => ({
      ...prev,
      actions: [...prev.actions, { key: `box-${++boxKey}`, action: '', employeeId: '', employeeName: '', employeeDepartment: '', employeeRole: '', targetDate: '', status: 'Pending' }],
    }))
  }

  function updateActionBox(key: string, patch: Partial<ActionBox>) {
    setForm((prev) => ({
      ...prev,
      actions: prev.actions.map((a) => (a.key === key ? { ...a, ...patch } : a)),
    }))
    setBoxErrors({})
  }

  function removeActionBox(key: string) {
    setForm((prev) => ({ ...prev, actions: prev.actions.filter((a) => a.key !== key) }))
    setBoxErrors({})
  }

  function assignActionEmployee(key: string, employeeId: string) {
    const u = users.find((x) => x.id === employeeId)
    updateActionBox(key, {
      employeeId,
      employeeName: u ? `${u.firstName} ${u.lastName}` : '',
      employeeDepartment: u?.department?.name || '',
      employeeRole: u?.role?.name || '',
    })
  }

  function renderActionsList(actions: EngineeringChangeAction[]) {
    return (
      <div className="space-y-2">
        {actions.length === 0 ? (
          <p className="text-xs text-text-muted">No actions assigned.</p>
        ) : actions.map((a, i) => (
          <div key={a.id} className="rounded-lg border border-border p-3">
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs font-medium text-text-muted">Action {i + 1}</p>
              {a.targetDate && (
                <span className="text-[11px] text-text-muted">Target Date: <span className="text-text-primary">{a.targetDate}</span></span>
              )}
            </div>
            <p className="text-sm text-text-primary whitespace-pre-wrap">{a.action}</p>
            <p className="text-xs text-text-muted mt-1.5">
              Assigned to: <span className="text-text-primary">{a.employeeName || 'N/A'}</span>
              {(a.employeeDepartment || a.employeeRole) ? (
                <span className="text-text-muted"> ({[a.employeeDepartment, a.employeeRole].filter(Boolean).join(' - ')})</span>
              ) : null}
            </p>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Engineering / Planning</span><span>/</span><span className="text-text-primary font-medium">{getName('ecn')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('ecn')}</h1><p className="text-sm text-text-muted mt-0.5">ECN records</p></div>
            {can('ENGINEERING_ECN_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search ECNs..."
            searchValue={search}
            onSearchChange={(v) => { setSearch(v); setPage(1) }}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setSearchProduct(''); setPage(1) }}
            count={filtered.length}
          >
            <Select id="filterProduct" label="" options={productOpts} placeholder="Filter by Product No..." value={searchProduct} onChange={(e) => setSearchProduct(e.target.value)} />
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search || searchProduct ? 'No matching ECNs found' : 'No records yet. Click "Create New" to add an ECN.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">ECN No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Reason for Change</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Actions</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted"></th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => (
                    <Fragment key={item.id}>
                      <tr
                        onClick={() => toggleExpand(item.id)}
                        className={`transition-colors cursor-pointer ${expandedIds.has(item.id) ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`}
                      >
                        <td className="px-3 py-2">
                          <span className="flex items-center gap-1">
                            {expandedIds.has(item.id) ? <ChevronDown className="w-3.5 h-3.5 text-text-muted" /> : <ChevronRight className="w-3.5 h-3.5 text-text-muted" />}
                            <span className="inline-flex items-center rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[11px] font-medium">{(item.actions || []).length}</span>
                          </span>
                        </td>
                        <td className="px-3 py-2 text-text-primary font-medium">{item.ecnNo}</td>
                        <td className="px-3 py-2 text-text-muted">{item.date || '-'}</td>
                        <td className="px-3 py-2 text-text-primary">{item.productNo || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{item.name || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{item.revision || '-'}</td>
                        <td className="px-3 py-2 text-text-muted max-w-[200px] truncate" title={item.ecnDetails || ''}>{item.ecnDetails || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{(item.actions || []).length} action{(item.actions || []).length !== 1 && 's'}{item.approvalStatus === 'Approved' ? ' · Approved' : ''}</td>
                        <td className="px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                            {item.approvalStatus !== 'Approved' && can('ENGINEERING_ECN_EDIT') && (
                              <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                            )}
                            {can('ENGINEERING_ECN_DELETE') && (
                              <button onClick={() => setDeleteId(item.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {expandedIds.has(item.id) && (
                        <tr>
                          <td colSpan={9} className="px-6 py-3 bg-surface-muted">
                            {(item.actions || []).length === 0 ? (
                              <p className="text-xs text-text-muted py-1">No actions assigned.</p>
                            ) : (
                              <table className="w-full text-xs border border-border rounded-lg overflow-hidden">
                                <thead><tr className="border-b border-border bg-surface">
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Action</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Assigned To</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Target Date</th>
                                </tr></thead>
                                <tbody className="divide-y divide-border">
                                  {(item.actions || []).map((a) => (
                                    <tr key={a.id} className="hover:bg-sidebar-hover transition-colors">
                                      <td className="px-3 py-2 text-text-primary whitespace-pre-wrap">{a.action}</td>
                                      <td className="px-3 py-2 text-text-muted">
                                        {a.employeeName || 'N/A'}
                                        {(a.employeeDepartment || a.employeeRole) ? ` (${[a.employeeDepartment, a.employeeRole].filter(Boolean).join(' - ')})` : ''}
                                      </td>
                                      <td className="px-3 py-2 text-text-muted">{a.targetDate || '-'}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit ECN' : 'Add ECN'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="ecnNo" label="ECN No *" placeholder="e.g. ECN-001" value={form.ecnNo} onChange={(e) => setVal('ecnNo', e.target.value)} error={errors.ecnNo} />
          <Input id="ecnDate" label="Date" type="date" value={form.date} onChange={() => {}} disabled />
          <div className="col-span-1">
            <SearchableSelect id="ecnProduct" label="Product No *" entity="product" options={productOpts} placeholder="Search product by number or name..." value={form.productId} onChange={handleProductChange} error={errors.productId} disabled={mode === 'view'} />
          </div>
          <Input id="ecnRevision" label="Revision (Active)" value={form.revision} disabled />
          <div className="col-span-2">
            <Input id="ecnName" label="Name" value={form.name} disabled />
          </div>
          <div className="col-span-2">
            <label htmlFor="ecnDetails" className="block text-sm font-medium text-text-primary mb-1">Reason for Change</label>
            <textarea
              id="ecnDetails"
              className="block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm shadow-sm transition-colors text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary resize-y min-h-[80px]"
              placeholder="Describe the reason for this engineering change..."
              value={form.ecnDetails}
              onChange={(e) => setVal('ecnDetails', e.target.value)}
            />
          </div>
          <div className="col-span-2">
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-medium text-text-primary">Actions</label>
              {mode !== 'view' && (
                <Button size="sm" variant="secondary" onClick={addActionBox}><Plus className="w-4 h-4 mr-1" />Add Action</Button>
              )}
            </div>
            {mode === 'view' ? (
              renderActionsList(form.actions as unknown as EngineeringChangeAction[])
            ) : (
              <div className="space-y-3">
                {form.actions.length === 0 && (
                  <p className="text-xs text-text-muted">No actions yet. Click &quot;Add Action&quot; to assign actions to employees.</p>
                )}
                {form.actions.map((a, i) => (
                  <div key={a.key} className="rounded-lg border border-border p-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-medium text-text-muted">Action {i + 1}</p>
                      <button onClick={() => removeActionBox(a.key)} className="p-1 text-text-muted hover:text-error rounded"><X className="w-3.5 h-3.5" /></button>
                    </div>
                    <textarea
                      className="block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm shadow-sm transition-colors text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary resize-y min-h-[60px]"
                      placeholder="Describe the action..."
                      value={a.action}
                      onChange={(e) => updateActionBox(a.key, { action: e.target.value })}
                    />
                    <div className="grid grid-cols-2 gap-x-3 gap-y-3">
                      <SearchableSelect id={`actionEmployee-${a.key}`} label="Assigned To *" entity="employee" options={employeeOpts} placeholder="Search employee by name..." value={a.employeeId} onChange={(v) => assignActionEmployee(a.key, v)} error={boxErrors[i]?.employeeId} />
                      <Input id={`actionTargetDate-${a.key}`} label="Target Date" type="date" value={a.targetDate} onChange={(e) => updateActionBox(a.key, { targetDate: e.target.value })} />
                    </div>
                    {boxErrors[i]?.action && <p className="text-sm text-error">{boxErrors[i].action}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete ECN" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this ECN? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}