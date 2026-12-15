'use client'

import { DocumentSeriesFooter, docNoText } from '@/lib/documentSeries'

import { useState, useMemo, useEffect } from 'react'
import { createPortal } from 'react-dom'
import * as XLSX from 'xlsx'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useQualityStore } from '@/store/qualityStore'
import { useProductionStore } from '@/store/productionStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { Eye, FileSpreadsheet, Printer, X, FileText, ClipboardCheck } from 'lucide-react'
import type { QualityPlan } from '@/types'
import { useFeatureNames } from '@/hooks/useFeatureNames'

type PlanRef = QualityPlan | null

interface ReportRow {
  key: string
  type: 'Incoming' | 'In-process' | 'Final'
  inspectionNo: string
  date: string | null
  productNo: string
  processName: string | null
  processId: string | null
  batchNumber: string | null
  serialCount: number
  checked: number
  accepted: number
  rejected: number
  result: string | null
  inspectedBy: string | null
  insp: any
  plan: PlanRef
}

interface ViewTarget {
  type: 'Incoming' | 'In-process' | 'Final'
  insp: any
  plan: PlanRef
}

const typeOpts = [
  { value: '', label: 'All Types' },
  { value: 'Incoming', label: 'Incoming' },
  { value: 'In-process', label: 'In-process' },
  { value: 'Final', label: 'Final' },
]

function typeBadgeClass(type: 'Incoming' | 'In-process' | 'Final') {
  if (type === 'Incoming') return 'bg-warning/10 text-warning'
  if (type === 'In-process') return 'bg-primary/10 text-primary'
  return 'bg-violet-500/10 text-violet-500'
}

function checkedQty(insp: { quantityChecked?: number | null; quantityInspected?: number | null }) {
  return insp.quantityChecked ?? insp.quantityInspected ?? null
}

function orderedPlanLines<T extends { sequenceNo?: number; createdAt?: string; id?: string }>(lines: T[] | null | undefined) {
  return [...(lines || [])].sort((a, b) => {
    const sequence = (a.sequenceNo ?? 0) - (b.sequenceNo ?? 0)
    if (sequence) return sequence
    const created = new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
    if (created) return created
    return String(a.id || '').localeCompare(String(b.id || ''))
  })
}

const printStyles = `
#print-root { display: none; }
@media print {
  @page { size: A4 landscape; margin: 10mm; }
  body > *:not(#print-root) { display: none !important; }
  #print-root { display: block !important; padding: 0; }
  #print-root .report-overflow { overflow: visible !important; }
  #print-root table { width: 100% !important; }
  #print-root table, #print-root tr { break-inside: auto; }
  #print-root tr { break-inside: avoid; }
  #print-root thead { display: table-header-group; }
  #print-root .report-table td, #print-root .report-table th { padding: 3px 4px !important; }
}
`

