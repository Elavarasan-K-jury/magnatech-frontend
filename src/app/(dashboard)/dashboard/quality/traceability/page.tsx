'use client'

import { docNoFooterHtml } from '@/lib/documentSeries'

import { useState, useEffect, useRef } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Search, Loader2, AlertTriangle, PackageSearch, Boxes, Factory, Database, ReceiptText, FileDown } from 'lucide-react'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { toast } from '@/components/ui/Toast'
import { fmtQty, resolveFileUrl } from '@/lib/utils'
import { getBatchTraceabilityReport, searchTraceabilityBatches, getCompany } from '@/lib/api'
import type { TraceabilityReport } from '@/types'

function SectionCard({
  n, title, subtitle, icon: Icon, count, children,
}: {
  n: number
  title: string
  subtitle?: string
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>
  count?: number
  children: React.ReactNode
}) {
  return (
    <Card>
      <CardHeader className="flex items-center gap-3">
        <div className="p-2 rounded-lg shrink-0" style={{ backgroundColor: '#daa52020' }}>
          <Icon className="w-4 h-4" style={{ color: '#daa520' }} />
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-text-primary">
            {n}. {title}
          </h2>
          {subtitle && <p className="text-xs text-text-muted mt-0.5">{subtitle}</p>}
        </div>
        {count !== undefined && (
          <span className="ml-auto shrink-0 text-[11px] font-medium px-2 py-0.5 rounded border border-border bg-sidebar-hover/50 text-text-muted">
            {count} record{count === 1 ? '' : 's'}
          </span>
        )}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

export default function TraceabilityPage() {
  const { getName } = useFeatureNames()
  const [query, setQuery] = useState('')
  const [report, setReport] = useState<TraceabilityReport | null>(null)
  const [loading, setLoading] = useState(false)
  const [notFound, setNotFound] = useState<string | null>(null)
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [open, setOpen] = useState(false)
  const [activeIdx, setActiveIdx] = useState(-1)
  const [suggLoading, setSuggLoading] = useState(false)
  const reqId = useRef(0)
  const suggIdRef = useRef(0)

  async function handleSearch(raw?: string) {
    const batch = String(raw ?? query).trim()
    if (!batch) {
      toast.error('Enter a batch / lot number to search')
      return
    }
    setQuery(batch)
    setOpen(false)
    setSuggLoading(false)
    suggIdRef.current++
    const id = ++reqId.current
    setLoading(true)
    setNotFound(null)
    setReport(null)
    try {
      const data = await getBatchTraceabilityReport(batch)
      if (id === reqId.current) setReport(data)
    } catch (err) {
      if (id !== reqId.current) return
      const status = (err as { response?: { status?: number } })?.response?.status
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (err instanceof Error ? err.message : '')
      if (status === 404) setNotFound(batch)
      else toast.error(message || 'Failed to load traceability data')
    } finally {
      if (id === reqId.current) setLoading(false)
    }
  }

  function handleQueryChange(value: string) {
    setQuery(value)
    setActiveIdx(-1)
    setSuggestions([])
    setSuggLoading(false)
    setOpen(Boolean(value.trim()))
  }

  function choose(value: string) {
    setOpen(false)
    setActiveIdx(-1)
    handleSearch(value)
  }

  function escapeHtml(v: unknown): string {
    if (v == null) return ''
    return String(v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
  }

  async function exportPdf() {
    if (!report || !ident) return
    const esc = escapeHtml
    const q = (v: unknown) => {
      const s = fmtQty(v as number)
      return s || '—'
    }
    try {
      const c = await getCompany().catch(() => null)
      const logoTag = c?.logoUrl
        ? `<img src="${esc(resolveFileUrl(c.logoUrl))}" alt="Logo" style="height:48px;object-fit:contain;margin-right:12px" />`
        : ''

      const rawRows = report.rawMaterials.length
        ? report.rawMaterials
            .map(
              (rm) => `<tr>
              <td><b>${esc(rm.componentPartNo)}</b><br><span class="dim">${esc(rm.componentPartName)}</span></td>
              <td>${esc(rm.supplierName)}</td>
              <td>${esc(rm.poNumber)}</td>
              <td>${esc(rm.inwardNumber)}</td>
              <td>${esc(rm.supplierLot)}</td>
              <td class="num">${esc(q(rm.qtyConsumed))}</td>
              <td>${esc(rm.unit)}</td>
            </tr>`
            )
            .join('')
        : '<tr><td colspan="7" class="empty">No material requirement records linked to this batch</td></tr>'

      const procRows = report.processes.length
        ? report.processes
            .map(
              (p) => `<tr>
              <td>${esc(p.routeCardNo)}</td>
              <td class="num">${esc(p.sequenceNo)}</td>
              <td>${esc(p.operation)}</td>
              <td>${esc(p.machine)}</td>
              <td>${esc(p.tooling)}</td>
              <td>${esc(p.operator)}</td>
              <td>${esc(p.operatorEmpId)}</td>
              <td>${esc(p.startTime)}</td>
              <td>${esc(p.endTime)}</td>
              <td class="num">${esc(q(p.approvedQty))}</td>
              <td class="num rej">${esc(q(p.rejectedQty))}</td>
              <td>${esc(p.inspectedBy)}</td>
            </tr>`
            )
            .join('')
        : '<tr><td colspan="12" class="empty">No route card / process records found for this batch</td></tr>'

      const logRows = report.productionLog.length
        ? report.productionLog
            .map(
              (l) => `<tr>
              <td>${esc(l.productionDate)}</td>
              <td>${esc(l.shift)}</td>
              <td>${esc(l.workOrderNumber)}</td>
              <td>${esc(l.batchNumber)}</td>
              <td>${esc(l.productCode)}</td>
              <td class="num">${esc(l.sequenceNo)}</td>
              <td>${esc(l.operation)}</td>
              <td>${esc(l.machine)}</td>
              <td>${esc(l.tooling)}</td>
              <td>${esc(l.operator)}</td>
              <td>${esc(l.operatorEmpId)}</td>
              <td class="num">${esc(q(l.qtyProcessed))}</td>
              <td class="num rej">${esc(q(l.scrap))}</td>
            </tr>`
            )
            .join('')
        : '<tr><td colspan="13" class="empty">No log entry records found for this batch</td></tr>'

      const invoices = report.salesInvoices || []
      const invoiceHeaderRows = invoices.length
        ? invoices
            .map(
              (inv) => `<tr>
              <td><b>${esc(inv.invoiceNumber)}</b></td>
              <td>${esc(inv.date || '—')}</td>
              <td>${esc(inv.customerName)}</td>
              <td>${esc(inv.poReference || '—')}</td>
              <td>${esc(inv.workOrderBatchNumber || '—')}</td>
              <td>${esc(inv.partNumberName || '—')}</td>
              <td class="num">${esc(q(inv.quantity))}</td>
              <td class="num">${esc(q(inv.totalTaxable))}</td>
              <td class="num">${esc(q(inv.totalAmount))}</td>
              <td>${esc(inv.status)}</td>
            </tr>`
            )
            .join('')
        : '<tr><td colspan="10" class="empty">No sales invoice records linked to this batch</td></tr>'

      const invoiceLines = invoices.flatMap((inv) => inv.lines || [])
      const invoiceLineRows = invoiceLines.length
        ? invoices
            .flatMap((inv) =>
              (inv.lines || []).map(
                (l) => `<tr>
              <td>${esc(inv.invoiceNumber)}</td>
              <td class="num">${esc(l.sequenceNo)}</td>
              <td>${esc(l.description)}</td>
              <td>${esc(l.hsnSac || '—')}</td>
              <td class="num">${esc(q(l.quantity))}</td>
              <td>${esc(l.unit || '—')}</td>
              <td class="num">${esc(q(l.unitPrice))}</td>
              <td class="num">${esc(q(l.taxableAmount))}</td>
              <td class="num">${esc(q(l.taxAmount))}</td>
              <td class="num">${esc(q(l.lineTotal))}</td>
            </tr>`
              )
            )
            .join('')
        : '<tr><td colspan="10" class="empty">No sales invoice line records linked to this batch</td></tr>'

      const printHtml = `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<title>Batch Traceability Report — ${esc(report.searchedBatch)}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  html, body { background: #ffffff !important; }
  body { font-family: 'Segoe UI', system-ui, sans-serif; font-size: 11px; color: #333333; padding: 24px; }
  @page { size: A4 landscape; margin: 10mm; }
  .title-bar { background: #1B2A4A; color: #ffffff; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
  .title-bar h1 { font-size: 14px; font-weight: 700; letter-spacing: 0.3px; text-transform: uppercase; }
  .title-bar .t-meta { font-size: 10px; text-align: right; line-height: 1.5; }
  .gold-rule { height: 2px; background: #D4AF37; margin-bottom: 12px; }
  .company { font-size: 18px; font-weight: 700; color: #1B2A4A; }
  .company-sub { font-size: 10px; color: #666666; margin-top: 2px; }
  .header { margin-bottom: 12px; }
  .section-title { font-size: 12px; font-weight: 700; color: #1B2A4A; margin: 14px 0 6px; padding-bottom: 4px; border-bottom: 1.5px solid #D4AF37; display: flex; justify-content: space-between; }
  .section-title .cnt { font-size: 10px; font-weight: 600; color: #666666; }
  .meta { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px 16px; padding: 10px 12px; background: #F5F5F5; border: 1px solid #e5e5e5; }
  .meta .cell { display: flex; flex-direction: column; gap: 2px; }
  .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: 0.4px; color: #666666; font-weight: 600; }
  .val { font-size: 11px; color: #222222; font-weight: 600; word-break: break-word; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .chip { font-size: 9px; border: 1px solid #ddd; background: #fafafa; padding: 3px 8px; color: #444; }
  .chip b { color: #222; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
  th { background: #F5F5F5; color: #666666; padding: 6px 8px; text-align: left; font-weight: 700; font-size: 9px; text-transform: uppercase; letter-spacing: 0.3px; border-bottom: 1px solid #ddd; }
  td { padding: 5px 8px; font-size: 10px; color: #333; border-bottom: 1px solid #e5e5e5; vertical-align: top; }
  tr:nth-child(even) td { background: #fafafa; }
  td.num, th.num { text-align: right; }
  td.rej { color: #b91c1c; }
  td.empty { text-align: center; color: #94a3b8; padding: 14px; }
  .dim { color: #777; font-size: 9px; }
  .page-break { break-before: page; page-break-before: always; }
  .sign { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 36px; }
  .sign div { border-top: 1px solid #999; padding-top: 6px; font-size: 10px; color: #666666; text-align: center; }
  .footer { margin-top: 18px; padding-top: 8px; border-top: 1.5px solid #D4AF37; display: flex; justify-content: space-between; font-size: 9px; color: #666666; }
  @media print {
    body { padding: 0; background: #fff !important; }
    .no-print { display: none !important; }
    * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  }
</style>
</head><body>
  <div class="no-print" style="text-align:right;margin-bottom:12px">
    <button onclick="window.print()" style="background:#1B2A4A;color:#fff;border:none;padding:8px 20px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600">Print / Save PDF</button>
    <button onclick="window.close()" style="background:#F5F5F5;color:#1B2A4A;border:none;padding:8px 20px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600;margin-left:8px">Close</button>
  </div>
  <div class="title-bar">
    <div style="display:flex;align-items:center;gap:12px">
      <h1>Batch Traceability Report</h1>
    </div>
    <div class="t-meta">
      <div>Batch / Lot #: <b>${esc(report.searchedBatch)}</b></div>
      <div>Generated: ${esc(new Date(report.generatedAt).toLocaleString())}</div>
    </div>
  </div>
  <div class="gold-rule"></div>
  <div class="header" style="display:flex;align-items:center;gap:14px">
    ${logoTag}
    <div>
      <div class="company">${esc(c?.name) || 'ERP'}</div>
      <div class="company-sub">${esc(c?.address) || ''}${c?.pincode ? ' - ' + esc(c.pincode) : ''}</div>
    </div>
  </div>

  <div class="section-title">1. Finished Good &amp; Production Batch Identification</div>
  <div class="meta">
    <div class="cell"><span class="lbl">FG Product Code</span><span class="val">${esc(ident.productCode)}</span></div>
    <div class="cell"><span class="lbl">Product Name / Description</span><span class="val">${esc(ident.productName)}</span></div>
    <div class="cell"><span class="lbl">Production Batch / Lot #</span><span class="val">${esc(ident.batchNumber)}</span></div>
    <div class="cell"><span class="lbl">Total Batch Quantity</span><span class="val">${esc(q(ident.batchQuantity))}</span></div>
  </div>
  <div class="chips">
    <span class="chip">Work Order: <b>${esc(ident.workOrderNumber)}</b></span>
    <span class="chip">Customer Order: <b>${esc(ident.customerOrderNumber)}</b></span>
    <span class="chip">Revision: <b>${esc(ident.revision)}</b></span>
    <span class="chip">WO Date: <b>${esc(ident.workOrderDate)}</b></span>
    <span class="chip">Route Cards: <b>${report.counts.routeCards}</b></span>
  </div>

  <div class="section-title">2. Raw Material &amp; Supplier Inbound Traceability <span class="cnt">${report.rawMaterials.length} record${report.rawMaterials.length === 1 ? '' : 's'}</span></div>
  <table>
    <thead><tr><th>Component (Material)</th><th>Supplier Name</th><th>Supplier Invoice/PO</th><th>Inward Number</th><th>Supplier Lot #</th><th class="num">Qty Consumed</th><th>UOM</th></tr></thead>
    <tbody>${rawRows}</tbody>
  </table>

  <div class="section-title">3. Process-wise Routing Shop Floor Traceability <span class="cnt">${report.processes.length} record${report.processes.length === 1 ? '' : 's'}</span></div>
  <table>
    <thead><tr><th>Route Card</th><th class="num">Seq #</th><th>Operation</th><th>Machine</th><th>Tooling</th><th>Operator</th><th>Emp ID</th><th>Start</th><th>End</th><th class="num">Approved</th><th class="num">Rejected</th><th>Inspected by</th></tr></thead>
    <tbody>${procRows}</tbody>
  </table>

  <div class="section-title">4. Continuous Master Production &amp; Routing Database <span class="cnt">${report.productionLog.length} record${report.productionLog.length === 1 ? '' : 's'}</span></div>
  <table>
    <thead><tr><th>Production Date</th><th>Shift</th><th>WO#</th><th>Batch</th><th>Product Code</th><th class="num">Seq</th><th>Operation</th><th>Machine</th><th>Tool</th><th>Operator</th><th>Emp ID</th><th class="num">Qty Processed</th><th class="num">Scrap</th></tr></thead>
    <tbody>${logRows}</tbody>
  </table>

  <div class="section-title">5. Sales Invoice <span class="cnt">${invoices.length} record${invoices.length === 1 ? '' : 's'}</span></div>
  <table>
    <thead><tr><th>Invoice #</th><th>Date</th><th>Customer</th><th>PO / Ref</th><th>WO / Batch</th><th>Part</th><th class="num">Qty</th><th class="num">Taxable</th><th class="num">Total</th><th>Status</th></tr></thead>
    <tbody>${invoiceHeaderRows}</tbody>
  </table>
  <table>
    <thead><tr><th>Invoice #</th><th class="num">Seq</th><th>Description</th><th>HSN/SAC</th><th class="num">Qty</th><th>Unit</th><th class="num">Unit Price</th><th class="num">Taxable</th><th class="num">Tax</th><th class="num">Line Total</th></tr></thead>
    <tbody>${invoiceLineRows}</tbody>
  </table>

  <div class="sign">
    <div>Prepared By</div>
    <div>Quality / Verified By</div>
    <div>Approved By</div>
  </div>

  <div class="footer">
    <span>Batch Traceability Report — ${esc(c?.name) || 'ERP'}</span>
    <span>${esc(report.searchedBatch)} | Read-only genealogy export</span>
  </div>
${docNoFooterHtml('quality.traceability')}</body></html>`

      const w = window.open('', '_blank')
      if (w) {
        w.document.write(printHtml)
        w.document.close()
      } else {
        toast.error('Popup blocked. Please allow popups to export PDF.')
      }
    } catch (err) {
      const e = err as { response?: { data?: { message?: string } }; message?: string }
      toast.error(e?.response?.data?.message || e?.message || 'Failed to export PDF')
    }
  }

  useEffect(() => {
    const term = query.trim()
    if (!term) return
    const myId = ++suggIdRef.current
    const t = setTimeout(async () => {
      if (myId !== suggIdRef.current) return
      setSuggLoading(true)
      try {
        const list = await searchTraceabilityBatches(term)
        if (myId === suggIdRef.current) setSuggestions(Array.isArray(list) ? list : [])
      } catch {
        if (myId === suggIdRef.current) setSuggestions([])
      } finally {
        if (myId === suggIdRef.current) setSuggLoading(false)
      }
    }, 300)
    return () => clearTimeout(t)
  }, [query])

  const dropdownVisible = open && (suggLoading || suggestions.length > 0)

  const ident = report?.identification
  const salesInvoices = report?.salesInvoices || []

  return (
    <div className="space-y-4">
      {/* Search */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-text-primary">{getName('traceability')}</h1>
            <p className="text-sm text-text-muted mt-0.5">
              Search a production batch / work order number for its full end-to-end genealogy (read-only)
            </p>
          </div>
          {report && (
            <Button type="button" variant="secondary" onClick={exportPdf}>
              <FileDown className="w-4 h-4 mr-2" />
              Export PDF
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <form
            id="trace-search-form"
            onSubmit={(e) => {
              e.preventDefault()
              const term = query.trim()
              const exact = suggestions.find((s) => s.toLowerCase() === term.toLowerCase())
              if (open && exact) choose(exact)
              else if (open && activeIdx >= 0 && suggestions.length > 0) choose(suggestions[activeIdx])
              else handleSearch()
            }}
            className="flex flex-col sm:flex-row sm:items-end gap-3"
          >
            <div className="relative w-full sm:max-w-md">
              <Input
                id="trace-batch"
                label="Batch / Lot #"
                value={query}
                onChange={(e) => handleQueryChange(e.target.value)}
                onFocus={() => {
                  if (query.trim() && suggestions.length > 0) setOpen(true)
                }}
                onBlur={() => setOpen(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setOpen(false)
                    return
                  }
                  if (!open || suggestions.length === 0) return
                  if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    setActiveIdx((i) => Math.min(i + 1, suggestions.length - 1))
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault()
                    setActiveIdx((i) => Math.max(i - 1, 0))
                  }
                }}
                placeholder="e.g. BT-2026-0045 or WO-77152"
                autoComplete="off"
              />
              {dropdownVisible && (
                <ul className="absolute z-30 left-0 right-0 mt-1 max-h-60 overflow-y-auto rounded-lg border border-border bg-surface shadow-lg py-1">
                  {suggLoading && suggestions.length === 0 && (
                    <li className="px-3 py-2 text-xs text-text-muted">Searching batches…</li>
                  )}
                  {suggestions.map((s, i) => (
                    <li key={s}>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => choose(s)}
                        className={`w-full text-left px-3 py-2 flex items-center justify-between gap-3 ${
                          i === activeIdx ? 'bg-sidebar-hover/50 text-primary' : 'text-text-primary hover:bg-sidebar-hover/50'
                        }`}
                      >
                        <span className="font-mono text-xs">{s}</span>
                        <span className="text-[10px] text-text-muted shrink-0">
                          {s.toUpperCase().startsWith('BT') ? 'Production Batch' : 'Work Order'}
                        </span>
                      </button>
                    </li>
                  ))}
                  {suggLoading && suggestions.length > 0 && (
                    <li className="px-3 py-1 text-[10px] text-text-muted">Updating…</li>
                  )}
                </ul>
              )}
            </div>
            <Button type="submit" variant="primary" disabled={loading}>
              {loading ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Search className="w-4 h-4 mr-2" />
              )}
              {loading ? 'Searching…' : 'Search'}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Loading */}
      {loading && (
        <Card>
          <CardContent className="py-10 flex flex-col items-center gap-3">
            <Loader2 className="w-6 h-6 animate-spin" style={{ color: '#daa520' }} />
            <p className="text-sm text-text-muted">Fetching traceability data…</p>
          </CardContent>
        </Card>
      )}

      {/* Not found */}
      {!loading && notFound && (
        <div
          className="rounded-lg border p-4 flex items-start gap-3"
          style={{ backgroundColor: '#daa52015', borderColor: '#daa52040' }}
        >
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" style={{ color: '#daa520' }} />
          <div>
            <p className="text-sm font-semibold text-text-primary">No traceability data found</p>
            <p className="text-xs text-text-muted mt-0.5">
              Batch “{notFound}” does not exist, or it has no linked work order, route card, material, or production
              records.
            </p>
          </div>
        </div>
      )}

      {/* Initial hint */}
      {!loading && !report && !notFound && (
        <Card>
          <CardContent className="py-12 flex flex-col items-center gap-3">
            <div className="p-3 rounded-lg" style={{ backgroundColor: '#daa52015' }}>
              <PackageSearch className="w-7 h-7" style={{ color: '#daa520' }} />
            </div>
            <p className="text-sm font-medium text-text-primary">Search a batch to view its traceability</p>
            <p className="text-xs text-text-muted text-center max-w-md">
              You will see the finished-good identification, raw-material and supplier inbound records, process-wise
              routing on the shop floor, and the continuous master production log for the batch.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Results */}
      {!loading && report && ident && (
        <>
          {/* 1. Identification */}
          <SectionCard
            n={1}
            title="Finished Good & Production Batch Identification"
            icon={PackageSearch}
            subtitle={`Searched: ${report.searchedBatch}`}
            count={1}
          >
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-surface-muted rounded-lg border border-border p-3">
                <p className="text-[11px] text-text-muted">FG Product Code</p>
                <p className="text-sm font-bold font-mono text-text-primary mt-1 break-all">{ident.productCode}</p>
              </div>
              <div className="bg-surface-muted rounded-lg border border-border p-3">
                <p className="text-[11px] text-text-muted">Product Name / Description</p>
                <p className="text-sm font-semibold text-text-primary mt-1">{ident.productName}</p>
              </div>
              <div className="bg-surface-muted rounded-lg border border-border p-3">
                <p className="text-[11px] text-text-muted">Production Batch / Lot #</p>
                <p className="text-sm font-bold font-mono text-text-primary mt-1">{ident.batchNumber}</p>
              </div>
              <div className="bg-surface-muted rounded-lg border border-border p-3">
                <p className="text-[11px] text-text-muted">Total Batch Quantity</p>
                <p className="text-sm font-bold text-text-primary mt-1">{fmtQty(ident.batchQuantity) || '—'}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 mt-3">
              <span className="text-[11px] px-2 py-0.5 rounded border border-border bg-sidebar-hover/50 text-text-muted">
                Work Order: <span className="font-mono text-text-primary">{ident.workOrderNumber}</span>
              </span>
              <span className="text-[11px] px-2 py-0.5 rounded border border-border bg-sidebar-hover/50 text-text-muted">
                Customer Order: <span className="font-mono text-text-primary">{ident.customerOrderNumber}</span>
              </span>
              <span className="text-[11px] px-2 py-0.5 rounded border border-border bg-sidebar-hover/50 text-text-muted">
                Revision: <span className="font-mono text-text-primary">{ident.revision}</span>
              </span>
              <span className="text-[11px] px-2 py-0.5 rounded border border-border bg-sidebar-hover/50 text-text-muted">
                WO Date: <span className="font-mono text-text-primary">{ident.workOrderDate}</span>
              </span>
              <span className="text-[11px] px-2 py-0.5 rounded border border-border bg-sidebar-hover/50 text-text-muted">
                Route Cards: <span className="font-mono text-text-primary">{report.counts.routeCards}</span>
              </span>
            </div>
          </SectionCard>

          {/* 2. Raw material & supplier inbound */}
          <SectionCard
            n={2}
            title="Raw Material & Supplier Inbound Traceability"
            icon={Boxes}
            count={report.rawMaterials.length}
          >
            {report.rawMaterials.length === 0 ? (
              <p className="text-xs text-text-muted py-4 text-center">
                No material requirement records linked to this batch
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs min-w-[820px]">
                  <thead>
                    <tr className="text-left text-text-muted border-b border-border">
                      <th className="pb-2 pr-3">Component (Material)</th>
                      <th className="pb-2 pr-3">Supplier Name</th>
                      <th className="pb-2 pr-3">Supplier Invoice/PO</th>
                      <th className="pb-2 pr-3">Inward Number</th>
                      <th className="pb-2 pr-3">Supplier Lot #</th>
                      <th className="pb-2 pr-3 text-right">Qty Consumed</th>
                      <th className="pb-2 pr-3">UOM</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.rawMaterials.map((rm) => (
                      <tr key={rm.componentPartNo} className="border-b border-border/50 hover:bg-sidebar-hover/50">
                        <td className="py-2 pr-3">
                          <span className="font-mono font-medium text-text-primary">{rm.componentPartNo}</span>
                          <span className="block text-text-muted">{rm.componentPartName}</span>
                        </td>
                        <td className="py-2 pr-3 text-text-primary">{rm.supplierName}</td>
                        <td className="py-2 pr-3 font-mono text-text-primary">{rm.poNumber}</td>
                        <td className="py-2 pr-3 font-mono text-text-primary">{rm.inwardNumber}</td>
                        <td className="py-2 pr-3 font-mono text-text-primary">{rm.supplierLot}</td>
                        <td className="py-2 pr-3 text-right font-medium text-text-primary">{fmtQty(rm.qtyConsumed)}</td>
                        <td className="py-2 pr-3 text-text-muted">{rm.unit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          {/* 3. Process-wise routing */}
          <SectionCard
            n={3}
            title="Process-wise Routing Shop Floor Traceability"
            icon={Factory}
            count={report.processes.length}
          >
            {report.processes.length === 0 ? (
              <p className="text-xs text-text-muted py-4 text-center">
                No route card / process records found for this batch
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs min-w-[1050px]">
                  <thead>
                    <tr className="text-left text-text-muted border-b border-border">
                      <th className="pb-2 pr-3">Route Card</th>
                      <th className="pb-2 pr-3">Seq #</th>
                      <th className="pb-2 pr-3">Operation</th>
                      <th className="pb-2 pr-3">Machine</th>
                      <th className="pb-2 pr-3">Tooling</th>
                      <th className="pb-2 pr-3">Operator</th>
                      <th className="pb-2 pr-3">Emp ID</th>
                      <th className="pb-2 pr-3">Start</th>
                      <th className="pb-2 pr-3">End</th>
                      <th className="pb-2 pr-3 text-right">Approved</th>
                      <th className="pb-2 pr-3 text-right">Rejected</th>
                      <th className="pb-2 pr-3">Inspected by</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.processes.map((p, i) => (
                      <tr key={`${p.routeCardNo}-${p.sequenceNo}-${i}`} className="border-b border-border/50 hover:bg-sidebar-hover/50">
                        <td className="py-2 pr-3 font-mono text-text-muted">{p.routeCardNo}</td>
                        <td className="py-2 pr-3 text-text-primary">{p.sequenceNo}</td>
                        <td className="py-2 pr-3 text-text-primary">{p.operation}</td>
                        <td className="py-2 pr-3 text-text-primary">{p.machine}</td>
                        <td className="py-2 pr-3 text-text-muted">{p.tooling}</td>
                        <td className="py-2 pr-3 text-text-primary">{p.operator}</td>
                        <td className="py-2 pr-3 font-mono text-text-primary">{p.operatorEmpId}</td>
                        <td className="py-2 pr-3 font-mono text-text-muted">{p.startTime}</td>
                        <td className="py-2 pr-3 font-mono text-text-muted">{p.endTime}</td>
                        <td className="py-2 pr-3 text-right font-medium text-text-primary">{fmtQty(p.approvedQty)}</td>
                        <td className="py-2 pr-3 text-right text-error">{fmtQty(p.rejectedQty)}</td>
                        <td className="py-2 pr-3 text-text-primary">{p.inspectedBy}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          {/* 4. Master production log */}
          <SectionCard
            n={4}
            title="Continuous Master Production & Routing Database"
            icon={Database}
            count={report.productionLog.length}
          >
            {report.productionLog.length === 0 ? (
              <p className="text-xs text-text-muted py-4 text-center">
                No log entry records found for this batch
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs min-w-[1250px]">
                  <thead>
                    <tr className="text-left text-text-muted border-b border-border">
                      <th className="pb-2 pr-3">Production Date</th>
                      <th className="pb-2 pr-3">Shift</th>
                      <th className="pb-2 pr-3">WO#</th>
                      <th className="pb-2 pr-3">Batch</th>
                      <th className="pb-2 pr-3">Product Code</th>
                      <th className="pb-2 pr-3">Seq</th>
                      <th className="pb-2 pr-3">Operation</th>
                      <th className="pb-2 pr-3">Machine</th>
                      <th className="pb-2 pr-3">Tool</th>
                      <th className="pb-2 pr-3">Operator</th>
                      <th className="pb-2 pr-3">Emp ID</th>
                      <th className="pb-2 pr-3 text-right">Qty Processed</th>
                      <th className="pb-2 pr-3 text-right">Scrap</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.productionLog.map((l, i) => (
                      <tr key={`${l.workOrderNumber}-${l.productionDate}-${i}`} className="border-b border-border/50 hover:bg-sidebar-hover/50">
                        <td className="py-2 pr-3 font-mono text-text-primary">{l.productionDate}</td>
                        <td className="py-2 pr-3 text-text-muted">{l.shift}</td>
                        <td className="py-2 pr-3 font-mono text-text-primary">{l.workOrderNumber}</td>
                        <td className="py-2 pr-3 font-mono text-text-primary">{l.batchNumber}</td>
                        <td className="py-2 pr-3 font-mono text-text-primary">{l.productCode}</td>
                        <td className="py-2 pr-3 text-text-primary">{l.sequenceNo}</td>
                        <td className="py-2 pr-3 text-text-primary">{l.operation}</td>
                        <td className="py-2 pr-3 text-text-primary">{l.machine}</td>
                        <td className="py-2 pr-3 text-text-muted">{l.tooling}</td>
                        <td className="py-2 pr-3 text-text-primary">{l.operator}</td>
                        <td className="py-2 pr-3 font-mono text-text-primary">{l.operatorEmpId}</td>
                        <td className="py-2 pr-3 text-right font-medium text-text-primary">{fmtQty(l.qtyProcessed)}</td>
                        <td className="py-2 pr-3 text-right text-error">{fmtQty(l.scrap)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          {/* 5. Sales invoices */}
          <SectionCard
            n={5}
            title="Sales Invoice"
            icon={ReceiptText}
            count={salesInvoices.length}
          >
            {salesInvoices.length === 0 ? (
              <p className="text-xs text-text-muted py-4 text-center">
                No sales invoice records linked to this batch
              </p>
            ) : (
              <div className="space-y-4">
                {salesInvoices.map((inv) => {
                  const headerTax = (Number(inv.cgst) || 0) + (Number(inv.sgst) || 0)
                    + (Number(inv.igst) || 0) + (Number(inv.cess) || 0)
                  const lineTax = (inv.lines || []).reduce((s, l) => s + (Number(l.taxAmount) || 0), 0)
                  const tax = headerTax || lineTax
                  return (
                    <div key={inv.id} className="rounded-lg border border-border overflow-hidden">
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 p-3 bg-surface-muted">
                        <div>
                          <p className="text-[11px] text-text-muted">Invoice #</p>
                          <p className="text-sm font-bold font-mono text-text-primary mt-0.5">{inv.invoiceNumber}</p>
                        </div>
                        <div>
                          <p className="text-[11px] text-text-muted">Invoice Date</p>
                          <p className="text-sm font-semibold text-text-primary mt-0.5">{inv.date || '—'}</p>
                        </div>
                        <div>
                          <p className="text-[11px] text-text-muted">Customer</p>
                          <p className="text-sm font-semibold text-text-primary mt-0.5">{inv.customerName}</p>
                        </div>
                        <div>
                          <p className="text-[11px] text-text-muted">Status</p>
                          <p className="text-sm font-semibold text-text-primary mt-0.5 capitalize">{inv.status}</p>
                        </div>
                        <div>
                          <p className="text-[11px] text-text-muted">PO / Reference</p>
                          <p className="text-sm font-mono text-text-primary mt-0.5">{inv.poReference || '—'}</p>
                        </div>
                        <div>
                          <p className="text-[11px] text-text-muted">Work Order / Batch</p>
                          <p className="text-sm font-mono text-text-primary mt-0.5">{inv.workOrderBatchNumber || '—'}</p>
                        </div>
                        <div>
                          <p className="text-[11px] text-text-muted">Part</p>
                          <p className="text-sm font-semibold text-text-primary mt-0.5">{inv.partNumberName || '—'}</p>
                        </div>
                        <div>
                          <p className="text-[11px] text-text-muted">Invoice Quantity</p>
                          <p className="text-sm font-bold text-text-primary mt-0.5">{fmtQty(inv.quantity) || '—'}</p>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 px-3 py-2 border-t border-border text-xs">
                        <span className="text-text-muted">Taxable: <span className="font-semibold text-text-primary">{fmtQty(inv.totalTaxable) || '—'}</span></span>
                        <span className="text-text-muted">Discount: <span className="font-semibold text-text-primary">{fmtQty(inv.totalDiscount) || '—'}</span></span>
                        <span className="text-text-muted">Tax: <span className="font-semibold text-text-primary">{fmtQty(tax) || '—'}</span></span>
                        <span className="text-text-muted">Total: <span className="font-semibold text-text-primary">{fmtQty(inv.totalAmount) || '—'}</span></span>
                      </div>
                      {inv.lines?.length ? (
                        <div className="overflow-x-auto border-t border-border">
                          <table className="w-full text-xs min-w-[820px]">
                            <thead>
                              <tr className="text-left text-text-muted border-b border-border">
                                <th className="px-3 py-2">Seq</th>
                                <th className="px-3 py-2">Description</th>
                                <th className="px-3 py-2">HSN/SAC</th>
                                <th className="px-3 py-2 text-right">Qty</th>
                                <th className="px-3 py-2">Unit</th>
                                <th className="px-3 py-2 text-right">Unit Price</th>
                                <th className="px-3 py-2 text-right">Taxable</th>
                                <th className="px-3 py-2 text-right">Tax</th>
                                <th className="px-3 py-2 text-right">Line Total</th>
                              </tr>
                            </thead>
                            <tbody>
                              {inv.lines.map((l) => (
                                <tr key={`${inv.id}-${l.sequenceNo}`} className="border-b border-border/50 hover:bg-sidebar-hover/50">
                                  <td className="px-3 py-2 text-text-primary">{l.sequenceNo}</td>
                                  <td className="px-3 py-2 text-text-primary">{l.description}</td>
                                  <td className="px-3 py-2 font-mono text-text-muted">{l.hsnSac || '—'}</td>
                                  <td className="px-3 py-2 text-right font-medium text-text-primary">{fmtQty(l.quantity)}</td>
                                  <td className="px-3 py-2 text-text-muted">{l.unit || '—'}</td>
                                  <td className="px-3 py-2 text-right text-text-primary">{fmtQty(l.unitPrice)}</td>
                                  <td className="px-3 py-2 text-right text-text-primary">{fmtQty(l.taxableAmount)}</td>
                                  <td className="px-3 py-2 text-right text-text-primary">{fmtQty(l.taxAmount)}</td>
                                  <td className="px-3 py-2 text-right font-semibold text-text-primary">{fmtQty(l.lineTotal)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="px-3 py-3 text-xs text-text-muted border-t border-border">No invoice line items recorded.</p>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </SectionCard>

          <p className="text-[11px] text-text-muted text-right">
            Report generated at {new Date(report.generatedAt).toLocaleString()} — read-only view
          </p>
        </>
      )}
    </div>
  )
}
