'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Badge } from '@/components/ui/Badge'
import { useSalesStore } from '@/store/salesStore'
import { Eye, Plus, Pencil, Trash2, Search } from 'lucide-react'
import type { Quotation } from '@/types'

interface FormData {
  quotationReference: string; date: string; customerName: string; partNumberName: string
  revision: string; quantity: number | null; price: number | null; leadTime: string; orderReceived: boolean
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  quotationReference: '', date: '', customerName: '', partNumberName: '',
  revision: '', quantity: null, price: null, leadTime: '', orderReceived: false,
}

export default function QuotationPage() {
  const { quotations, addQuotation, updateQuotation, deleteQuotation, customers, fetchCustomers, fetchQuotations } = useSalesStore()
  useEffect(() => { fetchCustomers(); fetchQuotations() }, [])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})

  const customerOpts = customers.map((c) => ({ value: c.customerName, label: c.customerName }))

  const filtered = useMemo(() => {
    if (!search) return quotations
    const q = search.toLowerCase()
    return quotations.filter(
      (r) =>
        r.quotationReference.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        (r.partNumberName || '').toLowerCase().includes(q) ||
        (r.leadTime || '').toLowerCase().includes(q)
    )
  }, [quotations, search])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.quotationReference.trim()) e.quotationReference = 'Quotation Reference is required'
    if (!form.customerName.trim()) e.customerName = 'Customer Name is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: Quotation) {
    setForm({
      quotationReference: item.quotationReference, date: item.date || '',
      customerName: item.customerName, partNumberName: item.partNumberName || '',
      revision: item.revision || '', quantity: item.quantity, price: item.price,
      leadTime: item.leadTime || '', orderReceived: item.orderReceived,
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: Quotation) {
    setForm({
      quotationReference: item.quotationReference, date: item.date || '',
      customerName: item.customerName, partNumberName: item.partNumberName || '',
      revision: item.revision || '', quantity: item.quantity, price: item.price,
      leadTime: item.leadTime || '', orderReceived: item.orderReceived,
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
    if (editId) {
      updateQuotation(editId, form)
    } else {
      addQuotation(form)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteQuotation(deleteId)
    setDeleteId(null)
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Sales / Marketing</span><span>/</span><span className="text-text-primary font-medium">Quotation</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Quotation</h1><p className="text-sm text-text-muted mt-0.5">Quotation records</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input className="w-full pl-9 pr-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary" placeholder="Search quotations..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <span className="text-xs text-text-muted">{filtered.length} record{filtered.length !== 1 && 's'}</span>
          </div>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching quotations found' : 'No records yet. Click "Create New" to add a quotation.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Quotation Reference</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Customer Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number/Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Quantity</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Price</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Lead Time</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Order Received</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.quotationReference}</td>
                      <td className="px-3 py-2 text-text-muted">{item.date || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{item.customerName}</td>
                      <td className="px-3 py-2 text-text-muted">{item.partNumberName || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.revision || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quantity != null ? item.quantity : '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.price != null ? item.price : '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.leadTime || '-'}</td>
                      <td className="px-3 py-2"><Badge variant={item.orderReceived ? 'success' : 'warning'}>{item.orderReceived ? 'Yes' : 'No'}</Badge></td>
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
        title={editId ? 'Edit Quotation' : 'Add Quotation'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="quoRef" label="Quotation Reference *" placeholder="e.g. QTN-001" value={form.quotationReference} onChange={(e) => setVal('quotationReference', e.target.value)} error={errors.quotationReference} />
          <Input id="quoDate" label="Date" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} />
          {customers.length > 0 ? (
            <Select id="quoCustomer" label="Customer Name *" options={customerOpts} placeholder="Select customer..." value={form.customerName} onChange={(e) => setVal('customerName', e.target.value)} error={errors.customerName} />
          ) : (
            <Input id="quoCustomer" label="Customer Name *" placeholder="No customers yet, type manually" value={form.customerName} onChange={(e) => setVal('customerName', e.target.value)} error={errors.customerName} />
          )}
          <Input id="quoPart" label="Part Number / Name" placeholder="e.g. BRK-001 / Brake Pad" value={form.partNumberName} onChange={(e) => setVal('partNumberName', e.target.value)} />
          <Input id="quoRevision" label="Revision" placeholder="e.g. Rev A" value={form.revision} onChange={(e) => setVal('revision', e.target.value)} />
          <Input id="quoQty" label="Quantity" type="number" placeholder="e.g. 100" value={form.quantity ?? ''} onChange={(e) => setVal('quantity', e.target.value ? parseFloat(e.target.value) : null)} />
          <Input id="quoPrice" label="Price" type="number" step="0.01" placeholder="e.g. 250.00" value={form.price ?? ''} onChange={(e) => setVal('price', e.target.value ? parseFloat(e.target.value) : null)} />
          <Input id="quoLead" label="Lead Time" placeholder="e.g. 4 weeks" value={form.leadTime} onChange={(e) => setVal('leadTime', e.target.value)} />
          <div className="col-span-2 grid grid-cols-2 gap-x-4">
            <Select id="quoOrderReceived" label="Order Received" options={[{ value: 'false', label: 'No' }, { value: 'true', label: 'Yes' }]} value={form.orderReceived ? 'true' : 'false'} onChange={(e) => setVal('orderReceived', e.target.value === 'true')} />
          </div>
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Quotation" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this quotation? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
