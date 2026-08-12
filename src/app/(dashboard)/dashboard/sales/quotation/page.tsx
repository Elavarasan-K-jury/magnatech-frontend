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
import { Badge } from '@/components/ui/Badge'
import { useSalesStore } from '@/store/salesStore'
import { Eye, Plus, Pencil, Trash2 } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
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

function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function QuotationPage() {
  const { quotations, addQuotation, updateQuotation, deleteQuotation, customers, fetchCustomers, fetchQuotations } = useSalesStore()
  useEffect(() => { fetchCustomers(); fetchQuotations() }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [orderReceivedFilter, setOrderReceivedFilter] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const customerOpts = customers.filter((c) => c.isCustomerActive !== false).map((c) => ({ value: c.customerName, label: c.customerName }))

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return quotations.filter(
      (r) =>
        inDateRange(r.date, dateFrom || fyStart, dateTo || fyEnd) &&
        (orderReceivedFilter === '' || r.orderReceived === (orderReceivedFilter === 'yes')) &&
        (!q ||
          r.quotationReference.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q) ||
          (r.partNumberName || '').toLowerCase().includes(q) ||
          (r.leadTime || '').toLowerCase().includes(q))
    )
  }, [quotations, search, dateFrom, dateTo, fyStart, fyEnd, orderReceivedFilter])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.quotationReference.trim()) e.quotationReference = 'Quotation Reference is required'
    if (!form.customerName.trim()) e.customerName = 'Customer Name is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm, date: todayStr() })
    setErrors({})
    setFormError('')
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
  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    setFormError('')
    try {
      if (editId) {
        await updateQuotation(editId, form)
      } else {
        await addQuotation(form)
      }
      setShowForm(false)
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (err as Error)?.message ||
        'Failed to save. Please check the form and try again.'
      setFormError(msg)
    } finally {
      setSaving(false)
    }
  }

  function handleDelete() {
    if (!deleteId) return
    deleteQuotation(deleteId)
    setDeleteId(null)
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
    if (formError) setFormError('')
  }

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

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
          <FilterBar
            searchPlaceholder="Search quotations..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setOrderReceivedFilter('') }}
            count={filtered.length}
          >
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Order Received</label>
              <Select className="w-44" options={[{ value: '', label: 'All' }, { value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]} value={orderReceivedFilter} onChange={(e) => setOrderReceivedFilter(e.target.value)} />
            </div>
          </FilterBar>
          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching quotations found' : 'No records yet. Click "Create New" to add a quotation.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Quotation Reference</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Customer Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product Number/Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Quantity</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Lead Time</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Order Received</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.quotationReference}</td>
                      <td className="px-3 py-2 text-text-muted">{item.date || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{item.customerName}</td>
                      <td className="px-3 py-2 text-text-muted">{item.partNumberName || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.revision || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quantity != null ? item.quantity : '-'}</td>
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
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} /></>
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
            {mode !== 'view' && <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          {formError && (
            <p className="col-span-2 px-3 py-2 rounded-lg bg-error/10 border border-error/30 text-xs text-error">{formError}</p>
          )}
          <Input id="quoRef" label="Quotation Reference *" placeholder="e.g. QTN-001" value={form.quotationReference} onChange={(e) => setVal('quotationReference', e.target.value)} error={errors.quotationReference} />
          <Input id="quoDate" label="Date" type="date" value={form.date || todayStr()} onChange={(e) => setVal('date', e.target.value)} disabled />
          <div className="col-span-2">
            <SearchableSelect
              id="quoCustomer"
              label="Customer Name *"
              placeholder={customers.length > 0 ? 'Type at least 1 letter to search customers...' : 'No customers yet'}
              options={customerOpts}
              value={form.customerName}
              onChange={(v) => setVal('customerName', v)}
              error={errors.customerName}
              maxResults={20}
            />
          </div>
          <Input id="quoPart" label="Product Number / Name" placeholder="e.g. PRD-001 / iPhone" value={form.partNumberName} onChange={(e) => setVal('partNumberName', e.target.value)} />
          <Input id="quoRevision" label="Revision" placeholder="e.g. Rev A" value={form.revision} onChange={(e) => setVal('revision', e.target.value)} />
          <Input id="quoQty" label="Quantity" type="number" placeholder="e.g. 100" value={form.quantity ?? ''} onChange={(e) => setVal('quantity', e.target.value ? parseFloat(e.target.value) : null)} />
          <Input id="quoPrice" label="Price" type="number" step="0.01" placeholder="e.g. 250.00" value={form.price ?? ''} onChange={(e) => setVal('price', e.target.value ? parseFloat(e.target.value) : null)} />
          <Input id="quoLead" label="Lead Time" placeholder="e.g. 4 weeks" value={form.leadTime} onChange={(e) => setVal('leadTime', e.target.value)} />
          {mode !== 'create' && (
            <div className="col-span-2 grid grid-cols-2 gap-x-4">
              <Select id="quoOrderReceived" label="Order Received" options={[{ value: 'false', label: 'No' }, { value: 'true', label: 'Yes' }]} value={form.orderReceived ? 'true' : 'false'} onChange={(e) => setVal('orderReceived', e.target.value === 'true')} />
            </div>
          )}
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Quotation" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this quotation? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
