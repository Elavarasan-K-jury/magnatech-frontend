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
import { Eye, Plus, Pencil, Trash2 } from 'lucide-react'
import { inDateRange, fmtQty } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import { getMaterialRequirements, createMaterialRequirement, updateMaterialRequirement, deleteMaterialRequirement } from '@/lib/api'
import type { MaterialRequirement } from '@/types'

interface FormData {
  mrNumber: string; workOrderBatchNumber: string; workOrderDate: string; productPartNo: string
  productPartName: string; componentPartNo: string; componentPartName: string
  unit: string; quantityRequired: string; quantityTotal: string; issuedQuantity: string; status: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  mrNumber: '', workOrderBatchNumber: '', workOrderDate: '', productPartNo: '',
  productPartName: '', componentPartNo: '', componentPartName: '',
  unit: '', quantityRequired: '', quantityTotal: '', issuedQuantity: '0', status: 'Open',
}

const statusOpts = [
  { value: 'Open', label: 'Open' },
  { value: 'Partial', label: 'Partial' },
  { value: 'Issued', label: 'Issued' },
  { value: 'Closed', label: 'Closed' },
]

const statusCls = (s: string) => {
  if (s === 'Issued' || s === 'Closed') return 'bg-success/15 text-success'
  if (s === 'Partial') return 'bg-warning/15 text-warning'
  return 'bg-warning/15 text-warning'
}

