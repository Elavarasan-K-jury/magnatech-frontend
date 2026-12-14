'use client'

import { useState, useEffect, useMemo, Fragment } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { useProductionStore } from '@/store/productionStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useSalesStore } from '@/store/salesStore'
import { useAuthStore } from '@/store/authStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Eye, Plus, Pencil, Trash2, X, ChevronDown, ChevronRight, Lock } from 'lucide-react'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'
import type { ProductionBatch } from '@/types'
import { Pagination } from '@/components/ui/Pagination'
import { toast } from '@/components/ui/Toast'

interface BatchLine {
  key: string
  batchNumber: string
  seriesPrefix: string
  seriesStart: string
  seriesEnd: string
  challanNumber: string
  challanQuantity: string
  batchQuantity: string
  heatCode: string
  committedDate: string
}

interface FormData {
  workOrderId: string
  productId: string
  productNo: string
  productName: string
  unit: string
  revision: string
  lines: BatchLine[]
}

type Errors = Record<string, string>

function errorMessage(err: unknown, fallback: string) {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const message = (err as { response?: { data?: { message?: string } } }).response?.data?.message
    if (message) return message
  }
  if (err instanceof Error && err.message) return err.message
  return fallback
}

const emptyLine = (): BatchLine => ({
  key: crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  batchNumber: '',
  seriesPrefix: '',
  seriesStart: '',
  seriesEnd: '',
  challanNumber: '',
  challanQuantity: '',
  batchQuantity: '',
  heatCode: '',
  committedDate: '',
})

const emptyForm: FormData = {
  workOrderId: '',
  productId: '',
  productNo: '',
  productName: '',
  unit: 'pcs',
  revision: '',
  lines: [emptyLine()],
}

