'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal'
import { Modal } from '@/components/ui/Modal'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useSalesStore } from '@/store/salesStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useAuthStore } from '@/store/authStore'
import { Eye, Plus, Pencil, Trash2, Repeat2, X, Loader2, Upload, FileText } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { cn, inDateRange, resolveFileUrl } from '@/lib/utils'
import { toast } from '@/components/ui/Toast'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'
import { uploadFile } from '@/lib/api'
import type { CustomerOrder, CustomerOrderAttachment, Quotation } from '@/types'

interface LineRow {
  _key: number
  orderNumber: string; date: string
  productId: string; productNoName: string; unit: string; revision: string
  quantity: number | null; price: number | null
  orderQuantity: number | null; agreedQuantity: number | null
  agreedDate: string; deliveryDate: string; requiredDate: string
  attachments: CustomerOrderAttachment[]
}

interface FormData {
  customerName: string; quotationReference: string; isRepeatOrder: boolean
  lines: LineRow[]
}
type Errors = Partial<Record<keyof FormData, string>>

let lineKey = 0
const newLine = (): LineRow => ({
  _key: ++lineKey, orderNumber: '', date: '', productId: '', productNoName: '', unit: 'pcs', revision: '',
  quantity: null, price: null, orderQuantity: null, agreedQuantity: null,
  agreedDate: '', deliveryDate: '', requiredDate: '', attachments: [],
})

const emptyForm: FormData = {
  customerName: '', quotationReference: '', isRepeatOrder: false,
  lines: [newLine()],
}

