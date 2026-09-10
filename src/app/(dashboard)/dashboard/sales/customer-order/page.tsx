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
import { useEngineeringStore } from '@/store/engineeringStore'
import { Eye, Plus, Pencil, Trash2, Minus } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import { toast } from '@/components/ui/Toast'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import type { CustomerOrder, CustomerOrderLineInput, Quotation } from '@/types'

interface LineRow extends CustomerOrderLineInput {
  _key: number
}

interface FormData {
  orderNumber: string; date: string; customerName: string; quotationReference: string
  price: number | null; orderQuantity: number | null; agreedQuantity: number | null
  agreedDate: string; deliveryDate: string; requiredDate: string
  lines: LineRow[]
}
type Errors = Partial<Record<keyof FormData, string>>

let lineKey = 0
const newLine = (): LineRow => ({ _key: ++lineKey, productNoName: '', quantity: null })

const emptyForm: FormData = {
  orderNumber: '', date: '', customerName: '', quotationReference: '',
  price: null, orderQuantity: null, agreedQuantity: null,
  agreedDate: '', deliveryDate: '', requiredDate: '',
  lines: [newLine()],
}

function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function CustomerOrderPage() {
  const { customerOrders, addCustomerOrder, updateCustomerOrder, deleteCustomerOrder, customers, quotations, fetchCustomers, fetchQuotations, fetchCustomerOrders } = useSalesStore()
  const { products, fetchProducts } = useEngineeringStore()
  useEffect(() => { fetchCustomers(); fetchQuotations(); fetchCustomerOrders(); fetchProducts() }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const { getName } = useFeatureNames()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm, lines: [newLine()] })
  const [errors, setErrors] = useState<Errors>({})

  const customerOpts = customers.filter((c) => c.isCustomerActive !== false).map((c) => ({ value: c.customerName, label: c.customerName }))
  const quotationOpts = form.customerName
    ? quotations
        .filter((q) => q.orderReceived && q.customerName === form.customerName)
        .map((q) => ({ value: q.quotationReference, label: `${q.quotationReference} - ${q.customerName} - ${q.partNumberName || ''}` }))
    : []
  const productOpts = products
    .filter((p) => p.status !== 'Inactive')
    .map((p) => ({ value: p.id, label: `${p.productNo} - ${p.name}` }))

  const fromQuotation = form.quotationReference !== ''

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return customerOrders.filter(
      (r) =>
        inDateRange(r.date, dateFrom || fyStart, dateTo || fyEnd) &&
        (!q ||
          r.orderNumber.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q) ||
          (r.quotationReference || '').toLowerCase().includes(q) ||
          (r.partNumberName || '').toLowerCase().includes(q))
    )
  }, [customerOrders, search, dateFrom, dateTo, fyStart, fyEnd])

  function quotationLines(quo: Quotation): LineRow[] {
    if (quo.lines && quo.lines.length) {
      return quo.lines.map((l) => ({ _key: ++lineKey, productId: l.productId || undefined, productNoName: l.productNoName, quantity: l.quantity }))
    }
    return [{ _key: ++lineKey, productNoName: quo.partNumberName || '', quantity: quo.quantity }]
  }

  function handleQuotationChange(ref: string) {
    setVal('quotationReference', ref)
    const quo = quotations.find((q) => q.quotationReference === ref)
    if (quo) {
      setVal('customerName', quo.customerName)
      setVal('price', quo.price ?? quo.lines?.[0]?.price ?? null)
      setForm((prev) => ({ ...prev, lines: quotationLines(quo) }))
    }
  }

  function setLine(key: number, patch: Partial<LineRow>) {
    setForm((prev) => ({ ...prev, lines: prev.lines.map((l) => (l._key === key ? { ...l, ...patch } : l)) }))
    if (errors.lines) setErrors((prev) => { const n = { ...prev }; delete n.lines; return n })
  }

  function handleProductChange(key: number, id: string) {
    const p = products.find((x) => x.id === id)
    setLine(key, { productId: id, productNoName: p ? `${p.productNo} / ${p.name}` : '' })
  }

  function addLine() {
    setForm((prev) => ({ ...prev, lines: [...prev.lines, newLine()] }))
    if (errors.lines) setErrors((prev) => { const n = { ...prev }; delete n.lines; return n })
  }

  function removeLine(key: number) {
    setForm((prev) => ({ ...prev, lines: prev.lines.filter((l) => l._key !== key) }))
  }

  const totalQty = form.lines.reduce((s, l) => s + (l.quantity || 0), 0)
  const totalValue = totalQty * (form.price ?? 0)

  function validate(): Errors {
    const e: Errors = {}
    if (!form.orderNumber.trim()) e.orderNumber = 'Order Number is required'
    if (!form.customerName.trim()) e.customerName = 'Customer Name is required'
    if (form.lines.length === 0) e.lines = 'Add at least one product'
    else if (!form.lines.some((l) => l.productNoName.trim())) e.lines = 'Product Number / Name is required for each product'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm, date: todayStr(), lines: [newLine()] })
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(item: CustomerOrder) {
    const lines: LineRow[] = item.lines && item.lines.length
      ? item.lines.map((l) => ({ _key: ++lineKey, productId: l.productId || undefined, productNoName: l.productNoName, quantity: l.quantity }))
      : [{ _key: ++lineKey, productId: item.productId || undefined, productNoName: item.partNumberName || '', quantity: item.orderQuantity ?? item.quantity }]
    setForm({
      orderNumber: item.orderNumber, date: item.date || '',
      customerName: item.customerName, quotationReference: item.quotationReference || '',
      price: item.price, orderQuantity: item.orderQuantity, agreedQuantity: item.agreedQuantity,
      agreedDate: item.agreedDate || '', deliveryDate: item.deliveryDate || '', requiredDate: item.requiredDate || '',
      lines,
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: CustomerOrder) {
    openEdit(item)
    setMode('view')
  }

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    const payload = {
      header: {
        orderNumber: form.orderNumber,
        date: form.date,
        customerName: form.customerName,
        quotationReference: form.quotationReference || undefined,
        price: form.price ?? undefined,
        orderQuantity: form.orderQuantity ?? undefined,
        agreedQuantity: form.agreedQuantity ?? undefined,
        agreedDate: form.agreedDate || undefined,
        deliveryDate: form.deliveryDate || undefined,
        requiredDate: form.requiredDate || undefined,
        quantity: totalQty || undefined,
      },
      lines: form.lines.map((l) => ({ productId: l.productId, productNoName: l.productNoName, quantity: l.quantity })),
    }
    try {
      if (editId) {
        await updateCustomerOrder(editId, payload)
      } else {
        await addCustomerOrder(payload)
      }
      setShowForm(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deleteCustomerOrder(deleteId)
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

  const firstProduct = (item: CustomerOrder) => item.partNumberName || item.lines?.[0]?.productNoName || '-'

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Sales / Marketing</span><span>/</span><span className="text-text-primary font-medium">{getName('customer_order')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('customer_order')}</h1><p className="text-sm text-text-muted mt-0.5">Customer order records</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search orders..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo('') }}
            count={filtered.length}
          />

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching orders found' : 'No records yet. Click "Create New" to add an order.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Order Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Customer Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Quotation Ref</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product Number/Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Order Qty</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Agreed Qty</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Required Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Total Value</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.orderNumber}</td>
                      <td className="px-3 py-2 text-text-muted">{item.date || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{item.customerName}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quotationReference || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{firstProduct(item)}{item.lines && item.lines.length > 1 ? ` (+${item.lines.length - 1} more)` : ''}</td>
                      <td className="px-3 py-2 text-text-muted">{item.orderQuantity != null ? item.orderQuantity : '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.agreedQuantity != null ? item.agreedQuantity : '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.requiredDate || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.price != null ? ((item.orderQuantity ?? item.quantity ?? 0) * item.price).toLocaleString(undefined, { maximumFractionDigits: 2 }) : '-'}</td>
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
        title={editId ? (mode === 'view' ? 'View Customer Order' : 'Edit Customer Order') : 'Add Customer Order'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            <div className="col-span-2">
              <SearchableSelect
                id="coCustomer"
                label="Customer Name *"
                placeholder={customers.length > 0 ? 'Type at least 1 letter to search customers...' : 'No customers yet'}
                options={customerOpts}
                value={form.customerName}
                onChange={(v) => {
                  setVal('customerName', v)
                  if (form.quotationReference) {
                    const quo = quotations.find((q) => q.quotationReference === form.quotationReference)
                    if (quo && quo.customerName !== v) {
                      setVal('quotationReference', '')
                      setVal('price', null)
                      setForm((prev) => ({ ...prev, lines: [newLine()] }))
                    }
                  }
                }}
                error={errors.customerName}
                maxResults={20}
                disabled={fromQuotation}
              />
            </div>
            <div className="col-span-2">
              <Select id="coQuotation" label="Quotation Reference" options={quotationOpts} placeholder={!form.customerName ? 'Select a customer first...' : quotationOpts.length > 0 ? 'Select quotation (order received)...' : 'No quotations with order received for this customer'} value={form.quotationReference} onChange={(e) => handleQuotationChange(e.target.value)} />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[11px] font-medium text-text-muted">Products</label>
              {mode !== 'view' && <button type="button" onClick={addLine} className="text-[11px] font-medium text-primary hover:underline flex items-center gap-1"><Plus className="w-3 h-3" />Add Product</button>}
            </div>
            {errors.lines && <p className="text-xs text-error mb-2">{errors.lines}</p>}
            <div className="space-y-2">
              {form.lines.map((line, idx) => (
                <div key={line._key} className="rounded-lg border border-border p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-text-muted">Product {idx + 1}</span>
                    {mode !== 'view' && (
                      <button type="button" onClick={() => removeLine(line._key)} className="p-1 text-text-muted hover:text-error rounded"><Minus className="w-3.5 h-3.5" /></button>
                    )}
                  </div>
                  <div className="grid grid-cols-[1fr_8rem] gap-x-3 gap-y-2">
                    <SearchableSelect
                      id={`coLineProduct-${line._key}`}
                      label="Product Number / Name *"
                      entity="product"
                      placeholder={products.length > 0 ? 'Search product (e.g. iPhone)...' : 'No products yet'}
                      options={productOpts}
                      value={line.productId || ''}
                      onChange={(v) => handleProductChange(line._key, v)}
                      maxResults={20}
                    />
                    <Input id={`coLineQty-${line._key}`} label="Quantity" type="number" placeholder="e.g. 50" value={line.quantity ?? ''} onChange={(e) => setLine(line._key, { quantity: e.target.value ? parseFloat(e.target.value) : null })} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            <Input id="coOrderNo" label="Order Number *" placeholder="e.g. CO-001" value={form.orderNumber} onChange={(e) => setVal('orderNumber', e.target.value)} error={errors.orderNumber} />
            <Input id="coDate" label="Date" type="date" value={form.date || todayStr()} onChange={(e) => setVal('date', e.target.value)} disabled />
            <Input id="coPrice" label="Price" type="number" step="0.01" placeholder="e.g. 2500" value={form.price ?? ''} onChange={(e) => setVal('price', e.target.value ? parseFloat(e.target.value) : null)} />
            <Input id="coTotalQty" label="Total Quantity" disabled value={totalQty ? String(totalQty) : ''} placeholder="Sum of product quantities" />
            <Input id="coOrderQty" label="Order Quantity" type="number" placeholder="e.g. 50" value={form.orderQuantity ?? ''} onChange={(e) => setVal('orderQuantity', e.target.value ? parseFloat(e.target.value) : null)} />
            <Input id="coAgreedQty" label="Agreed Quantity" type="number" placeholder="e.g. 45" value={form.agreedQuantity ?? ''} onChange={(e) => setVal('agreedQuantity', e.target.value ? parseFloat(e.target.value) : null)} />
            <Input id="coAgreedDate" label="Agreed Date" type="date" value={form.agreedDate} onChange={(e) => setVal('agreedDate', e.target.value)} />
            <Input id="coDeliveryDate" label="Delivery Date" type="date" value={form.deliveryDate} onChange={(e) => setVal('deliveryDate', e.target.value)} />
            <Input id="coRequiredDate" label="Required Date" type="date" value={form.requiredDate} onChange={(e) => setVal('requiredDate', e.target.value)} />
            <Input id="coTotal" label="Total Value" disabled value={totalValue ? totalValue.toLocaleString(undefined, { maximumFractionDigits: 2 }) : ''} placeholder="Total Qty x Price" />
          </div>
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Customer Order" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this order? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}