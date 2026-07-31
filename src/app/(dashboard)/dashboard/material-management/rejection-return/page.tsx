'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useMaterialStore } from '@/store/materialStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { Eye, Plus, Pencil, Trash2, Search } from 'lucide-react'
import type { RejectionReturn } from '@/types'

interface FormData {
  rejectionNo: string; date: string; supplierName: string; partNumber: string
  quantityRejected: number | null; reason: string; returnStatus: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  rejectionNo: '', date: '', supplierName: '', partNumber: '',
  quantityRejected: null, reason: '', returnStatus: 'Pending',
}

const statusOpts = [
  { value: 'Pending', label: 'Pending' },
  { value: 'Returned', label: 'Returned' },
  { value: 'Replaced', label: 'Replaced' },
]

export default function RejectionReturnPage() {
  const { suppliers, stockRegister, rejectionReturns, addRejectionReturn, updateRejectionReturn, deleteRejectionReturn, fetchSuppliers, fetchStockRegister, fetchRejectionReturns } = useMaterialStore()
  const { parts, fetchParts } = useEngineeringStore()
  useEffect(() => { fetchParts(); fetchSuppliers(); fetchStockRegister(); fetchRejectionReturns() }, [])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})

  const supplierOpts = suppliers.map((s) => ({ value: s.supplierName, label: `${s.supplierName} (${s.supplierId})` }))

  const partOptsSet = new Map<string, string>()
  parts.forEach((p) => partOptsSet.set(p.partNo, `${p.partNo} - ${p.name}`))
  stockRegister.forEach((r) => {
    if (!partOptsSet.has(r.partNumber)) {
      partOptsSet.set(r.partNumber, `${r.partNumber}${r.description ? ` - ${r.description}` : ''}`)
    }
  })
  const partOpts = Array.from(partOptsSet.entries()).map(([value, label]) => ({ value, label }))

  const filtered = useMemo(() => {
    if (!search) return rejectionReturns
    const q = search.toLowerCase()
    return rejectionReturns.filter(
      (r) =>
        r.rejectionNo.toLowerCase().includes(q) ||
        r.supplierName.toLowerCase().includes(q) ||
        r.partNumber.toLowerCase().includes(q) ||
        (r.reason || '').toLowerCase().includes(q) ||
        r.returnStatus.toLowerCase().includes(q)
    )
  }, [rejectionReturns, search])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.rejectionNo.trim()) e.rejectionNo = 'Rejection No is required'
    if (!form.supplierName.trim()) e.supplierName = 'Supplier Name is required'
    if (!form.partNumber.trim()) e.partNumber = 'Part Number is required'
    if (form.quantityRejected == null) e.quantityRejected = 'Quantity Rejected is required'
    if (!form.returnStatus.trim()) e.returnStatus = 'Return Status is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: RejectionReturn) {
    setForm({
      rejectionNo: item.rejectionNo, date: item.date || '',
      supplierName: item.supplierName, partNumber: item.partNumber,
      quantityRejected: item.quantityRejected, reason: item.reason || '',
      returnStatus: item.returnStatus,
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: RejectionReturn) {
    setForm({
      rejectionNo: item.rejectionNo, date: item.date || '',
      supplierName: item.supplierName, partNumber: item.partNumber,
      quantityRejected: item.quantityRejected, reason: item.reason || '',
      returnStatus: item.returnStatus,
    })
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
      rejectionNo: form.rejectionNo, date: form.date || null,
      supplierName: form.supplierName, partNumber: form.partNumber,
      quantityRejected: form.quantityRejected!, reason: form.reason || null,
      returnStatus: form.returnStatus,
    }
    if (editId) {
      updateRejectionReturn(editId, payload)
    } else {
      addRejectionReturn(payload)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteRejectionReturn(deleteId)
    setDeleteId(null)
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Material Management</span><span>/</span><span className="text-text-primary font-medium">Rejection Return</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Rejection Return</h1><p className="text-sm text-text-muted mt-0.5">Rejection and return records</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input className="w-full pl-9 pr-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary" placeholder="Search rejections..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <span className="text-xs text-text-muted">{filtered.length} record{filtered.length !== 1 && 's'}</span>
          </div>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching records found' : 'No records yet. Click "Create New" to add a rejection.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Rejection No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Supplier Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Qty Rejected</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Reason</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Return Status</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.rejectionNo}</td>
                      <td className="px-3 py-2 text-text-muted">{item.date || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{item.supplierName}</td>
                      <td className="px-3 py-2 text-text-muted">{item.partNumber}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quantityRejected}</td>
                      <td className="px-3 py-2 text-text-muted max-w-[150px] truncate" title={item.reason || ''}>{item.reason || '-'}</td>
                      <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${item.returnStatus === 'Returned' ? 'bg-error/15 text-error' : item.returnStatus === 'Replaced' ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning'}`}>{item.returnStatus}</span></td>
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
          )}
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Rejection Return' : 'Add Rejection Return'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="rrRejectionNo" label="Rejection No *" placeholder="e.g. RJT-001" value={form.rejectionNo} onChange={(e) => setVal('rejectionNo', e.target.value)} error={errors.rejectionNo} />
          <Input id="rrDate" label="Date" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} />
          {supplierOpts.length > 0 ? (
            <Select id="rrSupplier" label="Supplier Name *" options={supplierOpts} placeholder="Select supplier..." value={form.supplierName} onChange={(e) => setVal('supplierName', e.target.value)} error={errors.supplierName} />
          ) : (
            <Input id="rrSupplier" label="Supplier Name *" placeholder="No suppliers yet" value={form.supplierName} onChange={(e) => setVal('supplierName', e.target.value)} error={errors.supplierName} />
          )}
          {partOpts.length > 0 ? (
            <Select id="rrPart" label="Part Number *" options={partOpts} placeholder="Select part..." value={form.partNumber} onChange={(e) => setVal('partNumber', e.target.value)} error={errors.partNumber} />
          ) : (
            <Input id="rrPart" label="Part Number *" placeholder="No parts yet; type manually" value={form.partNumber} onChange={(e) => setVal('partNumber', e.target.value)} error={errors.partNumber} />
          )}
          <Input id="rrQty" label="Quantity Rejected *" type="number" placeholder="e.g. 10" value={form.quantityRejected ?? ''} onChange={(e) => setVal('quantityRejected', e.target.value ? parseFloat(e.target.value) : null)} error={errors.quantityRejected} />
          <Select id="rrStatus" label="Return Status *" options={statusOpts} value={form.returnStatus} onChange={(e) => setVal('returnStatus', e.target.value)} error={errors.returnStatus} />
          <div className="col-span-2">
            <label htmlFor="rrReason" className="block text-sm font-medium text-text-primary mb-1">Reason</label>
            <textarea
              id="rrReason"
              className="block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm shadow-sm transition-colors text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary resize-y min-h-[80px]"
              placeholder="Describe the reason for rejection..."
              value={form.reason}
              onChange={(e) => setVal('reason', e.target.value)}
            />
          </div>
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Rejection Return" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this rejection record? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
