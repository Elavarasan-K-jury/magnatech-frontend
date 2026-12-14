'use client'

import { useState, useMemo, useEffect, Fragment } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { Modal } from '@/components/ui/Modal'
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { Badge } from '@/components/ui/Badge'
import { useSalesStore } from '@/store/salesStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useAuthStore } from '@/store/authStore'
import { Eye, Plus, Pencil, Trash2, Minus, ChevronDown } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'
import { toast } from '@/components/ui/Toast'

function errorMessage(err: unknown, fallback: string) {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const message = (err as { response?: { data?: { message?: string } } }).response?.data?.message
    if (message) return message
  }
  if (err instanceof Error && err.message) return err.message
  return fallback
}
import type { Quotation, QuotationLineInput, QuotationLine } from '@/types'

interface LineRow extends QuotationLineInput {
  _key: number
  leadTime: string
  orderReceived: boolean
}

interface FormData {
  quotationReference: string; date: string; customerName: string
  lines: LineRow[]
}
type Errors = Partial<Record<keyof FormData, string>>

let lineKey = 0
const newLine = (): LineRow => ({ _key: ++lineKey, productNoName: '', unit: 'pcs', revision: '', quantity: null, price: null, leadTime: '', orderReceived: false })

const emptyForm: FormData = {
  quotationReference: '', date: '', customerName: '', lines: [newLine()],
}

