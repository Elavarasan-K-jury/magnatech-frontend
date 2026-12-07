'use client'

import { docNoFooterHtml } from '@/lib/documentSeries'

import { useState, useMemo, useCallback, useEffect, Fragment } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useAuthStore } from '@/store/authStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'
import { Eye, Plus, Pencil, Trash2, ChevronDown, Printer } from 'lucide-react'
import { inDateRange, fmtQty } from '@/lib/utils'
import * as api from '@/lib/api'
import type { OutsourcingInward, OutsourcingOrder, OutsourcingOrderItem } from '@/types'
import { toast } from '@/components/ui/Toast'

interface LineForm {
  key: string
  outsourcingOrderLineId: string
  productNo: string
  productName: string
  subAssemblyCode: string
  subAssemblyName: string
  description: string
  revision: string
  quantityOrdered: number
  alreadyReceived: number
  pending: number
  originalReceived: number
  quantityReceived: string
  unit: string
  requiredDate: string
}

interface FormData {
  outsourcingOrderId: string
  orderNumber: string
  supplierId: string
  supplierName: string
  dcReference: string
  dcDate: string
  notes: string
  lines: LineForm[]
}

function errorMessage(err: unknown, fallback: string) {
  const response = (err as { response?: { data?: { message?: string } } } | null)?.response
  return response?.data?.message || (err as Error | null)?.message || fallback
}

type Errors = Partial<Record<'outsourcingOrderId' | 'lines', string>>

const genKey = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

const emptyForm = (): FormData => ({
  outsourcingOrderId: '', orderNumber: '', supplierId: '', supplierName: '',
  dcReference: '', dcDate: '', notes: '', lines: [],
})

function toLineForm(line: OutsourcingOrderItem): LineForm {
  return {
    key: genKey(),
    outsourcingOrderLineId: line.id || '',
    productNo: line.productNo || '',
    productName: line.productName || '',
    subAssemblyCode: line.subAssemblyCode || '',
    subAssemblyName: line.subAssemblyName || '',
    description: line.description || '',
    revision: line.revision || '',
    quantityOrdered: Number(line.quantity) || 0,
    alreadyReceived: Number(line.received) || 0,
    pending: Number(line.pending) || 0,
    originalReceived: 0,
    quantityReceived: '',
    unit: line.unit || '',
    requiredDate: line.requiredDate || '',
  }
}

