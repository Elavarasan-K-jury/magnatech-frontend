'use client'

import { useState, useMemo, useEffect, Fragment } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Select } from '@/components/ui/Select'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useProductionStore } from '@/store/productionStore'
import { getRouteCards, getProductionBatches, getMaterialRequirements, getMaterialIssues, getMaterialReturns, getStockRegister, withPickerFallback, getRouteCardOptions, getProductionBatchOptions, getMaterialRequirementOptions, getStockRegisterOptions } from '@/lib/api'
import { AlertTriangle, CheckCircle2, ChevronDown, Package, Factory, Layers, Clock } from 'lucide-react'
import { inDateRange, fmtQty } from '@/lib/utils'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import type { RouteCard, ProductionBatch, MaterialRequirement, MaterialIssue, MaterialReturn, StockRegister } from '@/types'

interface WIPItem {
  routeCard: RouteCard
  batch: ProductionBatch | null
  materials: MaterialRequirement[]
  materialIssues: MaterialIssue[]
  materialReturns: MaterialReturn[]
  stockMap: Map<string, StockRegister>
  allMaterialsIssued: boolean
  producedSoFar: number
  remaining: number | null
  allOpsCompleted: boolean
  progressPct: number
}

const fmtDate = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }) : '-')

export default function WIPPage() {
  const { getName } = useFeatureNames()
  const { logEntries, fetchLogEntries } = useProductionStore()

  const [routeCards, setRouteCards] = useState<RouteCard[]>([])
  const [batches, setBatches] = useState<ProductionBatch[]>([])
  const [materialReqs, setMaterialReqs] = useState<MaterialRequirement[]>([])
  const [materialIssues, setMaterialIssues] = useState<MaterialIssue[]>([])
  const [materialReturns, setMaterialReturns] = useState<MaterialReturn[]>([])
  const [stockRegister, setStockRegister] = useState<StockRegister[]>([])
  const [loading, setLoading] = useState(true)

  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())

  useEffect(() => {
    Promise.all([
      withPickerFallback(getRouteCards({ limit: '500' }), getRouteCardOptions as unknown as () => Promise<RouteCard[]>).then((rows) => setRouteCards(rows)),
      withPickerFallback(getProductionBatches({ limit: '500' }), getProductionBatchOptions as unknown as () => Promise<ProductionBatch[]>).then((rows) => setBatches(rows)),
      withPickerFallback(getMaterialRequirements({ limit: '500' }), getMaterialRequirementOptions as unknown as () => Promise<MaterialRequirement[]>).then((rows) => setMaterialReqs(rows)),
      getMaterialIssues({ limit: '1000' }).then((r) => setMaterialIssues(r.data)).catch(() => {}),
      getMaterialReturns({ limit: '1000' }).then((r) => setMaterialReturns(r.data)).catch(() => {}),
      withPickerFallback(getStockRegister({ limit: '1000' }), getStockRegisterOptions as unknown as () => Promise<StockRegister[]>).then((rows) => setStockRegister(rows)),
      fetchLogEntries(),
    ]).catch(() => {}).finally(() => setLoading(false))
  }, [])

  const stockMap = useMemo(() => {
    const m = new Map<string, StockRegister>()
    for (const s of stockRegister) m.set(s.partNumber, s)
    return m
  }, [stockRegister])

  const wipItems = useMemo<WIPItem[]>(() => {
    const activeCards = routeCards.filter((r) => r.status !== 'Completed' && r.status !== 'Cancelled')
    return activeCards.map((rc) => {
      const batch = batches.find((b) => b.id === rc.batchId || b.batchNumber === rc.workOrderBatchNumber) || null
      const batchNo = batch?.batchNumber || null
      const seenMaterialIds = new Set<string>()
      const materials = materialReqs.filter((mr) => {
        const matches = batchNo
          ? mr.batchNumber === batchNo
          : mr.workOrderBatchNumber === rc.workOrderBatchNumber
        if (!matches || seenMaterialIds.has(mr.id)) return false
        seenMaterialIds.add(mr.id)
        return true
      })
      const allMaterialsIssued = materials.length > 0 && materials.every((m) => m.status === 'Issued')
      const mIssues = materialIssues.filter((mi) => mi.mrNumber && materials.some((m) => m.mrNumber === mi.mrNumber))
      const mReturns = materialReturns.filter((mr) => mr.mrNumber && materials.some((m) => m.mrNumber === mr.mrNumber))
      const history = logEntries.filter((e) => e.routeCardNo === rc.routeCardNo)
      const producedSoFar = history.reduce((acc, e) => acc + (e.quantityProduced || 0), 0)
      const targetQty = batch ? Number(batch.batchQuantity) : null
      const remaining = targetQty != null ? Math.max(targetQty - producedSoFar, 0) : null
      const allOpsCompleted = (rc.lines || []).length > 0 && (rc.lines || []).every((l) => l.status === 'Completed')
      const progressPct = targetQty != null && targetQty > 0 ? Math.min(Math.round((producedSoFar / targetQty) * 100), 100) : 0
      return { routeCard: rc, batch, materials, materialIssues: mIssues, materialReturns: mReturns, stockMap, allMaterialsIssued, producedSoFar, remaining, allOpsCompleted, progressPct }
    }).filter((w) => !(w.allOpsCompleted && w.remaining === 0))
  }, [routeCards, batches, materialReqs, materialIssues, materialReturns, stockMap, logEntries])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return wipItems.filter((w) => {
      const rc = w.routeCard
      const matchDate = inDateRange(rc.dateCreated, dateFrom, dateTo)
      const matchStatus = !statusFilter || (statusFilter === 'material_pending' ? !w.allMaterialsIssued : w.allMaterialsIssued)
      const matchSearch = !q ||
        (rc.routeCardNo || '').toLowerCase().includes(q) ||
        (rc.partNumberName || '').toLowerCase().includes(q) ||
        (rc.workOrderBatchNumber || '').toLowerCase().includes(q)
      return matchDate && matchStatus && matchSearch
    })
  }, [wipItems, search, dateFrom, dateTo, statusFilter])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function toggleGroup(key: string) {
    setExpandedKeys((prev) => {
      const n = new Set(prev)
      if (n.has(key)) n.delete(key); else n.add(key)
      return n
    })
  }

  const totalWip = wipItems.length
  const materialPending = wipItems.filter((w) => !w.allMaterialsIssued).length
  const materialReady = wipItems.filter((w) => w.allMaterialsIssued).length
  const avgProgress = wipItems.length > 0 ? Math.round(wipItems.reduce((s, w) => s + w.progressPct, 0) / wipItems.length) : 0

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Production</span><span>/</span><span className="text-text-primary font-medium">{getName('wip') || 'Work In Progress'}</span>
      </div>

      <Card>
        <CardHeader>
          <div>
            <h1 className="text-lg font-bold text-text-primary">{getName('wip') || 'Work In Progress'}</h1>
            <p className="text-sm text-text-muted mt-0.5">Active production jobs — completed batches auto-hide</p>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-4 gap-3 mb-4">
            <div className="rounded-lg border border-border p-3">
              <div className="flex items-center gap-2 mb-1">
                <Factory className="w-3.5 h-3.5 text-text-muted" />
                <p className="text-[10px] text-text-muted uppercase tracking-wide">Total Work In Progress</p>
              </div>
              <p className="text-lg font-bold text-text-primary">{totalWip}</p>
            </div>
            <div className="rounded-lg border border-success/30 bg-success/5 p-3">
              <div className="flex items-center gap-2 mb-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                <p className="text-[10px] text-success uppercase tracking-wide">Material Ready</p>
              </div>
              <p className="text-lg font-bold text-success">{materialReady}</p>
            </div>
            <div className="rounded-lg border border-warning/30 bg-warning/5 p-3">
              <div className="flex items-center gap-2 mb-1">
                <AlertTriangle className="w-3.5 h-3.5 text-warning" />
                <p className="text-[10px] text-warning uppercase tracking-wide">Material Pending</p>
              </div>
              <p className="text-lg font-bold text-warning">{materialPending}</p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <div className="flex items-center gap-2 mb-1">
                <Layers className="w-3.5 h-3.5 text-text-muted" />
                <p className="text-[10px] text-text-muted uppercase tracking-wide">Avg Progress</p>
              </div>
              <p className="text-lg font-bold text-text-primary">{avgProgress}%</p>
            </div>
          </div>

          <FilterBar
            searchPlaceholder="Search by route card, product, batch..."
            searchValue={search}
            onSearchChange={(v: string) => { setSearch(v); setPage(1) }}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setStatusFilter(''); setPage(1) }}
            count={filtered.length}
          >
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Material Status</label>
              <Select className="w-40" options={[{ value: '', label: 'All' }, { value: 'ready', label: 'Ready' }, { value: 'material_pending', label: 'Pending' }]} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} />
            </div>
          </FilterBar>

          {loading ? (
            <p className="text-xs text-text-muted py-4 text-center">Loading...</p>
          ) : filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching items found' : 'No work in progress — all production batches are completed.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 w-8"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Route Card</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Batch</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Target</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Produced</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Remaining</th>
                  <th className="px-3 py-2 text-center font-medium text-text-muted">Progress</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Material</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((w) => {
                    const key = w.routeCard.id
                    const open = expandedKeys.has(key)
                    return (
                      <Fragment key={key}>
                        <tr className={`transition-colors cursor-pointer ${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`} onClick={() => toggleGroup(key)}>
                          <td className="px-3 py-2.5">
                            <ChevronDown className={`w-4 h-4 text-text-muted transition-transform ${open ? '' : '-rotate-90'}`} />
                          </td>
                          <td className="px-3 py-2.5 text-text-primary font-medium">{w.routeCard.routeCardNo}</td>
                          <td className="px-3 py-2.5">
                            <div className="text-text-primary font-medium">{w.routeCard.partNumberName || '-'}</div>
                            {w.routeCard.revision && <div className="text-[10px] text-text-muted">Rev {w.routeCard.revision}</div>}
                          </td>
                          <td className="px-3 py-2.5 text-text-primary">{w.routeCard.workOrderBatchNumber || '-'}</td>
                          <td className="px-3 py-2.5 text-text-primary text-right">{w.batch ? `${fmtQty(Number(w.batch.batchQuantity))}${w.batch.unit ? ` ${w.batch.unit}` : ''}` : '-'}</td>
                          <td className="px-3 py-2.5 text-text-primary text-right font-medium">{w.producedSoFar.toLocaleString()}{w.batch?.unit ? ` ${w.batch.unit}` : ''}</td>
                          <td className="px-3 py-2.5 text-right">
                            {w.remaining != null ? (
                              <span className={w.remaining === 0 ? 'text-success font-medium' : 'text-text-primary'}>{w.remaining.toLocaleString()}{w.batch?.unit ? ` ${w.batch.unit}` : ''}</span>
                            ) : '-'}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-1.5 bg-surface-muted rounded-full overflow-hidden">
                                <div className={`h-full rounded-full transition-all ${w.progressPct >= 100 ? 'bg-success' : w.progressPct > 0 ? 'bg-primary' : 'bg-text-muted/30'}`} style={{ width: `${w.progressPct}%` }} />
                              </div>
                              <span className="text-[10px] text-text-muted w-8 text-right">{w.progressPct}%</span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            {w.materials.length === 0 ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-text-muted/10 text-text-muted">No MR</span>
                            ) : w.allMaterialsIssued ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-success/10 text-success"><CheckCircle2 className="w-3 h-3" />Issued</span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-warning/10 text-warning"><AlertTriangle className="w-3 h-3" />Pending</span>
                            )}
                          </td>
                        </tr>
                        {open && (
                          <tr>
                            <td colSpan={9} className="px-6 py-4 bg-surface-muted">
                              <div className="space-y-4">
                                <div className="grid grid-cols-5 gap-4 text-xs">
                                  <div><span className="text-text-muted">Product:</span><div className="text-text-primary font-medium mt-0.5">{w.routeCard.partNumberName || '-'}</div></div>
                                  <div><span className="text-text-muted">Revision:</span><div className="text-text-primary mt-0.5">{w.routeCard.revision || '-'}</div></div>
                                  <div><span className="text-text-muted">Created:</span><div className="text-text-primary mt-0.5">{fmtDate(w.routeCard.dateCreated)}</div></div>
                                  <div><span className="text-text-muted">Operations:</span><div className="text-text-primary mt-0.5">{w.routeCard.totalOperations}</div></div>
                                  <div><span className="text-text-muted">Work Order:</span><div className="text-text-primary mt-0.5">{w.routeCard.workOrderBatchNumber || '-'}</div></div>
                                </div>

                                {w.materials.length > 0 && (
                                  <div>
                                    <p className="text-[11px] font-semibold text-text-primary mb-2 flex items-center gap-1.5">
                                      <Package className="w-3.5 h-3.5 text-text-muted" />
                                      Materials ({w.materials.length})
                                    </p>
                                    <div className="rounded-lg border border-border overflow-hidden">
                                      <table className="w-full text-[11px]">
                                        <thead><tr className="border-b border-border bg-surface">
                                          <th className="px-3 py-1.5 text-left font-medium text-text-muted">Part Number</th>
                                          <th className="px-3 py-1.5 text-left font-medium text-text-muted">Description</th>
                                          <th className="px-3 py-1.5 text-left font-medium text-text-muted">Unit</th>
                                          <th className="px-3 py-1.5 text-right font-medium text-text-muted">Required</th>
                                          <th className="px-3 py-1.5 text-right font-medium text-text-muted">Issued</th>
                                          <th className="px-3 py-1.5 text-right font-medium text-text-muted">Returned</th>
                                          <th className="px-3 py-1.5 text-right font-medium text-text-muted">In Stock</th>
                                          <th className="px-3 py-1.5 text-left font-medium text-text-muted">Status</th>
                                        </tr></thead>
                                        <tbody className="divide-y divide-border">
                                          {w.materials.map((m) => {
                                            const stock = w.stockMap.get(m.componentPartNo)
                                            const totalReturned = w.materialReturns
                                              .filter((r) => r.partNumber === m.componentPartNo)
                                              .reduce((acc, r) => acc + (Number(r.quantityReturned) || 0), 0)
                                            return (
                                              <tr key={m.id} className="hover:bg-sidebar-hover">
                                                <td className="px-3 py-1.5 text-text-primary font-medium">{m.componentPartNo}</td>
                                                <td className="px-3 py-1.5 text-text-muted max-w-[180px] truncate">{m.componentPartName || '-'}</td>
                                                <td className="px-3 py-1.5 text-text-muted">{m.unit || '-'}</td>
                                                <td className="px-3 py-1.5 text-text-primary text-right">{fmtQty(Number(m.quantityRequired))}</td>
                                                <td className="px-3 py-1.5 text-right text-text-primary">{fmtQty(Number(m.issuedQuantity))}{m.unit ? ` ${m.unit}` : ''}</td>
                                                <td className="px-3 py-1.5 text-right">
                                                  {totalReturned > 0 ? <span className="text-success">{fmtQty(totalReturned)}{m.unit ? ` ${m.unit}` : ''}</span> : <span className="text-text-muted">0</span>}
                                                </td>
                                                <td className="px-3 py-1.5 text-right text-text-primary">{stock ? `${fmtQty(Number(stock.currentStock))}${m.unit ? ` ${m.unit}` : ''}` : '-'}</td>
                                                <td className="px-3 py-1.5">
                                                  <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                                    m.status === 'Issued' ? 'bg-success/10 text-success' :
                                                    m.status === 'Partial' ? 'bg-warning/10 text-warning' :
                                                    'bg-text-muted/10 text-text-muted'
                                                  }`}>{m.status}</span>
                                                </td>
                                              </tr>
                                            )
                                          })}
                                        </tbody>
                                      </table>
                                    </div>
                                  </div>
                                )}

                                {w.routeCard.lines && w.routeCard.lines.length > 0 && (
                                  <div>
                                    <p className="text-[11px] font-semibold text-text-primary mb-2 flex items-center gap-1.5">
                                      <Clock className="w-3.5 h-3.5 text-text-muted" />
                                      Operations ({w.routeCard.lines.length})
                                    </p>
                                    <div className="rounded-lg border border-border overflow-hidden">
                                      <table className="w-full text-[11px]">
                                        <thead><tr className="border-b border-border bg-surface">
                                          <th className="px-3 py-1.5 text-left font-medium text-text-muted">Seq</th>
                                          <th className="px-3 py-1.5 text-left font-medium text-text-muted">Process</th>
                                          <th className="px-3 py-1.5 text-left font-medium text-text-muted">Machine</th>
                                          <th className="px-3 py-1.5 text-left font-medium text-text-muted">Status</th>
                                        </tr></thead>
                                        <tbody className="divide-y divide-border">
                                          {w.routeCard.lines.map((l) => (
                                            <tr key={l.id} className="hover:bg-sidebar-hover">
                                              <td className="px-3 py-1.5 text-text-muted">{l.sequenceNo}</td>
                                              <td className="px-3 py-1.5 text-text-primary font-medium">{l.operationDetail}</td>
                                              <td className="px-3 py-1.5 text-text-muted">{l.machineAssigned || '-'}</td>
                                              <td className="px-3 py-1.5">
                                                <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                                  l.status === 'Completed' ? 'bg-success/10 text-success' :
                                                  l.status === 'In Progress' ? 'bg-warning/10 text-warning' :
                                                  'bg-text-muted/10 text-text-muted'
                                                }`}>{l.status || 'Pending'}</span>
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  </div>
                                )}

                                {!w.allMaterialsIssued && w.materials.length > 0 && (
                                  <div className="flex items-center gap-2 p-2.5 rounded-lg bg-warning/10 border border-warning/30">
                                    <AlertTriangle className="w-4 h-4 text-warning shrink-0" />
                                    <p className="text-[11px] text-warning">Material not fully issued. Production cannot begin until all materials are issued.</p>
                                  </div>
                                )}
                              </div>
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
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />
        </CardContent>
      </Card>
    </div>
  )
}
