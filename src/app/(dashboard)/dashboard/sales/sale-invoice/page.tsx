'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { useSalesStore } from '@/store/salesStore'
import { Eye, Plus, Pencil, Trash2, Search } from 'lucide-react'
import type { SaleInvoice } from '@/types'

interface FormData {
  invoiceNumber: string; date: string; customerName: string; workOrderBatchNumber: string
  partNumberName: string; quantity: number | null; amount: number | null
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  invoiceNumber: '', date: '', customerName: '', workOrderBatchNumber: '',
  partNumberName: '', quantity: null, amount: null,
}

export default function SaleInvoicePage() {
  const { saleInvoices, addSaleInvoice, updateSaleInvoice, deleteSaleInvoice, customers, workOrders, fetchCustomers, fetchWorkOrders, fetchSaleInvoices } = useSalesStore()
  useEffect(() => { fetchCustomers(); fetchWorkOrders(); fetchSaleInvoices() }, [])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})

  const customerOpts = customers.map((c) => ({ value: c.customerName, label: c.customerName }))
  const woOpts = workOrders.map((w) => ({ value: w.workOrderBatchNumber, label: w.workOrderBatchNumber }))

  const filtered = useMemo(() => {
    if (!search) return saleInvoices
    const q = search.toLowerCase()
    return saleInvoices.filter(
      (r) =>
        r.invoiceNumber.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        (r.workOrderBatchNumber || '').toLowerCase().includes(q) ||
        (r.partNumberName || '').toLowerCase().includes(q)
    )
  }, [saleInvoices, search])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.invoiceNumber.trim()) e.invoiceNumber = 'Invoice Number is required'
    if (!form.customerName.trim()) e.customerName = 'Customer Name is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: SaleInvoice) {
    setForm({
      invoiceNumber: item.invoiceNumber, date: item.date || '',
      customerName: item.customerName, workOrderBatchNumber: item.workOrderBatchNumber || '',
      partNumberName: item.partNumberName || '', quantity: item.quantity, amount: item.amount,
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: SaleInvoice) {
    setForm({
      invoiceNumber: item.invoiceNumber, date: item.date || '',
      customerName: item.customerName, workOrderBatchNumber: item.workOrderBatchNumber || '',
      partNumberName: item.partNumberName || '', quantity: item.quantity, amount: item.amount,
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
      updateSaleInvoice(editId, form)
    } else {
      addSaleInvoice(form)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteSaleInvoice(deleteId)
    setDeleteId(null)
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Sales / Marketing</span><span>/</span><span className="text-text-primary font-medium">Sale Invoice</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Sale Invoice</h1><p className="text-sm text-text-muted mt-0.5">Sale invoice records</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input className="w-full pl-9 pr-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary" placeholder="Search invoices..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <span className="text-xs text-text-muted">{filtered.length} record{filtered.length !== 1 && 's'}</span>
          </div>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching invoices found' : 'No records yet. Click "Create New" to add an invoice.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Invoice Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Customer Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Work Order/Batch No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number/Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Quantity</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Amount</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.invoiceNumber}</td>
                      <td className="px-3 py-2 text-text-muted">{item.date || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{item.customerName}</td>
                      <td className="px-3 py-2 text-text-muted">{item.workOrderBatchNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.partNumberName || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quantity != null ? item.quantity : '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.amount != null ? item.amount : '-'}</td>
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
        title={editId ? 'Edit Sale Invoice' : 'Add Sale Invoice'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="siInvoiceNo" label="Invoice Number *" placeholder="e.g. INV-001" value={form.invoiceNumber} onChange={(e) => setVal('invoiceNumber', e.target.value)} error={errors.invoiceNumber} />
          <Input id="siDate" label="Date" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} />
          {customers.length > 0 ? (
            <Select id="siCustomer" label="Customer Name *" options={customerOpts} placeholder="Select customer..." value={form.customerName} onChange={(e) => setVal('customerName', e.target.value)} error={errors.customerName} />
          ) : (
            <Input id="siCustomer" label="Customer Name *" placeholder="No customers yet, type manually" value={form.customerName} onChange={(e) => setVal('customerName', e.target.value)} error={errors.customerName} />
          )}
          {workOrders.length > 0 ? (
            <Select id="siWO" label="Work Order / Batch Number" options={woOpts} placeholder="Select work order..." value={form.workOrderBatchNumber} onChange={(e) => setVal('workOrderBatchNumber', e.target.value)} />
          ) : (
            <Input id="siWO" label="Work Order / Batch Number" placeholder="No work orders yet, type manually" value={form.workOrderBatchNumber} onChange={(e) => setVal('workOrderBatchNumber', e.target.value)} />
          )}
          <Input id="siPart" label="Part Number / Name" placeholder="e.g. BRK-001 / Brake Pad" value={form.partNumberName} onChange={(e) => setVal('partNumberName', e.target.value)} />
          <Input id="siQty" label="Quantity" type="number" placeholder="e.g. 10" value={form.quantity ?? ''} onChange={(e) => setVal('quantity', e.target.value ? parseFloat(e.target.value) : null)} />
          <Input id="siAmount" label="Amount" type="number" step="0.01" placeholder="e.g. 2500.00" value={form.amount ?? ''} onChange={(e) => setVal('amount', e.target.value ? parseFloat(e.target.value) : null)} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Sale Invoice" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this invoice? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