export function OutsourcingInwardSection() {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const [inwards, setInwards] = useState<OutsourcingInward[]>([])
  const [orders, setOrders] = useState<OutsourcingOrder[]>([])
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [form, setForm] = useState<FormData>(emptyForm)
  const [errors, setErrors] = useState<Errors>({})
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)
  const del = useDeleteConfirmation({ service: 'materials', model: 'outsourcinginward', recordName: 'Outsourcing Inward', recordType: 'Outsourcing Inward' })

  const loadData = useCallback(() => {
    api.getOutsourcingInwards({ limit: '500' })
      .then((res) => setInwards(res.data || []))
      .catch(() => toast.error('Failed to load outsourcing inwards'))
    api.getOutsourcingOrders({ limit: '500' })
      .then((res) => setOrders(res.data || []))
      .catch(() => toast.error('Failed to load outsourcing orders'))
  }, [])

  useEffect(() => { loadData() }, [loadData])

  const openOrders = useMemo(() => orders.filter((order) => {
    if (order.status === 'draft') return false
    if (order.deliveryStatus === 'complete') return false
    const lines = order.lines || order.items || []
    return lines.length === 0 || lines.some((line) => Number(line.pending) > 0)
  }), [orders])

  const orderOpts = openOrders.map((order) => ({
    value: order.id,
    label: `${order.outsourcingPoNumber} - ${order.supplier?.name || ''}`,
  }))

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    const applyDateFilter = dateFrom && dateTo
    return inwards.filter((inward) =>
      (!applyDateFilter || inDateRange(inward.dcDate || inward.createdAt, dateFrom, dateTo)) &&
      (!q ||
        inward.supplierName.toLowerCase().includes(q) ||
        inward.orderNumber.toLowerCase().includes(q) ||
        (inward.dcReference || '').toLowerCase().includes(q) ||
        (inward.lines || []).some((line) =>
          (line.subAssemblyCode || '').toLowerCase().includes(q) ||
          (line.productNo || '').toLowerCase().includes(q)
        ))
    )
  }, [inwards, search, dateFrom, dateTo])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function updateLine(key: string, value: string) {
    setForm((prev) => ({
      ...prev,
      lines: prev.lines.map((line) => line.key === key ? { ...line, quantityReceived: value } : line),
    }))
    if (errors.lines) setErrors((prev) => { const next = { ...prev }; delete next.lines; return next })
  }

  function handleOrderChange(orderId: string) {
    const order = openOrders.find((item) => item.id === orderId)
    if (!order) return
    const lines = (order.lines || order.items || []).filter((line) => Number(line.pending) > 0)
    setForm({
      ...emptyForm(),
      outsourcingOrderId: order.id,
      orderNumber: order.outsourcingPoNumber,
      supplierId: order.supplierId,
      supplierName: order.supplier?.name || '',
      lines: lines.map(toLineForm),
    })
    setErrors((prev) => {
      const next = { ...prev }
      delete next.outsourcingOrderId
      delete next.lines
      return next
    })
  }

  function openCreate() {
    setForm(emptyForm())
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(inward: OutsourcingInward) {
    const order = orders.find((item) => item.id === inward.outsourcingOrderId)
    const orderLines = order?.lines || order?.items || []
    const lines = (inward.lines || []).map((line) => {
      const orderLine = orderLines.find((item) => item.id === line.outsourcingOrderLineId)
      const alreadyReceived = Number(orderLine?.received) || 0
      const pending = Number(orderLine?.pending) || 0
      return {
        key: line.id || genKey(),
        outsourcingOrderLineId: line.outsourcingOrderLineId,
        productNo: line.productNo || orderLine?.productNo || '',
        productName: line.productName || orderLine?.productName || '',
        subAssemblyCode: line.subAssemblyCode || orderLine?.subAssemblyCode || '',
        subAssemblyName: line.subAssemblyName || orderLine?.subAssemblyName || '',
        description: line.description || orderLine?.description || '',
        revision: line.revision || orderLine?.revision || '',
        quantityOrdered: Number(line.quantityOrdered ?? orderLine?.quantity) || 0,
        alreadyReceived,
        pending,
        originalReceived: Number(line.quantityReceived) || 0,
        quantityReceived: line.quantityReceived != null ? String(line.quantityReceived) : '',
        unit: line.unit || orderLine?.unit || '',
        requiredDate: line.requiredDate || orderLine?.requiredDate || '',
      }
    })
    setForm({
      outsourcingOrderId: inward.outsourcingOrderId,
      orderNumber: inward.orderNumber,
      supplierId: inward.supplierId || '',
      supplierName: inward.supplierName,
      dcReference: inward.dcReference || '',
      dcDate: inward.dcDate || '',
      notes: inward.notes || '',
      lines,
    })
    setErrors({})
    setEditId(inward.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(inward: OutsourcingInward) {
    openEdit(inward)
    setMode('view')
  }

  function validate() {
    const next: Errors = {}
    if (!form.outsourcingOrderId) next.outsourcingOrderId = 'Outsourcing Order is required'
    const submitted = form.lines.filter((line) => Number(line.quantityReceived) > 0)
    if (!submitted.length) {
      next.lines = 'Enter received quantity for at least one line'
    } else {
      const lineErrors: string[] = []
      for (const [index, line] of form.lines.entries()) {
        if (!line.quantityReceived) continue
        const qty = Number(line.quantityReceived)
        if (!Number.isFinite(qty) || qty <= 0) {
          lineErrors.push(`Item ${index + 1}: Quantity must be greater than zero`)
          continue
        }
        const maxReceivable = line.pending + (editId ? line.originalReceived : 0)
        if (qty > maxReceivable) {
          lineErrors.push(`Item ${index + 1}: Cannot receive more than pending ${fmtQty(maxReceivable)}`)
        }
      }
      if (lineErrors.length) next.lines = lineErrors.join('; ')
    }
    return next
  }

  async function handleSave() {
    const validation = validate()
    setErrors(validation)
    if (Object.keys(validation).length) return
    setSaving(true)
    try {
      const payload = {
        outsourcingOrderId: form.outsourcingOrderId,
        supplierId: form.supplierId || null,
        supplierName: form.supplierName,
        orderNumber: form.orderNumber,
        dcReference: form.dcReference || null,
        dcDate: form.dcDate || null,
        notes: form.notes || null,
        lines: form.lines
          .filter((line) => Number(line.quantityReceived) > 0)
          .map((line) => ({
            outsourcingOrderLineId: line.outsourcingOrderLineId,
            productNo: line.productNo || null,
            productName: line.productName || null,
            subAssemblyCode: line.subAssemblyCode || null,
            subAssemblyName: line.subAssemblyName || null,
            description: line.description || null,
            revision: line.revision || null,
            quantityOrdered: line.quantityOrdered || null,
            quantityReceived: Number(line.quantityReceived),
            unit: line.unit || null,
            requiredDate: line.requiredDate || null,
          })),
      }
      if (editId) await api.updateOutsourcingInward(editId, payload)
      else await api.createOutsourcingInward(payload)
      toast.success(editId ? 'Outsourcing inward updated' : 'Outsourcing inward created')
      setShowForm(false)
      loadData()
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to save outsourcing inward'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    await del.confirmDelete(async (id) => {
      await api.deleteOutsourcingInward(id)
      toast.success('Outsourcing inward deleted')
      loadData()
    })
  }

  function toggleGroup(key: string) {
    setExpandedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function printInward(inward: OutsourcingInward) {
    const rows = (inward.lines || []).map((line) => `<tr>
      <td>${line.productNo || '-'}<br><small>${line.productName || ''}</small></td>
      <td>${line.subAssemblyCode || '-'}<br><small>${line.subAssemblyName || ''}</small></td>
      <td>${line.description || '-'}</td>
      <td>${line.revision || '-'}</td>
      <td>${line.unit || '-'}</td>
      <td style="text-align:right">${fmtQty(line.quantityOrdered)}</td>
      <td style="text-align:right">${fmtQty(line.quantityReceived)}</td>
      <td>${line.requiredDate || '-'}</td>
    </tr>`).join('')
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(`<!DOCTYPE html><html><head><title>Outsourcing Inward - ${inward.orderNumber}</title>
      <style>
        body{font-family:Arial,Helvetica,sans-serif;padding:24px;color:#111;font-size:12px}
        h1{font-size:18px;margin:0 0 4px}.sub{color:#555;margin-bottom:16px}
        .meta{display:flex;flex-wrap:wrap;gap:8px 30px;margin-bottom:16px}.meta b{font-weight:600}
        table{width:100%;border-collapse:collapse}th,td{border:1px solid #999;padding:6px 8px;text-align:left}th{background:#eee}
        .sign{display:flex;justify-content:space-between;margin-top:50px}.sign div{width:30%;border-top:1px solid #333;text-align:center;padding-top:6px}
      </style></head><body>
      <h1>Outsourcing Inward</h1>
      <div class="sub">Goods Received Note</div>
      <div class="meta">
        <div><b>Supplier:</b> ${inward.supplierName}</div>
        <div><b>Outsourcing Order Number:</b> ${inward.orderNumber}</div>
        <div><b>DC Reference:</b> ${inward.dcReference || '-'}</div>
        <div><b>DC Date:</b> ${inward.dcDate || '-'}</div>
        <div><b>Received On:</b> ${inward.createdAt ? new Date(inward.createdAt).toLocaleDateString() : '-'}</div>
      </div>
      <table><thead><tr><th>Product</th><th>Sub Assy</th><th>Description</th><th>Rev</th><th>Unit</th><th style="text-align:right">Qty Ordered</th><th style="text-align:right">Qty Received</th><th>Required Date</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="sign"><div>Received By</div><div>Store In-charge</div><div>Verified By</div></div>
      ${docNoFooterHtml('material.outsourcing_inward')}</body></html>`)
    win.document.close()
    win.print()
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('outsourcing_inward')}</h1><p className="text-sm text-text-muted mt-0.5">Receipts against outsourcing purchase orders</p></div>
            {can('OUTSOURCING_INWARD_CREATE') && <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search supplier, order, DC..."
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
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching outsourcing inwards found' : 'No records yet. Click "Create New" to receive an outsourcing order.'}</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead><tr className="border-b border-border">
                    <th className="px-3 py-2 text-left font-medium text-text-muted w-8"></th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Order Number</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Supplier Name</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">DC Reference</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">DC Date</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Items</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Inspection</th>
                    <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                  </tr></thead>
                  <tbody className="divide-y divide-border">
                    {paged.map((inward) => {
                      const lines = inward.lines || []
                      const open = expandedKeys.has(inward.id)
                      const totalReceived = lines.reduce((sum, line) => sum + (Number(line.quantityReceived) || 0), 0)
                      const pendingInspection = lines.filter((line) => (line.inspectionStatus || 'pending') === 'pending').length
                      return (
                        <Fragment key={inward.id}>
                          <tr className={`transition-colors cursor-pointer ${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`} onClick={() => toggleGroup(inward.id)}>
                            <td className="px-3 py-2">
                              <button onClick={(event) => { event.stopPropagation(); toggleGroup(inward.id) }} className="p-1 text-text-muted hover:text-primary rounded">
                                <ChevronDown className={`w-4 h-4 transition-transform ${open ? '' : '-rotate-90'}`} />
                              </button>
                            </td>
                            <td className="px-3 py-2 text-text-primary font-medium">{inward.orderNumber}</td>
                            <td className="px-3 py-2 text-text-primary">{inward.supplierName}</td>
                            <td className="px-3 py-2 text-text-muted">{inward.dcReference || '-'}</td>
                            <td className="px-3 py-2 text-text-muted">{inward.dcDate || '-'}</td>
                            <td className="px-3 py-2"><span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium">{lines.length} item{lines.length !== 1 ? 's' : ''}</span></td>
                            <td className="px-3 py-2">
                              {lines.length === 0 ? <span className="text-text-muted">-</span> : pendingInspection > 0 ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-warning/10 text-warning text-[10px] font-medium">{pendingInspection} pending</span>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-success/10 text-success text-[10px] font-medium">Inspected</span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <div className="flex items-center justify-end gap-1" onClick={(event) => event.stopPropagation()}>
                                <button onClick={() => openView(inward)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                                {can('OUTSOURCING_INWARD_EDIT') && (
                                  <button onClick={() => openEdit(inward)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                                )}
                                <button onClick={() => printInward(inward)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Print"><Printer className="w-3.5 h-3.5" /></button>
                                {can('OUTSOURCING_INWARD_DELETE') && (
                                  <button onClick={() => del.openDeleteModal(inward.id, inward.orderNumber)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                                )}
                              </div>
                            </td>
                          </tr>
                          {open && (
                            <tr>
                              <td colSpan={8} className="px-6 py-3 bg-surface-muted">
                                {lines.length ? (
                                  <table className="w-full text-xs border border-border rounded-lg overflow-hidden">
                                    <thead><tr className="border-b border-border bg-surface">
                                      <th className="px-3 py-2 text-left font-medium text-text-muted">Product</th>
                                      <th className="px-3 py-2 text-left font-medium text-text-muted">Sub Assy</th>
                                      <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                                      <th className="px-3 py-2 text-left font-medium text-text-muted">Rev</th>
                                      <th className="px-3 py-2 text-left font-medium text-text-muted">Qty Ordered</th>
                                      <th className="px-3 py-2 text-left font-medium text-text-muted">Qty Received</th>
                                      <th className="px-3 py-2 text-left font-medium text-text-muted">Inspection</th>
                                      <th className="px-3 py-2 text-left font-medium text-text-muted">Required Date</th>
                                    </tr></thead>
                                    <tbody className="divide-y divide-border">
                                      {lines.map((line) => (
                                        <tr key={line.id}>
                                          <td className="px-3 py-2 text-text-primary">{line.productNo || '-'}<div className="text-text-muted text-[10px]">{line.productName || ''}</div></td>
                                          <td className="px-3 py-2 text-text-primary">{line.subAssemblyCode || '-'}<div className="text-text-muted text-[10px]">{line.subAssemblyName || ''}</div></td>
                                          <td className="px-3 py-2 text-text-muted">{line.description || '-'}</td>
                                          <td className="px-3 py-2 text-text-muted">{line.revision || '-'}</td>
                                          <td className="px-3 py-2 text-text-muted">{fmtQty(line.quantityOrdered)}{line.unit ? ` ${line.unit}` : ''}</td>
                                          <td className="px-3 py-2 text-text-primary font-medium">{fmtQty(line.quantityReceived)}{line.unit ? ` ${line.unit}` : ''}</td>
                                          <td className="px-3 py-2">
                                            <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium ${
                                              !line.inspectionStatus || line.inspectionStatus === 'pending' ? 'bg-warning/10 text-warning'
                                                : line.inspectionStatus === 'passed' ? 'bg-success/10 text-success'
                                                : line.inspectionStatus === 'rejected' ? 'bg-error/10 text-error'
                                                : 'bg-primary/10 text-primary'
                                            }`}>
                                              {!line.inspectionStatus || line.inspectionStatus === 'pending' ? 'Pending'
                                                : line.inspectionStatus === 'passed' ? 'Accepted'
                                                : line.inspectionStatus === 'rejected' ? 'Rejected'
                                                : 'Partial'}
                                            </span>
                                            {(line.quantityAccepted != null || line.quantityRejected != null) && (
                                              <div className="text-text-muted text-[10px] mt-0.5">Acc {fmtQty(line.quantityAccepted || 0)} / Rej {fmtQty(line.quantityRejected || 0)}</div>
                                            )}
                                          </td>
                                          <td className="px-3 py-2 text-text-muted">{line.requiredDate || '-'}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                    <tfoot><tr className="border-t border-border bg-surface-muted">
                                      <td colSpan={5} className="px-3 py-2 text-right font-medium text-text-muted">Total Received</td>
                                      <td className="px-3 py-2 text-text-primary font-bold">{fmtQty(totalReceived)}</td>
                                      <td></td>
                                      <td></td>
                                    </tr></tfoot>
                                  </table>
                                ) : <p className="text-xs text-text-muted py-2 text-center">No line items</p>}
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1) }} />
            </>
          )}
        </CardContent>
      </Card>

      <SlidePanel
        mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={mode === 'create' ? 'Add Outsourcing Inward' : mode === 'edit' ? 'Edit Outsourcing Inward' : 'Outsourcing Inward'}
        width="lg"
        footer={mode !== 'view' ? (
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            <Button loading={saving} onClick={handleSave}>Save</Button>
          </div>
        ) : undefined}
      >
        <div className="space-y-5">
          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Receipt Details</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <div className="col-span-2">
                <SearchableSelect
                  id="outsourcingInwardOrder"
                  label="Outsourcing Order *"
                  placeholder={openOrders.length ? 'Type to search approved outsourcing orders...' : 'No approved non-complete orders'}
                  options={orderOpts}
                  value={form.outsourcingOrderId}
                  onChange={handleOrderChange}
                  error={errors.outsourcingOrderId}
                  maxResults={20}
                  disabled={!!editId}
                />
              </div>
              <Input id="outsourcingInwardSupplier" label="Supplier Name" value={form.supplierName} readOnly />
              <Input id="outsourcingInwardOrderNumber" label="Order Number" value={form.orderNumber} readOnly />
              <Input id="outsourcingInwardDcRef" label="DC Reference" placeholder="e.g. DC-001" value={form.dcReference} onChange={(event) => setForm((prev) => ({ ...prev, dcReference: event.target.value }))} />
              <Input id="outsourcingInwardDcDate" label="DC Date" type="date" value={form.dcDate} onChange={(event) => setForm((prev) => ({ ...prev, dcDate: event.target.value }))} />
              <div className="col-span-2">
                <Input id="outsourcingInwardNotes" label="Notes" placeholder="Optional receipt notes" value={form.notes} onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))} />
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Items to Receive</h3>
            {errors.lines && <p className="text-sm text-error mb-2">{errors.lines}</p>}
            {form.lines.length === 0 ? (
              <p className="text-xs text-text-muted py-4 text-center border border-border rounded-lg">Select an outsourcing order to load pending lines.</p>
            ) : (
              <div className="space-y-3">
                {form.lines.map((line, index) => {
                  const maxReceivable = line.pending + (editId ? line.originalReceived : 0)
                  return (
                    <div key={line.key} className="p-3 rounded-lg border border-border bg-background/50">
                      <div className="flex items-start justify-between gap-3 mb-3">
                        <div className="text-xs font-medium text-text-primary">Item #{index + 1}: {line.subAssemblyCode || '-'}<span className="text-text-muted font-normal"> — {line.subAssemblyName || ''}</span></div>
                        <div className="text-[11px] text-text-muted whitespace-nowrap">Pending: {fmtQty(line.pending)}{line.unit ? ` ${line.unit}` : ''}</div>
                      </div>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                        <Input id={`outsourcing-inward-product-${line.key}`} label="Product" value={line.productNo ? `${line.productNo} - ${line.productName}` : '-'} readOnly />
                        <Input id={`outsourcing-inward-rev-${line.key}`} label="Revision" value={line.revision} readOnly />
                        <Input id={`outsourcing-inward-ordered-${line.key}`} label="Qty Ordered" value={fmtQty(line.quantityOrdered)} readOnly />
                        <Input id={`outsourcing-inward-already-${line.key}`} label="Already Received" value={fmtQty(line.alreadyReceived)} readOnly />
                        <Input id={`outsourcing-inward-received-${line.key}`} label="Qty Received *" type="number" min="0" step="0.0001" max={maxReceivable} value={line.quantityReceived} onChange={(event) => updateLine(line.key, event.target.value)} />
                        <Input id={`outsourcing-inward-required-${line.key}`} label="Required Date" value={line.requiredDate} readOnly />
                        <div className="col-span-2">
                          <Input id={`outsourcing-inward-desc-${line.key}`} label="Description" value={line.description} readOnly />
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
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
    </div>
  )
}
