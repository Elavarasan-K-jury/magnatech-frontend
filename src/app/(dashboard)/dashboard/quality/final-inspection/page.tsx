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
import { useSalesStore } from '@/store/salesStore'
import { useAuthStore } from '@/store/authStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import InspectionMatrix, { isOutOfTolerance } from '@/components/ui/InspectionMatrix'
import type { MatrixReading } from '@/components/ui/InspectionMatrix'
import { Eye, Plus, Pencil, Trash2, AlertTriangle, Info, ShieldCheck, Play, X, CheckCircle } from 'lucide-react'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { toast } from '@/components/ui/Toast'
import { confirmDialog } from '@/components/ui/ConfirmDialog'
import { creditFromFinalInspection, getFGCredits } from '@/lib/api'

interface FormData {
  inspectionNo: string; date: string; workOrderBatchNumber: string; partNumber: string
  qpRef: string; inspectedBy: string; customerName: string; orderNumber: string; workOrderId: string
  revision: string; quantityAccepted: string; quantityRejected: string; rejectionReason: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  inspectionNo: '', date: '', workOrderBatchNumber: '', partNumber: '',
  qpRef: '', inspectedBy: '', customerName: '', orderNumber: '', workOrderId: '', revision: '',
  quantityAccepted: '', quantityRejected: '', rejectionReason: '',
}

const draftOpts = [
  { value: 'Draft', label: 'Draft' },
  { value: 'Completed', label: 'Completed' },
  { value: 'Not Started', label: 'Not Started' },
  { value: 'Awaiting Batch', label: 'Awaiting Batch' },
]

