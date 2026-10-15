'use client'

import { useState, useMemo, useEffect, useRef } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { Modal } from '@/components/ui/Modal'
import { useQualityStore } from '@/store/qualityStore'
import { useProductionStore } from '@/store/productionStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useAuthStore } from '@/store/authStore'
import { FilterBar } from '@/components/ui/FilterBar'
import InspectionMatrix, { isOutOfTolerance } from '@/components/ui/InspectionMatrix'
import type { MatrixReading } from '@/components/ui/InspectionMatrix'
import { Eye, Plus, Pencil, Trash2, AlertTriangle, Info, Play, X } from 'lucide-react'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { Pagination } from '@/components/ui/Pagination'
import { toast } from '@/components/ui/Toast'
import { confirmDialog } from '@/components/ui/ConfirmDialog'

interface FormData {
  inspectionNo: string; date: string; operationDetail: string
  partNumber: string; qpRef: string; inspectedBy: string; batchId: string; batchNumber: string
  productNo: string; workOrderId: string; workOrderBatchNumber: string
  revision: string; routeCardNo: string; rcId: string
  quantityAccepted: string; quantityRejected: string; rejectionReason: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  inspectionNo: '', date: '', operationDetail: '',
  partNumber: '', qpRef: '', inspectedBy: '', batchId: '', batchNumber: '',
  productNo: '', workOrderId: '', workOrderBatchNumber: '', revision: '', routeCardNo: '', rcId: '',
  quantityAccepted: '', quantityRejected: '', rejectionReason: '',
}

const normOp = (s: string | null | undefined) => String(s || '').trim().toLowerCase()

const draftOpts = [
    { value: 'Not Started', label: 'Not Started' },
    { value: 'Draft', label: 'Draft' },
    { value: 'Completed', label: 'Completed' },
  ]

