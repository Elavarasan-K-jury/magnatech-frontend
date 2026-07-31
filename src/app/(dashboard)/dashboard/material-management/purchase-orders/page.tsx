'use client'

import { useState, useMemo, useCallback, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useMaterialStore } from '@/store/materialStore'
import { Eye, Plus, Pencil, Trash2, Search, X } from 'lucide-react'
import type { MaterialPurchaseOrder, MaterialPurchaseOrderLine } from '@/types'

interface LineForm {
  key: string; partNumber: string; description: string; revision: string; quantity: number | null; requiredDate: string
}

interface FormData {
  poNumber: string; date: string; supplierId: string; supplierName: string
  supplierReference: string; supplierReferenceDate: string; currency: string
  notes: string; termsConditions: string; lines: LineForm[]
}
type Errors = Record<string, string>

const emptyLine = (): LineForm => ({
  key: crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  partNumber: '', description: '', revision: '', quantity: null, requiredDate: '',
})

const emptyForm: FormData = {
  poNumber: '', date: '', supplierId: '', supplierName: '',
  supplierReference: '', supplierReferenceDate: '', currency: '',
  notes: '', termsConditions: '', lines: [emptyLine()],
}

const currencies = [
  { value: 'INR', label: 'INR' },
  { value: 'USD', label: 'USD' },
  { value: 'EUR', label: 'EUR' },
  { value: 'GBP', label: 'GBP' },
]