export default function FinalInspectionPage() {
  const can = useAuthStore((s) => s.can)
  const { finalInspections, qualityPlans, inprocessInspections, addFinalInspection, updateFinalInspection, deleteFinalInspection, fetchQualityPlans, fetchFinalInspections, fetchInprocessInspections } = useQualityStore()
  const { batches, fetchBatches, routeCards, fetchRouteCards, logEntries, fetchLogEntries } = useProductionStore()
  const { products, fetchProducts } = useEngineeringStore()
  const { workOrders, fetchWorkOrders } = useSalesStore()
  const { getName } = useFeatureNames()
  const authUser = useAuthStore((s) => s.user)
  const authName = authUser ? `${authUser.firstName || ''} ${authUser.lastName || ''}`.trim() : ''
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [selectedBatchNo, setSelectedBatchNo] = useState('')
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
  const [creditedInspIds, setCreditedInspIds] = useState<Set<string>>(new Set())
  const [creditingId, setCreditingId] = useState<string | null>(null)
  useEffect(() => {
    fetchQualityPlans({ limit: '200' }); fetchFinalInspections({ limit: '200' }); fetchInprocessInspections({ limit: '500' }); fetchBatches({ limit: '200' }); fetchProducts(); fetchWorkOrders(); fetchRouteCards({ limit: '200' }); fetchLogEntries({ limit: '500' })
    getFGCredits({ limit: '500' })
      .then((res) => {
        const ids = (res.data || []).filter((c) => c.finalInspectionId && c.status !== 'Cancelled').map((c) => c.finalInspectionId as string)
        setCreditedInspIds(new Set(ids))
      })
      .catch(() => {})
  }, [])

  const batchOpts = batches.map((b) => ({ value: b.batchNumber, label: `${b.batchNumber}${b.productNo ? ` - ${b.productNo}` : ''}${b.revision ? ` (Rev ${b.revision})` : ''}${b.batchQuantity ? ` | Qty ${b.batchQuantity}` : ''}` }))
  const filteredBatchOpts = useMemo(() => form.partNumber ? batchOpts.filter((o) => {
    const b = batches.find((x) => x.batchNumber === o.value)
    return !b?.productNo || b.productNo === form.partNumber
  }) : batchOpts, [batchOpts, batches, form.partNumber])
  const productOpts = useMemo(
    () => products.filter((p) => p.status !== 'Inactive').map((p) => ({ value: p.productNo, label: `[Product] ${p.productNo} - ${p.name}` })),
    [products]
  )
  const norm = (s: string | null | undefined) => (s || '').trim().toLowerCase()
  const logQaDone = (rcNo?: string | null, op?: string | null) =>
    !!rcNo && !!op && logEntries.some((e) => e.routeCardNo === rcNo && e.operationDetail === op && (e.qaBy || '').trim() !== '')
  const ipiDone = (batchNumber: string, op: string) =>
    inprocessInspections.some((i) =>
      i.batchNumber === batchNumber &&
      i.status === 'Completed' &&
      norm(i.operationDetail || qualityPlans.find((p) => p.planId === i.qpRef)?.processName) === norm(op)
    )
  const filterProcOpts = useMemo(() => {
    const seen = new Map<string, { value: string; label: string }>()
    for (const q of qualityPlans) {
      if (q.finalInspection !== true) continue
      if (selectedProductNo && norm(q.productPartNo) !== norm(selectedProductNo)) continue
      if (!q.processId || seen.has(q.processId)) continue
      seen.set(q.processId, { value: q.processId, label: `${q.processName || q.processId} (${q.planId})` })
    }
    return [...seen.values()]
  }, [qualityPlans, selectedProductNo])
  const finalPlans = useMemo(
    () => qualityPlans.filter((q) => q.finalInspection === true && q.processId && products.some((p) => p.productNo === q.productPartNo)),
    [qualityPlans, products]
  )
  const qpOpts = useMemo(() => {
    return finalPlans
      .map((q) => ({ value: q.planId, label: `${q.planId} - ${q.productPartNo}${q.processName ? ` - ${q.processName}` : ''}` }))
  }, [finalPlans])
  const selectedPlan = qualityPlans.find((q) => q.planId === form.qpRef) || null
  const serials = useMemo(() => [...new Set(readings.map((r) => r.serialNumber))], [readings])
  const inprocessTested = useMemo(() => {
    if (!form.workOrderBatchNumber) return [] as string[]
    const set = new Set<string>()
    for (const ipi of inprocessInspections) {
      if (ipi.batchNumber !== form.workOrderBatchNumber) continue
      for (const r of ipi.readings || []) if (r.serialNumber) set.add(r.serialNumber)
    }
    return [...set].sort()
  }, [inprocessInspections, form.workOrderBatchNumber])
  const fails = readings.filter((r) => r.actualValue && selectedPlan?.lines?.some((l) => l.id === r.qualityPlanLineId && isOutOfTolerance(l, r.actualValue))).length
  const ootPending = readings.some((r) => r.actualValue.trim() && selectedPlan?.lines?.some((l) => l.id === r.qualityPlanLineId && isOutOfTolerance(l, r.actualValue)) && !r.remarks.trim())

  const serialWarnings = useMemo(() => {
    const warnings: Record<string, string> = {}
    return warnings
  }, [])

  const routeCardCheck = useMemo(() => {
    if (!form.workOrderBatchNumber || !form.qpRef) return { ok: true, message: '' }
    const batch = batches.find((b) => b.batchNumber === form.workOrderBatchNumber)
    if (!batch) return { ok: true, message: '' }
    const plan = qualityPlans.find((q) => q.planId === form.qpRef)
    if (!plan || !plan.processId) return { ok: true, message: '' }
    const rc = routeCards.find((r) => r.batchId === batch.id || r.workOrderBatchNumber === batch.batchNumber)
    if (!rc) return { ok: false, message: 'No route card found for this batch. Please create a route card first.' }
    const lines = rc.lines || []
    const finalLine = lines.find((l) => l.isFinalInspection === true)
    if (!finalLine) return { ok: false, message: 'Route card has no final inspection process. Mark one process as Final Inspection on the route card first.' }
    const processName = plan.processName || ''
    if (!processName || finalLine.operationDetail !== processName) {
      return { ok: false, message: `Quality plan process "${processName || '-'}" does not match the route card final inspection process "${finalLine.operationDetail || '-'}". Align the plan with the final inspection process.` }
    }
    const pending = lines.filter((l) => l !== finalLine && (l.status || 'Pending') !== 'Completed')
    if (pending.length > 0) {
      const names = pending.map((l) => `"${l.operationDetail}"`).join(', ')
      return { ok: false, message: `These processes are not yet Completed on the route card: ${names}. Complete them before starting final inspection.` }
    }
    const missingIpi = lines.filter((l) => l !== finalLine && !ipiDone(batch.batchNumber, l.operationDetail || ''))
    if (missingIpi.length > 0) {
      const names = missingIpi.map((l) => `"${l.operationDetail}"`).join(', ')
      return { ok: false, message: `In-process inspection is not Completed for: ${names}. Complete it under Quality → In-process Inspection.` }
    }
    const noQa = lines.filter((l) => l !== finalLine && !logQaDone(rc.routeCardNo, l.operationDetail))
    if (noQa.length > 0) {
      const names = noQa.map((l) => `"${l.operationDetail}"`).join(', ')
      return { ok: false, message: `QA is not submitted on the log entries for: ${names}. Submit QA under Production → Log Entry.` }
    }
    return { ok: true, message: '' }
  }, [form.workOrderBatchNumber, form.qpRef, batches, qualityPlans, routeCards, logEntries, inprocessInspections])

  const formRc = useMemo(() => {
    if (!form.workOrderBatchNumber) return null
    const batch = batches.find((b) => b.batchNumber === form.workOrderBatchNumber)
    return routeCards.find((r) => r.workOrderBatchNumber === form.workOrderBatchNumber) ||
      (batch ? routeCards.find((r) => r.batchId === batch.id) : null) || null
  }, [form.workOrderBatchNumber, batches, routeCards])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    interface Row {
      key: string
      planId: string
      inspectionNo: string | null
      date: string | null
      partNumber: string | null
      batchNumber: string | null
      batchQty: string | null
      routeCardNo: string | null
      processName: string | null
      serials: number
      failed: number
        rejectionRemarks: string | null
      status: string
      result: string | null
      insp: typeof finalInspections[0] | null
      routeCardStatus: string | null
    }
    const rows: Row[] = []
    const seen = new Set<string>()
    const plansWithRows = new Set<string>()
    for (const plan of finalPlans) {
      const planBatches = batches.filter((b) => {
        if (plan.productPartNo && norm(b.productNo) !== norm(plan.productPartNo)) return false
        const rc = routeCards.find((r) => r.batchId === b.id || r.workOrderBatchNumber === b.batchNumber)
        if (!rc) return false
        const lines = rc.lines || []
        const finalLine = lines.find((l) => l.isFinalInspection === true)
        if (!finalLine) return false
        if (!plan.processName || finalLine.operationDetail !== plan.processName) return false
        if (!lines.filter((l) => l !== finalLine).every((l) => (l.status || 'Pending') === 'Completed')) return false
        if (!lines.filter((l) => l !== finalLine).every((l) => ipiDone(b.batchNumber, l.operationDetail || ''))) return false
        return lines.filter((l) => l !== finalLine).every((l) => logQaDone(rc.routeCardNo, l.operationDetail))
      })
      for (const batch of planBatches) {
        const key = `${plan.planId}|${batch.batchNumber}`
        if (seen.has(key)) continue
        seen.add(key)
        plansWithRows.add(plan.planId)
        if (selectedBatchNo && batch.batchNumber !== selectedBatchNo) continue
        if (selectedProductNo && norm(plan.productPartNo) !== norm(selectedProductNo)) continue
        if (selectedProcessId && plan.processId !== selectedProcessId) continue
        const insp = finalInspections.find((f) => f.qpRef === plan.planId && f.workOrderBatchNumber === batch.batchNumber) || null
        const rc = routeCards.find((r) => r.batchId === batch.id || r.workOrderBatchNumber === batch.batchNumber)
        const rcLine = (rc?.lines || []).find((l) => l.operationDetail === plan.processName)
        rows.push({
          key,
          planId: plan.planId,
          inspectionNo: insp?.inspectionNo || null,
          date: insp?.date || null,
          partNumber: plan.productPartNo,
          batchNumber: batch.batchNumber,
          batchQty: batch.batchQuantity || null,
          routeCardNo: rc?.routeCardNo || null,
          processName: plan.processName || rcLine?.operationDetail || (rc?.lines || []).find((l) => l.isFinalInspection === true)?.operationDetail || null,
          serials: [...new Set((insp?.readings || []).map((r) => r.serialNumber))].length,
          failed: insp?.quantityRejected || 0,
          rejectionRemarks: (insp?.readings || []).filter((r) => r.result === 'Fail').map((r) => r.remarks).filter(Boolean).join('; ') || null,
          status: insp ? insp.status : 'Not Started',
          result: insp?.result || null,
          insp,
          routeCardStatus: rcLine?.status || null,
        })
      }
      // Surface final plans that have no batch + route card yet (hidden while a batch exists but gates are not met)
      const hasBatchWithRc = batches.some((b) => {
        if (plan.productPartNo && norm(b.productNo) !== norm(plan.productPartNo)) return false
        return routeCards.some((r) => r.batchId === b.id || r.workOrderBatchNumber === b.batchNumber)
      })
      if (!planBatches.length && !plansWithRows.has(plan.planId) && !hasBatchWithRc) {
        const key = `${plan.planId}|awaiting`
        if (seen.has(key)) continue
        seen.add(key)
        if (selectedProductNo && norm(plan.productPartNo) !== norm(selectedProductNo)) continue
        if (selectedProcessId && plan.processId !== selectedProcessId) continue
        rows.push({
          key,
          planId: plan.planId,
          inspectionNo: null,
          date: null,
          partNumber: plan.productPartNo,
          batchNumber: null,
          batchQty: null,
          routeCardNo: null,
          processName: plan.processName || null,
          serials: 0,
          failed: 0,
          rejectionRemarks: null,
          status: 'Awaiting Batch',
          result: null,
          insp: null,
          routeCardStatus: null,
        })
      }
    }
    for (const i of finalInspections) {
      const key = `${i.qpRef}|${i.workOrderBatchNumber}`
      if (i.qpRef && seen.has(key)) continue
      if (selectedBatchNo && i.workOrderBatchNumber !== selectedBatchNo) continue
      if (selectedProductNo && norm(i.partNumber) !== norm(selectedProductNo)) continue
      const fplan = i.qpRef ? qualityPlans.find((p) => p.planId === i.qpRef) : null
      if (selectedProcessId && fplan?.processId !== selectedProcessId) continue
      const hRc = i.workOrderBatchNumber ? routeCards.find((r) => r.workOrderBatchNumber === i.workOrderBatchNumber) || routeCards.find((r) => r.batchId === (batches.find((b) => b.batchNumber === i.workOrderBatchNumber)?.id || '')) : null
      rows.push({
        key: i.id,
        planId: i.qpRef || '-',
        inspectionNo: i.inspectionNo,
        date: i.date || null,
        partNumber: i.partNumber || null,
        batchNumber: i.workOrderBatchNumber,
        batchQty: batches.find((b) => b.batchNumber === i.workOrderBatchNumber)?.batchQuantity || null,
        routeCardNo: hRc?.routeCardNo || null,
        processName: fplan?.processName || null,
        serials: [...new Set((i.readings || []).map((r) => r.serialNumber))].length,
        failed: i.quantityRejected || 0,
        rejectionRemarks: (i.readings || []).filter((r) => r.result === 'Fail').map((r) => r.remarks).filter(Boolean).join('; ') || null,
        status: i.status || 'Draft',
        result: i.result || null,
        insp: i,
        routeCardStatus: null,
      })
    }
    return rows.filter(
      (r) =>
        (!status || r.status === status) &&
        (!q ||
          r.planId.toLowerCase().includes(q) ||
          (r.inspectionNo || '').toLowerCase().includes(q) ||
          (r.partNumber || '').toLowerCase().includes(q) ||
          (r.batchNumber || '').toLowerCase().includes(q) ||
          (r.routeCardNo || '').toLowerCase().includes(q) ||
          (r.processName || '').toLowerCase().includes(q))
    )
  }, [finalInspections, qualityPlans, finalPlans, batches, routeCards, logEntries, inprocessInspections, selectedBatchNo, selectedProductNo, selectedProcessId, search, status])

  function nextInspectionNo() {
    const prefix = `FI-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-`
    const nums = finalInspections
      .filter((i) => i.inspectionNo.startsWith(prefix))
      .map((i) => parseInt(i.inspectionNo.split('-').pop() || '0', 10))
    return `${prefix}${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0')}`
  }

  function openStart(planId: string, batchNumber: string) {
    const plan = qualityPlans.find((pl) => pl.planId === planId)
    const batch = batches.find((b) => b.batchNumber === batchNumber)
    const prod = batch?.productNo ? products.find((p) => p.productNo === batch.productNo) : null
    setForm({
      ...emptyForm,
      inspectionNo: nextInspectionNo(),
      date: new Date().toISOString().slice(0, 10),
      qpRef: planId,
      workOrderBatchNumber: batchNumber,
      partNumber: plan?.productPartNo || '',
      inspectedBy: authName,
      customerName: (prod as any)?.sourceCustomer || '', orderNumber: (prod as any)?.sourceOrderNumber || '',
      workOrderId: batch?.workOrderId || '',
      revision: batch?.revision || '',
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

  function openEdit(item: typeof finalInspections[0], view = false) {
    setForm({
      inspectionNo: item.inspectionNo, date: item.date || '',
      workOrderBatchNumber: item.workOrderBatchNumber, partNumber: item.partNumber || '',
      qpRef: item.qpRef || '', inspectedBy: item.inspectedBy || '',
      customerName: (item as any).customerName || '', orderNumber: (item as any).orderNumber || '',
      workOrderId: (item as any).workOrderId || '',
      revision: (item as any).revision || '',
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
    if (inprocessTested.includes(s)) { setSerialError(`Serial number ${s} already tested in in-process inspection. Use a different series number.`); return }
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
    if (!form.inspectionNo.trim()) return 'Inspection No is required'
    if (!form.date.trim()) return 'Date is required'
    if (!form.workOrderBatchNumber.trim()) return 'Work Order / Batch Number is required'
    if (!form.qpRef) return 'Select a Quality Plan (only plans marked as Final Inspection are available)'
    if (!routeCardCheck.ok) return routeCardCheck.message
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
    const payload = {
      inspectionNo: form.inspectionNo, date: form.date || null,
      workOrderBatchNumber: form.workOrderBatchNumber, partNumber: form.partNumber || null,
      qpRef: form.qpRef || null, inspectedBy: form.inspectedBy || null,
      customerName: form.customerName || null, orderNumber: form.orderNumber || null,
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
        await updateFinalInspection(editId, payload)
      } else {
        await addFinalInspection(payload)
      }
      toast.success(statusFlag === 'Completed' ? 'Final inspection completed' : 'Draft saved')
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
      await deleteFinalInspection(deleteId)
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

  async function handleCreditToFG(inspId: string) {
    if (creditingId || creditedInspIds.has(inspId)) return
    setCreditingId(inspId)
    try {
      const record = await creditFromFinalInspection(inspId)
      setCreditedInspIds((prev) => new Set(prev).add(inspId))
      toast.success(`Moved to FG — FG Credit ${record.fgCreditNo} created (${record.quantityCredited} units)`)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to move to FG')
      if (err?.response?.status === 400 && String(err?.response?.data?.message || '').toLowerCase().includes('already')) {
        setCreditedInspIds((prev) => new Set(prev).add(inspId))
      }
    } finally {
      setCreditingId(null)
    }
  }

  const editing = mode !== 'view'

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Quality</span><span>/</span><span className="text-text-primary font-medium">{getName('final_inspection')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('final_inspection')}</h1>            <p className="text-sm text-text-muted mt-0.5">Hidden until every other process is Completed, its in-process inspection is done, and QA is submitted on each of their log entries — then the route card, batch and final process appear here</p></div>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search inspections..."
            searchValue={search}
            onSearchChange={setSearch}
            onReset={() => { setSearch(''); setStatus(''); setSelectedBatchNo(''); setSelectedProductNo(''); setSelectedProcessId('') }}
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
              <label className="block text-[11px] font-medium text-text-muted mb-1">Batch</label>
              <Select className="w-48" options={[{ value: '', label: 'All Batches' }, ...batchOpts]} value={selectedBatchNo} onChange={(e) => setSelectedBatchNo(e.target.value)} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Status</label>
              <Select className="w-44" options={[{ value: '', label: 'All Statuses' }, ...draftOpts]} value={status} onChange={(e) => setStatus(e.target.value)} />
            </div>
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching inspections found' : 'No final inspections ready yet. A batch appears here after all other processes are Completed, their in-process inspections are Completed, and QA is submitted on each of their log entries (the final process\'s own QA is entered after final inspection).'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Inspection No / Plan</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Route Card</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Work Order / Batch</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Qty</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Process</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Rev</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Serials</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Failed</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Rejection Remarks</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Result</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((row) => (
                    <tr key={row.key} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2">
                        <span className="text-text-primary font-medium">{row.inspectionNo || row.planId}</span>
                        {row.inspectionNo && <span className="block text-[10px] text-text-muted">plan {row.planId}</span>}
                      </td>
                      <td className="px-3 py-2 text-text-muted">{row.date || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{row.routeCardNo || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{row.batchNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{row.batchQty || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{row.processName || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{(row.insp as any)?.revision || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{row.partNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{row.serials}</td>
                      <td className="px-3 py-2">{row.failed ? <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-error/10 text-error">{row.failed}</span> : <span className="text-text-muted">0</span>}</td>
                      <td className="px-3 py-2">{row.rejectionRemarks ? <span className="text-xs text-error block max-w-[320px] truncate" title={row.rejectionRemarks}>{row.rejectionRemarks}</span> : <span className="text-text-muted">-</span>}</td>
                      <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${row.status === 'Completed' ? 'bg-success/10 text-success' : row.status === 'Draft' ? 'bg-warning/10 text-warning' : row.status === 'Awaiting Batch' ? 'bg-warning/10 text-warning' : 'bg-text-muted/10 text-text-muted'}`}>{row.status}</span></td>
                      <td className="px-3 py-2">{row.result ? <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${row.result === 'Accepted' ? 'bg-success/10 text-success' : row.result === 'Rejected' ? 'bg-error/10 text-error' : 'bg-warning/10 text-warning'}`}>{row.result}</span> : <span className="text-text-muted">-</span>}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {row.status === 'Awaiting Batch' ? (
                            <span className="text-[11px] text-text-muted" title="Create a production batch + route card for this product, complete all other processes, then Start">Create batch & route card first</span>
                          ) : row.status === 'Not Started' && can('QUALITY_FINAL_INSPECTION_CREATE') ? (
                            <Button size="sm" onClick={() => openStart(row.planId, row.batchNumber || '')}><Play className="w-3 h-3 mr-1" />Start</Button>
                          ) : (
                            <>
                              <button onClick={() => openEdit(row.insp!, true)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                              {row.insp?.status === 'Completed' && Number(row.insp?.quantityAccepted || 0) > 0 && (
                                creditedInspIds.has(row.insp.id) ? (
                                  <Button size="sm" variant="secondary" disabled title="Already moved to FG"><CheckCircle className="w-3 h-3 mr-1" />Already Moved to FG</Button>
                                ) : (
                                  <Button size="sm" variant="secondary" disabled={creditingId === row.insp.id} onClick={() => handleCreditToFG(row.insp!.id)}><CheckCircle className="w-3 h-3 mr-1" />Move to FG</Button>
                                )
                              )}
                              {can('QUALITY_FINAL_INSPECTION_EDIT') && row.status === 'Draft' && <Button size="sm" variant="secondary" onClick={() => openEdit(row.insp!)}><Play className="w-3 h-3 mr-1" />Continue</Button>}
                              {can('QUALITY_FINAL_INSPECTION_DELETE') && (
                              <button onClick={() => setDeleteId(row.insp!.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} /></>
          )}
        </CardContent>
      </Card>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-black/70" onClick={() => setShowForm(false)} />
          <div className="relative bg-surface shadow-xl w-full h-[92vh] mx-4 rounded-xl border border-border flex flex-col animate-slide-in">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-semibold text-text-primary">{editId ? (mode === 'view' ? 'View Final Inspection' : 'Edit Final Inspection') : 'Start Final Inspection'}</h2>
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
            <Input id="fiInspectionNo" label="Inspection No *" placeholder="e.g. FI-001" value={form.inspectionNo} onChange={(e) => setVal('inspectionNo', e.target.value)} error={errors.inspectionNo} disabled={!editing} />
            <Input id="fiDate" label="Date *" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} error={errors.date} disabled={!editing} />
            <div className="col-span-2">
              <label className="block text-[11px] font-medium text-text-muted mb-1">Product Number *</label>
              <SearchableSelect id="fiProduct" entity="product" options={productOpts} placeholder="Search and select product..." value={form.partNumber} onChange={(v) => {
                if (v === form.partNumber) return
                const prod = products.find((p) => p.productNo === v)
                setForm((prev) => ({
                  ...prev,
                  partNumber: v,
                  customerName: (prod as any)?.sourceCustomer || '', orderNumber: (prod as any)?.sourceOrderNumber || '',
                  workOrderBatchNumber: '', workOrderId: '',
                  qpRef: '',
                }))
                setReadings([]); setSerialInput(''); setSerialError('')
              }} disabled />
            </div>
            {form.partNumber ? (
              filteredBatchOpts.length > 0 ? (
                <Select id="fiWo" label="Batch / Work Order *" options={filteredBatchOpts} placeholder="Select batch..." value={form.workOrderBatchNumber} onChange={(e) => {
                  const b = batches.find((x) => x.batchNumber === e.target.value)
                  setForm((prev) => ({ ...prev, workOrderBatchNumber: e.target.value, workOrderId: b?.workOrderId || '', qpRef: '' }))
                  setReadings([]); setSerialInput(''); setSerialError('')
                }} error={errors.workOrderBatchNumber} disabled />
              ) : (
                <Input id="fiWo" label="Batch / Work Order" placeholder="No batches for this product" disabled value={form.workOrderBatchNumber} />
              )
            ) : (
              batchOpts.length > 0 ? (
                <Select id="fiWo" label="Batch / Work Order *" options={batchOpts} placeholder="Select batch (with all other processes completed)..." value={form.workOrderBatchNumber} onChange={(e) => {
                  const b = batches.find((x) => x.batchNumber === e.target.value)
                  setForm((prev) => ({ ...prev, workOrderBatchNumber: e.target.value, partNumber: b?.productNo || b?.productName || prev.partNumber, workOrderId: b?.workOrderId || '', qpRef: '', revision: b?.revision || prev.revision }))
                  setReadings([]); setSerialInput(''); setSerialError('')
                }} error={errors.workOrderBatchNumber} disabled />
              ) : (
                <Input id="fiWo" label="Batch / Work Order *" placeholder="No batches yet" disabled value={form.workOrderBatchNumber} />
              )
            )}
            <Input id="fiWorkOrder" label="Work Order" placeholder="Auto-filled from batch" disabled value={workOrders.find((w) => w.id === form.workOrderId)?.workOrderBatchNumber || form.workOrderId} />
            <Input id="fiRc" label="Route Card" placeholder="Auto-filled from batch" disabled value={formRc?.routeCardNo || ''} />
            {qpOpts.length > 0 ? (
              <Select id="fiQpRef" label="Quality Plan *" options={qpOpts} placeholder="Plans with ready route card batches..." value={form.qpRef} onChange={(e) => setVal('qpRef', e.target.value)} disabled />
            ) : (
              <Input id="fiQpRef" label="Quality Plan" placeholder={form.workOrderBatchNumber ? 'No final inspection plans for this batch' : 'Select a batch to load quality plans'} disabled value={form.qpRef} />
            )}
            <Input id="fiInspBy" label="Inspected By" placeholder="Auto-captured from logged-in user" value={form.inspectedBy} onChange={(e) => setVal('inspectedBy', e.target.value)} disabled={!editing} />
          </div>

          {selectedPlan && (
            <div className="bg-sidebar-hover/50 rounded-lg px-4 py-3 text-xs text-text-muted flex items-center gap-2 flex-wrap">
              <Info className="w-3.5 h-3.5 text-primary shrink-0" />
              <span className="font-medium text-text-primary">{selectedPlan.planId}</span>
              <span>{selectedPlan.productPartNo} · Rev {form.revision || selectedPlan.revision || '-'} · {selectedPlan.processName || '-'} · Batch {form.workOrderBatchNumber || '-'} · Qty {batches.find((b) => b.batchNumber === form.workOrderBatchNumber)?.batchQuantity || '-'}{formRc ? ` · RC ${formRc.routeCardNo}` : ''}</span>
              <span className="ml-auto">{selectedPlan.lines?.length || 0} inspection lines{selectedPlan.samplesRequired ? <> · <span className="font-bold text-text-primary">{selectedPlan.samplesRequired} sample to be tested as per quality plan</span></> : ''}</span>
            </div>
          )}

          {form.qpRef && form.workOrderBatchNumber && !routeCardCheck.ok && (
            <div className="bg-warning/10 border border-warning/30 rounded-lg px-4 py-3 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-warning shrink-0" />
              <span className="text-warning font-medium">{routeCardCheck.message}</span>
            </div>
          )}

          {editing && selectedPlan && (
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1.5">Serial Numbers <span className="text-text-muted/70">(serials already tested in in-process cannot be re-tested)</span></label>
              {inprocessTested.length > 0 && (
                <p className="mb-2 text-xs text-warning flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5 shrink-0" />Already tested in in-process for this batch: <span className="font-medium">{inprocessTested.join(', ')}</span> — use different serial numbers</p>
              )}
              <div className="flex gap-2">
                <Input className="max-w-xs" placeholder="e.g. SN-101" value={serialInput} onChange={(e) => { setSerialInput(e.target.value); setSerialError('') }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSerial() } }} />
                <Button variant="secondary" size="sm" onClick={addSerial} disabled={ootPending || !editing} title={ootPending ? 'Enter remarks for out-of-tolerance readings first' : ''}><Plus className="w-3.5 h-3.5 mr-1" />Add Serial</Button>
              </div>
              {serialError && <p className="mt-1 text-xs text-error flex items-center gap-1"><AlertTriangle className="w-3 h-3" />{serialError}</p>}
              {qpOpts.length === 0 && <p className="mt-1 text-xs text-text-muted flex items-center gap-1"><ShieldCheck className="w-3 h-3" />No final inspection plans available. Mark a quality plan as "Final Inspection" to see it here.</p>}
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
                serialWarnings={serialWarnings}
                onReadingChange={setReading}
                onRemoveSerial={removeSerial}
              />
            </div>
          )}

          <div className="rounded-lg border border-border bg-surface-muted px-4 py-3">
            <p className="text-[11px] font-semibold text-text-primary uppercase tracking-wide mb-3">QA Update</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Input id="fiAcceptedQty" label="Accepted Quantity" type="number" min="0" placeholder="e.g. 98" value={form.quantityAccepted} onChange={(e) => {
                const v = e.target.value
                setForm((prev) => ({ ...prev, quantityAccepted: v, quantityRejected: v !== '' && prev.quantityRejected === '' ? '0' : prev.quantityRejected }))
                if (errors.quantityAccepted) setErrors((prev) => { const n = { ...prev }; delete n.quantityAccepted; return n })
                setFormError('')
              }} disabled={!editing} />
              <Input id="fiRejectedQty" label="Rejected Quantity" type="number" min="0" placeholder="0" value={form.quantityRejected} onChange={(e) => setVal('quantityRejected', e.target.value)} disabled={!editing} />
              {Number(form.quantityRejected) > 0 && (
                <div className="col-span-2">
                  <Input id="fiRejectionReason" label="Rejection Reason *" placeholder="e.g. Surface finish out of tolerance" value={form.rejectionReason} onChange={(e) => setVal('rejectionReason', e.target.value)} disabled={!editing} />
                </div>
              )}
            </div>
          </div>
        </div>
            </div>
          </div>
        </div>
      )}

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Final Inspection" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this inspection record and all its serial-wise readings? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