export default function DimensionReportPage() {
  const { qualityPlans, incomingInspections, inprocessInspections, finalInspections, fetchQualityPlans, fetchIncomingInspections, fetchInprocessInspections, fetchFinalInspections } = useQualityStore()
  const { batches, fetchBatches } = useProductionStore()
  const { products, fetchProducts } = useEngineeringStore()
  const { parts, fetchParts } = useEngineeringStore()
  useEffect(() => { fetchQualityPlans(); fetchIncomingInspections(); fetchInprocessInspections(); fetchFinalInspections(); fetchBatches(); fetchProducts(); fetchParts() }, [])
  const [search, setSearch] = useState('')
  const [inspType, setInspType] = useState('')
  const [selectedProductNo, setSelectedProductNo] = useState('')
  const [selectedProcessId, setSelectedProcessId] = useState('')
  const [selectedBatchNo, setSelectedBatchNo] = useState('')
  const { getName } = useFeatureNames()
  const [viewTarget, setViewTarget] = useState<ViewTarget | null>(null)

  const productOpts = [
    ...products.filter((p) => p.status !== 'Inactive').map((p) => ({ value: p.productNo, label: `[Product] ${p.productNo} - ${p.name}` })),
    ...parts.map((p) => ({ value: p.partNo, label: `[Part] ${p.partNo} - ${p.name}` })),
  ]
  const batchOpts = useMemo(() => {
    const seen = new Map<string, { value: string; label: string }>()
    for (const b of batches) {
      seen.set(b.batchNumber, { value: b.batchNumber, label: `${b.batchNumber}${b.productNo ? ` - ${b.productNo}` : ''}${b.productName ? ` (${b.productName})` : ''}${b.batchQuantity ? ` | Qty ${b.batchQuantity}` : ''}` })
    }
    for (const i of incomingInspections) {
      if (!i.orderNumber || seen.has(i.orderNumber)) continue
      seen.set(i.orderNumber, { value: i.orderNumber, label: `[Order] ${i.orderNumber}` })
    }
    return [...seen.values()]
  }, [batches, incomingInspections])
  const filterProcOpts = useMemo(() => {
    const seen = new Map<string, { value: string; label: string }>()
    for (const q of qualityPlans) {
      if (selectedProductNo && q.productPartNo !== selectedProductNo) continue
      if (!q.processId || seen.has(q.processId)) continue
      seen.set(q.processId, { value: q.processId, label: `${q.processName || q.processId} (${q.planId})` })
    }
    return [...seen.values()]
  }, [qualityPlans, selectedProductNo])

  const reportRows = useMemo(() => {
    const rows: ReportRow[] = []
    const planOf = (qpRef: string | null) => (qpRef ? qualityPlans.find((p) => p.planId === qpRef) || null : null)
    for (const i of incomingInspections) {
      const plan = planOf(i.qpRef)
      const serialCount = new Set((i.readings || []).map((r) => r.serialNumber)).size
      rows.push({
        key: `ii-${i.id}`, type: 'Incoming', inspectionNo: i.inspectionNo, date: i.date || null,
        productNo: i.partNumber || plan?.productPartNo || '', processName: plan?.processName || null,
        processId: plan?.processId || null, batchNumber: i.orderNumber || null,
        serialCount, checked: i.quantityInspected ?? 0, accepted: i.quantityAccepted ?? 0,
        rejected: i.quantityRejected ?? 0, result: i.result || null, inspectedBy: i.inspectedBy || null,
        insp: i, plan,
      })
    }
    for (const i of inprocessInspections) {
      if (i.status !== 'Completed') continue
      const plan = planOf(i.qpRef)
      const serialCount = new Set((i.readings || []).map((r) => r.serialNumber)).size
      rows.push({
        key: `ip-${i.id}`, type: 'In-process', inspectionNo: i.inspectionNo, date: i.date || null,
        productNo: i.partNumber || plan?.productPartNo || '', processName: plan?.processName || null,
        processId: plan?.processId || null, batchNumber: i.batchNumber || null,
        serialCount, checked: i.quantityChecked ?? 0, accepted: i.quantityAccepted ?? 0,
        rejected: i.quantityRejected ?? 0, result: i.result || null, inspectedBy: i.inspectedBy || null,
        insp: i, plan,
      })
    }
    for (const f of finalInspections) {
      if (f.status !== 'Completed') continue
      const plan = planOf(f.qpRef)
      const serialCount = new Set((f.readings || []).map((r) => r.serialNumber)).size
      rows.push({
        key: `fi-${f.id}`, type: 'Final', inspectionNo: f.inspectionNo, date: f.date || null,
        productNo: f.partNumber || plan?.productPartNo || '', processName: plan?.processName || null,
        processId: plan?.processId || null, batchNumber: f.workOrderBatchNumber || null,
        serialCount, checked: f.quantityInspected ?? 0, accepted: f.quantityAccepted ?? 0,
        rejected: f.quantityRejected ?? 0, result: f.result || null, inspectedBy: f.inspectedBy || null,
        insp: f, plan,
      })
    }
    return rows
  }, [qualityPlans, incomingInspections, inprocessInspections, finalInspections])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return reportRows.filter(
      (r) =>
        (!inspType || r.type === inspType) &&
        (!selectedProductNo || r.productNo === selectedProductNo) &&
        (!selectedProcessId || r.processId === selectedProcessId) &&
        (!selectedBatchNo || r.batchNumber === selectedBatchNo) &&
        (!q ||
          r.inspectionNo.toLowerCase().includes(q) ||
          r.productNo.toLowerCase().includes(q) ||
          (r.processName || '').toLowerCase().includes(q) ||
          (r.batchNumber || '').toLowerCase().includes(q))
    )
  }, [reportRows, search, inspType, selectedProductNo, selectedProcessId, selectedBatchNo])

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const serialsOf = (v: ViewTarget) => [...new Set((v.insp.readings || []).map((r: any) => r.serialNumber))]
    .sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' })) as string[]

  const buildSheet = (v: ViewTarget) => {
    const { insp, plan } = v
    const lines = orderedPlanLines(plan?.lines)
    const readings: any[] = insp.readings || []
    const serials = serialsOf(v)
    const result = insp.result || (insp.quantityRejected > 0 ? 'Rejected' : 'Accepted')
    const getReading = (s: string, lineId: string) => readings.find((r) => r.serialNumber === s && r.qualityPlanLineId === lineId)
    const isFail = (line: any, actual: string) => {
      const basic = parseFloat(line.basicDimn ?? '')
      const lo = parseFloat(line.tolLower ?? '')
      const up = parseFloat(line.tolUpper ?? '')
      const val = parseFloat(actual)
      if ([basic, lo, up, val].some((n) => Number.isNaN(n))) return false
      return val < basic + lo || val > basic + up
    }
    const aoa: any[][] = [
      ['DIMENSION REPORT'],
      [],
      ['Inspection No', insp.inspectionNo || '', 'Inspection Type', v.type],
      ['Date', insp.date ? String(insp.date).slice(0, 10) : '', 'Result', result],
      ['Product / Part', insp.partNumber || plan?.productPartNo || '', 'Process', plan?.processName || ''],
      ['Batch / Order', insp.batchNumber || insp.workOrderBatchNumber || insp.orderNumber || '', 'Quality Plan', plan?.planId || insp.qpRef || ''],
      ['Inspected By', insp.inspectedBy || '', 'Checked / Accepted / Rejected', `${checkedQty(insp) ?? ''} / ${insp.quantityAccepted ?? ''} / ${insp.quantityRejected ?? ''}`],
      [],
      ['#', 'Balloon', 'Zone', 'Dimn Desc', 'Characteristic', 'Basic', 'Tol Lower', 'Tol Upper', 'Instrument', ...serials],
    ]
    lines.forEach((line: any, idx: number) => {
      aoa.push([
        idx + 1,
        line.balloonNo || '',
        line.zone || '',
        line.dimnDesc || '',
        line.characteristic,
        line.basicDimn || '',
        line.tolLower ?? '',
        line.tolUpper ?? '',
        line.instrumentRequired || '',
        ...serials.map((s) => {
          const r = getReading(s, line.id)
          if (!r) return ''
          const fail = isFail(line, r.actualValue)
          return fail ? `${r.actualValue} FAIL` : r.actualValue
        }),
      ])
    })
    const docNo = docNoText('quality.dimension_report')
    if (docNo) aoa.push([], [docNo])
    return aoa
  }

  const exportOne = (v: ViewTarget) => {
    const wb = XLSX.utils.book_new()
    const aoa = buildSheet(v)
    const ws = XLSX.utils.aoa_to_sheet(aoa)
    ws['!cols'] = [
      { wch: 5 }, { wch: 9 }, { wch: 7 }, { wch: 28 }, { wch: 22 }, { wch: 10 },
      { wch: 10 }, { wch: 10 }, { wch: 14 }, ...serialsOf(v).map(() => ({ wch: 14 })),
    ]
    XLSX.utils.book_append_sheet(wb, ws, 'Dimension Report')
    XLSX.writeFile(wb, `${v.insp.inspectionNo || 'dimension-report'}.xlsx`)
  }

  const exportAll = () => {
    if (!filtered.length) return
    const wb = XLSX.utils.book_new()
    filtered.forEach((r) => {
      const v: ViewTarget = { type: r.type, insp: r.insp, plan: r.plan }
      const ws = XLSX.utils.aoa_to_sheet(buildSheet(v))
      XLSX.utils.book_append_sheet(wb, ws, (r.inspectionNo || 'report').slice(0, 31))
    })
    XLSX.writeFile(wb, `dimension-reports-${Date.now()}.xlsx`)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Quality</span><span>/</span><span className="text-text-primary font-medium">{getName('dimension_report')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-lg font-bold text-text-primary">{getName('dimension_report')}</h1>
              <p className="text-sm text-text-muted mt-0.5">Completed inspections are available here — view the report or export to Excel.</p>
            </div>
            <Button variant="secondary" size="sm" onClick={exportAll} disabled={!filtered.length}><FileSpreadsheet className="w-3.5 h-3.5 mr-1" />Export All ({filtered.length})</Button>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search by inspection no, product, process, batch..."
            searchValue={search}
            onSearchChange={setSearch}
            onReset={() => { setSearch(''); setInspType(''); setSelectedProductNo(''); setSelectedProcessId(''); setSelectedBatchNo('') }}
            count={filtered.length}
          >
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Product</label>
              <div className="w-56">
                <SearchableSelect
                  options={productOpts}
                  value={selectedProductNo}
                  onChange={(v) => { setSelectedProductNo(v); setSelectedProcessId(''); setSelectedBatchNo('') }}
                  placeholder="Search & select product..."
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Process</label>
              <Select className="w-56" options={[{ value: '', label: 'All Processes' }, ...filterProcOpts]} value={selectedProcessId} onChange={(e) => { setSelectedProcessId(e.target.value); setSelectedBatchNo('') }} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Batch / Order</label>
              <Select className="w-48" options={[{ value: '', label: 'All Batches / Orders' }, ...batchOpts]} value={selectedBatchNo} onChange={(e) => setSelectedBatchNo(e.target.value)} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Inspection Type</label>
              <Select className="w-40" options={typeOpts} value={inspType} onChange={(e) => setInspType(e.target.value)} />
            </div>
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search || inspType || selectedProductNo || selectedProcessId || selectedBatchNo ? 'No matching completed inspections found' : 'No completed inspections yet. Complete an incoming, in-process, or final inspection to generate its dimension report.'}</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead><tr className="border-b border-border">
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Inspection No</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Type</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Product</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Process</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Batch / Order</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Serials</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Checked / Accepted / Rejected</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Result</th>
                    <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                  </tr></thead>
                  <tbody className="divide-y divide-border">
                    {paged.map((r) => (
                      <tr key={r.key} className="hover:bg-sidebar-hover transition-colors">
                        <td className="px-3 py-2 text-text-primary font-medium">{r.inspectionNo}</td>
                        <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${typeBadgeClass(r.type)}`}>{r.type}</span></td>
                        <td className="px-3 py-2 text-text-muted">{r.date ? r.date.slice(0, 10) : '-'}</td>
                        <td className="px-3 py-2 text-text-primary">{r.productNo || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{r.processName || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{r.batchNumber || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{r.serialCount}</td>
                        <td className="px-3 py-2 text-text-muted">{r.checked} / {r.accepted} / {r.rejected}</td>
                        <td className="px-3 py-2">{r.result ? <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${r.result === 'Accepted' ? 'bg-success/10 text-success' : r.result === 'Rejected' ? 'bg-error/10 text-error' : 'bg-warning/10 text-warning'}`}>{r.result}</span> : <span className="text-text-muted">-</span>}</td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={() => setViewTarget({ type: r.type, insp: r.insp, plan: r.plan })} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="View report"><Eye className="w-3.5 h-3.5" /></button>
                            <button onClick={() => { setViewTarget({ type: r.type, insp: r.insp, plan: r.plan }); setTimeout(() => window.print(), 300) }} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Print report"><Printer className="w-3.5 h-3.5" /></button>
                            <button onClick={() => exportOne({ type: r.type, insp: r.insp, plan: r.plan })} className="p-1.5 text-text-muted hover:text-success rounded-lg hover:bg-sidebar-hover" title="Export to Excel"><FileSpreadsheet className="w-3.5 h-3.5" /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />
            </>
          )}
        </CardContent>
      </Card>

