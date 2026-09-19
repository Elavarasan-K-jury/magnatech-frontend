'use client'

import { useState, useMemo, useEffect, Fragment } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useProductionStore } from '@/store/productionStore'
import { useAuthStore } from '@/store/authStore'
import { getRouteCards, getProductionBatches, getMaterialRequirements, getMaterialIssues, getMaterialReturns, getStockRegister } from '@/lib/api'
import { toast } from '@/components/ui/Toast'
import { Plus, AlertTriangle, CheckCircle2, ChevronDown, PackageSearch } from 'lucide-react'
import { inDateRange, fmtQty } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import type { RouteCard, ProductionBatch, MaterialRequirement } from '@/types'
import type { MaterialIssue } from '@/types'
import type { MaterialReturn } from '@/types'
import type { StockRegister } from '@/types'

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
}

interface LogFormData {
  logNo: string; date: string; routeCardNo: string; operationDetail: string
  machine: string; operatorName: string; startTime: string; endTime: string
  quantityProduced: number | null; remarks: string
}
type LogErrors = Partial<Record<keyof LogFormData, string>>

const todayStr = () => new Date().toISOString().slice(0, 10)
const fmtDate = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }) : '-')

export default function WIPPage() {
  const { getName } = useFeatureNames()
  const { logEntries, addLogEntry, fetchLogEntries } = useProductionStore()
  const user = useAuthStore((s) => s.user)
  const userName = user ? [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email : ''

  const [routeCards, setRouteCards] = useState<Array<RouteCard>>([])
  const [batches, setBatches] = useState<Array<ProductionBatch>>([])
  const [materialReqs, setMaterialReqs] = useState<Array<MaterialRequirement>>([])
  const [materialIssues, setMaterialIssues] = useState<Array<MaterialIssue>>([])
  const [materialReturns, setMaterialReturns] = useState<Array<MaterialReturn>>([])
  const [stockRegister, setStockRegister] = useState<Array<StockRegister>>([])
  const [loading, setLoading] = useState(true)

  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const [showLogForm, setShowLogForm] = useState(false)
  const [logForm, setLogForm] = useState<LogFormData>({
    logNo: '', date: todayStr(), routeCardNo: '', operationDetail: '',
    machine: '', operatorName: '', startTime: '', endTime: '',
    quantityProduced: null, remarks: '',
  })
  const [logErrors, setLogErrors] = useState<LogErrors>({})
  const [saving, setSaving] = useState(false)
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())

  useEffect(() => {
    Promise.all([
      getRouteCards({ limit: '500' }).then((r) => setRouteCards(r.data)),
      getProductionBatches({ limit: '500' }).then((r) => setBatches(r.data)),
      getMaterialRequirements({ limit: '500' }).then((r) => setMaterialReqs(r.data)),
      getMaterialIssues({ limit: '1000' }).then((r) => setMaterialIssues(r.data)),
      getMaterialReturns({ limit: '1000' }).then((r) => setMaterialReturns(r.data)),
      getStockRegister({ limit: '1000' }).then((r) => setStockRegister(r.data)),
      fetchLogEntries(),
    ]).finally(() => setLoading(false))
  }, [])

  const fixedPrefix = useMemo(() => `LOG-${todayStr().replace(/-/g, '')}-`, [])
  const nextSeq = useMemo(
    () => logEntries.filter((e) => e.logNo && e.logNo.startsWith(fixedPrefix)).length + 1,
    [logEntries, fixedPrefix],
  )
  const genLogNo = () => `${fixedPrefix}${String(nextSeq).padStart(3, '0')}`

  const stockMap = useMemo(() => {
    const m = new Map<string, StockRegister>()
    for (const s of stockRegister) m.set(s.partNumber, s)
    return m
  }, [stockRegister])

  const wipItems = useMemo<WIPItem[]>(() => {
    const activeCards = routeCards.filter((r) => r.status !== 'Completed' && r.status !== 'Cancelled')
    return activeCards.map((rc) => {
      const batch = batches.find((b) => b.id === rc.batchId || b.batchNumber === rc.workOrderBatchNumber) || null
      const materials = materialReqs.filter(
        (mr) => mr.workOrderBatchNumber === rc.workOrderBatchNumber || mr.batchNumber === rc.workOrderBatchNumber
      )
      const allMaterialsIssued = materials.length > 0 && materials.every((m) => m.status === 'Issued')
      const mIssues = materialIssues.filter((mi) => mi.mrNumber && materials.some((m) => m.mrNumber === mi.mrNumber))
      const mReturns = materialReturns.filter((mr) => mr.mrNumber && materials.some((m) => m.mrNumber === mr.mrNumber))
      const history = logEntries.filter((e) => e.routeCardNo === rc.routeCardNo)
      const producedSoFar = history.reduce((acc, e) => acc + (e.quantityProduced || 0), 0)
      const targetQty = batch ? Number(batch.batchQuantity) : null
      const remaining = targetQty != null ? Math.max(targetQty - producedSoFar, 0) : null
      const allOpsCompleted = (rc.lines || []).length > 0 && (rc.lines || []).every((l) => l.status === 'Completed')
      return { routeCard: rc, batch, materials, materialIssues: mIssues, materialReturns: mReturns, stockMap, allMaterialsIssued, producedSoFar, remaining, allOpsCompleted }
    }).filter((w) => !(w.allOpsCompleted && w.remaining === 0))
  }, [routeCards, batches, materialReqs, materialIssues, materialReturns, stockMap, logEntries])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return wipItems.filter((w) => {
      const rc = w.routeCard
      const matchDate = inDateRange(rc.dateCreated, dateFrom || fyStart, dateTo || fyEnd)
      const matchStatus = !statusFilter || (statusFilter === 'material_pending' ? !w.allMaterialsIssued : w.allMaterialsIssued)
      const matchSearch = !q ||
        (rc.routeCardNo || '').toLowerCase().includes(q) ||
        (rc.partNumberName || '').toLowerCase().includes(q) ||
        (rc.workOrderBatchNumber || '').toLowerCase().includes(q)
      return matchDate && matchStatus && matchSearch
    })
  }, [wipItems, search, dateFrom, dateTo, fyStart, fyEnd, statusFilter])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function toggleGroup(key: string) {
    setExpandedKeys((prev) => {
      const n = new Set(prev)
      if (n.has(key)) n.delete(key); else n.add(key)
      return n
    })
  }

  function openLogForm(item: WIPItem) {
    if (!item.allMaterialsIssued) {
      toast.warning('Material not yet issued for this batch. Production cannot begin without material issue.')
      return
    }
    const seen = new Set<string>()
    const opOptions = (item.routeCard.lines || [])
      .filter((l) => { if (seen.has(l.operationDetail)) return false; seen.add(l.operationDetail); return true })

    setLogForm({
      logNo: genLogNo(), date: todayStr(), routeCardNo: item.routeCard.routeCardNo,
      operationDetail: opOptions[0]?.operationDetail || '',
      machine: opOptions[0]?.machineAssigned || '',
      operatorName: userName, startTime: '', endTime: '',
      quantityProduced: null, remarks: '',
    })
    setLogErrors({})
    setShowLogForm(true)
  }

  function validateLog(): LogErrors {
    const e: LogErrors = {}
    if (!logForm.routeCardNo.trim()) e.routeCardNo = 'Route Card is required'
    if (!logForm.operationDetail.trim()) e.operationDetail = 'Operation is required'
    if (logForm.quantityProduced == null || logForm.quantityProduced <= 0) {
      e.quantityProduced = 'Quantity produced must be greater than 0'
    }
    return e
  }

  async function handleSaveLog() {
    const e = validateLog()
    setLogErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      await addLogEntry({
        logNo: logForm.logNo, date: logForm.date, endDate: null, routeCardNo: logForm.routeCardNo,
        operationDetail: logForm.operationDetail, machine: logForm.machine || null,
        operatorName: userName || logForm.operatorName,
        startTime: logForm.startTime || null, endTime: logForm.endTime || null,
        quantityProduced: logForm.quantityProduced!, quantityRejected: null,
        rejectionReason: null, remarks: logForm.remarks || null,
        acceptedQty: null, qaBy: null, qaAt: null,
      })
      await fetchLogEntries()
      toast.success('Log entry created')
      setShowLogForm(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  function setLogVal<K extends keyof LogFormData>(k: K, v: LogFormData[K]) {
    setLogForm((prev) => ({ ...prev, [k]: v }))
    if (logErrors[k]) setLogErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  const totalWip = wipItems.length
  const materialPending = wipItems.filter((w) => !w.allMaterialsIssued).length
  const materialReady = wipItems.filter((w) => w.allMaterialsIssued).length

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Production</span><span>/</span><span className="text-text-primary font-medium">{getName('wip') || 'WIP'}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-bold text-text-primary">{getName('wip') || 'Work In Progress'}</h1>
              <p className="text-sm text-text-muted mt-0.5">Active production only — completed batches auto-hide</p>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-3 mb-4">
            <div className="rounded-lg border border-border p-3">
              <p className="text-[10px] text-text-muted uppercase tracking-wide">Total WIP</p>
              <p className="text-lg font-bold text-text-primary mt-0.5">{totalWip}</p>
            </div>
            <div className="rounded-lg border border-warning/30 bg-warning/5 p-3">
              <p className="text-[10px] text-warning uppercase tracking-wide">Material Pending</p>
              <p className="text-lg font-bold text-warning mt-0.5">{materialPending}</p>
            </div>
            <div className="rounded-lg border border-success/30 bg-success/5 p-3">
              <p className="text-[10px] text-success uppercase tracking-wide">Ready to Produce</p>
              <p className="text-lg font-bold text-success mt-0.5">{materialReady}</p>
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
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching WIP items found' : 'All production batches are completed.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 w-8"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Route Card</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Batch</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Target Qty</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Produced</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Remaining</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Material Status</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((w) => {
                    const key = w.routeCard.id
                    const open = expandedKeys.has(key)
                    return (
                      <Fragment key={key}>
                        <tr className={`transition-colors cursor-pointer ${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`} onClick={() => toggleGroup(key)}>
                          <td className="px-3 py-2">
                            <button onClick={(e) => { e.stopPropagation(); toggleGroup(key) }} className="p-1 text-text-muted hover:text-primary rounded"><ChevronDown className={`w-4 h-4 transition-transform ${open ? '' : '-rotate-90'}`} /></button>
                          </td>
                          <td className="px-3 py-2 text-text-primary font-medium">{w.routeCard.routeCardNo}</td>
                          <td className="px-3 py-2">
                            <div className="text-text-primary">{w.routeCard.partNumberName || '-'}</div>
                            {w.routeCard.revision && <div className="text-[10px] text-text-muted">Rev: {w.routeCard.revision}</div>}
                          </td>
                          <td className="px-3 py-2 text-text-primary">{w.routeCard.workOrderBatchNumber || '-'}</td>
                          <td className="px-3 py-2 text-text-primary">{w.batch ? fmtQty(Number(w.batch.batchQuantity)) : '-'}</td>
                          <td className="px-3 py-2 text-text-primary font-medium">{w.producedSoFar.toLocaleString()}</td>
                          <td className="px-3 py-2">
                            {w.remaining != null ? (
                              <span className={w.remaining === 0 ? 'text-success font-medium' : 'text-text-primary'}>{w.remaining.toLocaleString()}</span>
                            ) : '-'}
                          </td>
                          <td className="px-3 py-2">
                            {w.materials.length === 0 ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-text-muted/10 text-text-muted">No MR</span>
                            ) : w.allMaterialsIssued ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-success/10 text-success"><CheckCircle2 className="w-3 h-3" />Issued</span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-warning/10 text-warning"><AlertTriangle className="w-3 h-3" />Pending</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                              <button
                                onClick={() => openLogForm(w)}
                                className={`p-1.5 rounded-lg ${w.allMaterialsIssued ? 'text-text-muted hover:text-primary hover:bg-sidebar-hover' : 'text-text-muted/40 cursor-not-allowed'}`}
                                title={w.allMaterialsIssued ? 'Add Log Entry' : 'Material not issued - cannot add log'}
                              ><Plus className="w-3.5 h-3.5" /></button>
                            </div>
                          </td>
                        </tr>
                        {open && (
                          <tr>
                            <td colSpan={9} className="px-6 py-3 bg-surface-muted">
                              <div className="space-y-3">
                                <div className="grid grid-cols-4 gap-3 text-xs">
                                  <div><span className="text-text-muted">Product:</span> <span className="text-text-primary font-medium">{w.routeCard.partNumberName || '-'}</span></div>
                                  <div><span className="text-text-muted">Revision:</span> <span className="text-text-primary">{w.routeCard.revision || '-'}</span></div>
                                  <div><span className="text-text-muted">Created:</span> <span className="text-text-primary">{fmtDate(w.routeCard.dateCreated)}</span></div>
                                  <div><span className="text-text-muted">Operations:</span> <span className="text-text-primary">{w.routeCard.totalOperations}</span></div>
                                </div>

                                {w.materials.length > 0 && (
                                  <div>
                                    <p className="text-[11px] font-medium text-text-muted mb-1.5 flex items-center gap-1"><PackageSearch className="w-3.5 h-3.5" />Materials ({w.materials.length})</p>
                                    <div className="rounded-lg border border-border overflow-hidden">
                                      <table className="w-full text-[11px]">
                                        <thead><tr className="border-b border-border bg-surface">
                                          <th className="px-3 py-1.5 text-left font-medium text-text-muted">Part Number</th>
                                          <th className="px-3 py-1.5 text-left font-medium text-text-muted">Description</th>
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
                                                <td className="px-3 py-1.5 text-text-primary text-right">{fmtQty(Number(m.quantityRequired))}</td>
                                                <td className="px-3 py-1.5 text-right">
                                                  <span className="text-text-primary">{fmtQty(Number(m.issuedQuantity))}</span>
                                                </td>
                                                <td className="px-3 py-1.5 text-right">
                                                  {totalReturned > 0 ? (
                                                    <span className="text-success">{fmtQty(totalReturned)}</span>
                                                  ) : <span className="text-text-muted">0</span>}
                                                </td>
                                                <td className="px-3 py-1.5 text-right text-text-primary">{stock ? fmtQty(Number(stock.currentStock)) : '-'}</td>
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
                                    <p className="text-[11px] font-medium text-text-muted mb-1.5">Operations / Route</p>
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
                                  <div className="flex items-center gap-2 p-2 rounded-lg bg-warning/10 border border-warning/30">
                                    <AlertTriangle className="w-4 h-4 text-warning shrink-0" />
                                    <p className="text-[11px] text-warning">Material not fully issued. Production log cannot be created until all materials are issued.</p>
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

      <SlidePanel
        open={showLogForm}
        onClose={() => setShowLogForm(false)}
        title="Add Log Entry"
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowLogForm(false)}>Cancel</Button>
            <Button onClick={handleSaveLog} loading={saving}>Save Entry</Button>
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <div>
            <label className="block text-sm font-medium text-text-primary mb-1">Log Number <span className="text-text-muted font-normal">(auto)</span></label>
            <input value={logForm.logNo} disabled className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-muted" />
          </div>
          <div>
            <label className="block text-sm font-medium text-text-primary mb-1">Date <span className="text-text-muted font-normal">(today)</span></label>
            <input value={logForm.date} disabled className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-muted" />
          </div>
          <div className="col-span-2">
            <Input id="wipRC" label="Route Card" value={logForm.routeCardNo} disabled />
          </div>
          <div className="col-span-2">
            <Input id="wipOp" label="Operation *" value={logForm.operationDetail} onChange={(e) => setLogVal('operationDetail', e.target.value)} error={logErrors.operationDetail} />
          </div>
          <div>
            <Input id="wipMachine" label="Machine" value={logForm.machine} onChange={(e) => setLogVal('machine', e.target.value)} />
          </div>
          <div>
            <Input id="wipOperator" label="Operator" value={userName || logForm.operatorName} disabled />
          </div>
          <Input id="wipStart" label="Start Time" type="time" value={logForm.startTime} onChange={(e) => setLogVal('startTime', e.target.value)} />
          <Input id="wipEnd" label="End Time" type="time" value={logForm.endTime} onChange={(e) => setLogVal('endTime', e.target.value)} error={logErrors.endTime} />
          <div className="col-span-2">
            <Input id="wipQty" label="Quantity Produced *" type="number" min="1" value={logForm.quantityProduced ?? ''} onChange={(e) => setLogVal('quantityProduced', e.target.value ? parseInt(e.target.value) : null)} error={logErrors.quantityProduced} />
          </div>
          <div className="col-span-2">
            <Input id="wipRemarks" label="Remarks" value={logForm.remarks} onChange={(e) => setLogVal('remarks', e.target.value)} />
          </div>
        </div>
      </SlidePanel>
    </div>
  )
}
