'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useMaterialStore } from '@/store/materialStore'
import { Eye, Plus, Pencil, Trash2, Search } from 'lucide-react'
import type { MaterialInwardRecord } from '@/types'

interface FormData {
  supplierName: string; orderNumber: string; partNumber: string; description: string
  revision: string; quantityOrdered: number | null; quantityReceived: number | null
  dcReference: string; dcDate: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  supplierName: '', orderNumber: '', partNumber: '', description: '',
  revision: '', quantityOrdered: null, quantityReceived: null,
  dcReference: '', dcDate: '',
}

export default function MaterialInwardPage() {
  const { suppliers, purchaseOrders, materialInwards, addMaterialInward, updateMaterialInward, deleteMaterialInward, fetchSuppliers, fetchPurchaseOrders, fetchMaterialInwards } = useMaterialStore()
  useEffect(() => { fetchSuppliers(); fetchPurchaseOrders(); fetchMaterialInwards() }, [])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})

  const supplierOpts = suppliers.map((s) => ({ value: s.supplierName, label: `${s.supplierName} (${s.supplierId})` }))
  const poOpts = purchaseOrders.map((po) => ({ value: po.poNumber, label: `${po.poNumber} - ${po.supplierName}` }))

  const filtered = useMemo(() => {
    if (!search) return materialInwards
    const q = search.toLowerCase()
    return materialInwards.filter(
      (m) =>
        m.supplierName.toLowerCase().includes(q) ||
        m.orderNumber.toLowerCase().includes(q) ||
        (m.partNumber || '').toLowerCase().includes(q) ||
        (m.dcReference || '').toLowerCase().includes(q)
    )
  }, [materialInwards, search])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.supplierName.trim()) e.supplierName = 'Supplier Name is required'
    if (!form.orderNumber.trim()) e.orderNumber = 'Order Number is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: MaterialInwardRecord) {
    setForm({
      supplierName: item.supplierName, orderNumber: item.orderNumber,
      partNumber: item.partNumber || '', description: item.description || '',
      revision: item.revision || '', quantityOrdered: item.quantityOrdered,
      quantityReceived: item.quantityReceived,
      dcReference: item.dcReference || '', dcDate: item.dcDate || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: MaterialInwardRecord) {
    setForm({
      supplierName: item.supplierName, orderNumber: item.orderNumber,
      partNumber: item.partNumber || '', description: item.description || '',
      revision: item.revision || '', quantityOrdered: item.quantityOrdered,
      quantityReceived: item.quantityReceived,
      dcReference: item.dcReference || '', dcDate: item.dcDate || '',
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
      supplierName: form.supplierName, orderNumber: form.orderNumber,
      partNumber: form.partNumber || null, description: form.description || null,
      revision: form.revision || null, quantityOrdered: form.quantityOrdered,
      quantityReceived: form.quantityReceived,
      dcReference: form.dcReference || null, dcDate: form.dcDate || null,
    }
    if (editId) {
      updateMaterialInward(editId, payload)
    } else {
      addMaterialInward(payload)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteMaterialInward(deleteId)
    setDeleteId(null)
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Material Management</span><span>/</span><span className="text-text-primary font-medium">Material Inward</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Material Inward</h1><p className="text-sm text-text-muted mt-0.5">Material inward records</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input className="w-full pl-9 pr-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary" placeholder="Search inward records..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <span className="text-xs text-text-muted">{filtered.length} record{filtered.length !== 1 && 's'}</span>
          </div>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching records found' : 'No records yet. Click "Create New" to add material inward.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Supplier Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Order Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Qty Ordered</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Qty Received</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Pending Qty</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.supplierName}</td>
                      <td className="px-3 py-2 text-text-primary">{item.orderNumber}</td>
                      <td className="px-3 py-2 text-text-muted">{item.partNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.description || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quantityOrdered ?? '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quantityReceived ?? '-'}</td>
                      <td className="px-3 py-2 text-text-muted">
                        {(item.quantityOrdered != null && item.quantityReceived != null)
                          ? Math.max(0, item.quantityOrdered - item.quantityReceived)
                          : '-'}
                      </td>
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
        title={editId ? 'Edit Material Inward' : 'Add Material Inward'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          {supplierOpts.length > 0 ? (
            <Select id="miSupplier" label="Supplier Name *" options={supplierOpts} placeholder="Select supplier..." value={form.supplierName} onChange={(e) => setVal('supplierName', e.target.value)} error={errors.supplierName} />
          ) : (
            <Input id="miSupplier" label="Supplier Name *" placeholder="No suppliers yet" value={form.supplierName} onChange={(e) => setVal('supplierName', e.target.value)} error={errors.supplierName} />
          )}
          {poOpts.length > 0 ? (
            <Select id="miOrderNo" label="Order Number *" options={poOpts} placeholder="Select order..." value={form.orderNumber} onChange={(e) => setVal('orderNumber', e.target.value)} error={errors.orderNumber} />
          ) : (
            <Input id="miOrderNo" label="Order Number *" placeholder="No POs yet" value={form.orderNumber} onChange={(e) => setVal('orderNumber', e.target.value)} error={errors.orderNumber} />
          )}
          <Input id="miPartNo" label="Part Number" placeholder="e.g. PRT-001" value={form.partNumber} onChange={(e) => setVal('partNumber', e.target.value)} />
          <Input id="miDesc" label="Description" placeholder="e.g. Bolt M10" value={form.description} onChange={(e) => setVal('description', e.target.value)} />
          <Input id="miRevision" label="Revision" placeholder="e.g. Rev A" value={form.revision} onChange={(e) => setVal('revision', e.target.value)} />
          <Input id="miQtyOrdered" label="Quantity Ordered" type="number" placeholder="e.g. 500" value={form.quantityOrdered ?? ''} onChange={(e) => setVal('quantityOrdered', e.target.value ? parseFloat(e.target.value) : null)} />
          <Input id="miQtyReceived" label="Quantity Received" type="number" placeholder="e.g. 500" value={form.quantityReceived ?? ''} onChange={(e) => setVal('quantityReceived', e.target.value ? parseFloat(e.target.value) : null)} />
          <Input id="miDCRef" label="DC Reference" placeholder="e.g. DC-001" value={form.dcReference} onChange={(e) => setVal('dcReference', e.target.value)} />
          <Input id="miDCDate" label="DC Date" type="date" value={form.dcDate} onChange={(e) => setVal('dcDate', e.target.value)} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Material Inward" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this record? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
