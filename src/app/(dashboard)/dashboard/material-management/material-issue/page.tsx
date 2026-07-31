'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useMaterialStore } from '@/store/materialStore'
import { useSalesStore } from '@/store/salesStore'
import { Eye, Plus, Pencil, Trash2, Search } from 'lucide-react'
import type { MaterialIssue } from '@/types'

interface FormData {
  issueNo: string; date: string; partNumber: string; description: string
  quantityIssued: number | null; issuedTo: string; remarks: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  issueNo: '', date: '', partNumber: '', description: '',
  quantityIssued: null, issuedTo: '', remarks: '',
}

export default function MaterialIssuePage() {
  const { stockRegister, materialIssues, addMaterialIssue, updateMaterialIssue, deleteMaterialIssue, fetchStockRegister, fetchMaterialIssues } = useMaterialStore()
  const { workOrders, fetchWorkOrders } = useSalesStore()
  useEffect(() => { fetchWorkOrders(); fetchStockRegister(); fetchMaterialIssues() }, [])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})

  const partOpts = [...new Set(stockRegister.map((r) => r.partNumber))].map((pn) => ({ value: pn, label: pn }))
  const workOrderOpts = workOrders.map((wo) => ({ value: wo.workOrderBatchNumber, label: `${wo.workOrderBatchNumber} - ${wo.partNumberName || ''}` }))

  const currentStock = useMemo(() => {
    const map = new Map<string, number>()
    stockRegister.forEach((r) => {
      const current = map.get(r.partNumber) || 0
      map.set(r.partNumber, current + (r.quantityIn || 0) - (r.quantityOut || 0))
    })
    return map
  }, [stockRegister])

  const balanceStock = useMemo(() => {
    const issued = new Map<string, number>()
    materialIssues.forEach((i) => {
      const current = issued.get(i.partNumber) || 0
      issued.set(i.partNumber, current + i.quantityIssued)
    })
    const map = new Map<string, number>()
    stockRegister.forEach((r) => {
      const totalIn = stockRegister.filter((s) => s.partNumber === r.partNumber).reduce((sum, s) => sum + (s.quantityIn || 0), 0)
      const totalOut = stockRegister.filter((s) => s.partNumber === r.partNumber).reduce((sum, s) => sum + (s.quantityOut || 0), 0)
      const totalIssued = issued.get(r.partNumber) || 0
      map.set(r.partNumber, totalIn - totalOut - totalIssued)
    })
    return map
  }, [stockRegister, materialIssues])

  const filtered = useMemo(() => {
    if (!search) return materialIssues
    const q = search.toLowerCase()
    return materialIssues.filter(
      (i) =>
        i.issueNo.toLowerCase().includes(q) ||
        i.partNumber.toLowerCase().includes(q) ||
        (i.issuedTo || '').toLowerCase().includes(q) ||
        (i.description || '').toLowerCase().includes(q)
    )
  }, [materialIssues, search])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.issueNo.trim()) e.issueNo = 'Issue No is required'
    if (!form.partNumber.trim()) e.partNumber = 'Part Number is required'
    if (form.quantityIssued == null) e.quantityIssued = 'Quantity Issued is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: MaterialIssue) {
    setForm({
      issueNo: item.issueNo, date: item.date || '',
      partNumber: item.partNumber, description: item.description || '',
      quantityIssued: item.quantityIssued, issuedTo: item.issuedTo || '',
      remarks: item.remarks || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: MaterialIssue) {
    setForm({
      issueNo: item.issueNo, date: item.date || '',
      partNumber: item.partNumber, description: item.description || '',
      quantityIssued: item.quantityIssued, issuedTo: item.issuedTo || '',
      remarks: item.remarks || '',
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
      issueNo: form.issueNo, date: form.date || null,
      partNumber: form.partNumber, description: form.description || null,
      quantityIssued: form.quantityIssued!, issuedTo: form.issuedTo || null,
      remarks: form.remarks || null,
    }
    if (editId) {
      updateMaterialIssue(editId, payload)
    } else {
      addMaterialIssue(payload)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteMaterialIssue(deleteId)
    setDeleteId(null)
  }

  function handlePartChange(val: string) {
    const sr = stockRegister.find((x) => x.partNumber === val)
    setForm((prev) => ({
      ...prev, partNumber: val,
      description: sr ? (sr.description || '') : '',
    }))
    if (errors.partNumber) setErrors((prev) => { const n = { ...prev }; delete n.partNumber; return n })
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Material Management</span><span>/</span><span className="text-text-primary font-medium">Material Issue</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Material Issue</h1><p className="text-sm text-text-muted mt-0.5">Material issue records</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input className="w-full pl-9 pr-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary" placeholder="Search issues..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <span className="text-xs text-text-muted">{filtered.length} record{filtered.length !== 1 && 's'}</span>
          </div>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching issues found' : 'No records yet. Click "Create New" to issue material.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Issue No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Qty Issued</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Issued To / WO</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Balance Stock</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.issueNo}</td>
                      <td className="px-3 py-2 text-text-muted">{item.date || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{item.partNumber}</td>
                      <td className="px-3 py-2 text-text-muted">{item.description || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quantityIssued}</td>
                      <td className="px-3 py-2 text-text-muted">{item.issuedTo || '-'}</td>
                      <td className="px-3 py-2 text-text-primary font-medium">{balanceStock.get(item.partNumber) ?? '-'}</td>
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
        title={editId ? 'Edit Material Issue' : 'Add Material Issue'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="miIssueNo" label="Issue No *" placeholder="e.g. ISS-001" value={form.issueNo} onChange={(e) => setVal('issueNo', e.target.value)} error={errors.issueNo} />
          <Input id="miDate" label="Date" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} />
          {partOpts.length > 0 ? (
            <Select id="miPart" label="Part Number *" options={partOpts} placeholder="Select part..." value={form.partNumber} onChange={(e) => handlePartChange(e.target.value)} error={errors.partNumber} />
          ) : (
            <Input id="miPart" label="Part Number *" placeholder="No stock entries yet; type manually" value={form.partNumber} onChange={(e) => setVal('partNumber', e.target.value)} error={errors.partNumber} />
          )}
          <Input id="miDesc" label="Description" placeholder="Auto-filled or type manually" value={form.description} onChange={(e) => setVal('description', e.target.value)} />
          <Input id="miQty" label="Quantity Issued *" type="number" placeholder="e.g. 50" value={form.quantityIssued ?? ''} onChange={(e) => setVal('quantityIssued', e.target.value ? parseFloat(e.target.value) : null)} error={errors.quantityIssued} />
          {workOrderOpts.length > 0 ? (
            <Select id="miIssuedTo" label="Issued To / Work Order" options={workOrderOpts} placeholder="Select work order..." value={form.issuedTo} onChange={(e) => setVal('issuedTo', e.target.value)} />
          ) : (
            <Input id="miIssuedTo" label="Issued To / Work Order" placeholder="e.g. WO-001 or Department" value={form.issuedTo} onChange={(e) => setVal('issuedTo', e.target.value)} />
          )}
          <div className="col-span-2">
            <Input id="miRemarks" label="Remarks" placeholder="Any additional notes..." value={form.remarks} onChange={(e) => setVal('remarks', e.target.value)} />
          </div>
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Material Issue" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this issue record? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
