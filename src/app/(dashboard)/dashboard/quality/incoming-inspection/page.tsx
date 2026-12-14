'use client'

import { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { UnitSelect } from '@/components/ui/UnitSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useQualityStore } from '@/store/qualityStore'
import { useMaterialStore } from '@/store/materialStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useAuthStore } from '@/store/authStore'
import { FilterBar } from '@/components/ui/FilterBar'
import InspectionMatrix, { isOutOfTolerance } from '@/components/ui/InspectionMatrix'
import type { MatrixReading } from '@/components/ui/InspectionMatrix'
import { Eye, Pencil, Trash2, ClipboardCheck, Plus, Info, AlertTriangle } from 'lucide-react'
import { inDateRange, fmtQty } from '@/lib/utils'
import { Pagination } from '@/components/ui/Pagination'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { toast } from '@/components/ui/Toast'
import { confirmDialog } from '@/components/ui/ConfirmDialog'
import * as api from '@/lib/api'
import type { PurchaseInward, OutsourcingInward } from '@/types'

interface FormData {
  inspectionNo: string; date: string; supplierName: string; orderNumber: string
  partNumber: string; qpRef: string; unit: string; quantityInspected: string; quantityAccepted: string
  quantityRejected: string; rejectionReason: string; inspectedBy: string; result: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  inspectionNo: '', date: '', supplierName: '', orderNumber: '',
  partNumber: '', qpRef: '', unit: '', quantityInspected: '', quantityAccepted: '',
  quantityRejected: '', rejectionReason: '', inspectedBy: '', result: 'Accepted',
}

const resultOpts = [
  { value: 'Accepted', label: 'Accepted' },
  { value: 'Rejected', label: 'Rejected' },
  { value: 'Accepted with Deviation', label: 'Accepted with Deviation' },
]

interface PendingInspectionRow {
  key: string
  source: 'purchase' | 'outsourcing'
  inward: PurchaseInward | OutsourcingInward
  lineId: string
  partNumber: string
  description: string | null
  revision: string | null
  unit: string | null
  quantityReceived: number
  make: string | null
  manufacturer: string | null
  supplierName: string
  orderNumber: string
  dcReference: string | null
}

export default function IncomingInspectionPage() {
  const can = useAuthStore((s) => s.can)
  const { incomingInspections, qualityPlans, addIncomingInspection, updateIncomingInspection, deleteIncomingInspection, fetchQualityPlans, fetchIncomingInspections } = useQualityStore()
  const { suppliers, materialInwards, fetchSuppliers, fetchMaterialInwards, inspectPurchaseInward } = useMaterialStore()
  const { parts, fetchParts } = useEngineeringStore()
  const { getName } = useFeatureNames()
  const authUser = useAuthStore((s) => s.user)
  const authName = authUser ? `${authUser.firstName || ''} ${authUser.lastName || ''}`.trim() : ''
  useEffect(() => { fetchParts(); fetchSuppliers(); fetchMaterialInwards({ limit: '500' }); fetchQualityPlans({ limit: '200' }); fetchIncomingInspections() }, [])
  const [search, setSearch] = useState('')
  const [pendingSearch, setPendingSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [result, setResult] = useState('')
  const [selectedSupplier, setSelectedSupplier] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [outsourcingInwards, setOutsourcingInwards] = useState<OutsourcingInward[]>([])
  const [inspectTarget, setInspectTarget] = useState<PendingInspectionRow | null>(null)
  const [inspectForm, setInspectForm] = useState({ inspectionNo: '', quantityAccepted: '', quantityRejected: '', rejectionReason: '', inspectedBy: '', qpRef: '' })
  const [inspectErrors, setInspectErrors] = useState<Record<string, string>>({})
  const [inspectReadings, setInspectReadings] = useState<MatrixReading[]>([])
  const [inspectSerialInput, setInspectSerialInput] = useState('')
  const [inspectSerialError, setInspectSerialError] = useState('')
  const [inspectFormError, setInspectFormError] = useState('')
  const [readings, setReadings] = useState<MatrixReading[]>([])
  const [serialInput, setSerialInput] = useState('')
  const [serialError, setSerialError] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)

  const loadOutsourcingInwards = useCallback(() => {
    api.getOutsourcingInwards({ limit: '500' })
      .then((res) => setOutsourcingInwards(res.data || []))
      .catch(() => toast.error('Failed to load outsourcing inwards'))
  }, [])

  useEffect(() => { loadOutsourcingInwards() }, [loadOutsourcingInwards])

  const inwards = materialInwards as unknown as PurchaseInward[]
  const pendingRows = useMemo<PendingInspectionRow[]>(() => {
    const purchaseRows = inwards.flatMap((inward) => (inward.lines || [])
      .filter((line) => line.inspectionStatus === 'pending')
      .map((line) => ({
        key: `purchase-${line.id}`,
        source: 'purchase' as const,
        inward,
        lineId: line.id,
        partNumber: line.partNumber || '',
        description: line.description || null,
        revision: line.revision || null,
        unit: line.unit || null,
        quantityReceived: Number(line.quantityReceived) || 0,
        make: (line as { make?: string | null }).make || null,
        manufacturer: (line as { manufacturer?: string | null }).manufacturer || null,
        supplierName: inward.supplierName,
        orderNumber: inward.orderNumber,
        dcReference: inward.dcReference || null,
      })))
    const outsourcingRows = outsourcingInwards.flatMap((inward) => (inward.lines || [])
      .filter((line) => line.inspectionStatus === 'pending')
      .map((line) => ({
        key: `outsourcing-${line.id}`,
        source: 'outsourcing' as const,
        inward,
        lineId: line.id,
        partNumber: line.subAssemblyCode || line.productNo || '',
        description: line.description || line.subAssemblyName || null,
        revision: line.revision || null,
        unit: line.unit || null,
        quantityReceived: Number(line.quantityReceived) || 0,
        make: null,
        manufacturer: null,
        supplierName: inward.supplierName,
        orderNumber: inward.orderNumber,
        dcReference: inward.dcReference || null,
      })))
    return [...purchaseRows, ...outsourcingRows]
  }, [inwards, outsourcingInwards])
  const pendingCount = pendingRows.length
  const filteredPendingRows = useMemo(() => {
    const q = pendingSearch.toLowerCase().trim()
    if (!q) return pendingRows
    return pendingRows.filter((row) => [
      row.source === 'outsourcing' ? 'outsourcing' : 'purchase',
      row.supplierName,
      row.orderNumber,
      row.dcReference,
      row.partNumber,
      row.description,
      row.make,
      row.manufacturer,
      row.revision,
    ].some((value) => String(value ?? '').toLowerCase().includes(q)))
  }, [pendingRows, pendingSearch])

  interface InspectionRow {
    key: string
    record: typeof incomingInspections[0] | null
    inspectionNo: string
    date: string
    supplierName: string
    partNumber: string
    orderNumber: string
    unit: string | null
    sourceType: 'purchase' | 'outsourcing'
    purchaseInwardId: string | null
    purchaseInwardLineId: string | null
    outsourcingInwardId: string | null
    outsourcingInwardLineId: string | null
    quantityInspected: number | null
    quantityAccepted: number | null
    quantityRejected: number | null
    result: string
  }

  const inspectionRows = useMemo<InspectionRow[]>(() => {
    const rows: InspectionRow[] = incomingInspections.map((r) => ({
      key: `rec-${r.id}`, record: r,
      inspectionNo: r.inspectionNo, date: r.date || '',
      supplierName: r.supplierName, partNumber: r.partNumber,
      orderNumber: r.orderNumber || '',
      unit: r.unit || null,
      sourceType: r.sourceType === 'outsourcing' ? 'outsourcing' : 'purchase',
      purchaseInwardId: r.purchaseInwardId || null, purchaseInwardLineId: r.purchaseInwardLineId || null,
      outsourcingInwardId: r.outsourcingInwardId || null, outsourcingInwardLineId: r.outsourcingInwardLineId || null,
      quantityInspected: r.quantityInspected ?? null,
      quantityAccepted: r.quantityAccepted ?? null,
      quantityRejected: r.quantityRejected ?? null,
      result: r.result,
    }))
    inwards.forEach((i) => (i.lines || []).forEach((l) => {
      if (!l.inspectionStatus || l.inspectionStatus === 'pending') return
      const inspectedOn = (l.inspectedAt || i.dcDate || '').slice(0, 10)
      const covered = incomingInspections.some((r) =>
        r.purchaseInwardLineId === l.id ||
        (!r.purchaseInwardLineId && r.orderNumber === i.orderNumber && r.partNumber === (l.partNumber || '') && (r.date || '').slice(0, 10) === inspectedOn)
      )
      if (covered) return
      rows.push({
        key: `line-${l.id}`, record: null,
        inspectionNo: '',
        date: l.inspectedAt || i.dcDate || '',
        supplierName: i.supplierName,
        partNumber: l.partNumber || '',
        orderNumber: i.orderNumber,
        unit: l.unit || null,
        sourceType: 'purchase',
        purchaseInwardId: i.id, purchaseInwardLineId: l.id,
        outsourcingInwardId: null, outsourcingInwardLineId: null,
        quantityInspected: l.quantityReceived ?? null,
        quantityAccepted: l.quantityAccepted ?? null,
        quantityRejected: l.quantityRejected ?? null,
        result: l.inspectionStatus === 'passed' ? 'Accepted' : l.inspectionStatus === 'rejected' ? 'Rejected' : 'Accepted with Deviation',
      })
    }))
    outsourcingInwards.forEach((i) => (i.lines || []).forEach((l) => {
      if (!l.inspectionStatus || l.inspectionStatus === 'pending') return
      const covered = incomingInspections.some((r) => r.outsourcingInwardLineId === l.id)
      if (covered) return
      rows.push({
        key: `outsourcing-line-${l.id}`, record: null,
        inspectionNo: '',
        date: l.inspectedAt || i.dcDate || '',
        supplierName: i.supplierName,
        partNumber: l.subAssemblyCode || l.productNo || '',
        orderNumber: i.orderNumber,
        unit: l.unit || null,
        sourceType: 'outsourcing',
        purchaseInwardId: null, purchaseInwardLineId: null,
        outsourcingInwardId: i.id, outsourcingInwardLineId: l.id,
        quantityInspected: l.quantityReceived ?? null,
        quantityAccepted: l.quantityAccepted ?? null,
        quantityRejected: l.quantityRejected ?? null,
        result: l.inspectionStatus === 'passed' ? 'Accepted' : l.inspectionStatus === 'rejected' ? 'Rejected' : 'Accepted with Deviation',
      })
    }))
    return rows
  }, [incomingInspections, inwards, outsourcingInwards])

  const supplierOpts = suppliers.filter((s) => s.isSupplierActive).map((s) => ({ value: s.supplierName, label: `${s.supplierName} (${s.supplierId})` }))
  const partOpts = useMemo(
    () => parts.map((p) => ({ value: p.partNo, label: `[Part] ${p.partNo} - ${p.name}` })),
    [parts]
  )
  const norm = (s: string) => (s || '').trim().toLowerCase()
  const qpOptsFor = useMemo(() => (partNo: string) => {
    const n = norm(partNo)
    if (!n) return []
    return qualityPlans
      .filter((q) => norm(q.productPartNo) === n && q.finalInspection !== true)
      .map((q) => ({ value: q.planId, label: `${q.planId} - ${q.productPartNo}${q.processName ? ` - ${q.processName}` : ''}` }))
  }, [qualityPlans])
  const qpOpts = useMemo(() => qpOptsFor(form.partNumber), [qpOptsFor, form.partNumber])
  const selectedPlan = qualityPlans.find((q) => q.planId === form.qpRef) || null
  const inspectPartNumber = inspectTarget?.partNumber || ''
  const inspectQpOpts = useMemo(() => qpOptsFor(inspectPartNumber), [qpOptsFor, inspectPartNumber])
  const inspectSelectedPlan = qualityPlans.find((q) => q.planId === inspectForm.qpRef) || null
  const inspectSerials = useMemo(() => [...new Set(inspectReadings.map((r) => r.serialNumber))], [inspectReadings])
  const serials = useMemo(() => [...new Set(readings.map((r) => r.serialNumber))], [readings])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return inspectionRows.filter(
      (i) =>
        inDateRange(i.date, dateFrom, dateTo) &&
        (!result || i.result === result) &&
        (!selectedSupplier || i.supplierName === selectedSupplier) &&
        (!q ||
          i.inspectionNo.toLowerCase().includes(q) ||
          i.supplierName.toLowerCase().includes(q) ||
          i.partNumber.toLowerCase().includes(q) ||
          i.orderNumber.toLowerCase().includes(q))
    )
  }, [inspectionRows, search, dateFrom, dateTo, result, selectedSupplier])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function validate(): Errors {
    const e: Errors = {}
    if (!form.inspectionNo.trim()) e.inspectionNo = 'Inspection No is required'
    if (!form.date.trim()) e.date = 'Date is required'
    if (!form.supplierName.trim()) e.supplierName = 'Supplier Name is required'
    if (!form.partNumber.trim()) e.partNumber = 'Part Number is required'
    if (!form.quantityInspected.trim()) e.quantityInspected = 'Quantity Inspected is required'
    const inspected = Number(form.quantityInspected)
    const accepted = form.quantityAccepted === '' ? null : Number(form.quantityAccepted)
    const rejected = form.quantityRejected === '' ? null : Number(form.quantityRejected)
    if (!Number.isNaN(inspected) && accepted != null && rejected != null && accepted + rejected > inspected) {
      e.quantityAccepted = `Accepted + rejected cannot exceed inspected (${fmtQty(inspected)})`
    }
    return e
  }

  function openEdit(item: typeof incomingInspections[0]) {
    setForm({
      inspectionNo: item.inspectionNo, date: item.date || '',
      supplierName: item.supplierName, orderNumber: item.orderNumber || '',
      partNumber: item.partNumber, qpRef: item.qpRef || '', unit: item.unit || '',
      quantityInspected: item.quantityInspected.toString(),
      quantityAccepted: item.quantityAccepted?.toString() || '',
      quantityRejected: item.quantityRejected?.toString() || '',
      rejectionReason: item.rejectionReason || '', inspectedBy: item.inspectedBy || '',
      result: item.result,
    })
    setReadings((item.readings || []).map((r) => ({ serialNumber: r.serialNumber, qualityPlanLineId: r.qualityPlanLineId, actualValue: r.actualValue, remarks: r.remarks || '' })))
    setErrors({})
    setSerialError('')
    setFormError('')
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: typeof incomingInspections[0]) {
    setForm({
      inspectionNo: item.inspectionNo, date: item.date || '',
      supplierName: item.supplierName, orderNumber: item.orderNumber || '',
      partNumber: item.partNumber, qpRef: item.qpRef || '', unit: item.unit || '',
      quantityInspected: item.quantityInspected.toString(),
      quantityAccepted: item.quantityAccepted?.toString() || '',
      quantityRejected: item.quantityRejected?.toString() || '',
      rejectionReason: item.rejectionReason || '', inspectedBy: item.inspectedBy || '',
      result: item.result,
    })
    setReadings((item.readings || []).map((r) => ({ serialNumber: r.serialNumber, qualityPlanLineId: r.qualityPlanLineId, actualValue: r.actualValue, remarks: r.remarks || '' })))
    setErrors({})
    setSerialError('')
    setFormError('')
    setEditId(item.id)
    setMode('view')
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

  async function handleSave() {
    if (savingRef.current) return
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    if (form.qpRef && serials.length === 0) { setFormError('Select a quality plan and add at least one serial number to record checkpoints'); return }
    const required = selectedPlan?.samplesRequired ? Number(selectedPlan.samplesRequired) : 0
    if (form.qpRef && required > 0 && serials.length < required) {
      const ok = await confirmDialog.ask({
        title: 'Save Inspection',
        message: `Are you sure you want to save? As per quality plan, ${required} sample to be tested but tested only ${serials.length}.`,
        confirmLabel: 'Save',
        cancelLabel: 'Cancel',
      })
      if (!ok) return
    }
    const ootLines = selectedPlan?.lines || []
    const ootNoRemarks = readings.filter((r) =>
      r.actualValue.trim() &&
      ootLines.some((l) => l.id === r.qualityPlanLineId && isOutOfTolerance(l, r.actualValue)) &&
      !r.remarks.trim()
    )
    if (ootNoRemarks.length) { setFormError(`Enter remarks for ${ootNoRemarks.length} out-of-tolerance reading(s) (red cells) before saving.`); return }
    const qtyInsp = Number(form.quantityInspected) || 0
    const qtyAcc = form.quantityAccepted ? Number(form.quantityAccepted) : null
    const qtyRej = form.quantityRejected ? Number(form.quantityRejected) : null
    const lines = readings
      .filter((r) => r.actualValue.trim() || r.remarks.trim())
      .map((r) => ({ qualityPlanId: selectedPlan!.id, qualityPlanLineId: r.qualityPlanLineId, serialNumber: r.serialNumber, actualValue: r.actualValue.trim(), remarks: r.remarks.trim() || undefined }))
    const payload = {
      inspectionNo: form.inspectionNo, date: form.date || null,
      supplierName: form.supplierName, orderNumber: form.orderNumber || null,
      partNumber: form.partNumber, qpRef: form.qpRef || null, unit: form.unit || null,
      quantityInspected: qtyInsp, quantityAccepted: qtyAcc, quantityRejected: qtyRej,
      rejectionReason: form.rejectionReason || null, inspectedBy: form.inspectedBy || null,
      result: form.result, lines,
    }
    savingRef.current = true
    setSaving(true)
    try {
      if (editId) {
        await updateIncomingInspection(editId, payload)
      } else {
        await addIncomingInspection(payload)
      }
      toast.success(editId ? 'Inspection updated' : 'Inspection created')
      setShowForm(false)
    } catch (err) {
      const e = err as { response?: { data?: { message?: string } }; message?: string }
      toast.error(e?.response?.data?.message || e?.message || 'Failed to save')
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId || savingRef.current) return
    savingRef.current = true
    try {
      await deleteIncomingInspection(deleteId)
      toast.success('Inspection deleted')
      setDeleteId(null)
    } catch (err) {
      const e = err as { response?: { data?: { message?: string } }; message?: string }
      toast.error(e?.response?.data?.message || e?.message || 'Failed to delete')
    } finally {
      savingRef.current = false
    }
  }

  function nextInspectionNo() {
    const prefix = `II-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-`
    const nums = incomingInspections
      .filter((i) => i.inspectionNo.startsWith(prefix))
      .map((i) => parseInt(i.inspectionNo.split('-').pop() || '0', 10))
    return `${prefix}${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0')}`
  }

  function openInspect(row: PendingInspectionRow) {
    const partNo = row.partNumber || ''
    const matches = qualityPlans.filter((q) => norm(q.productPartNo) === norm(partNo) && q.finalInspection !== true)
    setInspectTarget(row)
    setInspectForm({
      inspectionNo: nextInspectionNo(),
      quantityAccepted: '',
      quantityRejected: '',
      rejectionReason: '',
      inspectedBy: authName,
      qpRef: matches.length === 1 ? matches[0].planId : '',
    })
    setInspectReadings([])
    setInspectSerialInput('')
    setInspectSerialError('')
    setInspectFormError('')
    setInspectErrors({})
    savingRef.current = false
    setSaving(false)
  }

  function addInspectSerial() {
    const s = inspectSerialInput.trim()
    setInspectSerialError('')
    if (!s) return
    if (inspectSerials.includes(s)) { setInspectSerialError(`Serial number ${s} already added.`); return }
    const lines = inspectSelectedPlan?.lines || []
    const ootNoRemarks = inspectReadings.filter((r) => r.actualValue.trim() && lines.some((l) => l.id === r.qualityPlanLineId && isOutOfTolerance(l, r.actualValue)) && !r.remarks.trim())
    if (ootNoRemarks.length) {
      setInspectSerialError(`Enter remarks for the ${ootNoRemarks.length} out-of-tolerance reading${ootNoRemarks.length > 1 ? 's' : ''} (red cells) before adding another serial.`)
      return
    }
    setInspectReadings((prev) => [...prev, ...lines.map((l) => ({ serialNumber: s, qualityPlanLineId: l.id, actualValue: '', remarks: '' }))])
    setInspectSerialInput('')
  }

  function removeInspectSerial(s: string) {
    setInspectReadings((prev) => prev.filter((r) => r.serialNumber !== s))
  }

  function setInspectReading(r: MatrixReading) {
    setInspectReadings((prev) => {
      const i = prev.findIndex((x) => x.serialNumber === r.serialNumber && x.qualityPlanLineId === r.qualityPlanLineId)
      if (i < 0) return [...prev, r]
      const next = [...prev]
      next[i] = r
      return next
    })
  }

  async function saveInspect() {
    if (!inspectTarget || savingRef.current) return
    const target = inspectTarget
    const e: Record<string, string> = {}
    const accepted = Number(inspectForm.quantityAccepted) || 0
    const rejected = Number(inspectForm.quantityRejected) || 0
    const received = Number(target.quantityReceived) || 0
    if (!inspectForm.inspectedBy.trim()) e.inspectedBy = 'Inspected By is required'
    if (inspectForm.quantityAccepted === '') e.quantityAccepted = 'Quantity Accepted is required'
    if (accepted < 0 || rejected < 0) e.quantityRejected = 'Quantities cannot be negative'
    if (accepted + rejected > received) e.quantityAccepted = `Accepted + rejected cannot exceed received (${fmtQty(received)}${target.unit ? ` ${target.unit}` : ''})`
    setInspectErrors(e)
    if (Object.keys(e).length > 0) return
    setInspectFormError('')
    const plan = inspectSelectedPlan
    if (inspectForm.qpRef) {
      if (inspectSerials.length === 0) { setInspectFormError('Add at least one serial number to record checkpoints for this quality plan.'); return }
      const requiredSerials = plan?.samplesRequired ? Number(plan.samplesRequired) : 0
      if (requiredSerials > 0 && inspectSerials.length < requiredSerials) {
        const ok = await confirmDialog.ask({
          title: 'Complete Inspection',
          message: `Are you sure you want to complete? As per quality plan, ${requiredSerials} sample to be tested but tested only ${inspectSerials.length}.`,
          confirmLabel: 'Save',
          cancelLabel: 'Cancel',
        })
        if (!ok) return
      }
      const ootNoRemarks = inspectReadings.filter((r) =>
        r.actualValue.trim() &&
        (plan?.lines || []).some((l) => l.id === r.qualityPlanLineId && isOutOfTolerance(l, r.actualValue)) &&
        !r.remarks.trim()
      )
      if (ootNoRemarks.length) { setInspectFormError(`Enter remarks for ${ootNoRemarks.length} out-of-tolerance reading(s) before saving.`); return }
    }
    savingRef.current = true
    setSaving(true)
    try {
      if (target.source === 'purchase') {
        await inspectPurchaseInward(target.inward.id, {
          inspectedBy: inspectForm.inspectedBy.trim(),
          lines: [{
            purchaseInwardLineId: target.lineId,
            quantityAccepted: accepted,
            quantityRejected: rejected,
            rejectionReason: inspectForm.rejectionReason.trim() || null,
          }],
        })
      } else {
        await api.inspectOutsourcingInward(target.inward.id, {
          inspectedBy: inspectForm.inspectedBy.trim(),
          lines: [{
            outsourcingInwardLineId: target.lineId,
            quantityAccepted: accepted,
            quantityRejected: rejected,
            rejectionReason: inspectForm.rejectionReason.trim() || null,
          }],
        })
      }
      const result = rejected === 0 ? 'Accepted' : accepted === 0 ? 'Rejected' : 'Accepted with Deviation'
      const readingsPayload = inspectReadings
        .filter((r) => r.actualValue.trim() || r.remarks.trim())
        .map((r) => ({ qualityPlanId: plan!.id, qualityPlanLineId: r.qualityPlanLineId, serialNumber: r.serialNumber, actualValue: r.actualValue.trim(), remarks: r.remarks.trim() || undefined }))
      const payload: Parameters<typeof addIncomingInspection>[0] = {
        inspectionNo: inspectForm.inspectionNo, date: new Date().toISOString().slice(0, 10),
        supplierName: target.inward.supplierName, orderNumber: target.inward.orderNumber || null,
        partNumber: target.partNumber || '', qpRef: inspectForm.qpRef || null,
        unit: target.unit || null,
        sourceType: target.source,
        purchaseInwardId: target.source === 'purchase' ? target.inward.id : null,
        purchaseInwardLineId: target.source === 'purchase' ? target.lineId : null,
        outsourcingInwardId: target.source === 'outsourcing' ? target.inward.id : null,
        outsourcingInwardLineId: target.source === 'outsourcing' ? target.lineId : null,
        quantityInspected: received, quantityAccepted: accepted, quantityRejected: rejected,
        rejectionReason: inspectForm.rejectionReason.trim() || null,
        inspectedBy: inspectForm.inspectedBy.trim() || null,
        result,
      }
      if (inspectForm.qpRef && readingsPayload.length) payload.lines = readingsPayload
      await addIncomingInspection(payload)
      toast.success('Inspection saved — accepted quantity added to stock')
      setInspectTarget(null)
      fetchMaterialInwards()
      loadOutsourcingInwards()
      fetchIncomingInspections()
    } catch (err) {
      const e = err as { response?: { data?: { message?: string } }; message?: string }
      toast.error(e?.response?.data?.message || e?.message || 'Failed to save inspection')
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (k === 'partNumber') { setForm((prev) => ({ ...prev, qpRef: '' })); setReadings([]); setSerialInput(''); setSerialError('') }
    if (k === 'qpRef') { setReadings([]); setSerialInput(''); setSerialError('') }
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
    setFormError('')
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Quality</span><span>/</span><span className="text-text-primary font-medium">{getName('incoming_inspection')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-warning" />
              <h1 className="text-lg font-bold text-text-primary">{getName('incoming_inspection')}</h1>
            </div>
            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-warning/10 text-warning">{pendingCount} pending</span>
          </div>
          <p className="text-sm text-text-muted mt-0.5">GRN and outsourcing receipt lines awaiting QA. Accepted quantities are posted to Stock Register; outsourcing receipts also reduce vendor stock.</p>
        </CardHeader>
        <CardContent>
          {pendingCount === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">No receipts pending inspection. New material and outsourcing inwards appear here automatically.</p>
          ) : (
            <>
              <FilterBar
                searchPlaceholder="Search pending inspections..."
                searchValue={pendingSearch}
                onSearchChange={setPendingSearch}
                onReset={() => setPendingSearch('')}
                count={filteredPendingRows.length}
                countLabel="pending inspection"
              />
              {filteredPendingRows.length === 0 ? (
                <p className="text-xs text-text-muted py-4 text-center">No pending inspections match &quot;{pendingSearch.trim()}&quot;.</p>
              ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Source</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Supplier</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Order No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">DC Ref</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Make</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Manufacturer</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Rev</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Received</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Action</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filteredPendingRows.map((row) => (
                    <tr key={row.key} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2">
                        <span className={`inline-flex items-center rounded px-2 py-0.5 text-[10px] font-medium ${row.source === 'outsourcing' ? 'bg-secondary/10 text-secondary' : 'bg-primary/10 text-primary'}`}>
                          {row.source === 'outsourcing' ? 'Outsourcing' : 'Purchase'}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-text-primary">{row.supplierName}</td>
                      <td className="px-3 py-2 text-text-muted">{row.orderNumber}</td>
                      <td className="px-3 py-2 text-text-muted">{row.dcReference || '-'}</td>
                      <td className="px-3 py-2 text-text-primary font-medium">{row.partNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-muted max-w-[220px] truncate">{row.description || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{row.make || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{row.manufacturer || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{row.revision || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{fmtQty(row.quantityReceived)}{row.unit ? ` ${row.unit}` : ''}</td>
                      <td className="px-3 py-2 text-right">
                        {can('QUALITY_INCOMING_INSPECTION_CREATE') && (
                          <Button size="sm" onClick={() => openInspect(row)}><ClipboardCheck className="w-3.5 h-3.5 mr-1" />Inspect</Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-bold text-text-primary">{getName('incoming_inspection')}</h1>
              <p className="text-sm text-text-muted mt-0.5">Inspect incoming material before accepting into stock</p>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search inspections..."
            searchValue={search}
            onSearchChange={(v) => { setSearch(v); setPage(1) }}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setResult(''); setSelectedSupplier('') }}
            count={filtered.length}
          >
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Supplier</label>
              <div className="w-56">
                <SearchableSelect
                  options={supplierOpts}
                  value={selectedSupplier}
                  onChange={setSelectedSupplier}
                  placeholder="Search & select supplier..."
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Result</label>
              <Select className="w-44" options={[{ value: '', label: 'All Results' }, ...resultOpts]} value={result} onChange={(e) => setResult(e.target.value)} />
            </div>
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching inspections found' : 'No inspection records yet. Inspect receipts in the queue above.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Inspection No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Source</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Supplier</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Qty Inspected</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Accepted</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Rejected</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Result</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => (
                    <tr key={item.key} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.inspectionNo || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.date ? item.date.slice(0, 10) : '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.sourceType === 'outsourcing' ? 'Outsourcing' : 'Purchase'}</td>
                      <td className="px-3 py-2 text-text-primary">{item.supplierName}</td>
                      <td className="px-3 py-2 text-text-muted">{item.partNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.unit || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quantityInspected ?? '-'}</td>
                      <td className="px-3 py-2 text-text-primary font-medium">{item.quantityAccepted ?? '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quantityRejected ?? '-'}</td>
                      <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${item.result === 'Accepted' ? 'bg-success/10 text-success' : item.result === 'Rejected' ? 'bg-error/10 text-error' : 'bg-warning/10 text-warning'}`}>{item.result}</span></td>
                      <td className="px-3 py-2 text-right">
                        {item.record ? (
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={() => openView(item.record!)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                            {can('QUALITY_INCOMING_INSPECTION_EDIT') && (
                            <button onClick={() => openEdit(item.record!)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                            )}
                            {can('QUALITY_INCOMING_INSPECTION_DELETE') && (
                            <button onClick={() => setDeleteId(item.record!.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                            )}
                          </div>
                        ) : (
                          <span className="text-text-muted">-</span>
                        )}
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
        title={editId ? 'Edit Incoming Inspection' : 'Add Incoming Inspection'}
        width="full"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="iiInspectionNo" label="Inspection No *" placeholder="e.g. II-001" value={form.inspectionNo} onChange={(e) => setVal('inspectionNo', e.target.value)} error={errors.inspectionNo} />
          <Input id="iiDate" label="Date *" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} error={errors.date} />
          <div className="col-span-2">
            <SearchableSelect
              id="iiSupplier"
              label="Supplier Name"
              placeholder={suppliers.length > 0 ? 'Type at least 1 letter to search suppliers...' : 'No suppliers yet'}
              options={supplierOpts}
              value={form.supplierName}
              onChange={(v) => setVal('supplierName', v)}
              maxResults={20}
              error={errors.supplierName}
            />
          </div>
          {partOpts.length > 0 ? (
            <Select id="iiPart" label="Part Number *" options={partOpts} placeholder="Select part..." value={form.partNumber} onChange={(e) => setVal('partNumber', e.target.value)} error={errors.partNumber} />
          ) : (
            <Input id="iiPart" label="Part Number *" placeholder="No parts yet" disabled value={form.partNumber} />
          )}
          {qpOpts.length > 0 ? (
            <Select id="iiQpRef" label="Quality Plan Reference" options={qpOpts} placeholder="Select quality plan..." value={form.qpRef} onChange={(e) => setVal('qpRef', e.target.value)} />
          ) : (
            <Input id="iiQpRef" label="Quality Plan Reference" placeholder={form.partNumber ? `No quality plans for ${form.partNumber} yet` : 'Select a part to load quality plans'} disabled value={form.qpRef} />
          )}
          <Input id="iiQtyInsp" label="Quantity Inspected *" type="number" step="0.0001" placeholder="e.g. 100" value={form.quantityInspected} onChange={(e) => setVal('quantityInspected', e.target.value)} error={errors.quantityInspected} />
          <UnitSelect id="iiUnit" label="Unit" value={form.unit} onChange={(value) => setVal('unit', value)} />
          <Input id="iiInspBy" label="Inspected By" placeholder="e.g. John Doe" value={form.inspectedBy} onChange={(e) => setVal('inspectedBy', e.target.value)} />
          <Select id="iiResult" label="Result" options={resultOpts} value={form.result} onChange={(e) => setVal('result', e.target.value)} />
        </div>

        {form.qpRef && !selectedPlan && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-error/30 bg-error/5 px-3 py-2 text-xs text-error">
            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span>Quality plan not found for the selected part — checkpoints cannot be loaded.</span>
          </div>
        )}

        {selectedPlan && (
          <div className="mt-3 rounded-lg border border-border bg-surface-muted px-4 py-3 text-xs text-text-muted flex items-center gap-2 flex-wrap">
            <Info className="w-3.5 h-3.5 text-primary shrink-0" />
            <span className="font-medium text-text-primary">{selectedPlan.planId}</span>
            <span>{selectedPlan.productPartNo} · Rev {selectedPlan.revision || '-'} · {selectedPlan.processName || '-'}</span>
            <span className="ml-auto">{selectedPlan.lines?.length || 0} inspection lines{selectedPlan.samplesRequired ? <> · <span className="font-bold text-text-primary">{selectedPlan.samplesRequired} sample to be tested as per quality plan</span></> : ''}</span>
          </div>
        )}

        {mode !== 'view' && selectedPlan && (
          <div className="mt-3">
            <label className="block text-[11px] font-medium text-text-muted mb-1.5">Serial Numbers <span className="text-text-muted/70">(one per piece checked — e.g. 10 of 1000)</span></label>
            <div className="flex gap-2">
              <Input className="max-w-xs" placeholder="e.g. SN-101" value={serialInput} onChange={(e) => { setSerialInput(e.target.value); setSerialError('') }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSerial() } }} />
              <Button variant="secondary" size="sm" onClick={addSerial}><Plus className="w-3.5 h-3.5 mr-1" />Add Serial</Button>
            </div>
            {serialError && <p className="mt-1 text-xs text-error">{serialError}</p>}
          </div>
        )}

        {formError && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-error/30 bg-error/5 px-3 py-2 text-xs text-error">
            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {selectedPlan && (
          <div className="mt-3">
            <label className="block text-[11px] font-medium text-text-muted mb-1.5">Checkpoints (from {selectedPlan.planId}) <span className="text-text-muted/70">(actuals outside tolerance turn red — remarks become mandatory; any fail rejects the lot)</span></label>
            <InspectionMatrix
              lines={selectedPlan?.lines || []}
              serials={serials}
              readings={readings}
              editable={mode !== 'view'}
              lockOthers={readings.some((r) => r.actualValue.trim() && selectedPlan?.lines?.some((l) => l.id === r.qualityPlanLineId && isOutOfTolerance(l, r.actualValue)) && !r.remarks.trim())}
              serialWarnings={{}}
              onReadingChange={setReading}
              onRemoveSerial={removeSerial}
            />
          </div>
        )}

        <div className="mt-4 rounded-lg border border-border bg-surface-muted px-4 py-3">
          <p className="text-[11px] font-semibold text-text-primary uppercase tracking-wide mb-3">QA Update</p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            <Input id="iiQtyAcc" label={`Quantity Accepted${form.unit ? ` (${form.unit})` : ''}`} type="number" step="0.0001" placeholder="e.g. 98" value={form.quantityAccepted} onChange={(e) => setVal('quantityAccepted', e.target.value)} error={errors.quantityAccepted} />
            <Input id="iiQtyRej" label={`Quantity Rejected${form.unit ? ` (${form.unit})` : ''}`} type="number" step="0.0001" placeholder="e.g. 2" value={form.quantityRejected} onChange={(e) => setVal('quantityRejected', e.target.value)} />
            <div className="col-span-2">
              <Input id="iiRejReason" label="Rejection Reason" placeholder="e.g. Dimensional issue" value={form.rejectionReason} onChange={(e) => setVal('rejectionReason', e.target.value)} />
            </div>
          </div>
        </div>
      </SlidePanel>

      <SlidePanel mode="edit"
        open={!!inspectTarget}
        onClose={() => setInspectTarget(null)}
        title={inspectTarget ? `Inspect Receipt - ${inspectTarget.partNumber || ''}` : 'Inspect Receipt'}
        width="full"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setInspectTarget(null)}>Cancel</Button>
            <Button onClick={saveInspect} loading={saving}>Save Inspection</Button>
          </div>
        }
      >
        {inspectTarget && (
          <div className="space-y-4">
            <div className="rounded-lg border border-border p-3 grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
              <div><span className="text-text-muted">Source: </span><span className="text-text-primary font-medium">{inspectTarget.source === 'outsourcing' ? 'Outsourcing' : 'Purchase'}</span></div>
              <div><span className="text-text-muted">Supplier: </span><span className="text-text-primary font-medium">{inspectTarget.inward.supplierName}</span></div>
              <div><span className="text-text-muted">Order No: </span><span className="text-text-primary font-medium">{inspectTarget.inward.orderNumber || '-'}</span></div>
              <div><span className="text-text-muted">DC Reference: </span><span className="text-text-primary font-medium">{inspectTarget.inward.dcReference || '-'}</span></div>
              <div><span className="text-text-muted">Part Number: </span><span className="text-text-primary font-medium">{inspectTarget.partNumber || '-'} {inspectTarget.revision ? `(Rev ${inspectTarget.revision})` : ''}</span></div>
              <div><span className="text-text-muted">Description: </span><span className="text-text-primary font-medium">{inspectTarget.description || '-'}</span></div>
              <div><span className="text-text-muted">Make: </span><span className="text-text-primary font-medium">{inspectTarget.make || '-'}</span></div>
              <div><span className="text-text-muted">Manufacturer: </span><span className="text-text-primary font-medium">{inspectTarget.manufacturer || '-'}</span></div>
              <div><span className="text-text-muted">Quantity Received: </span><span className="text-text-primary font-medium">{fmtQty(inspectTarget.quantityReceived)}{inspectTarget.unit ? ` ${inspectTarget.unit}` : ''}</span></div>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Input id="inInspNo" label="Inspection No (Auto-generated)" placeholder="Auto-generated on open" disabled value={inspectForm.inspectionNo} />
              <Input id="inInspBy" label="Inspected By *" value={inspectForm.inspectedBy} disabled error={inspectErrors.inspectedBy} />
              <div className="col-span-2">
                {inspectQpOpts.length > 0 ? (
                  <Select
                    id="inQpRef"
                    label="Quality Plan Reference"
                    options={inspectQpOpts}
                    placeholder="Select quality plan..."
                    value={inspectForm.qpRef}
                    onChange={(e) => {
                      const v = e.target.value
                      setInspectForm((p) => ({ ...p, qpRef: v }))
                      setInspectReadings([])
                      setInspectSerialInput('')
                      setInspectSerialError('')
                      setInspectFormError('')
                    }}
                  />
                ) : (
                  <Input
                    id="inQpRef"
                    label="Quality Plan Reference"
                    placeholder={inspectPartNumber ? `No quality plans for ${inspectPartNumber} yet` : 'No quality plans yet'}
                    disabled
                    value={inspectForm.qpRef}
                  />
                )}
              </div>
            </div>

            {inspectForm.qpRef && !inspectSelectedPlan && (
              <div className="flex items-start gap-2 rounded-lg border border-error/30 bg-error/5 px-3 py-2 text-xs text-error">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>Quality plan not found for the selected part — checkpoints cannot be loaded.</span>
              </div>
            )}

            {inspectSelectedPlan && (
              <div className="rounded-lg border border-border bg-surface-muted px-4 py-3 text-xs text-text-muted flex items-center gap-2 flex-wrap">
                <Info className="w-3.5 h-3.5 text-primary shrink-0" />
                <span className="font-medium text-text-primary">{inspectSelectedPlan.planId}</span>
                <span>{inspectSelectedPlan.productPartNo} · Rev {inspectSelectedPlan.revision || '-'} · {inspectSelectedPlan.processName || '-'}</span>
                <span className="ml-auto">{inspectSelectedPlan.lines?.length || 0} inspection lines{inspectSelectedPlan.samplesRequired ? <> · <span className="font-bold text-text-primary">{inspectSelectedPlan.samplesRequired} sample to be tested as per quality plan</span></> : ''}</span>
              </div>
            )}

            {inspectSelectedPlan && (
              <div>
                <label className="block text-[11px] font-medium text-text-muted mb-1.5">Serial Numbers <span className="text-text-muted/70">(one per piece checked)</span></label>
                <div className="flex gap-2">
                  <Input className="max-w-xs" placeholder="e.g. SN-101" value={inspectSerialInput} onChange={(e) => { setInspectSerialInput(e.target.value); setInspectSerialError('') }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addInspectSerial() } }} />
                  <Button variant="secondary" size="sm" onClick={addInspectSerial}><Plus className="w-3.5 h-3.5 mr-1" />Add Serial</Button>
                </div>
                {inspectSerialError && <p className="mt-1 text-xs text-error">{inspectSerialError}</p>}
              </div>
            )}

            {inspectFormError && (
              <div className="flex items-start gap-2 rounded-lg border border-error/30 bg-error/5 px-3 py-2 text-xs text-error">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>{inspectFormError}</span>
              </div>
            )}

            {inspectSelectedPlan && (
              <div>
                <label className="block text-[11px] font-medium text-text-muted mb-1.5">Checkpoints (from {inspectSelectedPlan.planId}) <span className="text-text-muted/70">(actuals outside tolerance turn red — remarks become mandatory)</span></label>
                <InspectionMatrix
                  lines={inspectSelectedPlan.lines || []}
                  serials={inspectSerials}
                  readings={inspectReadings}
                  editable
                  lockOthers={inspectReadings.some((r) => r.actualValue.trim() && (inspectSelectedPlan.lines || []).some((l) => l.id === r.qualityPlanLineId && isOutOfTolerance(l, r.actualValue)) && !r.remarks.trim())}
                  serialWarnings={{}}
                  onReadingChange={setInspectReading}
                  onRemoveSerial={removeInspectSerial}
                />
              </div>
            )}

            <div className="rounded-lg border border-border bg-surface-muted px-4 py-3">
              <p className="text-[11px] font-semibold text-text-primary uppercase tracking-wide mb-3">QA Update</p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-4">
                <Input id="inQtyAcc" label={`Quantity Accepted *${inspectTarget.unit ? ` (${inspectTarget.unit})` : ''}`} type="number" step="0.0001" placeholder="e.g. 10" value={inspectForm.quantityAccepted} onChange={(e) => { setInspectForm((p) => ({ ...p, quantityAccepted: e.target.value })); setInspectErrors((p) => { const n = { ...p }; delete n.quantityAccepted; return n }) }} error={inspectErrors.quantityAccepted} />
                <Input id="inQtyRej" label={`Quantity Rejected${inspectTarget.unit ? ` (${inspectTarget.unit})` : ''}`} type="number" step="0.0001" placeholder="e.g. 0" value={inspectForm.quantityRejected} onChange={(e) => { setInspectForm((p) => ({ ...p, quantityRejected: e.target.value })); setInspectErrors((p) => { const n = { ...p }; delete n.quantityRejected; return n }) }} error={inspectErrors.quantityRejected} />
                <div className="col-span-2">
                  <Input id="inRejReason" label="Rejection Reason" placeholder="e.g. Dimensional deviation on 2 bars" value={inspectForm.rejectionReason} onChange={(e) => setInspectForm((p) => ({ ...p, rejectionReason: e.target.value }))} />
                </div>
              </div>
            </div>

            <p className="text-[11px] text-text-muted">Accepted quantity is posted to the Stock Register automatically. Rejected quantity is not added to stock.</p>
          </div>
        )}
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Incoming Inspection" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this inspection record? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
