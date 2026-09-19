'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { Modal } from '@/components/ui/Modal'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useSalesStore } from '@/store/salesStore'
import { getFGCredits, updateFGCredit } from '@/lib/api'
import { Eye, Plus, Pencil, Trash2, PackageCheck, ArrowRight } from 'lucide-react'
import { toast } from '@/components/ui/Toast'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import type { SaleInvoice, FGCredit } from '@/types'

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
  const { start: fyStart, end: fyEnd } = useFY()
  const { getName } = useFeatureNames()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [fgCredits, setFgCredits] = useState<FGCredit[]>([])

  useEffect(() => {
    fetchCustomers(); fetchWorkOrders(); fetchSaleInvoices()
    getFGCredits({ limit: '500' }).then((r) => setFgCredits(r.data || [])).catch(() => {})
  }, [])

  const customerOpts = customers.filter((c) => c.isCustomerActive !== false).map((c) => ({ value: c.customerName, label: c.customerName }))
  const woOpts = workOrders.map((w) => ({ value: w.workOrderBatchNumber, label: w.workOrderBatchNumber }))

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return saleInvoices.filter(
      (r) =>
        inDateRange(r.date, dateFrom || fyStart, dateTo || fyEnd) &&
        (!q ||
          r.invoiceNumber.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q) ||
          (r.workOrderBatchNumber || '').toLowerCase().includes(q) ||
          (r.partNumberName || '').toLowerCase().includes(q))
    )
  }, [saleInvoices, search, dateFrom, dateTo, fyStart, fyEnd])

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
  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      if (editId) {
        await updateSaleInvoice(editId, form)
      } else {
        await addSaleInvoice(form)
      }
      toast.success(editId ? 'Invoice updated' : 'Invoice created')
      setShowForm(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save invoice')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deleteSaleInvoice(deleteId)
      setDeleteId(null)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete')
    }
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const unlinkedCredits = useMemo(
    () => fgCredits.filter((fc) => !fc.invoiceId && fc.status !== 'Cancelled' && fc.quantityCredited > 0),
    [fgCredits]
  )

  async function handleCreateFromFG(credit: FGCredit) {
    const invNo = `INV-${Date.now().toString(36).toUpperCase()}`
    const payload: FormData = {
      invoiceNumber: invNo,
      date: new Date().toISOString().slice(0, 10),
      customerName: credit.customerName || '',
      workOrderBatchNumber: credit.workOrderBatchNumber || '',
      partNumberName: credit.partNumberName || '',
      quantity: credit.quantityCredited,
      amount: null,
    }
    try {
      await addSaleInvoice(payload)
      await updateFGCredit(credit.id, { invoiceId: 'pending' })
      const r = await getFGCredits({ limit: '500' })
      setFgCredits(r.data || [])
      await fetchSaleInvoices()
      toast.success(`Invoice created for FG Credit ${credit.fgCreditNo}`)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to create invoice')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Sales / Marketing</span><span>/</span><span className="text-text-primary font-medium">{getName('sale_invoice')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('sale_invoice')}</h1><p className="text-sm text-text-muted mt-0.5">Sale invoice records</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search invoices..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo('') }}
            count={filtered.length}
          />

          {unlinkedCredits.length > 0 && (
            <div className="mb-4 rounded-lg border border-success/30 bg-success/5 p-3">
              <p className="text-[11px] font-semibold text-success mb-2">Unlinked FG Credits — Ready for Invoicing</p>
              <div className="space-y-1.5">
                {unlinkedCredits.map((fc) => (
                  <div key={fc.id} className="flex items-center justify-between text-xs">
                    <span className="text-text-primary">{fc.fgCreditNo} — {fc.partNumberName || fc.partNumber} — {fc.quantityCredited} units — {fc.customerName || 'No customer'}</span>
                    <Button size="sm" onClick={() => handleCreateFromFG(fc)}><PackageCheck className="w-3 h-3 mr-1" />Create Invoice</Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching invoices found' : 'No records yet. Click "Create New" to add an invoice.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Invoice Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Customer Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Work Order/Batch No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product Number/Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Quantity</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Amount</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => (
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
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} /></>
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
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="siInvoiceNo" label="Invoice Number *" placeholder="e.g. INV-001" value={form.invoiceNumber} onChange={(e) => setVal('invoiceNumber', e.target.value)} error={errors.invoiceNumber} />
          <Input id="siDate" label="Date" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} />
          <div className="col-span-2">
            <SearchableSelect
              id="siCustomer"
              label="Customer Name *"
              placeholder={customers.length > 0 ? 'Type at least 1 letter to search customers...' : 'No customers yet'}
              options={customerOpts}
              value={form.customerName}
              onChange={(v) => setVal('customerName', v)}
              error={errors.customerName}
              maxResults={20}
            />
          </div>
          {workOrders.length > 0 ? (
            <Select id="siWO" label="Work Order / Batch Number" options={woOpts} placeholder="Select work order..." value={form.workOrderBatchNumber} onChange={(e) => setVal('workOrderBatchNumber', e.target.value)} />
          ) : (
            <Input id="siWO" label="Work Order / Batch Number" placeholder="No work orders yet, type manually" value={form.workOrderBatchNumber} onChange={(e) => setVal('workOrderBatchNumber', e.target.value)} />
          )}
          <Input id="siPart" label="Product Number / Name" placeholder="e.g. PRD-001 / iPhone" value={form.partNumberName} />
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
