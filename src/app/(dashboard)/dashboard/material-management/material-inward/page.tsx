'use client'

import { docNoFooterHtml } from '@/lib/documentSeries'

import { useState, useMemo, useEffect, Fragment } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useMaterialStore } from '@/store/materialStore'
import { useAuthStore } from '@/store/authStore'
import { Eye, Plus, Pencil, Printer, ChevronDown, X } from 'lucide-react'
import { inDateRange, fmtQty } from '@/lib/utils'
import { toast } from '@/components/ui/Toast'
import type { MaterialInwardRecord } from '@/types'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { useRouter, useSearchParams } from 'next/navigation'
import { OutsourcingInwardSection } from './OutsourcingInwardSection'

interface LineRow {
  key: string
  purchaseOrderLineId: string
  partNumber: string
  description: string
  revision: string
  quantityOrdered: string
  received: string
  rejected: string
  pending: string
  quantityReceived: string
  unit: string
  requiredDate: string
  make: string
  manufacturer: string
  heatCode: string
}

interface FormData {
  supplierId: string
  supplierName: string
  purchaseOrderId: string
  orderNumber: string
  dcReference: string
  dcDate: string
  lines: LineRow[]
}
type Errors = Partial<Record<'supplierId' | 'orderNumber' | 'lines', string>>

const genKey = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

const toLineRow = (l: { id: string; partNumber: string; description: string | null; revision: string | null; quantity: number; unit?: string | null; requiredDate: string | null; received?: number; rejected?: number; pending?: number; make?: string | null; manufacturer?: string | null; heatCode?: string | null }, qtyReceived = ''): LineRow => ({
  key: genKey(),
  purchaseOrderLineId: l.id,
  partNumber: l.partNumber,
  description: l.description || '',
  revision: l.revision || '',
  quantityOrdered: fmtQty(l.quantity),
  received: fmtQty(l.received),
  rejected: fmtQty(l.rejected),
  pending: fmtQty(l.pending),
  quantityReceived: qtyReceived,
  unit: l.unit || '',
  requiredDate: l.requiredDate || '',
  make: l.make || '',
  manufacturer: l.manufacturer || '',
  heatCode: l.heatCode || '',
})

const emptyForm: FormData = {
  supplierId: '', supplierName: '', purchaseOrderId: '', orderNumber: '',
  dcReference: '', dcDate: '', lines: [],
}

const statusBadge = (status?: string | null) => {
  const base = 'inline-flex items-center px-2 py-0.5 rounded text-xs font-medium'
  if (status === 'passed') return <span className={`${base} bg-success/10 text-success`}>Passed</span>
  if (status === 'rejected') return <span className={`${base} bg-error/10 text-error`}>Rejected</span>
  if (status === 'partial') return <span className={`${base} bg-warning/10 text-warning`}>Partial</span>
  return <span className={`${base} bg-warning/10 text-warning`}>Pending</span>
}

interface TableLine {
  purchaseOrderLineId?: string | null
  partNumber: string | null
  description: string | null
  revision: string | null
  quantityOrdered: number | null
  quantityReceived: number | null
  unit?: string | null
  quantityRejected?: number | null
  make?: string | null
  manufacturer?: string | null
  heatCode?: string | null
}

interface PreviewRecord {
  supplierName: string
  orderNumber: string
  dcReference: string | null
  dcDate: string | null
  status: string
  createdAt: string
  lines: TableLine[]
}

