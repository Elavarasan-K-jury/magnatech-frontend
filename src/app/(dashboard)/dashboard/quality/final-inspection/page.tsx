'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useQualityStore } from '@/store/qualityStore'
import { useSalesStore } from '@/store/salesStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { Eye, Plus, Pencil, Trash2 } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'

interface FormData {
  inspectionNo: string; date: string; workOrderBatchNumber: string; partNumber: string
  qpRef: string; quantityInspected: string; quantityAccepted: string
  quantityRejected: string; rejectionReason: string; inspectedBy: string; result: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  inspectionNo: '', date: '', workOrderBatchNumber: '', partNumber: '',
  qpRef: '', quantityInspected: '', quantityAccepted: '',
  quantityRejected: '', rejectionReason: '', inspectedBy: '', result: 'Accepted',
}

const resultOpts = [
  { value: 'Accepted', label: 'Accepted' },
  { value: 'Rejected', label: 'Rejected' },
  { value: 'Accepted with Deviation', label: 'Accepted with Deviation' },
]

export default function FinalInspectionPage() {
  const { finalInspections, qualityPlans, addFinalInspection, updateFinalInspection, deleteFinalInspection, fetchQualityPlans, fetchFinalInspections } = useQualityStore()
  const { workOrders, fetchWorkOrders } = useSalesStore()
  useEffect(() => { fetchWorkOrders(); fetchQualityPlans(); fetchFinalInspections() }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [result, setResult] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})

  const woOpts = workOrders.map((w) => ({ value: w.workOrderBatchNumber, label: `${w.workOrderBatchNumber} - ${w.partNumberName || ''}` }))
  const qpOpts = qualityPlans.filter((q) => q.inspectionStage === 'Final').map((q) => ({ value: q.planId, label: `${q.planId} - ${q.productPartNo} - ${q.characteristic}` }))

  function handleWoChange(val: string) {
    const wo = workOrders.find((w) => w.workOrderBatchNumber === val)
    setForm((prev) => ({
      ...prev, workOrderBatchNumber: val,
      partNumber: wo?.partNumberName || '',
    }))
    if (errors.workOrderBatchNumber) setErrors((prev) => { const n = { ...prev }; delete n.workOrderBatchNumber; return n })
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return finalInspections.filter(
      (i) =>
        inDateRange(i.date, dateFrom || fyStart, dateTo || fyEnd) &&
        (!result || i.result === result) &&
        (!q ||
          i.inspectionNo.toLowerCase().includes(q) ||
          i.workOrderBatchNumber.toLowerCase().includes(q) ||
          (i.partNumber || '').toLowerCase().includes(q))
    )
  }, [finalInspections, search, dateFrom, dateTo, fyStart, fyEnd, result])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.inspectionNo.trim()) e.inspectionNo = 'Inspection No is required'
    if (!form.date.trim()) e.date = 'Date is required'
    if (!form.workOrderBatchNumber.trim()) e.workOrderBatchNumber = 'Work Order / Batch Number is required'
    if (!form.quantityInspected.trim()) e.quantityInspected = 'Quantity Inspected is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: typeof finalInspections[0]) {
    setForm({
      inspectionNo: item.inspectionNo, date: item.date || '',
      workOrderBatchNumber: item.workOrderBatchNumber, partNumber: item.partNumber || '',
      qpRef: item.qpRef || '',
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


function openView(item: typeof finalInspections[0]) {
    setForm({
      inspectionNo: item.inspectionNo, date: item.date || '',
      workOrderBatchNumber: item.workOrderBatchNumber, partNumber: item.partNumber || '',
      qpRef: item.qpRef || '',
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
      workOrderBatchNumber: form.workOrderBatchNumber, partNumber: form.partNumber || null,
      qpRef: form.qpRef || null,
      quantityInspected: qtyInsp, quantityAccepted: qtyAcc, quantityRejected: qtyRej,
      rejectionReason: form.rejectionReason || null, inspectedBy: form.inspectedBy || null,
      result: form.result,
    }
    if (editId) {
      updateFinalInspection(editId, payload)
    } else {
      addFinalInspection(payload)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteFinalInspection(deleteId)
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
        <span>Dashboard</span><span>/</span><span>Quality</span><span>/</span><span className="text-text-primary font-medium">Final Inspection</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Final Inspection</h1><p className="text-sm text-text-muted mt-0.5">Final check on finished goods before dispatch</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search inspections..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setResult('') }}
            count={filtered.length}
          >
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Result</label>
              <Select className="w-44" options={[{ value: '', label: 'All Results' }, ...resultOpts]} value={result} onChange={(e) => setResult(e.target.value)} />
            </div>
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching inspections found' : 'No records yet. Click "Create New" to add a final inspection.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Inspection No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Work Order / Batch</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Qty Inspected</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Accepted</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Rejected</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Result</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.inspectionNo}</td>
                      <td className="px-3 py-2 text-text-muted">{item.date || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{item.workOrderBatchNumber}</td>
                      <td className="px-3 py-2 text-text-muted">{item.partNumber || '-'}</td>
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
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} /></>
          )}
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Final Inspection' : 'Add Final Inspection'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="fiInspectionNo" label="Inspection No *" placeholder="e.g. FI-001" value={form.inspectionNo} onChange={(e) => setVal('inspectionNo', e.target.value)} error={errors.inspectionNo} />
          <Input id="fiDate" label="Date *" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} error={errors.date} />
          {woOpts.length > 0 ? (
            <Select id="fiWo" label="Work Order / Batch Number *" options={woOpts} placeholder="Select work order..." value={form.workOrderBatchNumber} onChange={(e) => handleWoChange(e.target.value)} error={errors.workOrderBatchNumber} />
          ) : (
            <Input id="fiWo" label="Work Order / Batch Number *" placeholder="No work orders yet" disabled value={form.workOrderBatchNumber} />
          )}
          <Input id="fiPart" label="Part Number" placeholder="Auto-filled from work order" disabled value={form.partNumber} />
          {qpOpts.length > 0 ? (
            <Select id="fiQpRef" label="Quality Plan Reference" options={qpOpts} placeholder="Select quality plan..." value={form.qpRef} onChange={(e) => setVal('qpRef', e.target.value)} />
          ) : (
            <Input id="fiQpRef" label="Quality Plan Reference" placeholder="No quality plans yet" disabled value={form.qpRef} />
          )}
          <Input id="fiQtyInsp" label="Quantity Inspected *" type="number" placeholder="e.g. 50" value={form.quantityInspected} onChange={(e) => setVal('quantityInspected', e.target.value)} error={errors.quantityInspected} />
          <Input id="fiQtyAcc" label="Quantity Accepted" type="number" placeholder="e.g. 48" value={form.quantityAccepted} onChange={(e) => setVal('quantityAccepted', e.target.value)} />
          <Input id="fiQtyRej" label="Quantity Rejected" type="number" placeholder="e.g. 2" value={form.quantityRejected} onChange={(e) => setVal('quantityRejected', e.target.value)} />
          <Input id="fiRejReason" label="Rejection Reason" placeholder="e.g. Surface finish issue" value={form.rejectionReason} onChange={(e) => setVal('rejectionReason', e.target.value)} />
          <Input id="fiInspBy" label="Inspected By" placeholder="e.g. John Doe" value={form.inspectedBy} onChange={(e) => setVal('inspectedBy', e.target.value)} />
          <Select id="fiResult" label="Result" options={resultOpts} value={form.result} onChange={(e) => setVal('result', e.target.value)} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Final Inspection" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this inspection record? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
