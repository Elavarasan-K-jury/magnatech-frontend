'use client'

import { docNoFooterHtml } from '@/lib/documentSeries'

import { useState, useMemo, useEffect, Fragment } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { Pagination } from '@/components/ui/Pagination'
import { Printer, CheckCircle2, ChevronDown, X } from 'lucide-react'
import { fmtQty } from '@/lib/utils'
import { useMaterialStore } from '@/store/materialStore'
import { useAuthStore } from '@/store/authStore'
import { returnPurchaseInwardLines } from '@/lib/api'
import type { PurchaseInward, PurchaseInwardLine, RejectionReturn } from '@/types'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { toast } from '@/components/ui/Toast'

interface RejectedRow {
  inwardId: string
  line: PurchaseInwardLine
  supplierName: string
  orderNumber: string
  dcReference: string | null
  dcDate: string | null
  date: string
  quantityRejected: number
  quantityReturned: number
  reason: string | null
  returned: boolean
  returnRecord: RejectionReturn | null
}

interface GroupRow {
  key: string
  supplierName: string
  orderNumber: string
  dcRefs: string[]
  dates: string[]
  totalRejected: number
  rows: RejectedRow[]
}

interface PreviewRecord {
  group: GroupRow
  denote: string
  entries: { row: RejectedRow; qty: number }[]
}

const statusOpts = [
  { value: '', label: 'All Status' },
  { value: 'Pending', label: 'Pending' },
  { value: 'Returned', label: 'Returned' },
]

const fmtDate = (d: string) => new Date(d).toLocaleDateString()
const genDenote = () => `RD-${Date.now().toString().slice(-6)}`

function errorMessage(err: unknown, fallback: string) {
  const error = err as { response?: { data?: { message?: string } }; message?: string }
  return error?.response?.data?.message || error?.message || fallback
}

function getReturnDate(g: GroupRow) {
  const returnedRows = g.rows.filter((r) => r.returned)
  if (returnedRows.length === 0) return '-'
  const latest = returnedRows.reduce<Date | null>((acc, r) => {
    const dStr = r.line.returnedAt || r.returnRecord?.date
    if (!dStr) return acc
    const d = new Date(dStr)
    if (isNaN(d.getTime())) return acc
    return !acc || d > acc ? d : acc
  }, null)
  return latest ? latest.toLocaleDateString() : '-'
}

