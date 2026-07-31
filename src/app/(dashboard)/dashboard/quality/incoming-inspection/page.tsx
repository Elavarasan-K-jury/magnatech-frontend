'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useQualityStore } from '@/store/qualityStore'
import { useMaterialStore } from '@/store/materialStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { Eye, Plus, Pencil, Trash2, Search } from 'lucide-react'

interface FormData {
  inspectionNo: string; date: string; supplierName: string; orderNumber: string
  partNumber: string; qpRef: string; quantityInspected: string; quantityAccepted: string
  quantityRejected: string; rejectionReason: string; inspectedBy: string; result: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  inspectionNo: '', date: '', supplierName: '', orderNumber: '',
  partNumber: '', qpRef: '', quantityInspected: '', quantityAccepted: '',
  quantityRejected: '', rejectionReason: '', inspectedBy: '', result: 'Accepted',
}

const resultOpts = [
  { value: 'Accepted', label: 'Accepted' },
  { value: 'Rejected', label: 'Rejected' },
  { value: 'Accepted with Deviation', label: 'Accepted with Deviation' },
]

export default function IncomingInspectionPage() {
  const { incomingInspections, qualityPlans, addIncomingInspection, updateIncomingInspection, deleteIncomingInspection, fetchQualityPlans, fetchIncomingInspections } = useQualityStore()
  const { suppliers, materialInwards, fetchSuppliers, fetchMaterialInwards } = useMaterialStore()
  const { parts, fetchParts } = useEngineeringStore()
  useEffect(() => { fetchParts(); fetchSuppliers(); fetchMaterialInwards(); fetchQualityPlans(); fetchIncomingInspections() }, [])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})

  const supplierOpts = suppliers.map((s) => ({ value: s.supplierName, label: `${s.supplierName} (${s.supplierId})` }))
  const inwardOpts = materialInwards.map((m) => ({ value: m.orderNumber, label: `${m.orderNumber} - ${m.supplierName}` }))
  const partOpts = parts.map((p) => ({ value: p.partNo, label: `${p.partNo} - ${p.name}` }))
  const qpOpts = qualityPlans.filter((q) => q.inspectionStage === 'Incoming').map((q) => ({ value: q.planId, label: `${q.planId} - ${q.productPartNo} - ${q.characteristic}` }))

  const filtered = useMemo(() => {
    if (!search) return incomingInspections
    const q = search.toLowerCase()
    return incomingInspections.filter(
      (i) =>
        i.inspectionNo.toLowerCase().includes(q) ||
        i.supplierName.toLowerCase().includes(q) ||
        i.partNumber.toLowerCase().includes(q)
    )
  }, [incomingInspections, search])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.inspectionNo.trim()) e.inspectionNo = 'Inspection No is required'
    if (!form.date.trim()) e.date = 'Date is required'
    if (!form.partNumber.trim()) e.partNumber = 'Part Number is required'
    if (!form.quantityInspected.trim()) e.quantityInspected = 'Quantity Inspected is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: typeof incomingInspections[0]) {
    setForm({
      inspectionNo: item.inspectionNo, date: item.date || '',
      supplierName: item.supplierName, orderNumber: item.orderNumber || '',
      partNumber: item.partNumber, qpRef: item.qpRef || '',
      quantityInspected: item.quantityInspected.toString(),
      quantityAccepted: item.quantityAccepted?.toString() || '',
      quantityRejected: item.quantityRejected?.toString() || '',
      rejectionReason: item.rejectionReason || '', inspectedBy: item.inspectedBy || '',
      result: item.result,
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: typeof incomingInspections[0]) {
    setForm({
      inspectionNo: item.inspectionNo, date: item.date || '',
      supplierName: item.supplierName, orderNumber: item.orderNumber || '',
      partNumber: item.partNumber, qpRef: item.qpRef || '',
      quantityInspected: item.quantityInspected.toString(),
      quantityAccepted: item.quantityAccepted?.toString() || '',
      quantityRejected: item.quantityRejected?.toString() || '',
      rejectionReason: item.rejectionReason || '', inspectedBy: item.inspectedBy || '',
      result: item.result,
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
    const qtyInsp = parseInt(form.quantityInspected) || 0
    const qtyAcc = form.quantityAccepted ? parseInt(form.quantityAccepted) : null
    const qtyRej = form.quantityRejected ? parseInt(form.quantityRejected) : null
    const payload = {
      inspectionNo: form.inspectionNo, date: form.date || null,
      supplierName: form.supplierName, orderNumber: form.orderNumber || null,
      partNumber: form.partNumber, qpRef: form.qpRef || null,
      quantityInspected: qtyInsp, quantityAccepted: qtyAcc, quantityRejected: qtyRej,
      rejectionReason: form.rejectionReason || null, inspectedBy: form.inspectedBy || null,
      result: form.result,
    }
    if (editId) {
      updateIncomingInspection(editId, payload)
    } else {
      addIncomingInspection(payload)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteIncomingInspection(deleteId)
    setDeleteId(null)
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Quality</span><span>/</span><span className="text-text-primary font-medium">Incoming Inspection</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Incoming Inspection</h1><p className="text-sm text-text-muted mt-0.5">Inspect incoming material before accepting into stock</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input className="w-full pl-9 pr-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary" placeholder="Search inspections..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <span className="text-xs text-text-muted">{filtered.length} record{filtered.length !== 1 && 's'}</span>
          </div>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching inspections found' : 'No records yet. Click "Create New" to add an incoming inspection.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Inspection No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Supplier</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Order No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Qty Inspected</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Accepted</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Rejected</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Result</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.inspectionNo}</td>
                      <td className="px-3 py-2 text-text-muted">{item.date || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{item.supplierName}</td>
                      <td className="px-3 py-2 text-text-muted">{item.partNumber}</td>
                      <td className="px-3 py-2 text-text-muted">{item.orderNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quantityInspected}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quantityAccepted ?? '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quantityRejected ?? '-'}</td>
                      <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${item.result === 'Accepted' ? 'bg-success/10 text-success' : item.result === 'Rejected' ? 'bg-error/10 text-error' : 'bg-warning/10 text-warning'}`}>{item.result}</span></td>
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
        title={editId ? 'Edit Incoming Inspection' : 'Add Incoming Inspection'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="iiInspectionNo" label="Inspection No *" placeholder="e.g. II-001" value={form.inspectionNo} onChange={(e) => setVal('inspectionNo', e.target.value)} error={errors.inspectionNo} />
          <Input id="iiDate" label="Date *" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} error={errors.date} />
          {supplierOpts.length > 0 ? (
            <Select id="iiSupplier" label="Supplier Name" options={supplierOpts} placeholder="Select supplier..." value={form.supplierName} onChange={(e) => setVal('supplierName', e.target.value)} />
          ) : (
            <Input id="iiSupplier" label="Supplier Name" placeholder="No suppliers yet" disabled value={form.supplierName} />
          )}
          {inwardOpts.length > 0 ? (
            <Select id="iiOrder" label="Order Number" options={inwardOpts} placeholder="Select order..." value={form.orderNumber} onChange={(e) => setVal('orderNumber', e.target.value)} />
          ) : (
            <Input id="iiOrder" label="Order Number" placeholder="No material inwards yet" disabled value={form.orderNumber} />
          )}
          {partOpts.length > 0 ? (
            <Select id="iiPart" label="Part Number *" options={partOpts} placeholder="Select part..." value={form.partNumber} onChange={(e) => setVal('partNumber', e.target.value)} error={errors.partNumber} />
          ) : (
            <Input id="iiPart" label="Part Number *" placeholder="No parts yet" disabled value={form.partNumber} />
          )}
          {qpOpts.length > 0 ? (
            <Select id="iiQpRef" label="Quality Plan Reference" options={qpOpts} placeholder="Select quality plan..." value={form.qpRef} onChange={(e) => setVal('qpRef', e.target.value)} />
          ) : (
            <Input id="iiQpRef" label="Quality Plan Reference" placeholder="No quality plans yet" disabled value={form.qpRef} />
          )}
          <Input id="iiQtyInsp" label="Quantity Inspected *" type="number" placeholder="e.g. 100" value={form.quantityInspected} onChange={(e) => setVal('quantityInspected', e.target.value)} error={errors.quantityInspected} />
          <Input id="iiQtyAcc" label="Quantity Accepted" type="number" placeholder="e.g. 98" value={form.quantityAccepted} onChange={(e) => setVal('quantityAccepted', e.target.value)} />
          <Input id="iiQtyRej" label="Quantity Rejected" type="number" placeholder="e.g. 2" value={form.quantityRejected} onChange={(e) => setVal('quantityRejected', e.target.value)} />
          <Input id="iiRejReason" label="Rejection Reason" placeholder="e.g. Dimensional issue" value={form.rejectionReason} onChange={(e) => setVal('rejectionReason', e.target.value)} />
          <Input id="iiInspBy" label="Inspected By" placeholder="e.g. John Doe" value={form.inspectedBy} onChange={(e) => setVal('inspectedBy', e.target.value)} />
          <Select id="iiResult" label="Result" options={resultOpts} value={form.result} onChange={(e) => setVal('result', e.target.value)} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Incoming Inspection" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this inspection record? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