export default function BatchesPage() {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const { batches, fetchBatches, addBatch, updateBatch, deleteBatch, routeCards, routeCardLines, fetchRouteCards } = useProductionStore()
  const { products, fetchProducts } = useEngineeringStore()
  const { workOrders, fetchWorkOrders, quotations, fetchQuotations } = useSalesStore()
  useEffect(() => { fetchBatches({ limit: '1000' }); fetchProducts(); fetchWorkOrders(); fetchQuotations(); fetchRouteCards({ limit: '500' }) }, [])
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const del = useDeleteConfirmation({ service: 'production', model: 'batch', recordName: '', recordType: 'Batch' })
  const [form, setForm] = useState<FormData>(emptyForm)
  const [errors, setErrors] = useState<Errors>({})
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set())
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [saving, setSaving] = useState(false)

  const orderReceivedProductIds = useMemo(() => {
    const receivedNos = new Set<string>()
    const receivedIds = new Set<string>()
    quotations.forEach((q) => {
      (q.lines || []).forEach((l) => {
        if (l.orderReceived === true && l.productId) {
          receivedIds.add(l.productId)
        }
      })
    })
    products.forEach((p) => {
      if (receivedIds.has(p.id)) receivedNos.add(p.productNo)
    })
    receivedNos.forEach((no) => {
      products.filter((p) => p.productNo === no).forEach((p) => receivedIds.add(p.id))
    })
    return receivedIds
  }, [quotations, products])

  const productOpts = products
    .filter((p) => p.status !== 'Inactive' && orderReceivedProductIds.has(p.id))
    .map((p) => ({ value: p.id, label: `${p.productNo} - ${p.name}` }))

  const selectedProductObj = products.find((p) => p.id === form.productId)
  const selectedProductNo = selectedProductObj?.productNo || ''
  const workOrderOpts = workOrders
    .filter((w) => {
      if (!form.productId) return true
      if (w.productId === form.productId) return true
      if (selectedProductNo && w.productId === selectedProductNo) return true
      if (w.partNumberName && selectedProductNo && w.partNumberName.includes(selectedProductNo)) return true
      return false
    })
    .map((w) => ({
      value: w.id,
      label: `${w.workOrderBatchNumber} - ${w.partNumberName || 'No part'}${w.revision ? ` (Rev ${w.revision})` : ''}`,
    }))

  const selectedWorkOrder = workOrders.find((w) => w.id === form.workOrderId)
  const workOrderQuantity = selectedWorkOrder?.quantity != null ? Number(selectedWorkOrder.quantity) : null
  const editBatchQuantity = editId
    ? Number(batches.find((b) => b.id === editId)?.batchQuantity) || 0
    : 0
  const otherAllocatedQuantity = batches
    .filter((b) => b.workOrderId === form.workOrderId && b.id !== editId)
    .reduce((sum, b) => sum + (Number(b.batchQuantity) || 0), 0)
  const allocatedQuantity = otherAllocatedQuantity + editBatchQuantity
  const formQuantity = form.lines.reduce((sum, l) => sum + (Number(l.batchQuantity) || 0), 0)
  const availableQuantity = workOrderQuantity != null ? workOrderQuantity - otherAllocatedQuantity : null
  const remainingQuantity = workOrderQuantity != null ? workOrderQuantity - allocatedQuantity : null
  const exceedsWorkOrderQuantity = availableQuantity != null && formQuantity > availableQuantity

  const filtered = batches.filter((b) => {
    const q = search.toLowerCase().trim()
    const inRange = !b.committedDate || ((!dateFrom || b.committedDate >= dateFrom) && (!dateTo || b.committedDate <= dateTo))
    const wo = workOrders.find((w) => w.id === b.workOrderId)
    return inRange && (!q ||
      b.batchNumber.toLowerCase().includes(q) ||
      (b.productNo || '').toLowerCase().includes(q) ||
      (b.productName || '').toLowerCase().includes(q) ||
      (b.challanNumber || '').toLowerCase().includes(q) ||
      (b.heatCode || '').toLowerCase().includes(q) ||
      (wo?.workOrderBatchNumber || '').toLowerCase().includes(q))
  })

  function groupKey(b: ProductionBatch) {
    return `${b.workOrderId || 'no-wo'}-${b.productId}`
  }

  // ERP lock: batch is frozen once any process on its route card is Completed
  const lockedBatchIds = useMemo(() => {
    const locked = new Set<string>()
    for (const rc of routeCards) {
      const hasCompleted = routeCardLines.some((l) => l.routeCardId === rc.id && l.status === 'Completed')
      if (!hasCompleted) continue
      if (rc.batchId) locked.add(rc.batchId)
      if (rc.workOrderBatchNumber) {
        for (const b of batches) {
          if (b.batchNumber === rc.workOrderBatchNumber) locked.add(b.id)
        }
      }
    }
    return locked
  }, [routeCards, routeCardLines, batches])

  const groups = useMemo(() => {
    const map = new Map<string, ProductionBatch[]>()
    filtered.forEach((b) => {
      const key = groupKey(b)
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(b)
    })
    return map
  }, [filtered])

  const groupArr = useMemo(() => Array.from(groups.entries()), [groups])
  const totalGroups = groupArr.length
  const safePage = Math.min(page, Math.max(1, Math.ceil(totalGroups / pageSize)))
  const pagedGroups = groupArr.slice((safePage - 1) * pageSize, safePage * pageSize)

  function addLine() {
    setForm((prev) => ({ ...prev, lines: [...prev.lines, emptyLine()] }))
  }

  function removeLine(key: string) {
    setForm((prev) => ({ ...prev, lines: prev.lines.filter((l) => l.key !== key) }))
  }

  function validate(): Errors {
    const e: Errors = {}
    if (!form.productId) e.productId = 'Select a product'
    form.lines.forEach((line, i) => {
      if (!line.batchNumber.trim()) e[`batchNumber-${line.key}`] = `Line ${i + 1}: Batch Number is required`
      const start = Number(line.seriesStart)
      const end = Number(line.seriesEnd)
      const qty = Number(line.batchQuantity)
      if (line.seriesStart && line.seriesEnd && !isNaN(start) && !isNaN(end) && qty > (end - start + 1)) {
        e[`batchQuantity-${line.key}`] = `Line ${i + 1}: Quantity cannot exceed the series range (max ${end - start + 1})`
      }
    })
    if (availableQuantity != null && formQuantity > availableQuantity) {
      const already = editId ? 'Other batches allocated' : 'Already allocated'
      const left = editId ? 'available for this batch' : 'remaining'
      e.workOrderQuantity = `Total batch quantity (${otherAllocatedQuantity + formQuantity}) cannot exceed the work order quantity (${workOrderQuantity}). ${already} ${otherAllocatedQuantity}; ${left} ${Math.max(0, availableQuantity)}.`
    }
    return e
  }

  function openCreate() {
    setForm(emptyForm)
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function formFromBatch(item: ProductionBatch): FormData {
    return {
      workOrderId: item.workOrderId || '',
      productId: item.productId,
      productNo: item.productNo || '',
      productName: item.productName || '',
      unit: item.unit || 'pcs',
      revision: item.revision || '',
      lines: [{
        key: item.id,
        batchNumber: item.batchNumber,
        seriesPrefix: item.seriesPrefix || '',
        seriesStart: item.seriesStart || '',
        seriesEnd: item.seriesEnd || '',
        challanNumber: item.challanNumber || '',
        challanQuantity: item.challanQuantity || '',
        batchQuantity: item.batchQuantity || '',
        heatCode: item.heatCode || '',
        committedDate: item.committedDate || '',
      }],
    }
  }

  function openEdit(item: ProductionBatch) {
    if (lockedBatchIds.has(item.id)) {
      toast.error('Route card already started — not able to edit this batch.')
      return
    }
    setMode('edit')
    setForm(formFromBatch(item))
    setErrors({})
    setEditId(item.id)
    setShowForm(true)
  }

  function openView(item: ProductionBatch) {
    setMode('view')
    setForm(formFromBatch(item))
    setErrors({})
    setEditId(item.id)
    setShowForm(true)
  }

  function handleWorkOrderChange(id: string) {
    const wo = workOrders.find((w) => w.id === id)
    setForm((prev) => ({ ...prev, workOrderId: id, revision: wo?.revision || prev.revision }))
  }

  function handleProductChange(id: string) {
    const p = products.find((x) => x.id === id)
    setForm((prev) => ({ ...prev, productId: id, productNo: p?.productNo || '', productName: p?.name || '', unit: p?.unit || 'pcs', workOrderId: '' }))
    if (errors.productId) { const n = { ...errors }; delete n.productId; setErrors(n) }
  }

  function updateLine(lineKey: string, field: keyof BatchLine, value: string) {
    setForm((prev) => ({
      ...prev,
      lines: prev.lines.map((l) => l.key === lineKey ? { ...l, [field]: value } : l),
    }))
  }

  function handleSeriesChange(lineKey: string, k: 'seriesStart' | 'seriesEnd', v: string) {
    setForm((prev) => {
      const lines = prev.lines.map((l) => {
        if (l.key !== lineKey) return l
        const updated = { ...l, [k]: v }
        let nextQty = l.batchQuantity
        if (updated.seriesStart !== '' && updated.seriesEnd !== '') {
          const start = Number(updated.seriesStart)
          const end = Number(updated.seriesEnd)
          if (!isNaN(start) && !isNaN(end) && end >= start) {
            nextQty = String(end - start + 1)
          }
        }
        return { ...updated, batchQuantity: nextQty }
      })
      return { ...prev, lines }
    })
  }

  function handleQuantityChange(lineKey: string, v: string) {
    setForm((prev) => {
      const start = Number(prev.lines.find((l) => l.key === lineKey)?.seriesStart)
      const end = Number(prev.lines.find((l) => l.key === lineKey)?.seriesEnd)
      const qty = Number(v)
      const line = prev.lines.find((l) => l.key === lineKey)
      if (line?.seriesStart && line?.seriesEnd && !isNaN(start) && !isNaN(end) && qty > (end - start + 1)) {
        return prev
      }
      return {
        ...prev,
        lines: prev.lines.map((l) => l.key === lineKey ? { ...l, batchQuantity: v } : l),
      }
    })
  }

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) {
      if (e.workOrderQuantity) toast.error(e.workOrderQuantity)
      return
    }
    setSaving(true)
    try {
      for (const line of form.lines) {
        const payload = {
          workOrderId: form.workOrderId || null,
          productId: form.productId,
          productNo: form.productNo || null,
          productName: form.productName || null,
          unit: form.unit || null,
          batchNumber: line.batchNumber,
          seriesPrefix: line.seriesPrefix || null,
          seriesStart: line.seriesStart || null,
          seriesEnd: line.seriesEnd || null,
          challanNumber: line.challanNumber || null,
          challanQuantity: line.challanQuantity || null,
          batchQuantity: line.batchQuantity || null,
          heatCode: line.heatCode || null,
          committedDate: line.committedDate || null,
          processId: null,
          processName: null,
          revision: form.revision || null,
        }
        if (editId && form.lines.length === 1) {
          await updateBatch(editId, payload)
        } else {
          await addBatch(payload)
        }
      }
      setShowForm(false)
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to save'))
    } finally {
      setSaving(false)
    }
  }

  function seriesLabel(b: ProductionBatch) {
    const parts = [b.seriesPrefix, b.seriesStart, b.seriesEnd].filter(Boolean)
    return parts.length === 3 ? `${parts[0]}-${parts[1]} to ${parts[2]}` : (parts.join(' ') || '-')
  }

  function handleDelete() {
    if (!del.deleteTarget) return
    del.confirmDelete(async (id) => { await deleteBatch(id) })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Production</span><span>/</span><span className="text-text-primary font-medium">{getName('batches')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('batches')}</h1><p className="text-sm text-text-muted mt-0.5">Production batch and challan records</p></div>
            {can('BATCHMANAGEMENT_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search by batch, product, challan, heat code..."
            searchValue={search}
            onSearchChange={(v: string) => { setSearch(v); setPage(1) }}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setPage(1) }}
            count={filtered.length}
          />

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching batches found' : 'No records yet. Click "Create New" to add a batch.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted w-8"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Work Order</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Batches</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted"></th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {pagedGroups.map((entry: [string, ProductionBatch[]]) => {
                    const [key, groupBatches] = entry
                    const wo = groupBatches[0].workOrderId ? workOrders.find((w) => w.id === groupBatches[0].workOrderId) : null
                    const prod = groupBatches[0]
                    const isExpanded = expandedGroups.has(key)
                    return (
<Fragment key={key}>
                        <tr
                          onClick={() => setExpandedGroups((prev) => {
                            const next = new Set(prev)
                            if (next.has(key)) next.delete(key)
                            else next.add(key)
                            return next
                          })}
                          className="cursor-pointer"
                        >
                          <td className="px-3 py-2">
                            {isExpanded ? <ChevronDown className="w-3.5 h-3.5 text-text-muted" /> : <ChevronRight className="w-3.5 h-3.5 text-text-muted" />}
                          </td>
                          <td className="px-3 py-2 text-text-primary font-medium">
                            {wo?.workOrderBatchNumber || 'No Work Order'}
                            {wo?.partNumberName && <span className="text-text-muted ml-2">{wo.partNumberName}</span>}
                          </td>
                          <td className="px-3 py-2 text-text-primary">{prod.productNo || '-'}</td>
                          <td className="px-3 py-2 text-text-muted">{prod.productName || '-'}</td>
                          <td className="px-3 py-2 text-text-muted">{groupBatches.length} batch{groupBatches.length !== 1 && 'es'}</td>
                          <td className="px-3 py-2 text-right">
                            <span className="text-[11px] text-text-muted">Click to expand</span>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr>
                            <td colSpan={7} className="px-6 py-2 bg-surface-muted">
                              <table className="w-full text-xs border border-border rounded-lg overflow-hidden">
                                <thead><tr className="border-b border-border bg-surface">
                                   <th className="px-3 py-2 text-left font-medium text-text-muted">Batch Number</th>
                                   <th className="px-3 py-2 text-left font-medium text-text-muted">Batch Series</th>
                                   <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Challan No</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Challan Qty</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Batch Qty</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Heat Code</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Committed Date</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Created</th>
                                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                                </tr></thead>
                                <tbody className="divide-y divide-border">
                                  {groupBatches.map((b: ProductionBatch) => (
                                    <tr key={b.id} className="hover:bg-sidebar-hover transition-colors">
                                      <td className="px-3 py-2 text-text-primary font-medium">{b.batchNumber}</td>
                                       <td className="px-3 py-2 text-text-muted">{seriesLabel(b)}</td>
                                      <td className="px-3 py-2 text-text-muted">{b.revision || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{b.unit || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{b.challanNumber || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{b.challanQuantity || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{b.batchQuantity || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{b.heatCode || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{b.committedDate || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted whitespace-nowrap">{b.createdAt ? new Date(b.createdAt).toLocaleDateString() : '-'}</td>
                                      <td className="px-3 py-2 text-right">
                                        <div className="flex items-center justify-end gap-1">
                                          <button onClick={() => openView(b)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                                          {lockedBatchIds.has(b.id) ? (
                                            <button
                                              onClick={() => toast.error('Route card already started — not able to edit this batch.')}
                                              title="Route card already started — not able to edit this batch."
                                              className="p-1.5 text-text-muted/60 cursor-not-allowed rounded-lg hover:bg-sidebar-hover"
                                            ><Lock className="w-3.5 h-3.5" /></button>
                                          ) : (
                                            <>
                                              {can('BATCHMANAGEMENT_EDIT') && (
                                                <button onClick={() => openEdit(b)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                                              )}
                                              {can('BATCHMANAGEMENT_DELETE') && (
                                                <button onClick={() => del.openDeleteModal(b.id, b.batchNumber)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                                              )}
                                            </>
                                          )}
                                        </div>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          <Pagination total={totalGroups} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Batch' : 'Add Batch'}
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="space-y-5">
          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Batch Details</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <div className="col-span-2">
                <SearchableSelect id="bProduct" label="Product *" entity="product" options={productOpts} placeholder="Search and select product..." value={form.productId} onChange={handleProductChange} disabled={mode === 'view'} />
                {errors.productId && <p className="text-xs text-error mt-1">{errors.productId}</p>}
              </div>
              <div className="col-span-2">
                <SearchableSelect id="bWorkOrder" label="Work Order (search & select)" entity="work order" options={workOrderOpts} placeholder="Search and select work order..." value={form.workOrderId} onChange={handleWorkOrderChange} disabled={mode === 'view'} />
                {workOrderQuantity != null && (
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                    <span className="text-text-muted">Work Order Qty: <span className="text-text-primary font-semibold">{workOrderQuantity}</span></span>
                    <span className="text-text-muted">Allocated: <span className="text-text-primary font-semibold">{allocatedQuantity}</span></span>
                    <span className="text-text-muted">Remaining: <span className="text-text-primary font-semibold">{Math.max(0, remainingQuantity ?? 0)}</span></span>
                  </div>
                )}
                {errors.workOrderQuantity ? (
                  <p className="text-xs text-error mt-1">{errors.workOrderQuantity}</p>
                ) : exceedsWorkOrderQuantity ? (
                  <p className="text-xs text-error mt-1">Total batches exceed the work order quantity ({workOrderQuantity}). Reduce the batch quantity to continue.</p>
                ) : null}
              </div>
              <Input id="bProductNo" label="Product No" value={form.productNo} disabled />
              <Input id="bProductName" label="Product Name" value={form.productName} disabled />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-text-primary">Batch Lines</h3>
              <Button variant="secondary" size="sm" onClick={addLine} disabled={mode === 'view'}><Plus className="w-3.5 h-3.5 mr-1" />Add Batch</Button>
            </div>
            <div className="space-y-3">
              {form.lines.map((line, idx) => (
                <div key={line.key} className="p-3 rounded-lg border border-border bg-background/50 relative">
                  {form.lines.length > 1 && mode !== 'view' && (
                    <button onClick={() => removeLine(line.key)} className="absolute top-2 right-2 p-1 text-text-muted hover:text-error rounded"><X className="w-3.5 h-3.5" /></button>
                  )}
                  <div className="text-xs text-text-muted mb-2 font-medium">Batch #{idx + 1}</div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <Input id={`line-batchNo-${line.key}`} label="Batch Number *" placeholder="e.g. BT-25-0001" value={line.batchNumber} onChange={(e) => updateLine(line.key, 'batchNumber', e.target.value)} error={errors[`batchNumber-${line.key}`]} />
                    <div className="col-span-2">
                      <label className="block text-sm font-medium text-text-primary mb-1">Batch Series (Prefix - Start - End)</label>
                      <div className="grid grid-cols-3 gap-2">
                        <Input id={`line-seriesPrefix-${line.key}`} placeholder="Prefix e.g. BT-25" value={line.seriesPrefix} onChange={(e) => updateLine(line.key, 'seriesPrefix', e.target.value)} />
                        <Input id={`line-seriesStart-${line.key}`} placeholder="Start No e.g. 0001" value={line.seriesStart} onChange={(e) => handleSeriesChange(line.key, 'seriesStart', e.target.value)} />
                        <Input id={`line-seriesEnd-${line.key}`} placeholder="End No e.g. 0050" value={line.seriesEnd} onChange={(e) => handleSeriesChange(line.key, 'seriesEnd', e.target.value)} />
                      </div>
                    </div>
                    <Input id={`line-challanNo-${line.key}`} label="Challan Number" placeholder="e.g. CHN-2026-001" value={line.challanNumber} onChange={(e) => updateLine(line.key, 'challanNumber', e.target.value)} />
                    <Input id={`line-challanQty-${line.key}`} label="Challan Quantity" placeholder="e.g. 250" value={line.challanQuantity} onChange={(e) => updateLine(line.key, 'challanQuantity', e.target.value)} />
                    <Input id={`line-batchQty-${line.key}`} label="Batch Quantity" placeholder="e.g. 500" value={line.batchQuantity} onChange={(e) => handleQuantityChange(line.key, e.target.value)} error={errors[`batchQuantity-${line.key}`]} />
                    <Input id={`line-committedDate-${line.key}`} label="Committed Date" type="date" value={line.committedDate} onChange={(e) => updateLine(line.key, 'committedDate', e.target.value)} />
                    <Input id={`line-heatCode-${line.key}`} label="Heat Code" placeholder="e.g. HT-8842-A" value={line.heatCode} onChange={(e) => updateLine(line.key, 'heatCode', e.target.value)} />
                  </div>
                </div>
              ))}
            </div>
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
        deleting={del.deleting}
      />
    </div>
  )
}