export default function InprocessInspectionPage() {
  const can = useAuthStore((s) => s.can)
  const { inprocessInspections, qualityPlans, addInprocessInspection, updateInprocessInspection, deleteInprocessInspection, fetchQualityPlans, fetchInprocessInspections } = useQualityStore()
  const { batches, fetchBatches, routeCards, fetchRouteCards } = useProductionStore()
  const { products, parts, fetchProducts, fetchParts } = useEngineeringStore()
  const { getName } = useFeatureNames()
  const authUser = useAuthStore((s) => s.user)
  const authName = authUser ? `${authUser.firstName || ''} ${authUser.lastName || ''}`.trim() : ''
  useEffect(() => { fetchQualityPlans(); fetchInprocessInspections(); fetchBatches(); fetchProducts(); fetchParts(); fetchRouteCards() }, [])
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [status, setStatus] = useState('')
  const [selectedBatchId, setSelectedBatchId] = useState('')
  const [selectedProductNo, setSelectedProductNo] = useState('')
  const [selectedProcessId, setSelectedProcessId] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [readings, setReadings] = useState<MatrixReading[]>([])
  const [serialInput, setSerialInput] = useState('')
  const [serialError, setSerialError] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)

  interface Row {
    key: string
    planId: string
    inspectionNo: string | null
    date: string | null
    partNumber: string | null
    processName: string | null
    batchNumber: string | null
    routeCardNo: string | null
    batchQty: string | null
    serials: number
    failed: number
    status: string
    result: string | null
    insp: typeof inprocessInspections[0] | null
    processId: string | null
  }

  const batchOpts = batches.map((b) => ({ value: b.id, label: `${b.batchNumber}${b.productNo ? ` - ${b.productNo}` : ''}${b.revision ? ` (Rev ${b.revision})` : ''}${b.batchQuantity ? ` | Qty ${b.batchQuantity}` : ''}` }))
  const selectedBatch = batches.find((b) => b.id === selectedBatchId) || null
  const productOpts = products.filter((p) => p.status !== 'Inactive').map((p) => ({ value: p.productNo, label: `[Product] ${p.productNo} - ${p.name}` }))

  const inspectedBatches = useMemo(() => {
    const map = new Map<string, Set<string>>()
    for (const i of inprocessInspections) {
      const p = i.qpRef ? qualityPlans.find((x) => x.planId === i.qpRef) : null
      if (!p?.processId || !i.batchNumber) continue
      if (!map.has(p.processId)) map.set(p.processId, new Set())
      map.get(p.processId)!.add(i.batchNumber)
    }
    return map
  }, [inprocessInspections, qualityPlans])

  function rcProductNo(rc: (typeof routeCards)[number]): string {
    const b = rc.batchId ? batches.find((x) => x.id === rc.batchId) : null
    if (b?.productNo) return b.productNo
    if (rc.partNumberName) return rc.partNumberName.split('/')[0].trim()
    const p = products.find((x) => x.id === rc.productId)
    return p?.productNo || ''
  }

  const startProductNos = useMemo(() => new Set(routeCards.map((rc) => rcProductNo(rc)).filter(Boolean)), [routeCards, batches, products])
  const startProductOpts = products
    .filter((p) => p.status !== 'Inactive' && startProductNos.has(p.productNo))
    .map((p) => ({ value: p.productNo, label: `[Product] ${p.productNo} - ${p.name}` }))

  const startRcOpts = useMemo(() => {
    if (!form.productNo) return []
    return routeCards
      .filter((rc) => rcProductNo(rc) === form.productNo)
      .map((rc) => {
        const b = rc.batchId ? batches.find((x) => x.id === rc.batchId) : null
        return { value: rc.id, label: `${rc.routeCardNo} — ${b?.batchNumber || 'no batch'}${rc.revision ? ` (Rev ${rc.revision})` : ''}` }
      })
  }, [routeCards, batches, form.productNo])

  const selectedRc = form.rcId ? routeCards.find((r) => r.id === form.rcId) || null : null
  const formBatch = form.batchId || form.batchNumber
    ? batches.find((b) => (form.batchId && b.id === form.batchId) || (form.batchNumber && b.batchNumber === form.batchNumber)) || null
    : null
  const selectedPlan = qualityPlans.find((q) => q.planId === form.qpRef) || null
  const procOpts = useMemo(() => {
    if (!form.productNo || !selectedRc) return []
    const rcOps = new Set(
      (selectedRc.lines || [])
        .filter((l) => !l.isFinalInspection)
        .map((l) => normOp(l.operationDetail))
        .filter(Boolean)
    )
    const seen = new Map<string, { value: string; label: string }>()
    for (const q of qualityPlans) {
      if (q.productPartNo !== form.productNo || !q.processId) continue
      if (q.finalInspection === true) continue
      if (!normOp(q.processName) || !rcOps.has(normOp(q.processName))) continue
      if (seen.has(q.processId)) continue
      seen.set(q.processId, { value: q.processId, label: `${q.processName || q.processId} (${q.planId})` })
    }
    return [...seen.values()]
  }, [qualityPlans, form.productNo, selectedRc])
  const filterProcOpts = useMemo(() => {
    const seen = new Map<string, { value: string; label: string }>()
    for (const q of qualityPlans) {
      if (selectedProductNo && q.productPartNo !== selectedProductNo) continue
      if (q.finalInspection === true) continue
      if (!q.processId || seen.has(q.processId)) continue
      seen.set(q.processId, { value: q.processId, label: `${q.processName || q.processId} (${q.planId})` })
    }
    return [...seen.values()]
  }, [qualityPlans, selectedProductNo])
  const serials = useMemo(() => [...new Set(readings.map((r) => r.serialNumber))], [readings])
  const fails = readings.filter((r) => r.actualValue && selectedPlan?.lines?.some((l) => l.id === r.qualityPlanLineId && isOutOfTolerance(l, r.actualValue))).length
  const ootPending = readings.some((r) => r.actualValue.trim() && selectedPlan?.lines?.some((l) => l.id === r.qualityPlanLineId && isOutOfTolerance(l, r.actualValue)) && !r.remarks.trim())

  const routeCardCheck = useMemo(() => {
    if (!form.rcId || !selectedPlan?.processId) return { ok: true, message: '' }
    if (!selectedRc) return { ok: false, message: 'Select a route card first.' }
    const line = (selectedRc.lines || []).find((l) => normOp(l.operationDetail) === normOp(selectedPlan.processName))
    if (!line) return { ok: false, message: `Process "${selectedPlan.processName}" is not part of route card ${selectedRc.routeCardNo}. Pick another process.` }
    if (line.isFinalInspection) return { ok: false, message: `"${selectedPlan.processName}" is the Final Inspection process. Record it under Quality → Final Inspection instead.` }
    return { ok: true, message: '' }
  }, [form.rcId, selectedRc, selectedPlan])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    const selBatch = batches.find((b) => b.id === selectedBatchId)
    const planOf = (i: typeof inprocessInspections[0]) => (i.qpRef ? qualityPlans.find((p) => p.planId === i.qpRef) : null)
    const rows: Row[] = inprocessInspections.map((i) => {
      const plan = planOf(i)
      return {
        key: i.id,
        planId: i.qpRef || '-',
        inspectionNo: i.inspectionNo,
        date: i.date || null,
        partNumber: i.partNumber || plan?.productPartNo || null,
        processName: plan?.processName || i.operationDetail || null,
        processId: plan?.processId || null,
        batchNumber: i.batchNumber || null,
        routeCardNo: i.routeCardNo || null,
        batchQty: batches.find((b) => b.batchNumber === i.batchNumber)?.batchQuantity || null,
        serials: [...new Set((i.readings || []).map((r) => r.serialNumber))].length,
        failed: i.quantityRejected || 0,
        status: i.status || 'Draft',
        result: i.result || null,
        insp: i,
      }
    })
    return rows.filter(
      (r) =>
        (!status || r.status === status) &&
        (!selectedProductNo || r.partNumber === selectedProductNo) &&
        (!selectedProcessId || r.processId === selectedProcessId) &&
        (!selectedBatchId || r.batchNumber === selBatch?.batchNumber) &&
        (!q ||
          r.planId.toLowerCase().includes(q) ||
          (r.inspectionNo || '').toLowerCase().includes(q) ||
          (r.partNumber || '').toLowerCase().includes(q) ||
          (r.processName || '').toLowerCase().includes(q) ||
          (r.batchNumber || '').toLowerCase().includes(q))
    )
  }, [qualityPlans, inprocessInspections, batches, selectedBatchId, selectedProductNo, selectedProcessId, search, status])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function nextInspectionNo() {
    const prefix = `IP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-`
    const nums = inprocessInspections
      .filter((i) => i.inspectionNo.startsWith(prefix))
      .map((i) => parseInt(i.inspectionNo.split('-').pop() || '0', 10))
    return `${prefix}${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0')}`
  }

  function openStart() {
    setForm({
      ...emptyForm,
      inspectionNo: nextInspectionNo(),
      date: new Date().toISOString().slice(0, 10),
      inspectedBy: authName,
    })
    setErrors({})
    setReadings([])
    setSerialInput('')
    setSerialError('')
    setFormError('')
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setReadings([])
    setSerialInput('')
    setSerialError('')
    setFormError('')
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(item: typeof inprocessInspections[0], view = false) {
    const plan = item.qpRef ? qualityPlans.find((p) => p.planId === item.qpRef) : null
    const rc = routeCards.find((r) => r.routeCardNo === item.routeCardNo && (!item.batchId || r.batchId === item.batchId))
      || (item.batchId ? routeCards.find((r) => r.batchId === item.batchId) : null)
      || null
    setForm({
      inspectionNo: item.inspectionNo, date: item.date || '',
      operationDetail: item.operationDetail || plan?.processName || '',
      partNumber: item.partNumber || plan?.productPartNo || '', qpRef: item.qpRef || '',
      inspectedBy: item.inspectedBy || '', batchId: item.batchId || '', batchNumber: item.batchNumber || '',
      productNo: item.partNumber || plan?.productPartNo || '',
      workOrderId: (item as any).workOrderId || '',
      workOrderBatchNumber: (item as any).workOrderBatchNumber || '',
      revision: (item as any).revision || '',
      routeCardNo: item.routeCardNo || '',
      rcId: rc?.id || '',
      quantityAccepted: item.quantityAccepted != null ? String(item.quantityAccepted) : '',
      quantityRejected: item.quantityRejected != null ? String(item.quantityRejected) : '',
      rejectionReason: item.rejectionReason || '',
    })
    setReadings((item.readings || []).map((r) => ({ serialNumber: r.serialNumber, qualityPlanLineId: r.qualityPlanLineId, actualValue: r.actualValue, remarks: r.remarks || '' })))
    setErrors({})
    setSerialInput('')
    setSerialError('')
    setFormError('')
    setEditId(item.id)
    setMode(view ? 'view' : 'edit')
    setShowForm(true)
  }

  function addSerial() {
    const s = serialInput.trim()
    setSerialError('')
    if (!s) return
    if (serials.includes(s)) { setSerialError(`Serial number ${s} already added.`); return }
    const lines = selectedPlan?.lines || []
    const ootNoRemarks = readings.filter((r) => r.actualValue.trim() && lines.some((l) => l.id === r.qualityPlanLineId && isOutOfTolerance(l, r.actualValue)) && !r.remarks.trim())
    if (ootNoRemarks.length) {
      setSerialError(`Enter remarks for the ${ootNoRemarks.length} out-of-tolerance reading${ootNoRemarks.length > 1 ? 's' : ''} (red cells) before adding another serial.`)
      return
    }
    setReadings((prev) => [...prev, ...lines.map((l) => ({ serialNumber: s, qualityPlanLineId: l.id, actualValue: '', remarks: '' }))])
    setSerialInput('')
  }

  function removeSerial(s: string) {
    setReadings((prev) => prev.filter((r) => r.serialNumber !== s))
  }

  function setReading(r: MatrixReading) {
    setReadings((prev) => {
      const i = prev.findIndex((x) => x.serialNumber === r.serialNumber && x.qualityPlanLineId === r.qualityPlanLineId)
      if (i < 0) return [...prev, r]
      const next = [...prev]
      next[i] = r
      return next
    })
  }

  function validateFor(statusFlag: 'Draft' | 'Completed'): string {
    if (!form.productNo) return 'Select a product first'
    if (!form.rcId) return 'Select a route card first'
    if (!form.batchId) return 'The selected route card has no batch linked. Link a batch to the route card first (Production → Route Card).'
    if (!form.qpRef) return 'Select a Process to auto-load its quality plan lines'
    if (!routeCardCheck.ok) return routeCardCheck.message
    if (!form.inspectionNo.trim()) return 'Inspection No is required'
    if (!form.date.trim()) return 'Date is required'
    const accRaw = form.quantityAccepted.trim()
    const rejRaw = form.quantityRejected.trim()
    if (accRaw === '' && rejRaw !== '') return 'Enter Accepted Quantity first — rejected quantity is counted against it'
    if (accRaw !== '' && (Number.isNaN(Number(accRaw)) || Number(accRaw) < 0)) return 'Accepted Quantity must be a number 0 or more'
    if (rejRaw !== '' && (Number.isNaN(Number(rejRaw)) || Number(rejRaw) < 0)) return 'Rejected Quantity must be a number 0 or more'
    const rejNum = rejRaw === '' ? 0 : Number(rejRaw)
    if (rejNum > 0 && !form.rejectionReason.trim()) return 'Rejection reason is required when rejected quantity is more than 0'
    if (!serials.length) return 'Add at least one serial number'
    const lines = selectedPlan?.lines || []
    if (statusFlag === 'Completed') {
      const missing = readings.filter((r) => !r.actualValue.trim())
      if (missing.length) return `Complete all actual readings first (${missing.length} empty cell${missing.length > 1 ? 's' : ''}). You can Save Draft and continue later.`
      const ootNoRemarks = readings.filter((r) => r.actualValue.trim() && lines.some((l) => l.id === r.qualityPlanLineId && isOutOfTolerance(l, r.actualValue)) && !r.remarks.trim())
      if (ootNoRemarks.length) return `Enter remarks for ${ootNoRemarks.length} out-of-tolerance reading${ootNoRemarks.length > 1 ? 's' : ''} (highlighted in red).`
    }
    return ''
  }

  async function handleSave(statusFlag: 'Draft' | 'Completed') {
    if (savingRef.current) return
    const err = validateFor(statusFlag)
    if (err) { setFormError(err); return }
    const required = selectedPlan?.samplesRequired ? Number(selectedPlan.samplesRequired) : 0
    if (statusFlag === 'Completed' && required > 0 && serials.length < required) {
      const ok = await confirmDialog.ask({
        title: 'Complete Inspection',
        message: `Are you sure you want to complete? As per quality plan, ${required} sample to be tested but tested only ${serials.length}.`,
        confirmLabel: 'Save',
        cancelLabel: 'Cancel',
      })
      if (!ok) return
    }
    const lines = readings
      .filter((r) => r.actualValue.trim() || r.remarks.trim())
      .map((r) => ({ qualityPlanId: selectedPlan!.id, qualityPlanLineId: r.qualityPlanLineId, serialNumber: r.serialNumber, actualValue: r.actualValue.trim(), remarks: r.remarks.trim() || undefined }))
    const accRaw = form.quantityAccepted.trim()
    const rejRaw = form.quantityRejected.trim()
    const quantityAccepted = accRaw === '' ? null : Number(accRaw)
    let quantityRejected = rejRaw === '' ? null : Number(rejRaw)
    if (quantityAccepted !== null && quantityRejected === null) quantityRejected = 0
    const rc = selectedRc
    const payload = {
      inspectionNo: form.inspectionNo, date: form.date || null,
      operationDetail: form.operationDetail || null,
      partNumber: form.partNumber || null, qpRef: form.qpRef || null,
      batchId: form.batchId || null, batchNumber: form.batchNumber || null,
      routeCardNo: rc?.routeCardNo || form.routeCardNo || null,
      inspectedBy: form.inspectedBy || null,
      workOrderId: form.workOrderId || null,
      revision: form.revision || null,
      quantityAccepted, quantityRejected,
      rejectionReason: (quantityRejected !== null && quantityRejected > 0) ? form.rejectionReason.trim() : (form.rejectionReason.trim() || null),
      status: statusFlag, lines,
    }
    savingRef.current = true
    setSaving(true)
    try {
      if (editId) {
        await updateInprocessInspection(editId, payload)
      } else {
        await addInprocessInspection(payload)
      }
      toast.success(statusFlag === 'Completed' ? 'Inspection completed' : 'Draft saved')
      setShowForm(false)
    } catch (e: any) {
      toast.error(e?.response?.data?.message || e?.message || 'Failed to save inspection. Please try again.')
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId || savingRef.current) return
    savingRef.current = true
    try {
      await deleteInprocessInspection(deleteId)
      toast.success('Inspection deleted')
      setDeleteId(null)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete')
    } finally {
      savingRef.current = false
    }
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (k === 'qpRef') { setReadings([]); setSerialInput(''); setSerialError('') }
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
    setFormError('')
  }

  const editing = mode !== 'view'

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Quality</span><span>/</span><span className="text-text-primary font-medium">{getName('inprocess_inspection')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('inprocess_inspection')}</h1><p className="text-sm text-text-muted mt-0.5">Start by picking product → route card → process (only processes on that route card are shown) — enter accepted / rejected quantity and serial readings</p></div>
            {can('QUALITY_INPROCESS_INSPECTION_CREATE') && (
              <Button size="sm" onClick={openStart}><Play className="w-4 h-4 mr-1" />Start Inspection</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search inspections..."
            searchValue={search}
            onSearchChange={(v) => { setSearch(v); setPage(1) }}
            onReset={() => { setSearch(''); setStatus(''); setSelectedBatchId(''); setSelectedProductNo(''); setSelectedProcessId('') }}
            count={filtered.length}
          >
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Product</label>
              <div className="w-56">
                <SearchableSelect
                  options={productOpts}
                  value={selectedProductNo}
                  onChange={(v) => { setSelectedProductNo(v); setSelectedProcessId(''); setSelectedBatchId('') }}
                  placeholder="Search & select product..."
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Process</label>
              <Select className="w-56" options={[{ value: '', label: 'All Processes' }, ...filterProcOpts]} value={selectedProcessId} onChange={(e) => { setSelectedProcessId(e.target.value); setSelectedBatchId('') }} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Batch</label>
              <Select className="w-60" options={[{ value: '', label: 'Select a batch...' }, ...batchOpts]} value={selectedBatchId} onChange={(e) => setSelectedBatchId(e.target.value)} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Status</label>
              <Select className="w-44" options={[{ value: '', label: 'All Statuses' }, ...draftOpts]} value={status} onChange={(e) => setStatus(e.target.value)} />
            </div>
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">
              {search ? 'No matching inspections found' : 'No inspections yet. Click "Start Inspection" — select product, route card and process to begin.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Inspection No / Plan</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Process</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Route Card</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Batch</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Qty</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Rev</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Serials</th>
<th className="px-3 py-2 text-left font-medium text-text-muted">Failed</th>
                 <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Result</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((row) => (
                    <tr key={row.key} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2">
                        <span className="text-text-primary font-medium">{row.inspectionNo || row.planId}</span>
                        {row.inspectionNo && <span className="block text-[10px] text-text-muted">plan {row.planId}</span>}
                      </td>
                      <td className="px-3 py-2 text-text-muted">{row.date || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{row.partNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{row.processName || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{row.routeCardNo || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{row.batchNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{row.batchQty || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{(row.insp as any)?.revision || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{row.serials}</td>
<td className="px-3 py-2">{row.failed ? <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-error/10 text-error">{row.failed}</span> : <span className="text-text-muted">0</span>}</td>
                     <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${row.status === 'Completed' ? 'bg-success/10 text-success' : row.status === 'Draft' ? 'bg-warning/10 text-warning' : 'bg-text-muted/10 text-text-muted'}`}>{row.status}</span></td>
                      <td className="px-3 py-2">{row.result ? <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${row.result === 'Accepted' ? 'bg-success/10 text-success' : row.result === 'Rejected' ? 'bg-error/10 text-error' : 'bg-warning/10 text-warning'}`}>{row.result}</span> : <span className="text-text-muted">-</span>}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openEdit(row.insp!, true)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                          {can('QUALITY_INPROCESS_INSPECTION_EDIT') && row.status === 'Draft' && <Button size="sm" variant="secondary" onClick={() => openEdit(row.insp!)}><Play className="w-3 h-3 mr-1" />Continue</Button>}
                          {can('QUALITY_INPROCESS_INSPECTION_DELETE') && (
                          <button onClick={() => setDeleteId(row.insp!.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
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

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-black/70" onClick={() => setShowForm(false)} />
          <div className="relative bg-surface shadow-xl w-full h-[92vh] mx-4 rounded-xl border border-border flex flex-col animate-slide-in">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-semibold text-text-primary">{editId ? (mode === 'view' ? 'View In-process Inspection' : 'Edit In-process Inspection') : 'Start In-process Inspection'}</h2>
                <span className="text-xs text-text-muted">{serials.length} serial{serials.length !== 1 ? 's' : ''} · {readings.filter((r) => r.actualValue.trim()).length} readings · {fails} out of tolerance</span>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => setShowForm(false)}>{mode === 'view' ? 'Close' : 'Cancel'}</Button>
                {editing && <><Button variant="secondary" size="sm" onClick={() => handleSave('Draft')} loading={saving}>Save Draft</Button><Button size="sm" onClick={() => handleSave('Completed')} loading={saving}>Complete</Button></>}
                <button onClick={() => setShowForm(false)} className="p-1.5 text-text-muted hover:text-text-primary rounded-lg hover:bg-sidebar-hover"><X className="w-4 h-4" /></button>
              </div>
            </div>
            <div className="flex-1 overflow-auto min-h-0 p-5">
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            <SearchableSelect
              id="ipiProduct"
              label="Product *"
              entity="product"
              options={startProductOpts}
              placeholder={startProductOpts.length > 0 ? '1. Select product (has route cards)...' : 'No products with route cards yet'}
              value={form.productNo}
              onChange={(v) => {
                if (v === form.productNo) return
                setForm((prev) => ({
                  ...prev,
                  productNo: v,
                  partNumber: v,
                  rcId: '', batchId: '', batchNumber: '', routeCardNo: '',
                  workOrderId: '', workOrderBatchNumber: '', revision: '',
                  operationDetail: '', qpRef: '',
                }))
                setReadings([]); setSerialInput(''); setSerialError(''); setFormError('')
              }}
              disabled={!editing}
            />
            {form.productNo ? (
              startRcOpts.length > 0 ? (
                <Select
                  id="ipiRcSelect"
                  label="Route Card *"
                  options={startRcOpts}
                  placeholder="2. Select route card..."
                  value={form.rcId}
                  onChange={(e) => {
                    if (e.target.value === form.rcId) return
                    const rc = routeCards.find((r) => r.id === e.target.value)
                    const b = rc?.batchId ? batches.find((x) => x.id === rc.batchId) : null
                    setForm((prev) => ({
                      ...prev,
                      rcId: e.target.value,
                      batchId: b?.id || '',
                      batchNumber: b?.batchNumber || '',
                      routeCardNo: rc?.routeCardNo || '',
                      productNo: b?.productNo || prev.productNo,
                      partNumber: b?.productNo || prev.partNumber,
                      workOrderId: b?.workOrderId || rc?.workOrderId || '',
                      workOrderBatchNumber: b?.batchNumber || rc?.workOrderBatchNumber || '',
                      revision: b?.revision || rc?.revision || prev.revision,
                      operationDetail: '',
                      qpRef: '',
                    }))
                    setReadings([]); setSerialInput(''); setSerialError(''); setFormError('')
                  }}
                  disabled={!editing}
                />
              ) : (
                <Input id="ipiRcSelect" label="Route Card" placeholder="No route cards for this product yet" disabled value="" />
              )
            ) : (
              <Input id="ipiRcSelect" label="Route Card" placeholder="Select a product first" disabled value="" />
            )}
            {form.rcId ? (
              procOpts.length > 0 ? (
                <Select id="ipiProc" label="Process *" options={procOpts} placeholder="3. Select process..." value={selectedPlan?.processId || ''} onChange={(e) => {
                  if (e.target.value === selectedPlan?.processId) return
                  const q = qualityPlans.find((x) => x.productPartNo === form.productNo && x.processId === e.target.value && x.finalInspection !== true)
                    || qualityPlans.find((x) => x.productPartNo === form.productNo && x.processId === e.target.value)
                  setForm((prev) => ({
                    ...prev,
                    qpRef: q?.planId || '',
                    partNumber: q?.productPartNo || prev.partNumber,
                    operationDetail: q?.processName || '',
                  }))
                  setReadings([]); setSerialInput(''); setSerialError(''); setFormError('')
                }} disabled={!editing} />
              ) : (
                <Input id="ipiProc" label="Process" placeholder="No quality plans for this route card's processes" disabled value={form.operationDetail} />
              )
            ) : (
              <Input id="ipiProc" label="Process" placeholder="Select a route card first" disabled value="" />
            )}
            <Input id="ipiInspectionNo" label="Inspection No *" placeholder="Auto-generated" value={form.inspectionNo} onChange={(e) => setVal('inspectionNo', e.target.value)} error={errors.inspectionNo} disabled={!editing} />
            <Input id="ipiDate" label="Date *" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} error={errors.date} disabled={!editing} />
            <Input id="ipiInspBy" label="Inspected By" placeholder="Auto-captured from logged-in user" value={form.inspectedBy} onChange={(e) => setVal('inspectedBy', e.target.value)} disabled={!editing} />
            <Input id="ipiRc" label="Route Card / Batch" placeholder="Filled from selected route card" disabled value={form.routeCardNo ? `${form.routeCardNo}${form.batchNumber ? ` · ${form.batchNumber}` : ''}${formBatch?.batchQuantity ? ` · Qty ${formBatch.batchQuantity}` : ''}` : ''} />
          </div>

          {selectedPlan && (
            <div className="bg-sidebar-hover/50 rounded-lg px-4 py-3 text-xs text-text-muted flex items-center gap-2 flex-wrap">
              <Info className="w-3.5 h-3.5 text-primary shrink-0" />
              <span className="font-medium text-text-primary">{selectedPlan.planId}</span>
              <span>{selectedPlan.productPartNo} · Rev {form.revision || selectedPlan.revision || '-'} · {selectedPlan.processName || '-'} · Batch {form.batchNumber || '-'} · Qty {formBatch?.batchQuantity || '-'}</span>
              <span className="ml-auto">{selectedPlan.lines?.length || 0} inspection lines{selectedPlan.samplesRequired ? <> · <span className="font-bold text-text-primary">{selectedPlan.samplesRequired} sample to be tested as per quality plan</span></> : ''}</span>
            </div>
          )}

          {form.rcId && selectedPlan && !routeCardCheck.ok && (
            <div className="bg-warning/10 border border-warning/30 rounded-lg px-4 py-3 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-warning shrink-0" />
              <span className="text-warning font-medium">{routeCardCheck.message}</span>
            </div>
          )}

          {editing && selectedPlan && (
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1.5">Serial Numbers <span className="text-text-muted/70">(one per piece checked — e.g. 10 of 1000)</span></label>
              <div className="flex gap-2">
                <Input className="max-w-xs" placeholder="e.g. SN-101" value={serialInput} onChange={(e) => { setSerialInput(e.target.value); setSerialError('') }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSerial() } }} />
                <Button variant="secondary" size="sm" onClick={addSerial} disabled={ootPending || !editing} title={ootPending ? 'Enter remarks for out-of-tolerance readings first' : ''}><Plus className="w-3.5 h-3.5 mr-1" />Add Serial</Button>
              </div>
              {serialError && <p className="mt-1 text-xs text-error">{serialError}</p>}
            </div>
          )}

          {formError && (
            <div className="flex items-start gap-2 rounded-lg border border-error/30 bg-error/5 px-3 py-2 text-xs text-error">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {selectedPlan && (
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1.5">Readings <span className="text-text-muted/70">(actuals outside tolerance turn red — remarks become mandatory)</span></label>
              <InspectionMatrix
                lines={selectedPlan?.lines || []}
                serials={serials}
                readings={readings}
                editable={editing}
                lockOthers={ootPending}
                serialWarnings={{}}
                onReadingChange={setReading}
                onRemoveSerial={removeSerial}
              />
            </div>
          )}

          <div className="rounded-lg border border-border bg-surface-muted px-4 py-3">
            <p className="text-[11px] font-semibold text-text-primary uppercase tracking-wide mb-3">QA Update</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Input id="ipiAcceptedQty" label="Accepted Quantity" type="number" min="0" placeholder="e.g. 98" value={form.quantityAccepted} onChange={(e) => {
                const v = e.target.value
                setForm((prev) => ({ ...prev, quantityAccepted: v, quantityRejected: v !== '' && prev.quantityRejected === '' ? '0' : prev.quantityRejected }))
                if (errors.quantityAccepted) setErrors((prev) => { const n = { ...prev }; delete n.quantityAccepted; return n })
                setFormError('')
              }} disabled={!editing} />
              <Input id="ipiRejectedQty" label="Rejected Quantity" type="number" min="0" placeholder="0" value={form.quantityRejected} onChange={(e) => setVal('quantityRejected', e.target.value)} disabled={!editing} />
              {Number(form.quantityRejected) > 0 && (
                <div className="col-span-2">
                  <Input id="ipiRejectionReason" label="Rejection Reason *" placeholder="e.g. Surface finish out of tolerance" value={form.rejectionReason} onChange={(e) => setVal('rejectionReason', e.target.value)} disabled={!editing} />
                </div>
              )}
            </div>
          </div>
        </div>
            </div>
          </div>
        </div>
      )}

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete In-process Inspection" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this inspection record and all its serial-wise readings? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