export default function PurchaseOrderPage() {
  const { suppliers, purchaseOrders, purchaseOrderLines, addPurchaseOrder, updatePurchaseOrder, deletePurchaseOrder, fetchSuppliers, fetchPurchaseOrders } = useMaterialStore()
  useEffect(() => { fetchSuppliers(); fetchPurchaseOrders() }, [])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm, lines: [emptyLine()] })
  const [errors, setErrors] = useState<Errors>({})
  const [lineKeyCounter, setLineKeyCounter] = useState(0)

  const supplierOpts = suppliers.map((s) => ({ value: s.id, label: `${s.supplierName} (${s.supplierId})` }))

  const tableRows = useMemo(() => {
    if (!purchaseOrders.length || !purchaseOrderLines.length) return []
    return purchaseOrders.flatMap((po) => {
      const lines = purchaseOrderLines.filter((l) => l.purchaseOrderId === po.id)
      return lines.length > 0
        ? lines.map((l) => ({ ...po, line: l }))
        : [{ ...po, line: null as unknown as MaterialPurchaseOrderLine }]
    })
  }, [purchaseOrders, purchaseOrderLines])

  const filtered = useMemo(() => {
    if (!search) return tableRows
    const q = search.toLowerCase()
    return tableRows.filter(
      (r) =>
        r.poNumber.toLowerCase().includes(q) ||
        r.supplierName.toLowerCase().includes(q) ||
        (r.line?.partNumber || '').toLowerCase().includes(q) ||
        (r.line?.description || '').toLowerCase().includes(q)
    )
  }, [tableRows, search])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.supplierId) e.supplierId = 'Supplier Name is required'
    if (!form.poNumber.trim()) e.poNumber = 'Purchase Order No is required'
    const lineErrors: string[] = []
    form.lines.forEach((line, i) => {
      if (!line.partNumber.trim()) lineErrors.push(`Line ${i + 1}: Part Number is required`)
      if (line.quantity == null) lineErrors.push(`Line ${i + 1}: Quantity is required`)
    })
    if (lineErrors.length > 0) e.lines = lineErrors.join('; ')
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm, lines: [emptyLine()] })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: MaterialPurchaseOrder & { line?: MaterialPurchaseOrderLine }) {
    setMode('edit')
    const lines = purchaseOrderLines.filter((l) => l.purchaseOrderId === item.id)
    setForm({
      poNumber: item.poNumber, date: item.date || '',
      supplierId: item.supplierId, supplierName: item.supplierName,
      supplierReference: item.supplierReference || '',
      supplierReferenceDate: item.supplierReferenceDate || '',
      currency: item.currency || '', notes: item.notes || '',
      termsConditions: item.termsConditions || '',
      lines: lines.length > 0
        ? lines.map((l) => ({
            key: l.id, partNumber: l.partNumber, description: l.description || '',
            revision: l.revision || '', quantity: l.quantity, requiredDate: l.requiredDate || '',
          }))
        : [emptyLine()],
    })
    setErrors({})
    setEditId(item.id)
    setShowForm(true)
  }

  function openView(item: MaterialPurchaseOrder & { line?: MaterialPurchaseOrderLine }) {
    setMode('view')
    const lines = purchaseOrderLines.filter((l) => l.purchaseOrderId === item.id)
    setForm({
      poNumber: item.poNumber, date: item.date || '',
      supplierId: item.supplierId, supplierName: item.supplierName,
      supplierReference: item.supplierReference || '',
      supplierReferenceDate: item.supplierReferenceDate || '',
      currency: item.currency || '', notes: item.notes || '',
      termsConditions: item.termsConditions || '',
      lines: lines.length > 0
        ? lines.map((l) => ({
            key: l.id, partNumber: l.partNumber, description: l.description || '',
            revision: l.revision || '', quantity: l.quantity, requiredDate: l.requiredDate || '',
          }))
        : [emptyLine()],
    })
    setErrors({})
    setEditId(item.id)
    setShowForm(true)
  }

  function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    const header = {
      poNumber: form.poNumber, date: form.date || null,
      supplierId: form.supplierId, supplierName: form.supplierName,
      supplierReference: form.supplierReference || null,
      supplierReferenceDate: form.supplierReferenceDate || null,
      currency: form.currency || null, notes: form.notes || null,
      termsConditions: form.termsConditions || null,
    }
    const lines = form.lines.map((l) => ({
      partNumber: l.partNumber, description: l.description || null,
      revision: l.revision || null, quantity: l.quantity!, requiredDate: l.requiredDate || null,
    }))
    if (editId) {
      updatePurchaseOrder(editId, { header, lines })
    } else {
      addPurchaseOrder({ header, lines })
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deletePurchaseOrder(deleteId)
    setDeleteId(null)
  }

  function handleSupplierChange(id: string) {
    const s = suppliers.find((x) => x.id === id)
    setForm((prev) => ({
      ...prev, supplierId: id,
      supplierName: s ? s.supplierName : '',
    }))
    if (errors.supplierId) setErrors((prev) => { const n = { ...prev }; delete n.supplierId; return n })
  }

  function addLine() {
    setForm((prev) => ({ ...prev, lines: [...prev.lines, emptyLine()] }))
  }

  function removeLine(key: string) {
    setForm((prev) => ({ ...prev, lines: prev.lines.filter((l) => l.key !== key) }))
  }

  function updateLine(key: string, field: keyof LineForm, value: string | number | null) {
    setForm((prev) => ({
      ...prev,
      lines: prev.lines.map((l) => (l.key === key ? { ...l, [field]: value } : l)),
    }))
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Material Management</span><span>/</span><span className="text-text-primary font-medium">Purchase Order</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Purchase Order</h1><p className="text-sm text-text-muted mt-0.5">Purchase order records</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input className="w-full pl-9 pr-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary" placeholder="Search POs..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <span className="text-xs text-text-muted">{filtered.length} record{filtered.length !== 1 && 's'}</span>
          </div>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching POs found' : 'No records yet. Click "Create New" to add a PO.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">PO No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Supplier Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Quantity</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Required Date</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((r) => (
                    <tr key={`${r.id}-${r.line?.id || 'header'}`} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{r.poNumber}</td>
                      <td className="px-3 py-2 text-text-muted">{r.date || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{r.supplierName}</td>
                      <td className="px-3 py-2 text-text-muted">{r.line?.partNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{r.line?.description || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{r.line?.revision || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{r.line?.quantity ?? '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{r.line?.requiredDate || '-'}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openView(r)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                          <button onClick={() => openEdit(r)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                          <button onClick={() => setDeleteId(r.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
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
        title={editId ? 'Edit Purchase Order' : 'Add Purchase Order'}
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="space-y-5">
          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Header</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              {supplierOpts.length > 0 ? (
                <Select id="poSupplier" label="Supplier Name *" options={supplierOpts} placeholder="Select supplier..." value={form.supplierId} onChange={(e) => handleSupplierChange(e.target.value)} error={errors.supplierId} />
              ) : (
                <Input id="poSupplier" label="Supplier Name *" placeholder="No suppliers yet" disabled value={form.supplierName} />
              )}
              <Input id="poNumber" label="Purchase Order No *" placeholder="e.g. PO-001" value={form.poNumber} onChange={(e) => setVal('poNumber', e.target.value)} error={errors.poNumber} />
              <Input id="poDate" label="Date" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} />
              <Input id="poSuppRef" label="Supplier Reference" placeholder="e.g. REF-001" value={form.supplierReference} onChange={(e) => setVal('supplierReference', e.target.value)} />
              <Input id="poSuppRefDate" label="Supplier Reference Date" type="date" value={form.supplierReferenceDate} onChange={(e) => setVal('supplierReferenceDate', e.target.value)} />
              <Select id="poCurrency" label="Currency" options={currencies} placeholder="Select currency..." value={form.currency} onChange={(e) => setVal('currency', e.target.value)} />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-text-primary">Line Items</h3>
              <Button variant="secondary" size="sm" onClick={addLine}><Plus className="w-3.5 h-3.5 mr-1" />Add Item</Button>
            </div>
            {errors.lines && <p className="text-sm text-error mb-2">{errors.lines}</p>}
            <div className="space-y-3">
              {form.lines.map((line, idx) => (
                <div key={line.key} className="p-3 rounded-lg border border-border bg-background/50 relative">
                  {form.lines.length > 1 && (
                    <button onClick={() => removeLine(line.key)} className="absolute top-2 right-2 p-1 text-text-muted hover:text-error rounded"><X className="w-3.5 h-3.5" /></button>
                  )}
                  <div className="text-xs text-text-muted mb-2 font-medium">Item #{idx + 1}</div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <Input id={`line-part-${line.key}`} label="Part Number *" placeholder="e.g. PRT-001" value={line.partNumber} onChange={(e) => updateLine(line.key, 'partNumber', e.target.value)} />
                    <Input id={`line-desc-${line.key}`} label="Description" placeholder="e.g. Bolt M10" value={line.description} onChange={(e) => updateLine(line.key, 'description', e.target.value)} />
                    <Input id={`line-rev-${line.key}`} label="Revision" placeholder="e.g. Rev A" value={line.revision} onChange={(e) => updateLine(line.key, 'revision', e.target.value)} />
                    <Input id={`line-qty-${line.key}`} label="Quantity *" type="number" placeholder="e.g. 100" value={line.quantity ?? ''} onChange={(e) => updateLine(line.key, 'quantity', e.target.value ? parseFloat(e.target.value) : null)} />
                    <Input id={`line-reqdate-${line.key}`} label="Required Date" type="date" value={line.requiredDate} onChange={(e) => updateLine(line.key, 'requiredDate', e.target.value)} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Terms & Conditions</h3>
            <textarea
              id="termsConditions"
              className="block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm shadow-sm transition-colors text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary resize-y min-h-[60px]"
              placeholder="Enter terms and conditions..."
              value={form.termsConditions}
              onChange={(e) => setVal('termsConditions', e.target.value)}
            />
          </div>

          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Notes</h3>
            <textarea
              id="poNotes"
              className="block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm shadow-sm transition-colors text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary resize-y min-h-[60px]"
              placeholder="Additional notes..."
              value={form.notes}
              onChange={(e) => setVal('notes', e.target.value)}
            />
          </div>
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Purchase Order" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this purchase order? All line items will also be deleted.</p>
      </Modal>
    </div>
  )
}