{viewTarget && (
        <div className="fixed inset-0 z-50 overflow-auto bg-black/70 flex items-center justify-center p-4">
          <div className="bg-surface shadow-xl w-full max-w-6xl rounded-xl border border-border flex flex-col max-h-[92vh]">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-primary" />
                <h2 className="text-sm font-semibold text-text-primary">Dimension Report — {viewTarget.insp.inspectionNo}</h2>
                <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${typeBadgeClass(viewTarget.type)}`}>{viewTarget.type}</span>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" onClick={() => window.print()}><Printer className="w-3.5 h-3.5 mr-1" />Print</Button>
                <Button size="sm" onClick={() => exportOne(viewTarget)}><FileSpreadsheet className="w-3.5 h-3.5 mr-1" />Export Excel</Button>
                <button onClick={() => setViewTarget(null)} className="p-1.5 text-text-muted hover:text-text-primary rounded-lg hover:bg-sidebar-hover"><X className="w-4 h-4" /></button>
              </div>
            </div>
            <div className="flex-1 overflow-auto min-h-0 p-6">
              <DimensionReportDoc target={viewTarget} serials={serialsOf(viewTarget)} />
            </div>
          </div>
        </div>
      )}

      {viewTarget && createPortal(
        <div id="print-root" className="text-xs text-text-primary">
          <DimensionReportDoc target={viewTarget} serials={serialsOf(viewTarget)} chunked />
          <DocumentSeriesFooter moduleKey="quality.dimension_report" />
        </div>,
        document.body
      )}

      <style>{printStyles}</style>
    </div>
  )
}

function DimensionReportDoc({ target, serials, chunked = false, chunkSize = 5 }: { target: ViewTarget; serials: string[]; chunked?: boolean; chunkSize?: number }) {
  const { insp, plan } = target
  const lines = orderedPlanLines(plan?.lines)
  const readings: any[] = insp.readings || []
  const fails = readings.filter((r) => r.result === 'Fail')
  const getReading = (serial: string, lineId: string) => readings.find((r) => r.serialNumber === serial && r.qualityPlanLineId === lineId)
  const isFail = (line: any, actual: string) => {
    const basic = parseFloat(line.basicDimn ?? '')
    const lo = parseFloat(line.tolLower ?? '')
    const up = parseFloat(line.tolUpper ?? '')
    const v = parseFloat(actual)
    if ([basic, lo, up, v].some((n) => Number.isNaN(n))) return false
    return v < basic + lo || v > basic + up
  }
  const result = insp.result || (insp.quantityRejected > 0 ? 'Rejected' : 'Accepted')

  const renderTable = (groupSerials: string[]) => (
    <table className="report-table w-full border-collapse">
      <thead>
        <tr className="bg-surface-muted border-b border-border">
          <th className="px-2 py-2 text-left font-medium text-text-muted">#</th>
          <th className="px-2 py-2 text-left font-medium text-text-muted">Balloon</th>
          <th className="px-2 py-2 text-left font-medium text-text-muted">Zone</th>
          <th className="px-2 py-2 text-left font-medium text-text-muted">Dimn Desc</th>
          <th className="px-2 py-2 text-left font-medium text-text-muted">Characteristic</th>
          <th className="px-2 py-2 text-left font-medium text-text-muted">Basic</th>
          <th className="px-2 py-2 text-left font-medium text-text-muted">Tol Lower</th>
          <th className="px-2 py-2 text-left font-medium text-text-muted">Tol Upper</th>
          <th className="px-2 py-2 text-left font-medium text-text-muted">Instrument</th>
          {groupSerials.map((s) => <th key={s} className="px-2 py-2 text-left font-medium text-text-muted whitespace-nowrap">{s}</th>)}
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {lines.map((line, idx) => (
          <tr key={line.id}>
            <td className="px-2 py-1.5 text-text-muted">{idx + 1}</td>
            <td className="px-2 py-1.5">{line.balloonNo || '-'}</td>
            <td className="px-2 py-1.5">{line.zone || '-'}</td>
            <td className="px-2 py-1.5 max-w-[150px]">{line.dimnDesc || '-'}</td>
            <td className="px-2 py-1.5 font-medium">{line.characteristic}</td>
            <td className="px-2 py-1.5">{line.basicDimn || '-'}</td>
            <td className="px-2 py-1.5">{line.tolLower ?? '-'}</td>
            <td className="px-2 py-1.5">{line.tolUpper ?? '-'}</td>
            <td className="px-2 py-1.5">{line.instrumentRequired || '-'}</td>
            {groupSerials.map((s) => {
              const r = getReading(s, line.id)
              if (!r) return <td key={s} className="px-2 py-1.5 text-text-muted">-</td>
              const fail = isFail(line, r.actualValue)
              return <td key={s} className="px-2 py-1.5 whitespace-nowrap"><span className={fail ? 'text-error font-semibold' : 'text-text-primary'}>{r.actualValue}</span>{fail && <span className="ml-1 text-[10px] font-medium text-error">FAIL</span>}</td>
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )

  const groups = chunked
    ? Array.from({ length: Math.ceil(serials.length / chunkSize) }, (_, i) => serials.slice(i * chunkSize, (i + 1) * chunkSize))
    : [serials]

  return (
    <div className="text-xs text-text-primary">
      <div className="text-center mb-4">
        <h1 className="text-lg font-bold">DIMENSION REPORT</h1>
        <p className="text-text-muted">Quality Inspection Record</p>
      </div>

      <div className="grid grid-cols-4 gap-x-6 gap-y-2 border border-border rounded-lg p-4 mb-4">
        <div><span className="text-text-muted">Report / Inspection No</span><div className="font-semibold">{insp.inspectionNo || '-'}</div></div>
        <div><span className="text-text-muted">Inspection Type</span><div className="font-semibold">{target.type}</div></div>
        <div><span className="text-text-muted">Date</span><div className="font-semibold">{insp.date ? String(insp.date).slice(0, 10) : '-'}</div></div>
        <div><span className="text-text-muted">Result</span><div className={`font-semibold ${result === 'Accepted' ? 'text-success' : 'text-error'}`}>{result}</div></div>
        <div><span className="text-text-muted">Product / Part</span><div className="font-semibold">{insp.partNumber || plan?.productPartNo || '-'}</div></div>
        <div><span className="text-text-muted">Process</span><div className="font-semibold">{plan?.processName || '-'}</div></div>
        <div><span className="text-text-muted">Batch / Order</span><div className="font-semibold">{insp.batchNumber || insp.workOrderBatchNumber || insp.orderNumber || '-'}</div></div>
        <div><span className="text-text-muted">Quality Plan</span><div className="font-semibold">{plan?.planId || insp.qpRef || '-'}</div></div>
        <div><span className="text-text-muted">Quantity Checked</span><div className="font-semibold">{checkedQty(insp) ?? '-'}</div></div>
        <div><span className="text-text-muted">Accepted</span><div className="font-semibold">{insp.quantityAccepted ?? '-'}</div></div>
        <div><span className="text-text-muted">Rejected</span><div className="font-semibold">{insp.quantityRejected ?? '-'}</div></div>
        <div><span className="text-text-muted">Inspected By</span><div className="font-semibold">{insp.inspectedBy || '-'}</div></div>
      </div>

      {groups.map((grp, gi) => (
        <div key={gi} className="mb-4">
          {groups.length > 1 && <div className="font-semibold mb-1.5">Serials: {grp.join(', ')}</div>}
          {chunked ? renderTable(grp) : <div className="report-overflow overflow-x-auto border border-border rounded-lg">{renderTable(grp)}</div>}
        </div>
      ))}

      {fails.length > 0 && (
        <div className="border border-error/30 rounded-lg p-3 mb-4">
          <div className="flex items-center gap-1.5 mb-2"><ClipboardCheck className="w-3.5 h-3.5 text-error" /><span className="font-semibold text-error">Rejection Remarks ({fails.length})</span></div>
          <div className="space-y-1">
            {fails.map((r, idx) => (
              <div key={idx} className="text-xs"><span className="font-medium">{r.serialNumber}</span> — {r.actualValue}{r.remarks ? <span className="text-text-muted"> : {r.remarks}</span> : null}</div>
            ))}
          </div>
        </div>
      )}

      <div className="flex justify-between mt-10 pt-2 border-t border-border">
        <div className="text-text-muted">Prepared By: <span className="text-text-primary font-medium">{insp.inspectedBy || '____________'}</span></div>
        <div className="text-text-muted">Date: <span className="text-text-primary font-medium">{insp.date ? String(insp.date).slice(0, 10) : '____________'}</span></div>
        <div className="text-text-muted">Authorized Signature: <span className="text-text-primary font-medium">____________</span></div>
      </div>
    </div>
  )
}