export default function RejectionReturnPage() {
  const { getName } = useFeatureNames()
  const { suppliers, materialInwards, rejectionReturns, fetchSuppliers, fetchMaterialInwards, fetchRejectionReturns } = useMaterialStore()
  const user = useAuthStore((s) => s.user)
  useEffect(() => { fetchSuppliers(); fetchMaterialInwards(); fetchRejectionReturns() }, [])
  const [search, setSearch] = useState('')
  const [supplierName, setSupplierName] = useState('')
  const [orderNumber, setOrderNumber] = useState('')
  const [status, setStatus] = useState('')
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())
  const [panel, setPanel] = useState<GroupRow | null>(null)
  const [panelQty, setPanelQty] = useState<Record<string, string>>({})
  const [panelDenote, setPanelDenote] = useState('')
  const [panelErrors, setPanelErrors] = useState<Record<string, string>>({})
  const [preview, setPreview] = useState<PreviewRecord | null>(null)
  const [saving, setSaving] = useState(false)

  const returnedByLine = useMemo(() => {
    const map = new Map<string, RejectionReturn>()
    rejectionReturns.forEach((r) => {
      if (r.purchaseInwardLineId) map.set(r.purchaseInwardLineId, r)
    })
    return map
  }, [rejectionReturns])

  const rejectedRows = useMemo<RejectedRow[]>(() => {
    const inwards = materialInwards as unknown as PurchaseInward[]
    const rows: RejectedRow[] = []
    inwards.forEach((i) => {
      ;(i.lines || []).forEach((l) => {
        const rejected = Number(l.quantityRejected) || 0
        const alreadyReturned = Number(l.quantityReturned) || 0
        if ((l.inspectionStatus === 'rejected' || l.inspectionStatus === 'partial') && rejected > 0) {
          const rr = returnedByLine.get(l.id) || null
          rows.push({
            inwardId: i.id,
            line: l,
            supplierName: i.supplierName,
            orderNumber: i.orderNumber,
            dcReference: i.dcReference,
            dcDate: i.dcDate,
            date: i.dcDate || i.createdAt,
            quantityRejected: rejected,
            quantityReturned: alreadyReturned,
            reason: l.rejectionReason || null,
            returned: alreadyReturned >= rejected,
            returnRecord: rr,
          })
        }
      })
    })
    return rows
  }, [materialInwards, returnedByLine])

  const supplierOpts = suppliers
    .filter((s) => s.isSupplierActive)
    .map((s) => ({ value: s.supplierName, label: s.supplierName }))

  const orderOpts = useMemo(() => {
    const names = new Set<string>()
    rejectedRows.forEach((r) => {
      if (!supplierName || r.supplierName === supplierName) names.add(r.orderNumber)
    })
    return Array.from(names).map((v) => ({ value: v, label: v }))
  }, [rejectedRows, supplierName])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return rejectedRows.filter(
      (r) =>
        (!supplierName || r.supplierName === supplierName) &&
        (!orderNumber || r.orderNumber === orderNumber) &&
        (!status || (status === 'Returned' ? r.returned : !r.returned)) &&
        (!q ||
          r.line.partNumber?.toLowerCase().includes(q) ||
          (r.line.description || '').toLowerCase().includes(q) ||
          (r.reason || '').toLowerCase().includes(q) ||
          (r.returnRecord?.rejectionNo || '').toLowerCase().includes(q))
    )
  }, [rejectedRows, supplierName, orderNumber, status, search])

  const groups = useMemo<GroupRow[]>(() => {
    const map = new Map<string, GroupRow>()
    filtered.forEach((r) => {
      const key = r.inwardId
      let g = map.get(key)
      if (!g) {
        g = { key, supplierName: r.supplierName, orderNumber: r.orderNumber, dcRefs: [], dates: [], totalRejected: 0, rows: [] }
        map.set(key, g)
      }
      if (r.dcReference && !g.dcRefs.includes(r.dcReference)) g.dcRefs.push(r.dcReference)
      if (r.date && !g.dates.includes(r.date)) g.dates.push(r.date)
      g.totalRejected += r.quantityRejected
      g.rows.push(r)
    })
    return Array.from(map.values())
  }, [filtered])

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(groups.length / pageSize)))
  const pagedGroups = groups.slice((safePage - 1) * pageSize, safePage * pageSize)

  function toggleGroup(key: string) {
    setExpandedKeys((prev) => {
      const n = new Set(prev)
      if (n.has(key)) n.delete(key)
      else n.add(key)
      return n
    })
  }

  function openPanel(g: GroupRow) {
    const qtyMap: Record<string, string> = {}
    g.rows.forEach((r) => {
      if (!r.returned) qtyMap[r.line.id] = String(r.quantityRejected - r.quantityReturned)
    })
    setPanel(g)
    setPanelQty(qtyMap)
    setPanelDenote('')
    setPanelErrors({})
  }

  function setPartQty(lineId: string, value: string) {
    setPanelQty((prev) => ({ ...prev, [lineId]: value }))
    setPanelErrors((prev) => { const n = { ...prev }; delete n[lineId]; return n })
  }

  function validateEntries(): { entries: { row: RejectedRow; qty: number }[] } | null {
    if (!panel) return null
    const e: Record<string, string> = {}
    const entries: { row: RejectedRow; qty: number }[] = []
    panel.rows.forEach((r) => {
      if (r.returned) return
      const qty = Number(panelQty[r.line.id])
      if (panelQty[r.line.id] === '' || !(qty > 0)) {
        e[r.line.id] = 'Quantity must be greater than 0'
        return
      }
      if (qty > r.quantityRejected - r.quantityReturned) {
        e[r.line.id] = `Cannot exceed remaining ${fmtQty(r.quantityRejected - r.quantityReturned)}`
        return
      }
      entries.push({ row: r, qty })
    })
    setPanelErrors(e)
    if (entries.length === 0) return null
    return { entries }
  }

  async function doSubmit() {
    const v = validateEntries()
    if (!v || !panel) return
    setSaving(true)
    try {
      await executeReturns(panel, v.entries)
      toast.success('Rejection return submitted successfully')
      setPanel(null)
    } catch (err: unknown) {
      console.error('Failed to submit rejection return:', err)
      toast.error(errorMessage(err, 'Failed to submit rejection return. Please try again.'))
    } finally {
      setSaving(false)
    }
  }

  function openPreview() {
    const v = validateEntries()
    if (!v || !panel) return
    setPreview({ group: panel, denote: panelDenote.trim() || genDenote(), entries: v.entries })
  }

  async function executeReturns(g: GroupRow, entries: { row: RejectedRow; qty: number }[]) {
    const byInward = new Map<string, RejectedRow[]>()
    entries.forEach(({ row }) => {
      const list = byInward.get(row.inwardId) || []
      list.push(row)
      byInward.set(row.inwardId, list)
    })
    await Promise.all(Array.from(byInward.entries()).map(async ([inwardId, rows]) => {
      const lines = rows.map((row) => {
        const entry = entries.find((x) => x.row.line.id === row.line.id)!
        return {
          purchaseInwardLineId: row.line.id,
          denote: entry ? genDenoteIfEmpty() : genDenoteIfEmpty(),
          quantityReturned: entry.qty,
          reason: row.reason || undefined,
        }
      })
      await returnPurchaseInwardLines(inwardId, {
        returnedBy: user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || (user.email || 'Store') : 'Store',
        lines,
      })
    }))
    fetchMaterialInwards()
    fetchRejectionReturns()
  }

  function genDenoteIfEmpty() {
    return panelDenote.trim() || genDenote()
  }

  async function previewSubmit() {
    if (!preview) return
    setSaving(true)
    try {
      await executeReturns(preview.group, preview.entries)
      handlePrintPdf(preview.group, preview.denote, preview.entries, new Date().toLocaleDateString())
      toast.success('Rejection return processed successfully')
      setPreview(null)
      setPanel(null)
    } catch (err: unknown) {
      console.error('Failed to process rejection return:', err)
      toast.error(errorMessage(err, 'Failed to process rejection return. Please try again.'))
    } finally {
      setSaving(false)
    }
  }

  function reprintPdf(g: GroupRow) {
    const entries = g.rows.filter((r) => r.returned).map((r) => ({ row: r, qty: r.quantityReturned }))
    const denote = g.rows.find((r) => r.returnRecord)?.returnRecord?.rejectionNo || g.rows[0]?.line.returnDenote || genDenote()
    handlePrintPdf(g, denote, entries, getReturnDate(g) === '-' ? new Date().toLocaleDateString() : getReturnDate(g))
  }

  function handlePrintPdf(g: GroupRow, denote: string, entries: { row: RejectedRow; qty: number }[], returnDate?: string) {
    const w = window.open('', '_blank', 'width=820,height=640')
    if (!w) return
    const lineRows = entries.map(({ row, qty }) => `<tr>
        <td>${row.line.partNumber || '-'}</td>
        <td>${row.line.description || '-'}</td>
        <td>${row.line.revision || '-'}</td>
        <td>${row.line.unit || '-'}</td>
        <td style="text-align:right">${fmtQty(row.quantityRejected)}</td>
        <td style="text-align:right">${fmtQty(qty)}</td>
        <td>${row.reason || '-'}</td>
      </tr>`).join('')
    w.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Rejection Return - ${denote}</title>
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
  <h1>Rejection Return</h1>
  <div class="sub">Material Return To Supplier</div>
  <div class="meta">
    <div><b>Rejection Denote:</b> ${denote}</div>
    <div><b>Returned Date:</b> ${returnDate || new Date().toLocaleDateString()}</div>
    <div><b>Supplier:</b> ${g.supplierName}</div>
    <div><b>Purchase Order:</b> ${g.orderNumber}</div>
    <div><b>DC Reference:</b> ${g.dcRefs.join(', ') || '-'}</div>
  </div>
  <table>
    <thead><tr><th>Part Number</th><th>Description</th><th>Revision</th><th>Unit</th><th style="text-align:right">Rejected Qty</th><th style="text-align:right">Returning Qty</th><th>Reason</th></tr></thead>
    <tbody>${lineRows}</tbody>
  </table>
  <div class="sign">
    <div class="line">Returned By</div>
    <div class="line">Store In-charge</div>
    <div class="line">Supplier Acknowledged</div>
  </div>
${docNoFooterHtml('material.rejection_return')}</body>
</html>`)
    w.document.close()
    w.focus()
    setTimeout(() => w.print(), 300)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Material Management</span><span>/</span><span className="text-text-primary font-medium">{getName('rejection_return')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('rejection_return')}</h1><p className="text-sm text-text-muted mt-0.5">Return quality-rejected material to supplier against purchase orders</p></div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-end gap-3 mb-3 p-3 rounded-lg border border-border bg-surface-muted">
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Supplier</label>
              <Select className="w-56" options={[{ value: '', label: 'All Suppliers' }, ...supplierOpts]} value={supplierName} onChange={(e) => { setSupplierName(e.target.value); setOrderNumber('') }} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Purchase Order</label>
              <Select className="w-56" options={[{ value: '', label: 'All Purchase Orders' }, ...orderOpts]} value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Status</label>
              <Select className="w-40" options={statusOpts} value={status} onChange={(e) => setStatus(e.target.value)} />
            </div>
            <div className="ml-auto">
              <label className="block text-[11px] font-medium text-text-muted mb-1">Search</label>
              <Input className="w-52" placeholder="Search part / reason / denote..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <div className="text-xs text-text-muted whitespace-nowrap">{filtered.length} of {rejectedRows.length} rejected</div>
          </div>

          {rejectedRows.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">No rejected material yet. Rejected quantities from QA inspection appear here automatically.</p>
          ) : groups.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">No matching rejected lines for the selected filters.</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Supplier Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Purchase Order</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">DC Reference</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Inward Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Returned Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Rejected Qty</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Lines</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {pagedGroups.map((g) => {
                    const open = expandedKeys.has(g.key)
                    const allReturned = g.rows.every((r) => r.returned)
                    return (
                      <Fragment key={g.key}>
                        <tr className="hover:bg-sidebar-hover transition-colors cursor-pointer" onClick={() => toggleGroup(g.key)}>
                          <td className="px-3 py-2">
                            <button onClick={(e) => { e.stopPropagation(); toggleGroup(g.key) }} className="p-1 text-text-muted hover:text-primary rounded"><ChevronDown className={`w-4 h-4 transition-transform ${open ? '' : '-rotate-90'}`} /></button>
                          </td>
                          <td className="px-3 py-2 text-text-primary font-medium">{g.supplierName}</td>
                          <td className="px-3 py-2 text-text-primary font-medium">{g.orderNumber}</td>
                          <td className="px-3 py-2 text-text-muted">{g.dcRefs.join(', ') || '-'}</td>
                          <td className="px-3 py-2 text-text-muted">{g.dates.map(fmtDate).join(', ') || '-'}</td>
                          <td className="px-3 py-2 text-text-muted">{allReturned ? getReturnDate(g) : '-'}</td>
                          <td className="px-3 py-2 text-text-primary font-medium">{fmtQty(g.totalRejected)}</td>
                          <td className="px-3 py-2 text-text-muted">{g.rows.length}</td>
                          <td className="px-3 py-2">
                            {allReturned ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-success/15 text-success"><CheckCircle2 className="w-3 h-3 mr-1" />Returned</span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-warning/15 text-warning">Pending</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
                              {allReturned ? (
                                <Button size="sm" variant="secondary" onClick={() => reprintPdf(g)}><Printer className="w-3.5 h-3.5 mr-1" />Print</Button>
                              ) : (
                                <Button size="sm" variant="secondary" onClick={() => openPanel(g)}><Printer className="w-3.5 h-3.5 mr-1" />Preview &amp; Print</Button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {open && (
                          <tr>
                            <td colSpan={9} className="px-6 py-3 bg-surface-muted">
                              <table className="w-full text-xs border border-border rounded-lg overflow-hidden">
                                <thead><tr className="border-b border-border bg-surface">
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Rev</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Rejected Qty</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Returned Qty</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Returned Date</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Reason</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Denote</th>
                                </tr></thead>
                                <tbody className="divide-y divide-border">
                                  {g.rows.map((r) => (
                                    <tr key={r.line.id} className="hover:bg-sidebar-hover transition-colors">
                                      <td className="px-3 py-2 text-text-primary font-medium">{r.line.partNumber || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted max-w-[180px] truncate" title={r.line.description || ''}>{r.line.description || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{r.line.revision || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{r.line.unit || '-'}</td>
                                      <td className="px-3 py-2 text-text-primary font-medium">{fmtQty(r.quantityRejected)}</td>
                                      <td className="px-3 py-2 text-text-muted">{r.quantityReturned > 0 ? fmtQty(r.quantityReturned) : '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">
                                        {r.line.returnedAt
                                          ? new Date(r.line.returnedAt).toLocaleDateString()
                                          : r.returnRecord?.date
                                            ? new Date(r.returnRecord.date).toLocaleDateString()
                                            : '-'}
                                      </td>
                                      <td className="px-3 py-2 text-text-muted max-w-[160px] truncate" title={r.reason || ''}>{r.reason || '-'}</td>
                                      <td className="px-3 py-2 text-text-primary font-medium">{r.returnRecord?.rejectionNo || r.line.returnDenote || '-'}</td>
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
            <Pagination total={groups.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} /></>
          )}
        </CardContent>
      </Card>

      <SlidePanel mode="edit"
        open={!!panel}
        onClose={() => setPanel(null)}
        title={panel ? `Rejection Return - ${panel.orderNumber}` : 'Rejection Return'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setPanel(null)}>Cancel</Button>
            <Button variant="secondary" onClick={doSubmit} loading={saving}>Submit</Button>
            <Button onClick={openPreview} loading={saving}><Printer className="w-4 h-4 mr-1" />Print &amp; Return</Button>
          </div>
        }
      >
        {panel && (
          <div className="space-y-5">
            <div>
              <h3 className="text-xs font-semibold text-text-primary mb-3">Header</h3>
              <div className="grid grid-cols-2 gap-x-4 gap-y-4">
                <Input id="rrSupplier" label="Supplier" value={panel.supplierName} readOnly />
                <Input id="rrPO" label="Purchase Order" value={panel.orderNumber} readOnly />
                <Input id="rrDC" label="DC Reference" value={panel.dcRefs.join(', ') || '-'} readOnly />
                <Input id="rrDate" label="Inward Date" value={panel.dates.map(fmtDate).join(', ') || '-'} readOnly />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-semibold text-text-primary">Parts to Return</h3>
                <span className="text-xs text-text-muted">{panel.rows.length} part(s)</span>
              </div>
              <div className="space-y-3">
                {panel.rows.map((r) => {
                  if (r.returned) {
                    return (
                      <div key={r.line.id} className="p-3 rounded-lg border border-border bg-background/50">
                        <div className="flex items-center justify-between mb-2">
                          <div className="text-xs text-text-muted font-medium">{r.line.partNumber || '-'}{r.line.revision ? ` (Rev ${r.line.revision})` : ''}</div>
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-success/15 text-success"><CheckCircle2 className="w-3 h-3 mr-1" />Returned</span>
                        </div>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                          <Input id={`rrD-${r.line.id}`} label="Description" value={r.line.description || '-'} readOnly />
                          <Input id={`rrN-${r.line.id}`} label="Denote" value={r.returnRecord?.rejectionNo || r.line.returnDenote || '-'} readOnly />
                          <Input id={`rrRQ-${r.line.id}`} label="Rejected Qty" value={fmtQty(r.quantityRejected)} readOnly />
                          <Input id={`rrRT-${r.line.id}`} label="Returned Qty" value={fmtQty(r.quantityReturned)} readOnly />
                          <div className="col-span-2"><Input id={`rrRS-${r.line.id}`} label="Reason" value={r.reason || '-'} readOnly /></div>
                        </div>
                      </div>
                    )
                  }
                  return (
                    <div key={r.line.id} className="p-3 rounded-lg border border-border bg-background/50">
                      <div className="flex items-center justify-between mb-2">
                        <div className="text-xs text-text-muted font-medium">{r.line.partNumber || '-'}{r.line.revision ? ` (Rev ${r.line.revision})` : ''}</div>
                        <button onClick={() => setPartQty(r.line.id, '')} className="p-1 text-text-muted hover:text-error rounded hover:bg-sidebar-hover" title="Clear quantity"><X className="w-3.5 h-3.5" /></button>
                      </div>
                      <div className="grid grid-cols-3 gap-x-4 gap-y-3">
                        <Input id={`rrD-${r.line.id}`} label="Description" value={r.line.description || '-'} readOnly />
                        <Input id={`rrRQ-${r.line.id}`} label="Rejected Qty" value={fmtQty(r.quantityRejected)} readOnly />
                        {r.quantityReturned > 0 && <Input id={`rrRT-${r.line.id}`} label="Returned Qty" value={fmtQty(r.quantityReturned)} readOnly />}
                        <div className="col-span-3">
                          <Input id={`rrRS-${r.line.id}`} label="Reason" value={r.reason || '-'} readOnly />
                        </div>
                        <div className="col-span-3">
                          <Input id={`rrQ-${r.line.id}`} label="Returning Quantity *" type="number" min="0" placeholder="e.g. 8" value={panelQty[r.line.id] || ''} onChange={(e) => setPartQty(r.line.id, e.target.value)} />
                          {panelErrors[r.line.id] && <p className="text-[11px] text-error mt-1">{panelErrors[r.line.id]}</p>}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-text-primary mb-3">Rejection Denote</h3>
              <div className="col-span-2">
                <Input id="rrDenote" label="Rejection Denote (shared for all parts)" placeholder="e.g. RD-001 - auto-generated if blank" value={panelDenote} onChange={(e) => setPanelDenote(e.target.value)} />
                <p className="text-[11px] text-text-muted mt-1">One denote applies to all parts in this return. Print &amp; Return generates the PDF and marks returned quantities as Returned.</p>
              </div>
            </div>
          </div>
        )}
      </SlidePanel>

      <Modal open={!!preview} onClose={() => setPreview(null)} title={`Rejection Return Preview - ${preview?.denote || ''}`} size="lg" footer={
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setPreview(null)}>Cancel</Button>
          <Button onClick={previewSubmit} loading={saving}><Printer className="w-4 h-4 mr-1" />Print &amp; Mark Returned</Button>
        </div>
      }>
        {preview && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
              <div className="text-text-primary"><span className="text-text-muted">Supplier:</span> {preview.group.supplierName}</div>
              <div className="text-text-primary"><span className="text-text-muted">Purchase Order:</span> {preview.group.orderNumber}</div>
              <div className="text-text-primary"><span className="text-text-muted">DC Reference:</span> {preview.group.dcRefs.join(', ') || '-'}</div>
              <div className="text-text-primary"><span className="text-text-muted">Inward Date:</span> {preview.group.dates.map(fmtDate).join(', ') || '-'}</div>
              <div className="text-text-primary"><span className="text-text-muted">Rejection Denote:</span> {preview.denote}</div>
              <div className="text-text-primary"><span className="text-text-muted">Return Date:</span> {new Date().toLocaleDateString()}</div>
            </div>
            <div className="overflow-x-auto border border-border rounded-lg">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border bg-background/50">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Rev</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Rejected Qty</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Returning Qty</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Reason</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {preview.entries.map(({ row, qty }, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 text-text-primary">{row.line.partNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-muted max-w-[180px] truncate" title={row.line.description || ''}>{row.line.description || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{row.line.revision || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{row.line.unit || '-'}</td>
                      <td className="px-3 py-2 text-right text-text-muted">{fmtQty(row.quantityRejected)}</td>
                      <td className="px-3 py-2 text-right text-text-primary font-medium">{fmtQty(qty)}</td>
                      <td className="px-3 py-2 text-text-muted max-w-[180px] truncate" title={row.reason || ''}>{row.reason || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-text-muted">Printing marks the returned quantities as Returned against the purchase order and opens the PDF.</p>
          </div>
        )}
      </Modal>
    </div>
  )
}