export default function MaterialRequisitionPage() {
  const [items, setItems] = useState<MaterialRequirement[]>([])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [status, setStatus] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})

  useEffect(() => {
    getMaterialRequirements()
      .then((res) => setItems(res.data))
      .catch(() => setItems([]))
  }, [])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return items.filter(
      (r) =>
        inDateRange(r.workOrderDate || '', dateFrom || fyStart, dateTo || fyEnd) &&
        (!status || r.status === status) &&
        (!q ||
          (r.mrNumber || '').toLowerCase().includes(q) ||
          r.componentPartNo.toLowerCase().includes(q) ||
          (r.componentPartName || '').toLowerCase().includes(q) ||
          (r.productPartNo || '').toLowerCase().includes(q) ||
          (r.workOrderBatchNumber || '').toLowerCase().includes(q) ||
          r.status.toLowerCase().includes(q))
    )
  }, [items, search, dateFrom, dateTo, fyStart, fyEnd, status])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.mrNumber.trim()) e.mrNumber = 'MR Number is required'
    if (!form.componentPartNo.trim()) e.componentPartNo = 'Component Part No is required'
    if (!form.quantityRequired.trim()) e.quantityRequired = 'Quantity Required is required'
    if (!form.quantityTotal.trim()) e.quantityTotal = 'Quantity Total is required'
    if (!form.status.trim()) e.status = 'Status is required'
    if (Number(form.quantityRequired) < 0) e.quantityRequired = 'Cannot be negative'
    if (Number(form.quantityTotal) < 0) e.quantityTotal = 'Cannot be negative'
    if (Number(form.issuedQuantity) < 0) e.issuedQuantity = 'Cannot be negative'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function toForm(item: MaterialRequirement): FormData {
    return {
      mrNumber: item.mrNumber || '',
      workOrderBatchNumber: item.workOrderBatchNumber || '',
      workOrderDate: item.workOrderDate || '',
      productPartNo: item.productPartNo || '',
      productPartName: item.productPartName || '',
      componentPartNo: item.componentPartNo,
      componentPartName: item.componentPartName || '',
      unit: item.unit || '',
      quantityRequired: String(item.quantityRequired),
      quantityTotal: String(item.quantityTotal),
      issuedQuantity: String(item.issuedQuantity ?? 0),
      status: item.status,
    }
  }

  function openEdit(item: MaterialRequirement) {
    setForm(toForm(item))
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: MaterialRequirement) {
    setForm(toForm(item))
    setErrors({})
    setEditId(item.id)
    setMode('view')
    setShowForm(true)
  }

  function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    const payload = {
      mrNumber: form.mrNumber.trim() || null,
      workOrderBatchNumber: form.workOrderBatchNumber.trim() || null,
      workOrderDate: form.workOrderDate || null,
      productPartNo: form.productPartNo.trim() || null,
      productPartName: form.productPartName.trim() || null,
      componentPartNo: form.componentPartNo.trim(),
      componentPartName: form.componentPartName.trim() || null,
      unit: form.unit.trim() || null,
      quantityRequired: Number(form.quantityRequired),
      quantityTotal: Number(form.quantityTotal),
      issuedQuantity: Number(form.issuedQuantity) || 0,
      status: form.status,
    }
    if (editId) {
      updateMaterialRequirement(editId, payload).then((rec) => {
        setItems((prev) => prev.map((r) => (r.id === rec.id ? rec : r)))
      })
    } else {
      createMaterialRequirement(payload).then((rec) => {
        setItems((prev) => [rec, ...prev])
      })
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteMaterialRequirement(deleteId).then(() => {
      setItems((prev) => prev.filter((r) => r.id !== deleteId))
      setDeleteId(null)
    })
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
        <span>Dashboard</span><span>/</span><span>Production</span><span>/</span><span className="text-text-primary font-medium">Material Requisition</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Material Requisition</h1><p className="text-sm text-text-muted mt-0.5">Material required for production work orders</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search by part, product, work order..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setStatus('') }}
            count={filtered.length}
          >
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Status</label>
              <Select className="w-44" options={[{ value: '', label: 'All Status' }, ...statusOpts]} value={status} onChange={(e) => setStatus(e.target.value)} />
            </div>
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching requisitions found' : 'No records yet. Click "Create New" to add a material requisition.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">MR Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Component Part No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Component Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Work Order Batch</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product Part No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Required</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Issued</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Pending</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.mrNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-primary font-medium">{item.componentPartNo}</td>
                      <td className="px-3 py-2 text-text-muted max-w-[180px] truncate" title={item.componentPartName || ''}>{item.componentPartName || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.unit || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.workOrderBatchNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.productPartNo || '-'}</td>
                      <td className="px-3 py-2 text-text-primary font-medium">{fmtQty(item.quantityRequired)}</td>
                      <td className="px-3 py-2 text-text-muted">{fmtQty(item.issuedQuantity ?? 0)}</td>
                      <td className="px-3 py-2 text-text-muted">{fmtQty(Math.max(0, Number(item.quantityRequired) - Number(item.issuedQuantity ?? 0)))}</td>
                      <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${statusCls(item.status)}`}>{item.status}</span></td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                          <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                          <button onClick={() => setDeleteId(item.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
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
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Material Requisition' : 'Add Material Requisition'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="mrMrNumber" label="MR Number *" placeholder="e.g. MR-001" value={form.mrNumber} onChange={(e) => setVal('mrNumber', e.target.value)} error={errors.mrNumber} />
          <Input id="mrWorkOrderBatch" label="Work Order Batch Number" placeholder="e.g. WO-2024-001" value={form.workOrderBatchNumber} onChange={(e) => setVal('workOrderBatchNumber', e.target.value)} />
          <Input id="mrWorkOrderDate" label="Work Order Date" type="date" value={form.workOrderDate} onChange={(e) => setVal('workOrderDate', e.target.value)} />
          <Input id="mrProductPartNo" label="Product Part No" placeholder="e.g. PRD-001" value={form.productPartNo} onChange={(e) => setVal('productPartNo', e.target.value)} />
          <Input id="mrProductPartName" label="Product Part Name" placeholder="e.g. Landing Gear Bracket" value={form.productPartName} onChange={(e) => setVal('productPartName', e.target.value)} />
          <Input id="mrComponentPartNo" label="Component Part No *" placeholder="e.g. COMP-001" value={form.componentPartNo} onChange={(e) => setVal('componentPartNo', e.target.value)} error={errors.componentPartNo} />
          <Input id="mrComponentPartName" label="Component Part Name" placeholder="e.g. Titanium Bar" value={form.componentPartName} onChange={(e) => setVal('componentPartName', e.target.value)} />
          <Input id="mrUnit" label="Unit" placeholder="e.g. pcs, kg" value={form.unit} onChange={(e) => setVal('unit', e.target.value)} />
          <Input id="mrQtyRequired" label="Quantity Required *" type="number" placeholder="e.g. 10" value={form.quantityRequired} onChange={(e) => setVal('quantityRequired', e.target.value)} error={errors.quantityRequired} />
          <Input id="mrQtyTotal" label="Quantity Total *" type="number" placeholder="e.g. 100" value={form.quantityTotal} onChange={(e) => setVal('quantityTotal', e.target.value)} error={errors.quantityTotal} />
          <Input id="mrIssued" label="Issued Quantity" type="number" placeholder="e.g. 0" value={form.issuedQuantity} onChange={(e) => setVal('issuedQuantity', e.target.value)} error={errors.issuedQuantity} />
          <Select id="mrStatus" label="Status" options={statusOpts} value={form.status} onChange={(e) => setVal('status', e.target.value)} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Material Requisition" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this material requisition? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