function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function formatFileSize(bytes?: number | null) {
  if (bytes == null) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function uploadErrorMessage(error: unknown) {
  const err = error as { response?: { data?: { message?: string } }; message?: string }
  return err?.response?.data?.message || err?.message || 'Upload failed'
}

export default function CustomerOrderPage() {
  const can = useAuthStore((s) => s.can)
  const { customerOrders, addCustomerOrder, updateCustomerOrder, deleteCustomerOrder, customers, quotations, fetchCustomers, fetchQuotations, fetchCustomerOrders } = useSalesStore()
  const { products, fetchProducts } = useEngineeringStore()
  useEffect(() => { fetchCustomers(); fetchQuotations(); fetchCustomerOrders(); fetchProducts() }, [fetchCustomerOrders, fetchCustomers, fetchProducts, fetchQuotations])
  const [search, setSearch] = useState('')
  const { getName } = useFeatureNames()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const del = useDeleteConfirmation({ service: 'sales', model: 'customerorder', recordName: 'Customer Order', recordType: 'Customer Order' })
  const [form, setForm] = useState<FormData>({ ...emptyForm, lines: [newLine()] })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [uploadingLineKeys, setUploadingLineKeys] = useState<Set<number>>(new Set())
  const [dragLineKey, setDragLineKey] = useState<number | null>(null)

  const customerOpts = customers.filter((c) => c.isCustomerActive !== false).map((c) => ({ value: c.customerName, label: c.customerName }))

  const revisionsByProduct = useMemo(() => {
    const map = new Map<string, { revision: string; status: string }[]>()
    products.forEach((p) => {
      if (!p.revision) return
      const existing = map.get(p.id) || []
      existing.push({ revision: p.revision, status: p.status || 'Active' })
      map.set(p.id, existing)
    })
    return map
  }, [products])

  const [showInactiveRevisionModal, setShowInactiveRevisionModal] = useState<{ productName: string; revision: string } | null>(null)

  function handleRevisionChange(key: number, revision: string) {
    const line = form.lines.find((l) => l._key === key)
    if (!line?.productId) {
      setLine(key, { revision })
      return
    }
    const product = products.find((p) => p.id === line.productId)
    if (product) {
      const allRevisions = revisionsByProduct.get(line.productId) || []
      const inactiveRevision = allRevisions.find(
        (r) => r.revision.toLowerCase() === revision.toLowerCase() && r.status === 'Inactive'
      )
      if (inactiveRevision) {
        setShowInactiveRevisionModal({ productName: product.productNo, revision: inactiveRevision.revision })
        return
      }
    }
    setLine(key, { revision })
  }

  // 'open' = has order-received lines not yet fully ordered; 'closed' = consumed or none
  function quotationState(q: Quotation): 'open' | 'closed' {
    const received = (q.lines || []).filter((l) => l.orderReceived === true)
    if (received.length === 0) return 'closed'
    const ordered = new Set<string>()
    customerOrders.forEach((co) => {
      if (co.quotationReference === q.quotationReference) {
        (co.lines || []).forEach((l) => ordered.add(l.productNoName))
      }
    })
    return received.some((l) => !ordered.has(l.productNoName)) ? 'open' : 'closed'
  }

  const quotationOpts = form.customerName
    ? quotations
        .filter((q) => {
          if (q.customerName !== form.customerName) return false
          if (form.isRepeatOrder) return true // repeat: ALL quotations, even closed
          return quotationState(q) === 'open'
        })
        .map((q) => ({
          value: q.quotationReference,
          label: `${q.quotationReference} - ${q.customerName}${form.isRepeatOrder && quotationState(q) === 'closed' ? ' · Closed' : ''}`,
        }))
    : []
  const fromQuotation = form.quotationReference !== ''

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return customerOrders.filter(
      (r) =>
        inDateRange(r.date, dateFrom, dateTo) &&
        (!q ||
          r.orderNumber.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q) ||
          (r.quotationReference || '').toLowerCase().includes(q) ||
          (r.isRepeatOrder === true && 'repeat'.includes(q)))
    )
  }, [customerOrders, search, dateFrom, dateTo])

  function handleQuotationChange(ref: string, repeat = form.isRepeatOrder) {
    setVal('quotationReference', ref)
    if (!ref) return
    const matchingQuos = quotations.filter((q) => q.quotationReference === ref && q.customerName === form.customerName)
    const quo = matchingQuos.find((q) => (q.lines || []).some((l) => l.orderReceived === true)) || matchingQuos[0]
    if (quo) {
      setVal('customerName', quo.customerName)
      const orderedNow = new Set<string>()
      customerOrders.forEach((co) => {
        if (co.quotationReference === ref) {
          (co.lines || []).forEach((l) => orderedNow.add(l.productNoName))
        }
      })
      // Repeat: ALL lines of the quotation (incl. closed / already ordered / never order-received)
      // Normal: only order-received lines not yet ordered
      const source = repeat
        ? (quo.lines || [])
        : (quo.lines || []).filter((l) => l.orderReceived === true && !orderedNow.has(l.productNoName))
      if (source.length > 0) {
        setForm((prev) => ({
          ...prev,
          lines: source.map((l) => ({
            _key: ++lineKey,
            orderNumber: '', date: todayStr(),
            productId: l.productId || l.productNoName,
            productNoName: l.productNoName,
            unit: l.unit || 'pcs',
            revision: l.revision || '',
            quantity: l.quantity,
            price: l.price != null ? Number(l.price) : null,
            orderQuantity: l.quantity,
            agreedQuantity: null, agreedDate: '', deliveryDate: '', requiredDate: '', attachments: [],
          })),
        }))
      } else {
        setForm((prev) => ({ ...prev, lines: [] }))
      }
    }
  }

  function toggleRepeat() {
    if (mode === 'view') return
    const next = !form.isRepeatOrder
    setVal('isRepeatOrder', next)
    if (errors.quotationReference) setErrors((prev) => { const n = { ...prev }; delete n.quotationReference; return n })
    if (mode !== 'create' || !form.quotationReference) return
    const ref = form.quotationReference
    if (next) {
      handleQuotationChange(ref, true)
      return
    }
    // repeat turned OFF: keep the quotation only if it is still valid in normal mode
    const quo = quotations.find((q) => q.quotationReference === ref && q.customerName === form.customerName)
    if (quo && quotationState(quo) === 'open') {
      handleQuotationChange(ref, false)
    } else {
      setVal('quotationReference', '')
      setForm((prev) => ({ ...prev, lines: [{ ...newLine(), date: todayStr() }] }))
    }
  }

  function setLine(key: number, patch: Partial<LineRow>) {
    setForm((prev) => ({ ...prev, lines: prev.lines.map((l) => (l._key === key ? { ...l, ...patch } : l)) }))
    if (errors.lines) setErrors((prev) => { const n = { ...prev }; delete n.lines; return n })
  }

  function removeLine(key: number) {
    setForm((prev) => ({ ...prev, lines: prev.lines.filter((l) => l._key !== key) }))
  }

  async function uploadLineAttachments(key: number, files: File[]) {
    if (files.length === 0) return
    setUploadingLineKeys((prev) => new Set(prev).add(key))
    const uploaded: CustomerOrderAttachment[] = []
    const failures: string[] = []
    for (const file of files) {
      try {
        const result = await uploadFile(file)
        uploaded.push({
          name: result.originalName,
          url: result.url,
          key: result.key,
          mimetype: result.mimetype,
          size: Number(result.size),
        })
      } catch (error) {
        failures.push(`${file.name}: ${uploadErrorMessage(error)}`)
      }
    }
    if (uploaded.length > 0) {
      setForm((prev) => ({
        ...prev,
        lines: prev.lines.map((line) => line._key === key
          ? { ...line, attachments: [...line.attachments, ...uploaded] }
          : line),
      }))
      toast.success(`${uploaded.length} file${uploaded.length === 1 ? '' : 's'} uploaded`)
    }
    if (failures.length > 0) {
      toast.error(failures.length === 1 ? failures[0] : `${failures.length} files failed: ${failures.join('; ')}`)
    }
    setUploadingLineKeys((prev) => {
      const next = new Set(prev)
      next.delete(key)
      return next
    })
  }

  function removeLineAttachment(key: number, index: number) {
    setForm((prev) => ({
      ...prev,
      lines: prev.lines.map((line) => line._key === key
        ? { ...line, attachments: line.attachments.filter((_, i) => i !== index) }
        : line),
    }))
  }

  const totalValue = form.lines.reduce((s, l) => s + ((l.orderQuantity || l.quantity || 0) * (l.price || 0)), 0)

  function validate(): Errors {
    const e: Errors = {}
    if (!form.customerName.trim()) e.customerName = 'Customer Name is required'
    if (form.isRepeatOrder && !form.quotationReference) e.quotationReference = 'Select a quotation for a repeat order'
    if (form.lines.length === 0) e.lines = 'Add at least one product before saving'
    if (form.lines.length > 0) {
      const missingOrder = form.lines.some((l) => !l.orderNumber.trim())
      if (missingOrder) e.lines = 'Order Number is required for each product'
      const missingProduct = form.lines.some((l) => !l.productNoName.trim())
      if (missingProduct) e.lines = 'Product is required for each product'
      const qtyMismatch = form.lines.some((l) => l.orderQuantity != null && l.agreedQuantity != null && l.orderQuantity !== l.agreedQuantity)
      if (qtyMismatch) e.lines = 'Order Quantity and Agreed Quantity must be equal'
      for (const l of form.lines) {
        const rev = l.revision
        if (!l.productId || !rev) continue
        const allRevisions = revisionsByProduct.get(l.productId) || []
        const inactive = allRevisions.find((r) => r.revision.toLowerCase() === rev.toLowerCase() && r.status === 'Inactive')
        if (inactive) {
          e.lines = `Revision "${rev}" is inactive for ${l.productNoName.split(' - ')[0]}. Please select an active revision.`
          break
        }
      }
    }
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm, lines: [{ ...newLine(), date: todayStr() }] })
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(item: CustomerOrder) {
    const lines: LineRow[] = item.lines && item.lines.length
      ? item.lines.map((l) => ({
          _key: ++lineKey,
          orderNumber: item.orderNumber, date: item.date || '',
          productId: l.productId || '',
          productNoName: l.productNoName,
          unit: l.unit || 'pcs',
          revision: l.revision || '',
          quantity: l.quantity,
          price: l.price != null ? Number(l.price) : null,
          orderQuantity: l.orderQuantity,
          agreedQuantity: l.agreedQuantity,
          agreedDate: l.agreedDate || '',
          deliveryDate: l.deliveryDate || '',
          requiredDate: l.requiredDate || '',
          attachments: l.attachments || [],
        }))
      : [{ _key: ++lineKey, orderNumber: item.orderNumber, date: item.date || '',
          productId: item.productId || '', productNoName: item.partNumberName || '',
          unit: item.lines?.[0]?.unit || 'pcs', revision: item.revision || '',
          quantity: item.quantity, price: item.price != null ? Number(item.price) : null,
          orderQuantity: item.orderQuantity, agreedQuantity: item.agreedQuantity,
          agreedDate: item.agreedDate || '', deliveryDate: item.deliveryDate || '', requiredDate: item.requiredDate || '', attachments: [] }]
    setForm({
      customerName: item.customerName, quotationReference: item.quotationReference || '',
      isRepeatOrder: item.isRepeatOrder === true,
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
    setSaving(true)
    try {
      for (const line of form.lines) {
        const payload = {
          header: {
            orderNumber: line.orderNumber,
            date: line.date,
            customerName: form.customerName,
            quotationReference: form.quotationReference || undefined,
            isRepeatOrder: form.isRepeatOrder,
          },
          lines: [{
            productId: line.productId || undefined,
            productNoName: line.productNoName,
            unit: line.unit,
            revision: line.revision || undefined,
            quantity: line.quantity,
            price: line.price != null ? Number(line.price) : null,
            orderQuantity: line.orderQuantity,
            agreedQuantity: line.agreedQuantity,
            agreedDate: line.agreedDate || undefined,
            deliveryDate: line.deliveryDate || undefined,
            requiredDate: line.requiredDate || undefined,
            attachments: line.attachments.length > 0 ? line.attachments : undefined,
          }],
        }
        if (editId) {
          await updateCustomerOrder(editId, payload)
        } else {
          await addCustomerOrder(payload)
        }
      }
      setShowForm(false)
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } }; message?: string }
      toast.error(error?.response?.data?.message || error?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    await del.confirmDelete(async (id) => {
      await deleteCustomerOrder(id)
    })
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
        <span>Dashboard</span><span>/</span><span>Sales / Marketing</span><span>/</span><span className="text-text-primary font-medium">{getName('customer_order')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('customer_order')}</h1><p className="text-sm text-text-muted mt-0.5">Customer order records</p></div>
            {can('SALES_CUSTOMER_ORDER_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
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
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Total Value</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => {
                    const line = item.lines?.[0]
                    const lineVal = ((line?.orderQuantity ?? line?.quantity ?? 0) * (line?.price ?? 0))
                    return (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">
                        {item.orderNumber}
                        {item.isRepeatOrder === true && (
                          <Badge variant="info" className="ml-2 align-middle"><Repeat2 className="w-3 h-3 mr-1" />Repeat Order</Badge>
                        )}
                      </td>
                      <td className="px-3 py-2 text-text-muted">{item.date || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{item.customerName}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quotationReference || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{line?.productNoName || item.partNumberName || '-'}{line?.revision ? ` (Rev ${line.revision})` : ''}{line?.unit ? ` · ${line.unit}` : ''}</td>
                      <td className="px-3 py-2 text-text-muted">{lineVal > 0 ? lineVal.toLocaleString(undefined, { maximumFractionDigits: 2 }) : '-'}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                          {can('SALES_CUSTOMER_ORDER_EDIT') && (
                            <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                          )}
                          {can('SALES_CUSTOMER_ORDER_DELETE') && (
                            <button onClick={() => del.openDeleteModal(item.id, item.orderNumber)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )})}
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
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="space-y-4">
          {form.isRepeatOrder && (
            <div className="flex items-center gap-2">
              <Badge variant="info"><Repeat2 className="w-3 h-3 mr-1" />Repeat Order</Badge>
              <span className="text-[11px] text-text-muted">Re-ordered against an existing quotation</span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            <div className="col-span-2">
              <SearchableSelect
                id="coCustomer"
                label="Customer Name *"
                placeholder={customers.length > 0 ? 'Type at least 1 letter to search...' : 'No customers yet'}
                options={customerOpts}
                value={form.customerName}
                onChange={(v) => {
                  setVal('customerName', v)
                  if (form.quotationReference) {
                    const quo = quotations.find((q) => q.quotationReference === form.quotationReference)
                    if (quo && quo.customerName !== v) {
                      setVal('quotationReference', '')
                      setForm((prev) => ({ ...prev, lines: [newLine()] }))
                    }
                  }
                }}
                error={errors.customerName}
                maxResults={20}
                disabled={mode === 'view' || fromQuotation}
              />
            </div>
            <div className="col-span-2">
              <button
                type="button"
                role="switch"
                aria-checked={form.isRepeatOrder}
                id="coRepeatOrder"
                onClick={toggleRepeat}
                disabled={mode === 'view'}
                className={cn(
                  'w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-colors',
                  form.isRepeatOrder
                    ? 'border-primary/50 bg-primary/5'
                    : 'border-border bg-surface-muted/50 hover:border-primary/30',
                  mode === 'view' && 'cursor-default opacity-80'
                )}
              >
                <span className={cn(
                  'relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors',
                  form.isRepeatOrder ? 'bg-primary' : 'bg-border'
                )}>
                  <span className={cn(
                    'absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform',
                    form.isRepeatOrder && 'translate-x-4'
                  )} />
                </span>
                <span className="flex-1">
                  <span className={cn(
                    'flex items-center gap-1.5 text-xs font-semibold',
                    form.isRepeatOrder ? 'text-primary' : 'text-text-primary'
                  )}>
                    <Repeat2 className="w-3.5 h-3.5" /> Repeat Order
                  </span>
                  <span className="block text-[11px] text-text-muted mt-0.5">
                    Re-order from any of this customer&apos;s quotations, including closed ones
                  </span>
                </span>
              </button>
            </div>
            <div className="col-span-2">
              <Select
                id="coQuotation"
                label="Quotation Reference"
                options={quotationOpts}
                placeholder={!form.customerName ? 'Select a customer first...' : quotationOpts.length > 0 ? (form.isRepeatOrder ? 'Select any quotation (incl. closed)...' : 'Select quotation (order received)...') : (form.isRepeatOrder ? 'No quotations for this customer' : 'No quotations with order received for this customer')}
                value={form.quotationReference}
                onChange={(e) => handleQuotationChange(e.target.value)}
                disabled={mode === 'view'}
              />
              {errors.quotationReference && <p className="text-xs text-error mt-1">{errors.quotationReference}</p>}
            </div>
          </div>

          {errors.lines && <p className="text-xs text-error mb-2">{errors.lines}</p>}
          {form.lines.length > 0 ? (
            <div>
              <div className="mb-2">
                <label className="text-[11px] font-medium text-text-muted">Products</label>
              </div>
              <div className="space-y-3">
                {form.lines.map((line, idx) => (
                  <div key={line._key} className="rounded-lg border border-border p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-text-muted">Product {idx + 1}</span>
                      {mode !== 'view' && (
                        <button type="button" onClick={() => removeLine(line._key)} className="p-1 text-text-muted hover:text-error rounded"><X className="w-3.5 h-3.5" /></button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                      <Input
                        id={`coLineOrderNo-${line._key}`}
                        label="Order Number *"
                        placeholder="e.g. CO-001"
                        value={line.orderNumber}
                        onChange={(e) => setLine(line._key, { orderNumber: e.target.value })}
                        disabled={mode === 'view'}
                      />
                      <Input
                        id={`coLineDate-${line._key}`}
                        label="Date"
                        type="date"
                        value={line.date || todayStr()}
                        onChange={(e) => setLine(line._key, { date: e.target.value })}
                        disabled={mode === 'view'}
                      />
                      <div className="col-span-2">
                        <label className="text-[11px] font-medium text-text-muted block mb-1">Product *</label>
                        <div className="w-full rounded-lg border border-border bg-surface-muted px-3 py-2 text-xs text-text-primary">
                          {line.productNoName || <span className="text-text-muted">Auto-filled from quotation</span>}
                        </div>
                      </div>
                      <Input
                        id={`coLineUnit-${line._key}`}
                        label="Unit"
                        value={line.unit || ''}
                        readOnly
                      />
                      <Input
                        id={`coLineRev-${line._key}`}
                        label="Revision"
                        placeholder="e.g. Rev A"
                        value={line.revision || ''}
                        onChange={(e) => handleRevisionChange(line._key, e.target.value)}
                        disabled={mode === 'view'}
                      />
                      <Input id={`coLineQty-${line._key}`} label="Quantity" type="number" placeholder="e.g. 50" value={line.quantity ?? ''} onChange={(e) => setLine(line._key, { quantity: e.target.value ? parseFloat(e.target.value) : null })} disabled={mode === 'view'} />
                      <Input id={`coLinePrice-${line._key}`} label="Price" type="number" step="0.01" placeholder="e.g. 25.00" value={line.price ?? ''} onChange={(e) => setLine(line._key, { price: e.target.value ? parseFloat(e.target.value) : null })} disabled={mode === 'view'} />
                      <Input id={`coLineOrderQty-${line._key}`} label="Order Quantity" type="number" placeholder="e.g. 50" value={line.orderQuantity ?? ''} onChange={(e) => { const v = e.target.value ? parseFloat(e.target.value) : null; setLine(line._key, { orderQuantity: v, agreedQuantity: v }) }} disabled={mode === 'view'} />
                      <Input id={`coLineAgreedQty-${line._key}`} label="Agreed Quantity" type="number" placeholder="e.g. 50" value={line.agreedQuantity ?? ''} onChange={(e) => { const v = e.target.value ? parseFloat(e.target.value) : null; setLine(line._key, { agreedQuantity: v, orderQuantity: v }) }} disabled={mode === 'view'} />
                      <Input id={`coLineAgreedDate-${line._key}`} label="Agreed Date" type="date" value={line.agreedDate || ''} onChange={(e) => setLine(line._key, { agreedDate: e.target.value })} disabled={mode === 'view'} />
                      <Input id={`coLineDeliveryDate-${line._key}`} label="Delivery Date" type="date" value={line.deliveryDate || ''} onChange={(e) => setLine(line._key, { deliveryDate: e.target.value })} disabled={mode === 'view'} />
                      <Input id={`coLineRequiredDate-${line._key}`} label="Required Date" type="date" value={line.requiredDate || ''} onChange={(e) => setLine(line._key, { requiredDate: e.target.value })} disabled={mode === 'view'} />
                      <div className="col-span-2">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <label className="text-[11px] font-medium text-text-muted">Attachments <span className="font-normal">(optional, multiple allowed)</span></label>
                          {uploadingLineKeys.has(line._key) && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-text-muted">
                              <Loader2 className="w-3 h-3 animate-spin" /> Uploading...
                            </span>
                          )}
                        </div>
                        {mode !== 'view' && (
                          <label
                            htmlFor={`coLineFiles-${line._key}`}
                            onDragOver={(e) => {
                              e.preventDefault()
                              if (!uploadingLineKeys.has(line._key)) setDragLineKey(line._key)
                            }}
                            onDragLeave={(e) => {
                              if (e.currentTarget.contains(e.relatedTarget as Node)) return
                              setDragLineKey((prev) => (prev === line._key ? null : prev))
                            }}
                            onDrop={(e) => {
                              e.preventDefault()
                              setDragLineKey(null)
                              if (uploadingLineKeys.has(line._key)) return
                              const files = Array.from(e.dataTransfer.files || [])
                              if (files.length > 0) void uploadLineAttachments(line._key, files)
                            }}
                            className={cn(
                              'flex cursor-pointer items-center gap-3 rounded-lg border border-dashed px-3 py-2.5 transition-colors',
                              dragLineKey === line._key
                                ? 'border-primary bg-primary/5'
                                : 'border-border bg-surface-muted/40 hover:border-primary/40 hover:bg-surface-muted',
                              uploadingLineKeys.has(line._key) && 'pointer-events-none opacity-70'
                            )}
                          >
                            <input
                              id={`coLineFiles-${line._key}`}
                              type="file"
                              multiple
                              disabled={uploadingLineKeys.has(line._key)}
                              onChange={(e) => {
                                const files = Array.from(e.target.files || [])
                                e.target.value = ''
                                void uploadLineAttachments(line._key, files)
                              }}
                              className="sr-only"
                            />
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                              {uploadingLineKeys.has(line._key)
                                ? <Loader2 className="h-4 w-4 animate-spin text-primary" />
                                : <Upload className="h-4 w-4 text-primary" />}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-[11px] font-medium text-text-primary">
                                {uploadingLineKeys.has(line._key)
                                  ? 'Uploading files...'
                                  : dragLineKey === line._key
                                    ? 'Drop files to upload'
                                    : 'Drag and drop files here'}
                              </span>
                              <span className="block text-[10px] text-text-muted">PDF, images, documents or archives · multiple files</span>
                            </span>
                            <span className="shrink-0 rounded-md border border-border bg-surface px-2.5 py-1 text-[10px] font-medium text-text-primary">
                              Browse
                            </span>
                          </label>
                        )}
                        {line.attachments.length > 0 ? (
                          <div className="mt-2 grid gap-2 sm:grid-cols-2">
                            {line.attachments.map((attachment, index) => (
                              <div key={`${attachment.url}-${index}`} className="group flex min-w-0 items-center gap-2 rounded-lg border border-border bg-surface px-2.5 py-2">
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10">
                                  <FileText className="h-3.5 w-3.5 text-primary" />
                                </span>
                                <div className="min-w-0 flex-1">
                                  <a href={resolveFileUrl(attachment.url)} target="_blank" rel="noopener noreferrer" className="block truncate text-[11px] font-medium text-text-primary hover:text-primary hover:underline" title={attachment.name || 'Attachment'}>
                                    {attachment.name || 'Attachment'}
                                  </a>
                                  {attachment.size != null && (
                                    <p className="mt-0.5 text-[10px] text-text-muted">{formatFileSize(attachment.size)}</p>
                                  )}
                                </div>
                                {mode !== 'view' && (
                                  <button type="button" onClick={() => removeLineAttachment(line._key, index)} className="rounded-md p-1 text-text-muted opacity-70 transition-colors hover:bg-error/10 hover:text-error group-hover:opacity-100" title="Remove attachment">
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : mode === 'view' ? (
                          <p className="rounded-lg border border-dashed border-border px-3 py-2 text-[10px] text-text-muted">No attachments.</p>
                        ) : null}
                      </div>
                      <div className="flex items-end pb-1">
                        <span className="text-xs text-text-muted">Total: <span className="font-semibold text-text-primary">{((line.orderQuantity || line.quantity || 0) * (line.price || 0)).toLocaleString(undefined, { maximumFractionDigits: 2 })}</span></span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : form.quotationReference ? (
            <div className="p-4 rounded-lg border border-border bg-surface-muted text-center">
              <p className="text-xs text-text-muted">{form.isRepeatOrder ? 'This quotation has no product lines.' : 'No products to show — they may already be ordered or were removed. Re-select the quotation to reload available products.'}</p>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-x-4 gap-y-2 p-3 rounded-lg border border-border bg-surface-muted">
            <div className="text-xs text-text-muted">Total Value</div>
            <div className="text-xs font-bold text-text-primary text-right">{totalValue.toLocaleString(undefined, { maximumFractionDigits: 2 })}</div>
          </div>
        </div>
      </SlidePanel>

      <DeleteConfirmModal
        open={del.showDeleteModal}
        onClose={del.closeDeleteModal}
        onConfirm={handleDelete}
        recordName={del.recordName}
        recordType={del.recordType}
        dependencies={del.dependencies}
        loading={del.loadingDeps}
      />

      <Modal
        open={showInactiveRevisionModal !== null}
        onClose={() => setShowInactiveRevisionModal(null)}
        title="Inactive Revision"
        footer={
          <Button onClick={() => setShowInactiveRevisionModal(null)}>OK</Button>
        }
      >
        <div className="space-y-2">
          <p className="text-sm text-text-primary">
            Revision <strong>{showInactiveRevisionModal?.revision}</strong> for product <strong>{showInactiveRevisionModal?.productName}</strong> is <span className="text-error font-semibold">inactive</span>.
          </p>
          <p className="text-xs text-text-muted">
            You cannot use an inactive revision. Please select an active revision or contact your administrator to reactivate this revision in Product Detail.
          </p>
        </div>
      </Modal>
    </div>
  )
}