export default function MaterialInwardPage() {
  const can = useAuthStore((s) => s.can)
  const router = useRouter()
  const searchParams = useSearchParams()
  const canViewInHouse = can('MATERIAL_INWARD_VIEW')
  const canViewOutsourcing = can('OUTSOURCING_INWARD_VIEW')
  const [tab, setTab] = useState<'in-house' | 'outsourcing'>(() => {
    const requested = searchParams.get('tab')
    if (requested === 'outsourcing' && canViewOutsourcing) return 'outsourcing'
    if (canViewInHouse) return 'in-house'
    return 'outsourcing'
  })
  const selectTab = (next: 'in-house' | 'outsourcing') => {
    setTab(next)
    router.replace(
      next === 'outsourcing'
        ? '/dashboard/material-management/material-inward?tab=outsourcing'
        : '/dashboard/material-management/material-inward',
      { scroll: false }
    )
  }
  const { getName } = useFeatureNames()
  const { suppliers, purchaseOrders, purchaseOrderLines, materialInwards, addMaterialInward, updateMaterialInward, fetchSuppliers, fetchPurchaseOrders, fetchMaterialInwards } = useMaterialStore()
  useEffect(() => {
    if (tab !== 'in-house' || !canViewInHouse) return
    fetchSuppliers()
    fetchPurchaseOrders()
    fetchMaterialInwards()
  }, [tab, canViewInHouse, fetchSuppliers, fetchPurchaseOrders, fetchMaterialInwards])
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [viewCreatedAt, setViewCreatedAt] = useState('')
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [preview, setPreview] = useState<PreviewRecord | null>(null)
  const [previewDraft, setPreviewDraft] = useState(false)
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())
  const [selectedPartId, setSelectedPartId] = useState('')
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  const openPOs = useMemo(() => {
    return purchaseOrders.filter((po) => {
      if (po.status === 'draft') return false
      if (po.deliveryStatus === 'complete') return false
      const lines = purchaseOrderLines.filter((l) => l.purchaseOrderId === po.id)
      if (lines.length === 0) return true
      return lines.some((l) => (l.pending != null ? l.pending > 0 : true))
    })
  }, [purchaseOrders, purchaseOrderLines])
  const supplierOpts = suppliers.filter((s) => s.isSupplierActive).map((s) => ({ value: s.id, label: `${s.supplierName} (${s.supplierId})` }))
  const orderPOs = openPOs.filter((po) => po.supplierId === form.supplierId).map((po) => ({ value: po.id, label: po.poNumber }))
  const partOptions = useMemo(() => {
    const parts = purchaseOrderLines.filter(
      (l) => l.purchaseOrderId === form.purchaseOrderId && (l.pending != null ? l.pending > 0 : true)
    )
    const added = new Set(form.lines.map((l) => l.purchaseOrderLineId).filter(Boolean))
    return parts.filter((l) => !added.has(l.id)).map((l) => ({
      value: l.id,
      label: l.partNumber + (l.description ? ` - ${l.description}` : ''),
    }))
  }, [purchaseOrderLines, form.purchaseOrderId, form.lines])

  const tableRows = useMemo(() => {
    const raw = materialInwards as unknown as Array<{
      id: string; createdAt: string; supplierName: string; orderNumber: string; dcReference: string | null; dcDate: string | null;
      purchaseOrderId?: string; lines?: TableLine[]
    }>
    const map = new Map<string, { key: string; supplierName: string; orderNumber: string; purchaseOrderId: string; records: (typeof raw)[number][] }>()
    for (const m of raw) {
      const key = m.purchaseOrderId || m.orderNumber
      if (!map.has(key)) map.set(key, { key, supplierName: m.supplierName, orderNumber: m.orderNumber, purchaseOrderId: m.purchaseOrderId || '', records: [] })
      map.get(key)!.records.push(m)
    }
    return Array.from(map.values())
  }, [materialInwards])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    const applyDateFilter = dateFrom && dateTo
    return tableRows.filter((g) =>
      g.records.some((m) => {
        const lines = m.lines && m.lines.length > 0 ? m.lines : []
        return (!applyDateFilter || inDateRange(m.dcDate || m.createdAt, dateFrom, dateTo)) &&
          (!q ||
            m.supplierName.toLowerCase().includes(q) ||
            m.orderNumber.toLowerCase().includes(q) ||
            lines.some((l) => (l.partNumber || '').toLowerCase().includes(q)) ||
            lines.some((l) => ((l as { heatCode?: string | null }).heatCode || '').toLowerCase().includes(q)))
      })
    )
  }, [tableRows, search, dateFrom, dateTo])

  function groupTotals(g: (typeof tableRows)[number]) {
    const seen = new Set<string>()
    const units = new Set<string>()
    let ordered = 0
    let received = 0
    let rejected = 0
    for (const r of g.records) {
      for (const l of (r.lines && r.lines.length > 0 ? r.lines : [])) {
        const en = enrichLine(l, { createdAt: r.createdAt })
        received += en.current
        rejected += Number(l.quantityRejected) || 0
        if (l.unit) units.add(l.unit)
        const poLine = l.purchaseOrderLineId ? purchaseOrderLines.find((x) => x.id === l.purchaseOrderLineId) : undefined
        const key = l.purchaseOrderLineId || `${l.partNumber}-${l.quantityOrdered}`
        if (!seen.has(key)) {
          seen.add(key)
          ordered += Number(poLine?.quantity ?? l.quantityOrdered ?? 0) || 0
        }
      }
    }
    return { ordered, received, rejected, pending: Math.max(0, ordered - received + rejected), units: [...units] }
  }

  function unitSuffix(units: string[]) {
    if (units.length === 1) return ` ${units[0]}`
    if (units.length > 1) return ' (mixed units)'
    return ''
  }

  function toggleGroup(key: string) {
    setExpandedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function validate(): Errors {
    const e: Errors = {}
    if (!form.supplierId) e.supplierId = 'Supplier Name is required'
    if (!form.purchaseOrderId) e.orderNumber = 'Order Number is required'
    if (!form.lines.length) e.lines = 'Select a purchase order to load line items'
    else {
      const bad: string[] = []
      form.lines.forEach((l, i) => {
        const recv = parseFloat(l.quantityReceived)
        if (!l.quantityReceived || isNaN(recv) || recv <= 0) {
          bad.push(`Item ${i + 1}: Quantity Received is required`)
        } else if (l.pending && parseFloat(l.pending) > 0 && recv > parseFloat(l.pending)) {
          bad.push(`Item ${i + 1}: Received qty cannot exceed pending ${l.pending}`)
        }
      })
      if (bad.length) e.lines = bad.join('; ')
    }
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setSelectedPartId('')
    setMode('create')
    setShowForm(true)
  }

  function openEdit(item: MaterialInwardRecord) {
    setMode('edit')
    const src = item as unknown as {
      purchaseOrderId?: string; supplierId?: string | null; supplierName: string; orderNumber: string;
      dcReference: string | null; dcDate: string | null; lines?: (Partial<LineRow> & { id?: string })[]
    }
    setForm({
      supplierId: src.supplierId || '', supplierName: src.supplierName,
      purchaseOrderId: src.purchaseOrderId || '', orderNumber: src.orderNumber,
      dcReference: src.dcReference || '', dcDate: src.dcDate || '',
      lines: (src.lines || []).map((l) => ({
        key: genKey(),
        purchaseOrderLineId: l.purchaseOrderLineId || '',
        partNumber: l.partNumber || '', description: l.description || '',
        revision: l.revision || '',
        quantityOrdered: fmtQty(l.quantityOrdered),
        received: fmtQty(l.received),
        rejected: fmtQty((l as { quantityRejected?: number | null }).quantityRejected),
        pending: fmtQty(l.pending),
        quantityReceived: l.quantityReceived != null ? String(l.quantityReceived) : '',
        unit: (l as { unit?: string | null }).unit || '',
        requiredDate: l.requiredDate || '',
        make: l.make || '',
        manufacturer: l.manufacturer || '',
        heatCode: (l as { heatCode?: string | null }).heatCode || '',
      })),
    })
    setErrors({})
    setEditId(item.id)
    setViewCreatedAt(item.createdAt)
    setShowForm(true)
  }

  function openView(item: MaterialInwardRecord) {
    openEdit(item)
    setMode('view')
  }

  function handleSupplierChange(id: string) {
    const s = suppliers.find((x) => x.id === id)
    setForm((prev) => ({
      ...prev, supplierId: id, supplierName: s ? s.supplierName : '',
      purchaseOrderId: '', orderNumber: '', lines: [],
    }))
    setSelectedPartId('')
    if (errors.supplierId) setErrors((prev) => { const n = { ...prev }; delete n.supplierId; return n })
  }

  function handleOrderChange(poId: string) {
    const po = openPOs.find((x) => x.id === poId)
    if (!po) return
    setForm((prev) => ({
      ...prev,
      purchaseOrderId: poId, orderNumber: po.poNumber,
      lines: [],
    }))
    setSelectedPartId('')
    if (errors.orderNumber) setErrors((prev) => { const n = { ...prev }; delete n.orderNumber; return n })
    if (errors.lines) setErrors((prev) => { const n = { ...prev }; delete n.lines; return n })
  }

  function addPart() {
    if (!selectedPartId) return
    const poLine = purchaseOrderLines.find((x) => x.id === selectedPartId)
    if (!poLine) return
    setForm((prev) => ({ ...prev, lines: [...prev.lines, toLineRow(poLine, '')] }))
    setSelectedPartId('')
    if (errors.lines) setErrors((prev) => { const n = { ...prev }; delete n.lines; return n })
  }

  function removeLine(key: string) {
    setForm((prev) => ({ ...prev, lines: prev.lines.filter((l) => l.key !== key) }))
    if (errors.lines) setErrors((prev) => { const n = { ...prev }; delete n.lines; return n })
  }

  function updateReceivedQty(key: string, value: string) {
    setForm((prev) => ({
      ...prev,
      lines: prev.lines.map((l) => (l.key === key ? { ...l, quantityReceived: value } : l)),
    }))
    if (errors.lines) setErrors((prev) => { const n = { ...prev }; delete n.lines; return n })
  }

  function openPreview(record: PreviewRecord) {
    setPreview(record)
    setPreviewDraft(false)
  }

  function openDraftPreview() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setPreview({
      supplierName: form.supplierName, orderNumber: form.orderNumber,
      dcReference: form.dcReference, dcDate: form.dcDate,
      status: 'open', createdAt: new Date().toISOString(),
      lines: form.lines.map((l) => ({
        purchaseOrderLineId: l.purchaseOrderLineId || null,
        partNumber: l.partNumber, description: l.description, revision: l.revision,
        quantityOrdered: l.quantityOrdered ? parseFloat(l.quantityOrdered) : null,
        quantityReceived: l.quantityReceived ? parseFloat(l.quantityReceived) : null,
        unit: l.unit || null,
        heatCode: l.heatCode || null,
      })),
    })
    setPreviewDraft(true)
  }

  function formPreviewRecord(): PreviewRecord {
    return {
      supplierName: form.supplierName, orderNumber: form.orderNumber,
      dcReference: form.dcReference, dcDate: form.dcDate,
      status: 'open', createdAt: viewCreatedAt || new Date().toISOString(),
      lines: form.lines.map((l) => ({
        purchaseOrderLineId: l.purchaseOrderLineId || null,
        partNumber: l.partNumber, description: l.description, revision: l.revision,
        quantityOrdered: l.quantityOrdered ? parseFloat(l.quantityOrdered) : null,
        quantityReceived: l.quantityReceived ? parseFloat(l.quantityReceived) : null,
        unit: l.unit || null,
        heatCode: l.heatCode || null,
      })),
    }
  }

  function handlePrint(r: PreviewRecord, isDraft = false) {
    const w = window.open('', '_blank', 'width=820,height=640')
    if (!w) return
    const lineRows = r.lines.map((l) => {
      const en = enrichLine(l, { createdAt: r.createdAt, isDraft })
      const dates = en.alreadyDates.length > 0
        ? `<br><small style="color:#666">(${en.alreadyDates.map(fmtDate).join(', ')})</small>`
        : ''
      return `<tr>
        <td>${en.l.partNumber || '-'}</td>
        <td>${en.l.description || '-'}</td>
        <td>${en.l.make || '-'}</td>
        <td>${en.l.manufacturer || '-'}</td>
        <td>${en.l.heatCode || '-'}</td>
        <td>${en.l.revision || '-'}</td>
        <td>${en.l.unit || '-'}</td>
        <td style="text-align:right">${fmtQty(en.ordered)}</td>
        <td style="text-align:right">${fmtQty(en.already)}${dates}</td>
        <td style="text-align:right">${fmtQty(en.current)}</td>
        <td style="text-align:right;color:${(Number(en.l.quantityRejected) || 0) > 0 ? '#c0392b' : 'inherit'}">${fmtQty(Number(en.l.quantityRejected) || 0)}</td>
        <td style="text-align:right">${fmtQty(en.pending)}</td>
      </tr>`
    }).join('')
    w.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Material Inward - ${r.orderNumber}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; padding: 24px; color: #111; }
    h1 { font-size: 18px; margin: 0 0 4px; }
    .sub { color: #555; font-size: 12px; margin-bottom: 18px; }
    .meta { display: flex; flex-wrap: wrap; gap: 10px 40px; font-size: 13px; margin-bottom: 20px; }
    .meta b { font-weight: 600; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border: 1px solid #999; padding: 7px 10px; text-align: left; }
    th { background: #f0f0f0; }
    .sign { display: flex; justify-content: space-between; margin-top: 60px; font-size: 13px; }
    .sign div { width: 30%; }
    .sign .line { border-top: 1px solid #333; margin-top: 32px; text-align: center; padding-top: 6px; }
  </style>
</head>
<body>
  <h1>Material Inward</h1>
  <div class="sub">Goods Received Note</div>
  <div class="meta">
    <div><b>Supplier:</b> ${r.supplierName}</div>
    <div><b>Order Number:</b> ${r.orderNumber}</div>
    <div><b>DC Reference:</b> ${r.dcReference || '-'}</div>
    <div><b>DC Date:</b> ${r.dcDate || '-'}</div>
    <div><b>Received On:</b> ${r.createdAt ? new Date(r.createdAt).toLocaleDateString() : '-'}</div>
    <div><b>Status:</b> ${r.status || 'open'}</div>
  </div>
  <table>
    <thead><tr><th>Part Number</th><th>Description</th><th>Make</th><th>Manufacturer</th><th>Heat Code</th><th>Revision</th><th>Unit</th><th style="text-align:right">Qty Ordered</th><th style="text-align:right">Already Received</th><th style="text-align:right">Qty Received</th><th style="text-align:right">Rejected</th><th style="text-align:right">Pending</th></tr></thead>
    <tbody>${lineRows}</tbody>
  </table>
  <div class="sign">
    <div class="line">Received By</div>
    <div class="line">Store In-charge</div>
    <div class="line">Verified By</div>
  </div>
${docNoFooterHtml('material.material_inward')}</body>
</html>`)
    w.document.close()
    w.focus()
    setTimeout(() => w.print(), 300)
  }

  function doSave(): boolean {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return false
    const payload = {
      purchaseOrderId: form.purchaseOrderId,
      supplierId: form.supplierId || undefined,
      supplierName: form.supplierName,
      orderNumber: form.orderNumber,
      dcReference: form.dcReference || undefined,
      dcDate: form.dcDate || undefined,
      lines: form.lines.map((l) => ({
        purchaseOrderLineId: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(l.purchaseOrderLineId) ? l.purchaseOrderLineId : undefined,
        partNumber: l.partNumber || undefined,
        description: l.description || undefined,
        revision: l.revision || undefined,
        quantityOrdered: l.quantityOrdered ? parseFloat(l.quantityOrdered) : undefined,
        quantityReceived: parseFloat(l.quantityReceived),
        unit: l.unit || undefined,
        requiredDate: l.requiredDate || null,
        heatCode: l.heatCode?.trim() || undefined,
      })),
    }
    setSaving(true)
    const promise = editId
      ? updateMaterialInward(editId, payload as unknown as Partial<MaterialInwardRecord>)
      : addMaterialInward(payload as unknown as Omit<MaterialInwardRecord, 'id' | 'createdAt' | 'updatedAt'>)
    promise
      .then(() => { toast.success(editId ? 'Material inward updated' : 'Material inward created') })
      .catch((err: unknown) => {
        const message = (err as { response?: { data?: { message?: string } } } | null)?.response?.data?.message
          || (err as Error | null)?.message
          || 'Failed to save material inward'
        toast.error(message)
      })
      .finally(() => { setSaving(false) })
    return true
  }

  function submitFromPreview() {
    if (doSave()) {
      setShowForm(false)
      setPreview(null)
    }
  }

  function enrichLine(l: TableLine, asOf?: { createdAt?: string | null; isDraft?: boolean }) {
    const ordered = Number(l.quantityOrdered ?? 0) || 0
    const current = Number(l.quantityReceived ?? 0) || 0
    let already = 0
    let alreadyRejected = 0
    const alreadyDates: string[] = []
    if (l.purchaseOrderLineId) {
      const asOfMs = asOf?.isDraft ? Number.MAX_SAFE_INTEGER : asOf?.createdAt ? new Date(asOf.createdAt).getTime() : 0
      const prior = (materialInwards as unknown as Array<{
        createdAt: string; dcDate: string | null;
        lines?: TableLine[]
      }>).filter((rec) => new Date(rec.createdAt).getTime() < asOfMs)
      for (const rec of prior) {
        let recQty = 0
        let recRej = 0
        for (const ol of rec.lines || []) {
          if (ol.purchaseOrderLineId === l.purchaseOrderLineId) {
            recQty += Number(ol.quantityReceived ?? 0) || 0
            recRej += Number(ol.quantityRejected ?? 0) || 0
          }
        }
        if (recQty > 0) {
          already += recQty
          const d = rec.dcDate || rec.createdAt
          if (!alreadyDates.includes(d)) alreadyDates.push(d)
        }
        alreadyRejected += recRej
      }
    }
    const pending = Math.max(0, ordered - already + alreadyRejected - current)
    return { l, ordered, current, already, alreadyRejected, alreadyDates, pending }
  }

  const fmtDate = (d: string) => new Date(d).toLocaleDateString()

  function setVal<K extends keyof Pick<FormData, 'dcReference' | 'dcDate'>>(k: K, v: FormData[K]) {    setForm((prev) => ({ ...prev, [k]: v }))
  }

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Material Management</span><span>/</span><span className="text-text-primary font-medium">{getName('material_inward')}</span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface p-1" role="tablist" aria-label="Material inward type">
          {canViewInHouse && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'in-house'}
              onClick={() => selectTab('in-house')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${tab === 'in-house' ? 'bg-primary/10 text-primary' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'}`}
            >
              Direct Material
            </button>
          )}
          {canViewOutsourcing && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'outsourcing'}
              onClick={() => selectTab('outsourcing')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${tab === 'outsourcing' ? 'bg-primary/10 text-primary' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'}`}
            >
              Outsourcing
            </button>
          )}
        </div>
        <p className="text-xs text-text-muted">
          {tab === 'in-house' ? 'Inward receipts against purchase orders' : 'Inward receipts against outsourcing orders'}
        </p>
      </div>

      {tab === 'in-house' ? (
        <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('material_inward')}</h1><p className="text-sm text-text-muted mt-0.5">Goods received against purchase orders</p></div>
            {can('MATERIAL_INWARD_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search inward records..."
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
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching records found' : 'No records yet. Click "Create New" to add material inward.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 w-8"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Supplier Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Order Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">DC Reference</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Qty Ordered</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Qty Received</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Rejected Qty</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Pending Qty</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Receipts</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((g) => {
                    const totals = groupTotals(g)
                    const open = expandedKeys.has(g.key)
                    return (
                      <Fragment key={g.key}>
                        <tr className={`transition-colors cursor-pointer ${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`} onClick={() => toggleGroup(g.key)}>
                          <td className="px-3 py-2">
                            <button onClick={(e) => { e.stopPropagation(); toggleGroup(g.key) }} className="p-1 text-text-muted hover:text-primary rounded"><ChevronDown className={`w-4 h-4 transition-transform ${open ? '' : '-rotate-90'}`} /></button>
                          </td>
                          <td className="px-3 py-2 text-text-primary font-medium">{g.supplierName}</td>
                          <td className="px-3 py-2 text-text-primary font-medium">{g.orderNumber}</td>
                          <td className="px-3 py-2 text-text-muted">{g.records.map((r) => r.dcReference).filter(Boolean).join(', ') || '-'}</td>
                          <td className="px-3 py-2 text-text-muted">{fmtQty(totals.ordered)}{unitSuffix(totals.units)}</td>
                          <td className="px-3 py-2 text-text-muted">{fmtQty(totals.received)}{unitSuffix(totals.units)}</td>
                          <td className={`px-3 py-2 ${totals.rejected > 0 ? 'text-error font-medium' : 'text-text-muted'}`}>{fmtQty(totals.rejected)}{unitSuffix(totals.units)}</td>
                          <td className="px-3 py-2 text-text-muted">{fmtQty(totals.pending)}{unitSuffix(totals.units)}</td>
                          <td className="px-3 py-2 text-text-muted">{g.records.length}</td>
                        </tr>
                        {open && (
                          <tr>
                            <td colSpan={9} className="px-6 py-3 bg-surface-muted">
                              <table className="w-full text-xs border border-border rounded-lg overflow-hidden">
                                <thead><tr className="border-b border-border bg-surface">
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">DC Reference</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Received On</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Make</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Manufacturer</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Heat Code</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Already Received</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Qty Received</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Pending</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Inspection</th>
                                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                                </tr></thead>
                                <tbody className="divide-y divide-border">
                                  {g.records.flatMap((m) => {
                                    const lines = m.lines && m.lines.length > 0 ? m.lines : []
                                    return lines.length > 0 ? lines.map((l, li) => {
                                      const en = enrichLine(l, { createdAt: m.createdAt })
                                      return (
                                        <tr key={`${m.id}-${li}`}>
                                          <td className="px-3 py-2 text-text-muted">{m.dcReference || '-'}</td>
                                          <td className="px-3 py-2 text-text-muted">{fmtDate(m.createdAt)}</td>
                                          <td className="px-3 py-2 text-text-primary">{l.partNumber || '-'}</td>
                                          <td className="px-3 py-2 text-text-muted">{l.description || '-'}</td>
                                          <td className="px-3 py-2 text-text-muted">{l.make || '-'}</td>
                                          <td className="px-3 py-2 text-text-muted">{l.manufacturer || '-'}</td>
                                          <td className="px-3 py-2 text-text-primary">{(l as { heatCode?: string | null }).heatCode || '-'}</td>
                                          <td className="px-3 py-2 text-text-muted">
                                            {fmtQty(en.already)}{l.unit ? ` ${l.unit}` : ''}
                                            {en.alreadyDates.length > 0 && (
                                              <span className="block text-[10px] text-text-muted/70">({en.alreadyDates.map(fmtDate).join(', ')})</span>
                                            )}
                                          </td>
                                          <td className="px-3 py-2 text-text-primary font-medium">{fmtQty(en.current)}{l.unit ? ` ${l.unit}` : ''}</td>
                                          <td className="px-3 py-2 text-text-muted">{fmtQty(en.pending)}{l.unit ? ` ${l.unit}` : ''}</td>
                                          <td className="px-3 py-2">
                                            {statusBadge((l as { inspectionStatus?: string | null }).inspectionStatus)}
                                            {((l as { quantityAccepted?: number | null }).quantityAccepted != null) && (
                                              <span className="block text-[10px] text-text-muted/70 mt-0.5">Accepted {fmtQty((l as { quantityAccepted?: number | null }).quantityAccepted)}{l.unit ? ` ${l.unit}` : ''}</span>
                                            )}
                                            {(l.quantityRejected ?? 0) > 0 && (
                                              <span className="block text-[10px] text-error mt-0.5">Rejected {fmtQty(l.quantityRejected)}{l.unit ? ` ${l.unit}` : ''}</span>
                                            )}
                                          </td>
                                          <td className="px-3 py-2 text-right">
                                            <div className="flex items-center justify-end gap-1">
                                              <button onClick={() => openPreview({ supplierName: m.supplierName, orderNumber: m.orderNumber, dcReference: m.dcReference, dcDate: m.dcDate, status: (m as { status?: string }).status || 'open', createdAt: m.createdAt, lines: m.lines || [] })} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                                              {can('MATERIAL_INWARD_EDIT') && (
                                                <button onClick={() => openEdit(m as unknown as MaterialInwardRecord)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                                              )}
                                              <button onClick={() => handlePrint({ supplierName: m.supplierName, orderNumber: m.orderNumber, dcReference: m.dcReference, dcDate: m.dcDate, status: (m as { status?: string }).status || 'open', createdAt: m.createdAt, lines: m.lines || [] })} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Print"><Printer className="w-3.5 h-3.5" /></button>
                                            </div>
                                          </td>
                                        </tr>
                                      )
                                    }) : (
                                      <tr>
                                        <td className="px-3 py-2 text-text-muted">{m.dcReference || '-'}</td>
                                        <td className="px-3 py-2 text-text-muted">{fmtDate(m.createdAt)}</td>
                                        <td colSpan={8} className="px-3 py-2 text-center text-text-muted">No line items</td>
                                      </tr>
                                    )
                                  })}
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
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} /></>
          )}
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Material Inward' : 'Add Material Inward'}
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode === 'view' ? (
              <Button onClick={() => handlePrint(formPreviewRecord())}><Printer className="w-4 h-4 mr-1" />Print</Button>
            ) : (
              <Button onClick={openDraftPreview} loading={saving}>{editId ? 'Update' : 'Submit'}</Button>
            )}
          </div>
        }
      >
        <div className="space-y-5">
          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Header</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <div className="col-span-2">
                <SearchableSelect
                  id="miSupplier"
                  label="Supplier Name *"
                  placeholder={suppliers.length > 0 ? 'Only suppliers with open orders are listed' : 'No suppliers yet'}
                  options={supplierOpts}
                  value={form.supplierId}
                  onChange={handleSupplierChange}
                  error={errors.supplierId}
                  disabled={mode === 'view' || mode === 'edit' || !!editId}
                  maxResults={20}
                />
              </div>
              <div className="col-span-2">
                <SearchableSelect
                  id="miOrderNo"
                  label="Order Number *"
                  placeholder={form.supplierId ? 'Select an open purchase order / type to search...' : 'Select a supplier first'}
                  options={orderPOs}
                  value={form.purchaseOrderId}
                  onChange={handleOrderChange}
                  error={errors.orderNumber}
                  disabled={mode === 'view' || mode === 'edit' || !!editId || !form.supplierId}
                  maxResults={20}
                />
              </div>
              <Input id="miDCRef" label="DC Reference" placeholder="e.g. DC-001" value={form.dcReference} onChange={(e) => setVal('dcReference', e.target.value)} disabled={mode === 'view'} />
              <Input id="miDCDate" label="DC Date" type="date" value={form.dcDate} onChange={(e) => setVal('dcDate', e.target.value)} disabled={mode === 'view'} />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-text-primary">Line Items</h3>
              <span className="text-xs text-text-muted">{form.lines.length > 0 ? `${form.lines.length} part(s)` : ''}</span>
            </div>
            {mode === 'create' && form.purchaseOrderId && (
              <div className="flex items-end gap-2 mb-3">
                <div className="flex-1">
                  <SearchableSelect
                    id="miPart"
                    label="Part Number *"
                    placeholder={partOptions.length > 0 ? 'Type to search parts...' : 'No pending parts on this order'}
                    options={partOptions}
                    value={selectedPartId}
                    onChange={(val) => setSelectedPartId(val)}
                    disabled={partOptions.length === 0}
                    maxResults={50}
                  />
                </div>
                <Button size="sm" onClick={addPart} disabled={!selectedPartId}><Plus className="w-3.5 h-3.5 mr-1" />Add Part</Button>
              </div>
            )}
            {errors.lines && <p className="text-sm text-error mb-2">{errors.lines}</p>}
            {form.lines.length === 0 ? (
              <p className="text-xs text-text-muted text-center py-6 border border-dashed border-border rounded-lg bg-background/40">
                {mode === 'create'
                  ? 'Select the order, then choose the part(s) received from the dropdown above and enter quantities.'
                  : 'No line items recorded.'}
              </p>
            ) : (
              <div className="space-y-3">
                {form.lines.map((line, idx) => (
                  <div key={line.key} className="p-3 rounded-lg border border-border bg-background/50">
                    <div className="flex items-center justify-between mb-2">
                      <div className="text-xs text-text-muted font-medium">Item #{idx + 1}</div>
                      {mode !== 'view' && (
                        <button onClick={() => removeLine(line.key)} className="p-1 text-text-muted hover:text-error rounded hover:bg-sidebar-hover" title="Remove part"><X className="w-3.5 h-3.5" /></button>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-x-4 gap-y-3">
                      <Input id={`in-part-${line.key}`} label="Part Number" value={line.partNumber} readOnly />
                      <Input id={`in-desc-${line.key}`} label="Description" value={line.description} readOnly />
                      <Input id={`in-rev-${line.key}`} label="Revision" value={line.revision} readOnly />
                      <Input id={`in-make-${line.key}`} label="Make (from PO)" value={line.make || '-'} readOnly />
                      <Input id={`in-mfr-${line.key}`} label="Manufacturer (from PO)" value={line.manufacturer || '-'} readOnly />
                      <Input id={`in-qtyord-${line.key}`} label={`Ordered Qty${line.unit ? ` (${line.unit})` : ''}`} value={line.quantityOrdered} readOnly />
                      <Input id={`in-recv-${line.key}`} label={`Already Received${line.unit ? ` (${line.unit})` : ''}`} value={line.received} readOnly />
                      <Input id={`in-rej-${line.key}`} label={`Rejected (to re-supply)${line.unit ? ` (${line.unit})` : ''}`} value={line.rejected} readOnly />
                      <Input id={`in-pending-${line.key}`} label={`Pending Qty${line.unit ? ` (${line.unit})` : ''}`} value={line.pending} readOnly />
                      <Input
                        id={`in-heat-${line.key}`}
                        label="Heat Code"
                        placeholder="e.g. H-12345"
                        value={line.heatCode}
                        onChange={(e) => setForm((prev) => ({ ...prev, lines: prev.lines.map((l) => (l.key === line.key ? { ...l, heatCode: e.target.value } : l)) }))}
                        disabled={mode === 'view'}
                      />
                      <div>
                        <Input
                          id={`in-qtyrecv-${line.key}`}
                          label={`Current Receiving *${line.unit ? ` (${line.unit})` : ''}`}
                          type="number"
                          step="0.0001"
                          min="0"
                          placeholder="e.g. 40"
                          value={line.quantityReceived}
                          onChange={(e) => updateReceivedQty(line.key, e.target.value)}
                          disabled={mode === 'view'}
                        />
                        {line.pending && parseFloat(line.pending) > 0 && (
                          <p className="text-[10px] text-text-muted mt-1">Max {fmtQty(line.pending)}{line.unit ? ` ${line.unit}` : ''} can be received now</p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </SlidePanel>

      <Modal open={!!preview} onClose={() => setPreview(null)} title={`Material Inward Preview - ${preview?.orderNumber || ''}`} size="lg" footer={
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setPreview(null)}>Close</Button>
          {previewDraft && <Button onClick={submitFromPreview} loading={saving}>Submit</Button>}
          <Button onClick={() => preview && handlePrint(preview, previewDraft)}><Printer className="w-4 h-4 mr-1" />Print</Button>
        </div>
      }>
        {preview && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
              <div className="text-text-primary"><span className="text-text-muted">Supplier:</span> {preview.supplierName}</div>
              <div className="text-text-primary"><span className="text-text-muted">Order Number:</span> {preview.orderNumber}</div>
              <div className="text-text-primary"><span className="text-text-muted">DC Reference:</span> {preview.dcReference || '-'}</div>
              <div className="text-text-primary"><span className="text-text-muted">DC Date:</span> {preview.dcDate || '-'}</div>
              <div className="text-text-primary"><span className="text-text-muted">Received On:</span> {preview.createdAt ? new Date(preview.createdAt).toLocaleDateString() : '-'}</div>
              <div className="text-text-primary"><span className="text-text-muted">Status:</span> {preview.status}</div>
            </div>
            <div className="overflow-x-auto border border-border rounded-lg">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border bg-background/50">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Heat Code</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Qty Ordered</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Already Received</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Qty Received</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Rejected</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Pending</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {preview.lines.map((l, idx) => {
                    const en = enrichLine(l, { createdAt: preview.createdAt, isDraft: previewDraft })
                    return (
                      <tr key={idx}>
                        <td className="px-3 py-2 text-text-primary">{l.partNumber || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{l.description || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{l.revision || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{l.unit || '-'}</td>
                        <td className="px-3 py-2 text-text-primary">{l.heatCode || '-'}</td>
                        <td className="px-3 py-2 text-right text-text-muted">{fmtQty(en.ordered)}</td>
                        <td className="px-3 py-2 text-right text-text-muted">
                          {fmtQty(en.already)}
                          {en.alreadyDates.length > 0 && (
                            <span className="block text-[10px] text-text-muted/70">({en.alreadyDates.map(fmtDate).join(', ')})</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right text-text-primary font-medium">{fmtQty(en.current)}</td>
                        <td className={`px-3 py-2 text-right ${Number(l.quantityRejected) > 0 ? 'text-error font-medium' : 'text-text-muted'}`}>{fmtQty(Number(l.quantityRejected) || 0)}</td>
                        <td className="px-3 py-2 text-right text-text-muted">{fmtQty(en.pending)}</td>
                      </tr>
                    )
                  })}
                  {preview.lines.length === 0 && (
                    <tr><td colSpan={10} className="px-3 py-4 text-center text-text-muted">No line items</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
        </>
      ) : (
        <OutsourcingInwardSection />
      )}
    </div>
  )
}