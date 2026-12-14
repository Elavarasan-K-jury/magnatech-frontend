'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { FilterBar } from '@/components/ui/FilterBar'
import { useProductionStore } from '@/store/productionStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useAuthStore } from '@/store/authStore'
import { getProductionBatches, getRouteCards, getMaterialRequirements, withPickerFallback, getRouteCardOptions, getProductionBatchOptions, getMaterialRequirementOptions } from '@/lib/api'
import { Eye, Plus, Trash2, ClipboardCheck, ShieldCheck, AlertTriangle } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import type { LogEntry, ProductionBatch, RouteCard, MaterialRequirement } from '@/types'
import { Pagination } from '@/components/ui/Pagination'
import { toast } from '@/components/ui/Toast'

function errorMessage(err: unknown, fallback: string) {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const message = (err as { response?: { data?: { message?: string } } }).response?.data?.message
    if (message) return message
  }
  if (err instanceof Error && err.message) return err.message
  return fallback
}

interface FormData {
  logNo: string; date: string; endDate: string; routeCardNo: string; operationDetail: string
  machine: string; operatorName: string; startTime: string; endTime: string
  quantityProduced: number | null
  acceptableQty: number | null; rejectedQty: number | null; rejectionReason: string; remarks: string
}
type Errors = Partial<Record<keyof FormData, string>>

const todayStr = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const fmtDate = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }) : '-')
const fmtTime = (d: string | null | undefined) => (d ? new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '')

const shiftRange = (sd?: string | null, st?: string | null, ed?: string | null, et?: string | null) => {
  const start = sd && st ? `${fmtDate(sd)} ${st}` : sd ? fmtDate(sd) : st || null
  const end = ed && et ? `${fmtDate(ed)} ${et}` : ed ? fmtDate(ed) : et || null
  if (start && end) return `${start} – ${end}`
  return start || end || null
}
const shiftDur = (sd?: string | null, st?: string | null, ed?: string | null, et?: string | null): string | null => {
  if (!st || !et) return null
  const [sh, sm] = st.split(':').map(Number)
  const [eh, em] = et.split(':').map(Number)
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return null
  const startDate = sd || todayStr()
  const endDate = ed || startDate
  const startMs = new Date(`${startDate}T${st}:00`).getTime()
  const endMs = new Date(`${endDate}T${et}:00`).getTime()
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return null
  let m = Math.round((endMs - startMs) / 60000)
  if (m < 0) m += 24 * 60
  const h = Math.floor(m / 60)
  const r = m % 60
  if (h === 0) return `${r}m`
  if (r === 0) return `${h}h`
  return `${h}h ${r}m`
}

