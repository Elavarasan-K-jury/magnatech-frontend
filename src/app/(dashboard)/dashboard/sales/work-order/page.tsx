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
import { Eye, Plus, Pencil, Trash2, Repeat2 } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { toast } from '@/components/ui/Toast'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'
import type { WorkOrder } from '@/types'

interface FormData {
  customerOrderId: string; customerOrderNumber: string; productId: string; date: string; workOrderBatchNumber: string
  workOrderDate: string; partNumberName: string; revision: string; quantity: number | null; deliveryDate: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  customerOrderId: '', customerOrderNumber: '', productId: '', date: '', workOrderBatchNumber: '',
  workOrderDate: '', partNumberName: '', revision: '', quantity: null, deliveryDate: '',
}

function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function WorkOrderPage() {
  const can = useAuthStore((s) => s.can)
  const { workOrders, addWorkOrder, updateWorkOrder, deleteWorkOrder, customerOrders, fetchCustomerOrders, fetchWorkOrders } = useSalesStore()
  const { products, fetchProducts } = useEngineeringStore()
  useEffect(() => { fetchCustomerOrders(); fetchWorkOrders(); fetchProducts() }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const { getName } = useFeatureNames()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const del = useDeleteConfirmation({ service: 'sales', model: 'workorder', recordName: 'Work Order', recordType: 'Work Order' })
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [showInactiveRevisionModal, setShowInactiveRevisionModal] = useState<{ productName: string; revision: string } | null>(null)

  const revisionsByProduct = useMemo(() => {
    const map = new Map<string, { revision: string; status: string; approvalStatus: string }[]>()
    products.forEach((p) => {
      if (!p.revision) return
      const existing = map.get(p.id) || []
      existing.push({ revision: p.revision, status: p.status || 'Active', approvalStatus: p.approvalStatus || 'Pending' })
      map.set(p.id, existing)
    })
    return map
  }, [products])

  const coOpts = customerOrders.map((c) => ({ value: c.id, label: `${c.orderNumber} - ${c.customerName}${c.partNumberName ? ` - ${c.partNumberName}` : ''}${c.isRepeatOrder === true ? ' · Repeat Order' : ''}` }))

  const selectedCo = useMemo(() => customerOrders.find((c) => c.id === form.customerOrderId), [customerOrders, form.customerOrderId])

  const productOpts = useMemo(() => {
    if (!selectedCo) return []
    if (selectedCo.lines && selectedCo.lines.length) {
      return selectedCo.lines.map((l) => ({ value: l.productNoName, label: l.productNoName }))
    }
    return selectedCo.partNumberName ? [{ value: selectedCo.partNumberName, label: selectedCo.partNumberName }] : []
  }, [selectedCo])

  const splitInfo = useMemo(() => {
    if (!selectedCo) return null
    const lineQty = selectedCo.lines?.find((l) => l.productNoName === form.partNumberName)?.quantity
    const orderQty = lineQty ?? selectedCo.orderQuantity ?? selectedCo.quantity ?? 0
    const allocated = workOrders
      .filter((w) => (w.customerOrderId === selectedCo.id || w.customerOrderId === selectedCo.orderNumber || w.customerOrderNumber === selectedCo.orderNumber) && w.partNumberName === form.partNumberName)
      .reduce((sum, w) => sum + (w.quantity || 0), 0)
    return { orderQty, allocated, pending: orderQty - allocated }
  }, [selectedCo, workOrders, form.partNumberName])

  const maxQuantity = useMemo(() => {
    if (!splitInfo) return null
    const ownQty = editId ? workOrders.find((w) => w.id === editId)?.quantity || 0 : 0
    return splitInfo.pending + ownQty
  }, [splitInfo, editId, workOrders])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return workOrders.filter(
      (r) =>
        inDateRange(r.date, dateFrom || fyStart, dateTo || fyEnd) &&
        (!q ||
          r.workOrderBatchNumber.toLowerCase().includes(q) ||
          (r.customerOrderNumber || '').toLowerCase().includes(q) ||
          (r.partNumberName || '').toLowerCase().includes(q))
    )
  }, [workOrders, search, dateFrom, dateTo, fyStart, fyEnd])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.workOrderBatchNumber.trim()) e.workOrderBatchNumber = 'Work Order / Batch Number is required'
    if (splitInfo && splitInfo.pending <= 0 && !editId) {
      e.quantity = 'Order is fully allocated. Cannot create another work order.'
    }
    if (form.quantity != null && form.quantity <= 0) e.quantity = 'Quantity must be greater than 0'
    if (form.quantity != null && maxQuantity != null && form.quantity > maxQuantity) {
      e.quantity = `Quantity cannot exceed the pending balance (${maxQuantity}). Order quantity: ${splitInfo?.orderQty}, already allocated: ${splitInfo?.allocated}`
    }
    if (form.productId && form.revision) {
      const allRevisions = revisionsByProduct.get(form.productId) || []
      const match = allRevisions.find((r) => r.revision.toLowerCase() === form.revision.toLowerCase())
      if (match && (match.status === 'Inactive' || match.approvalStatus === 'Closed')) {
        e.revision = `Revision "${match.revision}" is ${match.status === 'Inactive' ? 'inactive' : 'closed'}. Please select an active revision.`
      }
    }
    return e
  }

  function handleCustomerOrderChange(id: string) {
    setVal('customerOrderId', id)
    const co = customerOrders.find((c) => c.id === id)
    if (co) {
      setVal('customerOrderNumber', co.orderNumber)
      const firstLine = co.lines?.[0]
      setVal('productId', firstLine?.productId || co.productId || '')
      setVal('partNumberName', firstLine?.productNoName || co.partNumberName || '')
      setVal('revision', co.revision ?? '')
      setVal('deliveryDate', co.deliveryDate || '')
    }
  }

  function handleProductChange(value: string) {
    setVal('partNumberName', value)
    const line = selectedCo?.lines?.find((l) => l.productNoName === value)
    if (line) {
      setVal('productId', line.productId || '')
    }
  }

  function handleRevisionChange(revision: string) {
    const productId = form.productId
    if (!productId) { setVal('revision', revision); return }
    const allRevisions = revisionsByProduct.get(productId) || []
    const match = allRevisions.find((r) => r.revision.toLowerCase() === revision.toLowerCase())
    if (match && (match.status === 'Inactive' || match.approvalStatus === 'Closed')) {
      const productName = products.find((p) => p.id === productId)?.productNo || form.partNumberName
      setShowInactiveRevisionModal({ productName, revision: match.revision })
      return
    }
    setVal('revision', revision)
  }

  function openCreate() {
    setForm({ ...emptyForm, date: todayStr(), workOrderDate: todayStr() })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: WorkOrder) {
    setForm({
      customerOrderId: item.customerOrderId, customerOrderNumber: item.customerOrderNumber || '',
      productId: item.productId || '',
      date: item.date || '', workOrderBatchNumber: item.workOrderBatchNumber,
      workOrderDate: item.workOrderDate || '', partNumberName: item.partNumberName || '',
      revision: item.revision || '', quantity: item.quantity, deliveryDate: item.deliveryDate || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: WorkOrder) {
    setForm({
      customerOrderId: item.customerOrderId, customerOrderNumber: item.customerOrderNumber || '',
      productId: item.productId || '',
      date: item.date || '', workOrderBatchNumber: item.workOrderBatchNumber,
      workOrderDate: item.workOrderDate || '', partNumberName: item.partNumberName || '',
      revision: item.revision || '', quantity: item.quantity, deliveryDate: item.deliveryDate || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('view')
    setShowForm(true)

  }
  async function handleSave() {
    if (saving) return
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      if (editId) {
        await updateWorkOrder(editId, form)
      } else {
        await addWorkOrder(form)
      }
      toast.success(editId ? 'Work order updated' : 'Work order created')
      setShowForm(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save work order')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    await del.confirmDelete(async (id) => {
      await deleteWorkOrder(id)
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
        <span>Dashboard</span><span>/</span><span>Sales / Marketing</span><span>/</span><span className="text-text-primary font-medium">{getName('work_order')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('work_order')}</h1><p className="text-sm text-text-muted mt-0.5">Work order records</p></div>
            {can('SALES_WORK_ORDER_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search work orders..."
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
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching work orders found' : 'No records yet. Click "Create New" to add a work order.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Customer Order</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Work Order/Batch No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">WO Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product Number/Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Quantity</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Delivery Date</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => {
                    const co = customerOrders.find((c) => c.orderNumber === item.customerOrderNumber || c.id === item.customerOrderId)
                    return (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-muted">
                        {item.customerOrderNumber || '-'}
                        {co?.isRepeatOrder === true && (
                          <Badge variant="info" className="ml-2 align-middle"><Repeat2 className="w-3 h-3 mr-1" />Repeat Order</Badge>
                        )}
                      </td>
                      <td className="px-3 py-2 text-text-muted">{item.date || '-'}</td>
                      <td className="px-3 py-2 text-text-primary font-medium">{item.workOrderBatchNumber}</td>
                      <td className="px-3 py-2 text-text-muted">{item.workOrderDate || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.partNumberName || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.revision || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quantity != null ? item.quantity : '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.deliveryDate || '-'}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                          {can('SALES_WORK_ORDER_EDIT') && (
                            <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                          )}
                          {can('SALES_WORK_ORDER_DELETE') && (
                            <button onClick={() => del.openDeleteModal(item.id, item.workOrderBatchNumber)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                          )}
                        </div>
                      </td>
                    </tr>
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
        title={editId ? 'Edit Work Order' : 'Add Work Order'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <div className="col-span-2">
            <SearchableSelect
              id="woCustomerOrder"
              label="Customer Order"
              placeholder={customerOrders.length > 0 ? 'Type at least 1 letter to search customer orders...' : 'No customer orders yet'}
              options={coOpts}
              value={form.customerOrderId}
              onChange={handleCustomerOrderChange}
              maxResults={20}
            />
          </div>
          {splitInfo && (
            <div className="col-span-2 flex items-center gap-4 rounded-lg bg-surface border border-border px-3 py-2 text-xs">
              <span className="text-text-muted">Order Qty: <span className="font-medium text-text-primary">{splitInfo.orderQty}</span></span>
              <span className="text-text-muted">Allocated: <span className="font-medium text-text-primary">{splitInfo.allocated}</span></span>
              <span className="text-text-muted">Pending Balance: <span className={`font-medium ${splitInfo.pending > 0 ? 'text-success' : 'text-error'}`}>{splitInfo.pending}</span></span>
              {splitInfo.pending <= 0 && <span className="text-error">Order fully allocated</span>}
            </div>
          )}
          <Input id="woDate" label="Date" type="date" value={form.date || todayStr()} onChange={(e) => setVal('date', e.target.value)} disabled />
          <Input id="woBatchNo" label="Work Order / Batch Number *" placeholder="e.g. WO-001" value={form.workOrderBatchNumber} onChange={(e) => setVal('workOrderBatchNumber', e.target.value)} error={errors.workOrderBatchNumber} />
          <Input id="woWoDate" label="WO Date" type="date" value={form.workOrderDate} onChange={(e) => setVal('workOrderDate', e.target.value)} />
          <div className="col-span-2">
            <Select id="woPart" label="Product Number / Name (from Customer Order)" options={productOpts} placeholder={selectedCo ? 'Select product...' : 'Select a customer order first...'} value={form.partNumberName || ''} onChange={(e) => handleProductChange(e.target.value)} />
          </div>
          <Input id="woRevision" label="Revision" placeholder="e.g. Rev A" value={form.revision} onChange={(e) => handleRevisionChange(e.target.value)} error={errors.revision} />
          <Input id="woQty" label="Quantity" type="number" placeholder={maxQuantity != null ? `Max ${maxQuantity}` : 'e.g. 100'} value={form.quantity ?? ''} onChange={(e) => setVal('quantity', e.target.value ? parseFloat(e.target.value) : null)} error={errors.quantity} />
          <Input id="woDeliveryDate" label="Delivery Date" type="date" value={form.deliveryDate} onChange={(e) => setVal('deliveryDate', e.target.value)} />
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
        title="Revision Closed / Inactive"
        footer={<Button onClick={() => setShowInactiveRevisionModal(null)}>OK</Button>}
      >
        {showInactiveRevisionModal && (
          <div className="space-y-3">
            <p className="text-sm text-text-muted">
              Revision <strong className="text-text-primary">{showInactiveRevisionModal.revision}</strong> for product <strong className="text-text-primary">{showInactiveRevisionModal.productName}</strong> is <span className="text-error font-semibold">closed / inactive</span>.
            </p>
            <p className="text-sm text-text-muted">
              You cannot use a closed or inactive revision. Please select an active revision or contact your administrator to create a new revision in Product Detail.
            </p>
          </div>
        )}
      </Modal>
    </div>
  )
}
