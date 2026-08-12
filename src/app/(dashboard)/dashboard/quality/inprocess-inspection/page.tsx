'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useQualityStore } from '@/store/qualityStore'
import { useProductionStore } from '@/store/productionStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Eye, Plus, Pencil, Trash2 } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'

interface FormData {
  inspectionNo: string; date: string; routeCardNo: string; operationDetail: string
  partNumber: string; qpRef: string; quantityChecked: string; quantityAccepted: string
  quantityRejected: string; rejectionReason: string; inspectedBy: string; result: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  inspectionNo: '', date: '', routeCardNo: '', operationDetail: '',
  partNumber: '', qpRef: '', quantityChecked: '', quantityAccepted: '',
  quantityRejected: '', rejectionReason: '', inspectedBy: '', result: 'Accepted',
}

const resultOpts = [
  { value: 'Accepted', label: 'Accepted' },
  { value: 'Rejected', label: 'Rejected' },
  { value: 'Hold', label: 'Hold' },
]

export default function InprocessInspectionPage() {
  const { inprocessInspections, qualityPlans, addInprocessInspection, updateInprocessInspection, deleteInprocessInspection, fetchQualityPlans, fetchInprocessInspections } = useQualityStore()
  const { routeCards, routeCardLines, fetchRouteCards } = useProductionStore()
  useEffect(() => { fetchRouteCards(); fetchQualityPlans(); fetchInprocessInspections() }, [])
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

  const rcOpts = routeCards.map((r) => ({ value: r.routeCardNo, label: `${r.routeCardNo} - ${r.partNumberName || ''}` }))
  const qpOpts = qualityPlans.filter((q) => q.inspectionStage === 'In-process').map((q) => ({ value: q.planId, label: `${q.planId} - ${q.productPartNo} - ${q.characteristic}` }))

  function handleRcChange(val: string) {
    const rc = routeCards.find((r) => r.routeCardNo === val)
    const firstLine = rc ? routeCardLines.find((l) => l.routeCardId === rc.id) : null
    setForm((prev) => ({
      ...prev, routeCardNo: val,
      operationDetail: firstLine?.operationDetail || '',
      partNumber: rc?.partNumberName || '',
    }))
    if (errors.routeCardNo) setErrors((prev) => { const n = { ...prev }; delete n.routeCardNo; return n })
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return inprocessInspections.filter(
      (i) =>
        inDateRange(i.date, dateFrom || fyStart, dateTo || fyEnd) &&
        (!result || i.result === result) &&
        (!q ||
          i.inspectionNo.toLowerCase().includes(q) ||
          i.routeCardNo.toLowerCase().includes(q) ||
          (i.partNumber || '').toLowerCase().includes(q))
    )
  }, [inprocessInspections, search, dateFrom, dateTo, fyStart, fyEnd, result])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.inspectionNo.trim()) e.inspectionNo = 'Inspection No is required'
    if (!form.date.trim()) e.date = 'Date is required'
    if (!form.routeCardNo.trim()) e.routeCardNo = 'Route Card No is required'
    if (!form.quantityChecked.trim()) e.quantityChecked = 'Quantity Checked is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: typeof inprocessInspections[0]) {
    setForm({
      inspectionNo: item.inspectionNo, date: item.date || '',
      routeCardNo: item.routeCardNo, operationDetail: item.operationDetail || '',
      partNumber: item.partNumber || '', qpRef: item.qpRef || '',
      quantityChecked: item.quantityChecked.toString(),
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


function openView(item: typeof inprocessInspections[0]) {
    setForm({
      inspectionNo: item.inspectionNo, date: item.date || '',
      routeCardNo: item.routeCardNo, operationDetail: item.operationDetail || '',
      partNumber: item.partNumber || '', qpRef: item.qpRef || '',
      quantityChecked: item.quantityChecked.toString(),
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
    const qtyChk = parseInt(form.quantityChecked) || 0
    const qtyAcc = form.quantityAccepted ? parseInt(form.quantityAccepted) : null
    const qtyRej = form.quantityRejected ? parseInt(form.quantityRejected) : null
    const payload = {
      inspectionNo: form.inspectionNo, date: form.date || null,
      routeCardNo: form.routeCardNo, operationDetail: form.operationDetail || null,
      partNumber: form.partNumber || null, qpRef: form.qpRef || null,
      quantityChecked: qtyChk, quantityAccepted: qtyAcc, quantityRejected: qtyRej,
      rejectionReason: form.rejectionReason || null, inspectedBy: form.inspectedBy || null,
      result: form.result,
    }
    if (editId) {
      updateInprocessInspection(editId, payload)
    } else {
      addInprocessInspection(payload)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteInprocessInspection(deleteId)
    setDeleteId(null)
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Quality</span><span>/</span><span className="text-text-primary font-medium">In-process Inspection</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">In-process Inspection</h1><p className="text-sm text-text-muted mt-0.5">Inspect parts during production</p></div>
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
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching inspections found' : 'No records yet. Click "Create New" to add an in-process inspection.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Inspection No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Route Card No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Operation</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Qty Checked</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Result</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.inspectionNo}</td>
                      <td className="px-3 py-2 text-text-muted">{item.date || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{item.routeCardNo}</td>
                      <td className="px-3 py-2 text-text-muted">{item.operationDetail || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.partNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quantityChecked}</td>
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
        title={editId ? 'Edit In-process Inspection' : 'Add In-process Inspection'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="ipiInspectionNo" label="Inspection No *" placeholder="e.g. IPI-001" value={form.inspectionNo} onChange={(e) => setVal('inspectionNo', e.target.value)} error={errors.inspectionNo} />
          <Input id="ipiDate" label="Date *" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} error={errors.date} />
          {rcOpts.length > 0 ? (
            <Select id="ipiRc" label="Route Card No *" options={rcOpts} placeholder="Select route card..." value={form.routeCardNo} onChange={(e) => handleRcChange(e.target.value)} error={errors.routeCardNo} />
          ) : (
            <Input id="ipiRc" label="Route Card No *" placeholder="No route cards yet" disabled value={form.routeCardNo} />
          )}
          <Input id="ipiOp" label="Operation Detail" placeholder="Auto-filled from route card" disabled value={form.operationDetail} />
          <Input id="ipiPart" label="Part Number" placeholder="Auto-filled from route card" disabled value={form.partNumber} />
          {qpOpts.length > 0 ? (
            <Select id="ipiQpRef" label="Quality Plan Reference" options={qpOpts} placeholder="Select quality plan..." value={form.qpRef} onChange={(e) => setVal('qpRef', e.target.value)} />
          ) : (
            <Input id="ipiQpRef" label="Quality Plan Reference" placeholder="No quality plans yet" disabled value={form.qpRef} />
          )}
          <Input id="ipiQtyChk" label="Quantity Checked *" type="number" placeholder="e.g. 50" value={form.quantityChecked} onChange={(e) => setVal('quantityChecked', e.target.value)} error={errors.quantityChecked} />
          <Input id="ipiQtyAcc" label="Quantity Accepted" type="number" placeholder="e.g. 48" value={form.quantityAccepted} onChange={(e) => setVal('quantityAccepted', e.target.value)} />
          <Input id="ipiQtyRej" label="Quantity Rejected" type="number" placeholder="e.g. 2" value={form.quantityRejected} onChange={(e) => setVal('quantityRejected', e.target.value)} />
          <Input id="ipiRejReason" label="Rejection Reason" placeholder="e.g. Surface finish issue" value={form.rejectionReason} onChange={(e) => setVal('rejectionReason', e.target.value)} />
          <Input id="ipiInspBy" label="Inspected By" placeholder="e.g. John Doe" value={form.inspectedBy} onChange={(e) => setVal('inspectedBy', e.target.value)} />
          <Select id="ipiResult" label="Result" options={resultOpts} value={form.result} onChange={(e) => setVal('result', e.target.value)} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete In-process Inspection" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this inspection record? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
