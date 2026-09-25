'use client'

import { useState, useEffect, useRef } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Search, Loader2, AlertTriangle, PackageSearch, Boxes, Factory, Database } from 'lucide-react'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { toast } from '@/components/ui/Toast'
import { fmtQty } from '@/lib/utils'
import { getBatchTraceabilityReport, searchTraceabilityBatches } from '@/lib/api'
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
                      <th className="pb-2 pr-3">Specs</th>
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
                        <td className="py-2 pr-3 text-text-muted">{l.specs}</td>
                        <td className="py-2 pr-3 text-right font-medium text-text-primary">{fmtQty(l.qtyProcessed)}</td>
                        <td className="py-2 pr-3 text-right text-error">{fmtQty(l.scrap)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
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