export default function LogEntryPage() {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const { logEntries, addLogEntry, updateLogEntry, deleteLogEntry, fetchLogEntries } = useProductionStore()
  const { processMachineMappings, fetchProcessMachineMappings } = useEngineeringStore()
  const user = useAuthStore((s) => s.user)
  const userName = user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email : ''
  useEffect(() => { fetchLogEntries() }, [])

  const [routeCards, setRouteCards] = useState<RouteCard[]>([])
  const [batches, setBatches] = useState<ProductionBatch[]>([])
  const [materialReqs, setMaterialReqs] = useState<MaterialRequirement[]>([])
  useEffect(() => {
    withPickerFallback(getRouteCards({ limit: '500' }), getRouteCardOptions as unknown as () => Promise<RouteCard[]>).then((rows) => setRouteCards(rows)).catch(() => setRouteCards([]))
    withPickerFallback(getProductionBatches({ limit: '500' }), getProductionBatchOptions as unknown as () => Promise<ProductionBatch[]>).then((rows) => setBatches(rows)).catch(() => setBatches([]))
    withPickerFallback(getMaterialRequirements({ limit: '500' }), getMaterialRequirementOptions as unknown as () => Promise<MaterialRequirement[]>).then((rows) => setMaterialReqs(rows)).catch(() => setMaterialReqs([]))
    fetchProcessMachineMappings().catch(() => {})
  }, [])

  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [qaFilter, setQaFilter] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [mode, setMode] = useState<'view' | 'qa' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [viewId, setViewId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({
    logNo: '', date: todayStr(), endDate: '', routeCardNo: '', operationDetail: '',
    machine: '', operatorName: '', startTime: '', endTime: '',
    quantityProduced: null, acceptableQty: null, rejectedQty: null, rejectionReason: '', remarks: '',
  })
  const [errors, setErrors] = useState<Errors>({})
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [saving, setSaving] = useState(false)

  const viewed = viewId ? logEntries.find((e) => e.id === viewId) || null : null

  const fixedPrefix = useMemo(() => `LOG-${todayStr().replace(/-/g, '')}-`, [])
  const nextSeq = useMemo(
    () => logEntries.filter((e) => e.logNo && e.logNo.startsWith(fixedPrefix)).length + 1,
    [logEntries, fixedPrefix],
  )
  const genLogNo = () => `${fixedPrefix}${String(nextSeq).padStart(3, '0')}`

  const routeCardOpts = routeCards.map((r) => ({
    value: r.routeCardNo,
    label: `${r.routeCardNo} | ${r.partNumberName || 'Part'}${r.revision ? ` | Rev: ${r.revision}` : ''} ${r.workOrderBatchNumber ? `| ${r.workOrderBatchNumber}` : ''}`,
  }))

  const selectedRouteCard = routeCards.find((r) => r.routeCardNo === form.routeCardNo) || null
  const selectedBatch = useMemo(
    () => (selectedRouteCard ? batches.find((b) => b.id === selectedRouteCard.batchId || b.batchNumber === selectedRouteCard.workOrderBatchNumber) || null : null),
    [batches, selectedRouteCard],
  )
  const targetQty = selectedBatch ? Number(selectedBatch.batchQuantity) : null
  const unitForRoute = (routeCardNo: string) => {
    const rc = routeCards.find((r) => r.routeCardNo === routeCardNo)
    if (rc?.unit) return rc.unit
    const batch = rc ? batches.find((b) => b.id === rc.batchId || b.batchNumber === rc.workOrderBatchNumber) : null
    return batch?.unit || ''
  }

  const opOptions = useMemo(() => {
    if (!selectedRouteCard) return []
    const seen = new Set<string>()
    return (selectedRouteCard.lines || [])
      .filter((l) => { if (seen.has(l.operationDetail)) return false; seen.add(l.operationDetail); return true })
      .map((l) => ({ value: l.operationDetail, label: `${l.operationDetail}${l.machineAssigned ? ` | ${l.machineAssigned}` : ''}` }))
  }, [selectedRouteCard])

  const history = useMemo(
    () => logEntries
      .filter((e) => e.routeCardNo === form.routeCardNo && e.operationDetail === form.operationDetail)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [logEntries, form.routeCardNo, form.operationDetail],
  )
  const producedSoFar = history.reduce((acc, e) => acc + (e.quantityProduced || 0), 0)
  const remaining = targetQty != null ? Math.max(targetQty - producedSoFar, 0) : null

  const finalQaPending = useMemo(() => {
    if (!selectedRouteCard || !form.operationDetail) return [] as string[]
    const lines = selectedRouteCard.lines || []
    const finalLine = lines.find((l) => l.isFinalInspection === true)
    if (!finalLine || form.operationDetail !== finalLine.operationDetail) return []
    return lines
      .filter((l) => l !== finalLine && !logEntries.some((e) => e.routeCardNo === form.routeCardNo && e.operationDetail === l.operationDetail && (e.qaBy || '').trim()))
      .map((l) => l.operationDetail || `#${l.sequenceNo}`)
  }, [selectedRouteCard, form.operationDetail, form.routeCardNo, logEntries])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return logEntries.filter(
      (e) =>
        inDateRange(e.date, dateFrom, dateTo) &&
        (!qaFilter || (qaFilter === 'done' ? !!e.qaBy : !e.qaBy)) &&
        (!q ||
          e.logNo.toLowerCase().includes(q) ||
          e.routeCardNo.toLowerCase().includes(q) ||
          (e.operationDetail || '').toLowerCase().includes(q) ||
          (e.operatorName || '').toLowerCase().includes(q) ||
          (e.machine || '').toLowerCase().includes(q))
    )
  }, [logEntries, search, dateFrom, dateTo, qaFilter])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function openCreate() {
    setForm({
      logNo: genLogNo(), date: todayStr(), endDate: todayStr(), routeCardNo: '', operationDetail: '',
      machine: '', operatorName: userName, startTime: '', endTime: '',
      quantityProduced: null, acceptableQty: null, rejectedQty: null, rejectionReason: '', remarks: '',
    })
    setErrors({})
    setViewId(null)
    setMode('create')
    setShowForm(true)
  }

  function openView(item: LogEntry) {
    setForm({
      logNo: item.logNo, date: item.date || '', endDate: item.endDate || '',
      routeCardNo: item.routeCardNo,
      operationDetail: item.operationDetail || '', machine: item.machine || '',
      operatorName: item.operatorName || '', startTime: item.startTime || '',
      endTime: item.endTime || '', quantityProduced: item.quantityProduced,
      acceptableQty: item.acceptedQty, rejectedQty: item.quantityRejected,
      rejectionReason: item.rejectionReason || '', remarks: item.remarks || '',
    })
    setErrors({})
    setViewId(item.id)
    setMode('view')
    setShowForm(true)
  }

  function openQA(item: LogEntry) {
    setForm({
      logNo: item.logNo, date: item.date || '', endDate: item.endDate || '',
      routeCardNo: item.routeCardNo,
      operationDetail: item.operationDetail || '', machine: item.machine || '',
      operatorName: item.operatorName || '', startTime: item.startTime || '',
      endTime: item.endTime || '', quantityProduced: item.quantityProduced,
      acceptableQty: item.acceptedQty, rejectedQty: item.quantityRejected,
      rejectionReason: item.rejectionReason || '', remarks: item.remarks || '',
    })
    setErrors({})
    setViewId(item.id)
    setMode('qa')
    setShowForm(true)
  }

  function handleRouteCardChange(val: string) {
    setForm((prev) => ({ ...prev, routeCardNo: val, operationDetail: '', machine: '' }))
    setErrors((prev) => { const n = { ...prev }; delete n.routeCardNo; delete n.operationDetail; return n })
    const rc = routeCards.find((r) => r.routeCardNo === val)
    if (rc) {
      const batchNo = rc.workOrderBatchNumber
      const relatedMRs = materialReqs.filter((mr) => mr.workOrderBatchNumber === batchNo || mr.batchNumber === batchNo)
      if (relatedMRs.length === 0) {
        toast.error('Material not requested for this batch. Create a Material Requisition before production.')
      } else {
        const allIssued = relatedMRs.every((m) => m.status === 'Issued')
        if (!allIssued) {
          const statuses = [...new Set(relatedMRs.map((m) => m.status))]
          toast.error(`Material not issued for this batch. Status: ${statuses.join(', ')}. Issue material before production.`)
        }
      }
    }
  }

  function handleOperationChange(val: string) {
    const line = (selectedRouteCard?.lines || []).find((l) => l.operationDetail === val)
    let machine = line?.machineAssigned || ''
    if (!machine && selectedRouteCard) {
      const mapping = processMachineMappings.find((m) => m.operationDetail === val && m.productId === selectedRouteCard.productId)
      machine = mapping?.machineName || ''
    }
    setForm((prev) => ({ ...prev, operationDetail: val, machine }))
    setErrors((prev) => { const n = { ...prev }; delete n.operationDetail; return n })
  }

  function validate(): Errors {
    const e: Errors = {}
    if (!form.routeCardNo.trim()) e.routeCardNo = 'Select a Route Card'
    if (!form.operationDetail.trim()) e.operationDetail = 'Select the operation being produced'
    if (form.quantityProduced == null || form.quantityProduced <= 0) {
      e.quantityProduced = 'Quantity produced is required and must be more than 0'
    } else if (remaining != null && form.quantityProduced > remaining) {
      e.quantityProduced = `Quantity produced (${form.quantityProduced}) exceeds the remaining batch target for this operation (${remaining}). Max ${remaining} allowed.`
    }
    if (form.routeCardNo.trim() && form.operationDetail.trim() && selectedRouteCard) {
      const lines = selectedRouteCard.lines || []
      const finalLine = lines.find((l) => l.isFinalInspection === true)
      if (finalLine && form.operationDetail === finalLine.operationDetail) {
        const missing = lines.filter(
          (l) => l !== finalLine && !logEntries.some((e) => e.routeCardNo === form.routeCardNo && e.operationDetail === l.operationDetail && (e.qaBy || '').trim())
        )
        if (missing.length > 0) {
          const names = missing.map((l) => `"${l.operationDetail || `#${l.sequenceNo}`}"`).join(', ')
          e.operationDetail = `QA must be submitted for ${names} before logging the final inspection process.`
        }
      }
    }
    if (!form.date) e.date = 'Start date is required'
    if (!form.startTime) e.startTime = 'Start time is required'
    if (!form.endTime) e.endTime = 'End time is required'
    if (form.startTime && form.endTime && form.date) {
      const startDt = `${form.date}T${form.startTime}:00`
      const endDt = `${form.endDate || form.date}T${form.endTime}:00`
      if (new Date(endDt).getTime() <= new Date(startDt).getTime()) {
        e.endTime = form.endDate
          ? 'End date/time must be after start date/time'
          : 'End date/time must be after start date/time. Did the shift cross midnight? Set the End Date (next day).'
      }
    }
    if (form.routeCardNo.trim() && selectedRouteCard) {
      const batchNo = selectedRouteCard.workOrderBatchNumber
      const relatedMRs = materialReqs.filter((mr) => mr.workOrderBatchNumber === batchNo || mr.batchNumber === batchNo)
      if (relatedMRs.length === 0) {
        e.routeCardNo = 'Material not requested for this batch. Create a Material Requisition before production.'
      } else {
        const allIssued = relatedMRs.every((m) => m.status === 'Issued')
        if (!allIssued) {
          e.routeCardNo = 'Material not fully issued for this batch. Issue all material before production.'
        }
      }
    }
    return e
  }

  function validateQA(): Errors {
    const e: Errors = {}
    const produced = form.quantityProduced ?? 0
    const hasAccepted = form.acceptableQty != null && form.acceptableQty >= 0
    const hasRejected = form.rejectedQty != null && form.rejectedQty > 0
    const hasRemark = form.remarks.trim().length > 0
    if (!hasAccepted && !hasRejected && !hasRemark) e.acceptableQty = 'Enter accepted quantity, rejected quantity, or a remark'
    if (form.acceptableQty != null && form.acceptableQty < 0) e.acceptableQty = 'Accepted quantity cannot be negative'
    if (form.rejectedQty != null && form.rejectedQty < 0) e.rejectedQty = 'Rejected quantity cannot be negative'
    const total = (form.acceptableQty ?? 0) + (form.rejectedQty ?? 0)
    if (total > produced) e.rejectedQty = `Accepted + Rejected (${total}) exceeds Quantity Produced (${produced})`
    if (form.rejectedQty != null && form.rejectedQty > 0 && !form.rejectionReason.trim()) e.rejectionReason = 'Rejection reason is required when quantity is rejected'
    return e
  }

  async function handleSave() {
    if (mode === 'qa') {
      const e = validateQA()
      setErrors(e)
      if (Object.keys(e).length > 0 || !viewId) return
      setSaving(true)
      try {
        await updateLogEntry(viewId, {
          acceptedQty: form.acceptableQty ?? null,
          quantityRejected: form.rejectedQty ?? (form.acceptableQty != null ? 0 : null),
          rejectionReason: form.rejectionReason.trim() || null,
          remarks: form.remarks.trim() || null,
          qaBy: userName,
          qaAt: new Date().toISOString(),
        })
        await fetchLogEntries()
        toast.success('QA details saved')
        setShowForm(false)
      } catch (err) {
        toast.error(errorMessage(err, 'Failed to save'))
      } finally {
        setSaving(false)
      }
      return
    }
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      await addLogEntry({
        logNo: form.logNo,
        date: form.date,
        endDate: form.endDate || null,
        routeCardNo: form.routeCardNo,
        operationDetail: form.operationDetail,
        machine: form.machine || null,
        operatorName: userName || form.operatorName,
        startTime: form.startTime || null,
        endTime: form.endTime || null,
        quantityProduced: form.quantityProduced!,
        quantityRejected: null,
        rejectionReason: null,
        remarks: null,
        acceptedQty: null,
        qaBy: null,
        qaAt: null,
      })
      await fetchLogEntries()
      toast.success('Log entry created')
      setShowForm(false)
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to save'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deleteLogEntry(deleteId)
      toast.success('Log entry deleted')
      setDeleteId(null)
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to delete log entry'))
    }
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  const qaDone = viewed?.qaBy != null

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Production</span><span>/</span><span className="text-text-primary font-medium">{getName('log_entry')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('log_entry')}</h1><p className="text-sm text-text-muted mt-0.5">Operator production log - one entry per shift, process and machine</p></div>
            {can('PRODUCTION_LOG_ENTRY_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search logs..."
            searchValue={search}
            onSearchChange={(v: string) => { setSearch(v); setPage(1) }}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setQaFilter(''); setPage(1) }}
            count={filtered.length}
          >
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">QA Status</label>
              <Select className="w-40" options={[{ value: '', label: 'All' }, { value: 'pending', label: 'QA Pending' }, { value: 'done', label: 'QA Done' }]} value={qaFilter} onChange={(e) => setQaFilter(e.target.value)} />
            </div>
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching log entries found' : 'No records yet. Click "Create New" to add a log entry.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Log No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Route Card</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Operation / Machine</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Operator</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Shift (Date & Time)</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Produced</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Accepted / Rejected</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">QA</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium whitespace-nowrap">{item.logNo}</td>
                      <td className="px-3 py-2 text-text-muted whitespace-nowrap">{fmtDate(item.date)}</td>
                      <td className="px-3 py-2 text-text-primary whitespace-nowrap">{item.routeCardNo}</td>
                      <td className="px-3 py-2">
                        <div className="text-text-primary">{item.operationDetail || '-'}</div>
                        {item.machine && <div className="text-[10px] text-text-muted">{item.machine}</div>}
                      </td>
                      <td className="px-3 py-2 text-text-muted whitespace-nowrap">{item.operatorName || '-'}</td>
                      <td className="px-3 py-2 text-text-muted whitespace-nowrap">{shiftRange(item.date, item.startTime, item.endDate, item.endTime) ? (
                        <div>
                          <div>{shiftRange(item.date, item.startTime, item.endDate, item.endTime)}</div>
                          {shiftDur(item.date, item.startTime, item.endDate, item.endTime) && <div className="text-[10px] text-success">{shiftDur(item.date, item.startTime, item.endDate, item.endTime)}</div>}
                        </div>
                      ) : '-'}</td>
                      <td className="px-3 py-2 text-text-primary font-medium">{item.quantityProduced}{unitForRoute(item.routeCardNo) ? ` ${unitForRoute(item.routeCardNo)}` : ''}</td>
                      <td className="px-3 py-2 text-text-muted whitespace-nowrap">{item.acceptedQty != null ? `${item.acceptedQty} / ${item.quantityRejected ?? 0}${unitForRoute(item.routeCardNo) ? ` ${unitForRoute(item.routeCardNo)}` : ''}` : '-'}</td>
                      <td className="px-3 py-2">
                        {item.qaBy ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-success/10 text-success"><ShieldCheck className="w-3 h-3" />{item.qaBy.split(' ')[0]}</span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-text-muted/10 text-text-muted">Pending</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                          <button onClick={() => openQA(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Enter QA details"><ClipboardCheck className="w-3.5 h-3.5" /></button>
                          {can('PRODUCTION_LOG_ENTRY_DELETE') && (
                            <button onClick={() => setDeleteId(item.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={mode === 'qa' ? `QA - ${form.logNo}` : mode === 'view' ? `Log ${form.logNo}` : 'Add Log Entry'}
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode === 'create' && <Button onClick={handleSave} loading={saving}>Save Entry</Button>}
            {mode === 'qa' && <Button onClick={handleSave} loading={saving}>{form.acceptableQty != null || form.rejectedQty != null || form.remarks ? (qaDone ? 'Update QA' : 'Submit QA') : 'Submit QA'}</Button>}
          </div>
        }
      >
        {mode === 'create' ? (
          <>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <div>
                <label className="block text-sm font-medium text-text-primary mb-1">Log Number <span className="text-text-muted font-normal">(auto)</span></label>
                <input value={form.logNo} disabled className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-muted" />
              </div>
              <Input id="leOperator" label="Operator (you) *" value={userName || form.operatorName} disabled />
              <div className="col-span-2">
                <SearchableSelect
                  id="leRC"
                  label="Route Card *"
                  entity="route card"
                  placeholder="Type at least 1 letter to search route cards..."
                  options={routeCardOpts}
                  value={form.routeCardNo}
                  onChange={handleRouteCardChange}
                  maxResults={20}
                  error={errors.routeCardNo}
                />
              </div>
              {selectedRouteCard && (
                <div className="col-span-2 rounded-lg border border-border bg-surface-muted p-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
                  <div className="text-text-primary"><span className="text-text-muted">Product:</span> {selectedRouteCard.partNumberName || '-'}</div>
                  <div className="text-text-primary"><span className="text-text-muted">Revision:</span> {selectedRouteCard.revision || '-'}</div>
                  <div className="text-text-primary"><span className="text-text-muted">Batch:</span> {selectedRouteCard.workOrderBatchNumber || '-'}</div>
                  <div className="text-text-primary"><span className="text-text-muted">Target Qty:</span> {targetQty != null ? targetQty.toLocaleString() : '-'}</div>
                </div>
              )}
              {selectedRouteCard && (() => {
                const batchNo = selectedRouteCard.workOrderBatchNumber
                const relatedMRs = materialReqs.filter((mr) => mr.workOrderBatchNumber === batchNo || mr.batchNumber === batchNo)
                if (relatedMRs.length === 0) {
                  return (
                    <div className="col-span-2 flex items-center gap-2 p-2.5 rounded-lg bg-error/10 border border-error/30">
                      <AlertTriangle className="w-4 h-4 text-error shrink-0" />
                      <p className="text-[11px] text-error">Material not requested for this batch. Create a Material Requisition before production.</p>
                    </div>
                  )
                }
                const allIssued = relatedMRs.every((m) => m.status === 'Issued')
                if (allIssued) return null
                const statuses = [...new Set(relatedMRs.map((m) => m.status))]
                return (
                  <div className="col-span-2 flex items-center gap-2 p-2.5 rounded-lg bg-warning/10 border border-warning/30">
                    <AlertTriangle className="w-4 h-4 text-warning shrink-0" />
                    <p className="text-[11px] text-warning">Material not fully issued for this batch (Status: {statuses.join(', ')}). Issue all material before production.</p>
                  </div>
                )
              })()}
              {opOptions.length > 0 && (
                <div className="col-span-2">
                  <Select label="Operation Detail *" placeholder="Select the process for this route card..." options={opOptions} value={form.operationDetail} onChange={(e) => handleOperationChange(e.target.value)} error={errors.operationDetail} />
                </div>
              )}
              {selectedRouteCard && opOptions.length === 0 && (
                <p className="col-span-2 text-xs text-warning">This route card has no operations. Select a route card that has processes.</p>
              )}
              {finalQaPending.length > 0 && (
                <div className="col-span-2 flex items-center gap-2 p-2.5 rounded-lg bg-warning/10 border border-warning/30">
                  <AlertTriangle className="w-4 h-4 text-warning shrink-0" />
                  <p className="text-[11px] text-warning">QA not yet submitted for {finalQaPending.map((n) => `"${n}"`).join(', ')}. Submit QA for all other processes before logging the final inspection process.</p>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-text-primary mb-1">Start Date *</label>
                <input type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} className={`w-full rounded-lg border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:ring-1 focus:ring-primary ${errors.date ? 'border-error' : 'border-border'}`} />
                {errors.date && <p className="text-[11px] text-error mt-1">{errors.date}</p>}
              </div>
              <Input id="leStart" label="Start Time *" type="time" value={form.startTime} onChange={(e) => setVal('startTime', e.target.value)} error={errors.startTime} />
              <Input id="leEndDate" label="End Date" type="date" value={form.endDate} onChange={(e) => setVal('endDate', e.target.value)} />
              <Input id="leEnd" label="End Time *" type="time" value={form.endTime} onChange={(e) => setVal('endTime', e.target.value)} error={errors.endTime} />
              <div className="col-span-2">
                <label className="block text-sm font-medium text-text-primary mb-1">Machine</label>
                <input value={form.machine || 'Not assigned'} disabled className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-muted" />
              </div>
              <div className="col-span-2">
                <Input id="leQtyProd" label={`Quantity Produced *${selectedBatch?.unit ? ` (${selectedBatch.unit})` : ''}`} type="number" min="1" placeholder={`e.g. ${remaining != null ? Math.min(remaining, 50) : 50}`} value={form.quantityProduced ?? ''} onChange={(e) => setVal('quantityProduced', e.target.value ? parseInt(e.target.value) : null)} error={errors.quantityProduced} />
                {remaining != null && (
                  <p className="text-[11px] text-text-muted mt-1">Batch target: {targetQty?.toLocaleString()} · Produced so far: {producedSoFar.toLocaleString()} · Remaining: {remaining?.toLocaleString()}</p>
                )}
              </div>
            </div>

            {form.routeCardNo && form.operationDetail && (
              <div className="mt-4">
                <p className="text-[11px] font-medium text-text-muted mb-2">Production Progress - {form.operationDetail}</p>
                <div className="grid grid-cols-3 gap-2 mb-2">
                  <div className="rounded-lg border border-border p-2.5">
                    <p className="text-[10px] text-text-muted">Target</p>
                    <p className="text-sm font-semibold text-text-primary">{targetQty != null ? targetQty.toLocaleString() : '-'}</p>
                  </div>
                  <div className="rounded-lg border border-border p-2.5">
                    <p className="text-[10px] text-text-muted">Produced so far</p>
                    <p className="text-sm font-semibold text-text-primary">{producedSoFar.toLocaleString()}</p>
                  </div>
                  <div className="rounded-lg border border-border p-2.5">
                    <p className="text-[10px] text-text-muted">Remaining</p>
                    <p className={`text-sm font-semibold ${remaining != null && remaining === 0 ? 'text-success' : 'text-text-primary'}`}>{remaining != null ? remaining.toLocaleString() : '-'}</p>
                  </div>
                </div>
                {remaining != null && form.quantityProduced != null && form.quantityProduced > remaining && (
                  <p className="text-[11px] text-error mb-2">Quantity produced ({form.quantityProduced}) exceeds the remaining batch target ({remaining}). Reduce the quantity to continue.</p>
                )}
                <div className="rounded-lg border border-border overflow-hidden">
                  <div className="bg-surface px-3 py-2 text-[11px] font-medium text-text-muted border-b border-border">Previous entries for this process</div>
                  {history.length === 0 ? (
                    <p className="px-3 py-2 text-xs text-text-muted">No entries yet - you are the first.</p>
                  ) : (
                    <div className="divide-y divide-border">
                      {history.map((h) => (
                        <div key={h.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <span className="text-text-primary font-medium">{h.operatorName || 'Unknown'}</span>
                            <span className="text-text-muted"> entered <span className="text-text-primary font-medium">{h.quantityProduced} qty</span>{h.startTime ? <span className="inline-flex items-center gap-1 ml-1.5 align-middle"><span className="px-1.5 py-0.5 rounded bg-surface text-text-muted">{shiftRange(h.date, h.startTime, h.endDate, h.endTime)}</span>{shiftDur(h.date, h.startTime, h.endDate, h.endTime) && <span className="text-[10px] text-success">{shiftDur(h.date, h.startTime, h.endDate, h.endTime)}</span>}</span> : ''} on {fmtDate(h.date)}</span>
                          </div>
                          <div className="text-text-muted shrink-0">{h.machine || ''}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-border bg-surface-muted p-3">
                <p className="text-[10px] font-medium text-text-muted uppercase tracking-wide">Produced</p>
                <p className="text-lg font-bold text-text-primary mt-0.5">{form.quantityProduced ?? '-'}</p>
                <p className="text-[10px] text-text-muted mt-0.5">by {form.operatorName || '-'}</p>
              </div>
              <div className="rounded-lg border border-success/30 bg-success/5 p-3">
                <p className="text-[10px] font-medium text-success uppercase tracking-wide">Accepted</p>
                <p className="text-lg font-bold text-success mt-0.5">{form.acceptableQty ?? '-'}</p>
                <p className="text-[10px] text-success/70 mt-0.5">{viewed?.qaBy ? `checked by ${viewed.qaBy}` : 'not inspected yet'}</p>
              </div>
              <div className={`rounded-lg border p-3 ${form.rejectedQty ? 'border-error/30 bg-error/5' : 'border-border bg-surface-muted'}`}>
                <p className={`text-[10px] font-medium uppercase tracking-wide ${form.rejectedQty ? 'text-error' : 'text-text-muted'}`}>Rejected</p>
                <p className={`text-lg font-bold mt-0.5 ${form.rejectedQty ? 'text-error' : 'text-text-primary'}`}>{form.rejectedQty ?? '-'}</p>
                <p className="text-[10px] text-text-muted mt-0.5">{form.rejectedQty ? 'see reason below' : 'no rejection'}</p>
              </div>
            </div>

            <div className="rounded-lg border border-border">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-surface">
                <p className="text-[11px] font-semibold text-text-primary uppercase tracking-wide">Entry Details</p>
                <span className="text-[10px] text-text-muted">Logged {fmtDate(viewed?.createdAt)} {fmtTime(viewed?.createdAt)}</span>
              </div>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 px-4 py-3 text-xs">
                <div><dt className="text-text-muted">Log Number</dt><dd className="text-text-primary font-medium mt-0.5">{form.logNo}</dd></div>
                <div><dt className="text-text-muted">Date</dt><dd className="text-text-primary font-medium mt-0.5">{fmtDate(form.date)}</dd></div>
                <div><dt className="text-text-muted">Route Card</dt><dd className="text-text-primary font-medium mt-0.5">{form.routeCardNo}</dd></div>
                <div><dt className="text-text-muted">Machine</dt><dd className="text-text-primary font-medium mt-0.5">{form.machine || '-'}</dd></div>
                <div><dt className="text-text-muted">Process</dt><dd className="text-text-primary font-medium mt-0.5">{form.operationDetail || '-'}</dd></div>
                <div><dt className="text-text-muted">Entered By</dt><dd className="text-text-primary font-medium mt-0.5">{form.operatorName || '-'}</dd></div>
                <div><dt className="text-text-muted">Start Time</dt><dd className="text-text-primary font-medium mt-0.5">{fmtDate(form.date)} {form.startTime || '-'}</dd></div>
                <div><dt className="text-text-muted">End Time</dt><dd className="text-text-primary font-medium mt-0.5">{fmtDate(form.endDate || form.date)} {form.endTime || '-'}</dd></div>
              </dl>
            </div>

            <div className="rounded-lg border border-border">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-surface">
                <div className="flex items-center gap-2">
                  <ShieldCheck className={`w-4 h-4 ${qaDone ? 'text-success' : 'text-text-muted'}`} />
                  <p className="text-[11px] font-semibold text-text-primary uppercase tracking-wide">Quality Inspection</p>
                </div>
                {qaDone ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-success/10 text-success"><ShieldCheck className="w-3 h-3" />QA Done</span>
                ) : (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-text-muted/10 text-text-muted">QA Pending</span>
                )}
              </div>
              {qaDone && (
                <div className="px-4 pt-3 text-[11px] text-text-muted flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-success" />
                  Inspected by <span className="text-text-primary font-medium">{viewed?.qaBy}</span> on {fmtDate(viewed?.qaAt)} at {fmtTime(viewed?.qaAt)}
                </div>
              )}
              <div className="px-4 pt-3 pb-4">
                <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                  <Input id="qaAccepted" label={`Accepted Quantity${selectedBatch?.unit ? ` (${selectedBatch.unit})` : ''}`} type="number" min="0" placeholder="e.g. 48" value={form.acceptableQty ?? ''} onChange={(e) => setVal('acceptableQty', e.target.value ? parseInt(e.target.value) : null)} disabled={mode === 'view'} error={mode === 'qa' ? errors.acceptableQty : undefined} />
                  <Input id="qaRejected" label={`Rejected Quantity${selectedBatch?.unit ? ` (${selectedBatch.unit})` : ''}`} type="number" min="0" placeholder="e.g. 2" value={form.rejectedQty ?? ''} onChange={(e) => setVal('rejectedQty', e.target.value ? parseInt(e.target.value) : null)} disabled={mode === 'view'} error={mode === 'qa' ? errors.rejectedQty : undefined} />
                  <div className="col-span-2"><Input id="qaReason" label="Rejection Reason" placeholder="e.g. Surface defect" value={form.rejectionReason} onChange={(e) => setVal('rejectionReason', e.target.value)} disabled={mode === 'view'} error={mode === 'qa' ? errors.rejectionReason : undefined} /></div>
                  <div className="col-span-2"><Input id="qaRemarks" label="QA Remarks" placeholder="Inspection notes..." value={form.remarks} onChange={(e) => setVal('remarks', e.target.value)} disabled={mode === 'view'} /></div>
                </div>
                {mode === 'qa' && (
                  <p className="mt-3 text-[11px] text-text-muted border-t border-border pt-2">QA will be recorded as <span className="text-text-primary font-medium">{userName || 'current user'}</span> at the time of submission.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Log Entry" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this log entry? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}