function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function QuotationPage() {
  const can = useAuthStore((s) => s.can)
  const { quotations, addQuotation, updateQuotation, deleteQuotation, customers, fetchCustomers, fetchQuotations } = useSalesStore()
  const { products, fetchProducts } = useEngineeringStore()
  useEffect(() => { fetchCustomers(); fetchQuotations(); fetchProducts() }, [])
  const [search, setSearch] = useState('')
  const { getName } = useFeatureNames()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const del = useDeleteConfirmation({ service: 'sales', model: 'quotation', recordName: 'Quotation', recordType: 'Quotation' })
  const [confirmReceive, setConfirmReceive] = useState<number | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm, lines: [newLine()] })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())

  const customerOpts = customers.filter((c) => c.isCustomerActive !== false).map((c) => ({ value: c.customerName, label: c.customerName }))

  const productOpts = useMemo(() => {
    return products
      .filter((p) => p.status !== 'Inactive')
      .map((p) => ({ value: p.id, label: `${p.productNo} - ${p.name}` }))
  }, [products])

  function handleProductChange(key: number, productId: string) {
    const product = products.find((p) => p.id === productId)
    if (product) {
      setLine(key, {
        productId: product.id,
        productNoName: `${product.productNo} - ${product.name}`,
        unit: product.unit || 'pcs',
        revision: product.revision || '',
      })
    } else {
      setLine(key, { productId: '', productNoName: '', unit: 'pcs', revision: '' })
    }
  }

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

  const revisionsByProduct = (() => {
    const map = new Map<string, { revision: string; status: string }[]>()
    products.forEach((p) => {
      if (!p.revision) return
      const existing = map.get(p.id) || []
      existing.push({ revision: p.revision, status: p.status || 'Active' })
      map.set(p.id, existing)
    })
    return map
  })()

  const [showInactiveRevisionModal, setShowInactiveRevisionModal] = useState<{ productName: string; revision: string } | null>(null)

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return quotations.filter(
      (r) =>
        inDateRange(r.date, dateFrom, dateTo) &&
        (!q ||
          r.quotationReference.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q))
    )
  }, [quotations, search, dateFrom, dateTo])

  const groups = useMemo(() => {
    const map = new Map<string, Quotation[]>()
    for (const q of filtered) {
      map.set(q.quotationReference, [...(map.get(q.quotationReference) || []), q])
    }
    return [...map.entries()].map(([ref, items]) => ({
      ref,
      items: items.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()),
    }))
  }, [filtered])

  function toggleGroup(key: string) {
    setExpandedKeys((prev) => {
      const n = new Set(prev)
      if (n.has(key)) n.delete(key); else n.add(key)
      return n
    })
  }

  function validate(): Errors {
    const e: Errors = {}
    if (!form.quotationReference.trim()) e.quotationReference = 'Quotation Reference is required'
    else if (!editId && quotations.some((q) => q.quotationReference === form.quotationReference.trim())) {
      e.quotationReference = 'Quotation Reference already exists'
    }
    if (!form.customerName.trim()) e.customerName = 'Customer Name is required'
    if (form.lines.length === 0) e.lines = 'Add at least one product'
    else if (!form.lines.some((l) => l.productNoName.trim())) e.lines = 'Product Number / Name is required for each product'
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
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm, date: todayStr(), lines: [newLine()] })
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(item: Quotation) {
    const lines: LineRow[] = item.lines && item.lines.length
      ? item.lines.map((l) => ({ _key: ++lineKey, productId: l.productId || undefined, productNoName: l.productNoName, unit: l.unit || 'pcs', revision: l.revision || '', quantity: l.quantity, price: l.price != null ? Number(l.price) : null, leadTime: (l as QuotationLine).leadTime || '', orderReceived: (l as QuotationLine).orderReceived || false }))
      : [{ _key: ++lineKey, productNoName: item.partNumberName || '', unit: (item.lines?.[0]?.unit || 'pcs'), revision: item.revision || '', quantity: item.quantity, price: item.price != null ? Number(item.price) : null, leadTime: item.leadTime || '', orderReceived: item.orderReceived || false }]
    setForm({
      quotationReference: item.quotationReference, date: item.date || '',
      customerName: item.customerName, lines,
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: Quotation) {
    openEdit(item)
    setMode('view')
  }

  function setLine(key: number, patch: Partial<LineRow>) {
    setForm((prev) => ({ ...prev, lines: prev.lines.map((l) => (l._key === key ? { ...l, ...patch } : l)) }))
    if (errors.lines) setErrors((prev) => { const n = { ...prev }; delete n.lines; return n })
  }

  function addLine() {
    setForm((prev) => ({ ...prev, lines: [...prev.lines, newLine()] }))
    if (errors.lines) setErrors((prev) => { const n = { ...prev }; delete n.lines; return n })
  }

  function removeLine(key: number) {
    setForm((prev) => ({ ...prev, lines: prev.lines.filter((l) => l._key !== key) }))
  }

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    const payload = {
      header: {
        quotationReference: form.quotationReference,
        date: form.date,
        customerName: form.customerName,
      },
      lines: form.lines.map((l) => ({ productId: l.productId, productNoName: l.productNoName, unit: l.unit, revision: l.revision, quantity: l.quantity, price: l.price != null ? Number(l.price) : null, leadTime: l.leadTime || undefined, orderReceived: l.orderReceived })),
    }
    try {
      if (editId) {
        await updateQuotation(editId, payload)
      } else {
        await addQuotation(payload)
      }
      setShowForm(false)
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to save'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    await del.confirmDelete(async (id) => {
      await deleteQuotation(id)
    })
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(groups.length / pageSize)))
  const pagedGroups = groups.slice((safePage - 1) * pageSize, safePage * pageSize)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Sales / Marketing</span><span>/</span><span className="text-text-primary font-medium">{getName('quotation')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('quotation')}</h1><p className="text-sm text-text-muted mt-0.5">Quotation records</p></div>
            {can('SALES_QUOTATION_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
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
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo('') }}
            count={filtered.length}
          />
          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching quotations found' : 'No records yet. Click "Create New" to add a quotation.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted w-8"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Quotation Ref</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Customer Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Products</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {pagedGroups.map((group) => {
                    const open = expandedKeys.has(group.ref)
                    const latest = group.items[0]
                    const allLines = group.items.flatMap((q) => (q.lines || []).map((l) => ({ ...l, _quotation: q })))
                    return (
                      <Fragment key={group.ref}>
                        <tr className={`transition-colors cursor-pointer ${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`} onClick={() => toggleGroup(group.ref)}>
                          <td className="px-3 py-2">
                            <button onClick={(e) => { e.stopPropagation(); toggleGroup(group.ref) }} className="p-1 text-text-muted hover:text-primary rounded">
                              <ChevronDown className={`w-4 h-4 transition-transform ${open ? '' : '-rotate-90'}`} />
                            </button>
                          </td>
                          <td className="px-3 py-2 text-text-primary font-medium">{group.ref}</td>
                          <td className="px-3 py-2 text-text-muted">{latest.date || '-'}</td>
                          <td className="px-3 py-2 text-text-primary">{latest.customerName}</td>
                          <td className="px-3 py-2">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium">{allLines.length} product{allLines.length !== 1 ? 's' : ''}</span>
                          </td>
                          <td className="px-3 py-2 text-right">
                            <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                              <button onClick={() => openView(latest)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                              {can('SALES_QUOTATION_EDIT') && (
                                <button onClick={() => openEdit(latest)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                              )}
                              {can('SALES_QUOTATION_DELETE') && (
                                <button onClick={() => del.openDeleteModal(latest.id, latest.quotationReference)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {open && (
                          <tr>
                            <td colSpan={6} className="px-6 py-3 bg-surface-muted">
                              {allLines.length > 0 ? (
                                <table className="w-full text-xs border border-border rounded-lg overflow-hidden">
                                  <thead><tr className="border-b border-border bg-surface">
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Product</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Quantity</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Price</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Lead Time</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Order Received</th>
                                  </tr></thead>
                                  <tbody className="divide-y divide-border">
                                    {allLines.map((line, i) => (
                                      <tr key={`${line._quotation?.id}-${i}`} className="hover:bg-sidebar-hover transition-colors">
                                        <td className="px-3 py-2 text-text-primary font-medium">{line.productNoName}</td>
                                        <td className="px-3 py-2 text-text-muted">{line.revision || '-'}</td>
                                        <td className="px-3 py-2 text-text-muted">{line.unit || '-'}</td>
                                        <td className="px-3 py-2 text-text-muted">{line.quantity ?? '-'}</td>
                                        <td className="px-3 py-2 text-text-muted">{line.price != null ? Number(line.price).toFixed(2) : '-'}</td>
                                        <td className="px-3 py-2 text-text-muted">{line.leadTime || '-'}</td>
                                        <td className="px-3 py-2">
                                          <Badge variant={line.orderReceived ? 'success' : 'warning'}>{line.orderReceived ? 'Yes' : 'No'}</Badge>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              ) : (
                                <p className="text-xs text-text-muted py-2 text-center">No line items</p>
                              )}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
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
        title={editId ? (mode === 'view' ? 'View Quotation' : 'Edit Quotation') : 'Add Quotation'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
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
                  <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                    <SearchableSelect
                      id={`quoLinePart-${line._key}`}
                      label="Product *"
                      placeholder="Search & select product..."
                      options={productOpts}
                      value={line.productId || ''}
                      onChange={(v) => handleProductChange(line._key, v)}
                      maxResults={20}
                    />
                    <Input
                      id={`quoLineRev-${line._key}`}
                      label="Revision"
                      placeholder="e.g. Rev A"
                      value={line.revision || ''}
                      onChange={(e) => handleRevisionChange(line._key, e.target.value)}
                    />
                    <Input id={`quoLineUnit-${line._key}`} label="Unit" value={line.unit || ''} readOnly />
                    <Input id={`quoLineQty-${line._key}`} label="Quantity" type="number" placeholder="e.g. 100" value={line.quantity ?? ''} onChange={(e) => setLine(line._key, { quantity: e.target.value ? parseFloat(e.target.value) : null })} />
                    <Input id={`quoLinePrice-${line._key}`} label="Price" type="number" step="0.01" placeholder="e.g. 250.00" value={line.price ?? ''} onChange={(e) => setLine(line._key, { price: e.target.value ? parseFloat(e.target.value) : null })} />
                    <Input id={`quoLineLead-${line._key}`} label="Lead Time" placeholder="e.g. 4 weeks" value={line.leadTime} onChange={(e) => setLine(line._key, { leadTime: e.target.value })} />
                    <Select id={`quoLineOrder-${line._key}`} label="Order Received" options={[{ value: 'false', label: 'No' }, { value: 'true', label: 'Yes' }]} value={line.orderReceived ? 'true' : 'false'} onChange={(e) => { if (e.target.value === 'true' && !line.orderReceived) { setConfirmReceive(line._key) } else { setLine(line._key, { orderReceived: e.target.value === 'true' }) } }} disabled={line.orderReceived} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </SlidePanel>

      <Modal open={confirmReceive !== null} onClose={() => setConfirmReceive(null)} title="Confirm Order Received" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setConfirmReceive(null)}>Cancel</Button><Button onClick={() => { if (confirmReceive !== null) { setLine(confirmReceive, { orderReceived: true }); setConfirmReceive(null) } }}>Confirm</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to mark this as order received? This cannot be changed back.</p>
      </Modal>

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
