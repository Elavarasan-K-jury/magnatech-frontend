'use client'

import { useState, useMemo, useEffect, Fragment } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useProductionStore } from '@/store/productionStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useSalesStore } from '@/store/salesStore'
import { DocumentViewer } from '@/components/ui/DocumentViewer'
import { FilterBar } from '@/components/ui/FilterBar'
import { Eye, Plus, Pencil, Trash2, X, ChevronDown } from 'lucide-react'
import { inDateRange, resolveFileUrl } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'
import type { RouteCard, RouteCardLine } from '@/types'
import { Pagination } from '@/components/ui/Pagination'
import { toast } from '@/components/ui/Toast'
import { updateRouteCardLine, getInprocessInspections, getFinalInspections } from '@/lib/api'
import type { InprocessInspection, InspectionReading, FinalInspection } from '@/types'

interface LineForm {
  id: string; key: string; processId: string; sequenceNo: number; operationDetail: string; description: string; fixtureUsed: string; fixtureIds: string[]; toolList: string; toolIds: string[]; machineAssigned: string; alternateMachines: string[]; setupTime: string; machineTime: string; ncProgram: string; operationImages: string[]; status: string; acceptedQty: string; rejectedQty: string; rejectionRemarks: string; nonConformingQty: string; nonConformingRemarks: string; originalStatus?: string; isFinalInspection: boolean
}

interface FormData {
  routeCardNo: string; workOrderId: string; batchId: string; productId: string; workOrderBatchNumber: string; partNumberName: string; revision: string; dateCreated: string; lines: LineForm[]
}

type Errors = Record<string, string>

const emptyLine = (): LineForm => ({
  id: '', key: crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  processId: '', sequenceNo: 0, operationDetail: '', description: '', fixtureUsed: '', fixtureIds: [], toolList: '',
  machineAssigned: '', alternateMachines: [], toolIds: [], setupTime: '', machineTime: '', ncProgram: '', operationImages: [], status: 'Pending',
  acceptedQty: '', rejectedQty: '', rejectionRemarks: '', nonConformingQty: '', nonConformingRemarks: '',
  isFinalInspection: false,
})

const emptyForm: FormData = {
  routeCardNo: '', workOrderId: '', batchId: '', productId: '', workOrderBatchNumber: '', partNumberName: '',
  revision: '', dateCreated: new Date().toISOString().slice(0, 10), lines: [],
}

const statusOpts = [
  { value: 'Pending', label: 'Pending' },
  { value: 'In Progress', label: 'In Progress' },
  { value: 'Completed', label: 'Completed' },
  { value: 'On Hold', label: 'On Hold' },
]

export default function RouteCardPage() {
  const { getName } = useFeatureNames()
  const { routeCards, routeCardLines, batches, addRouteCard, updateRouteCard, deleteRouteCard, fetchRouteCards, fetchBatches } = useProductionStore()
  const { products, processDetails, processMachineMappings, fetchProducts, fetchProcessDetails, fetchProcessMachineMappings } = useEngineeringStore()
  const { workOrders, fetchWorkOrders, quotations, fetchQuotations } = useSalesStore()
  const { tools, fetchTools } = useProductionStore()
  const { fixtureDetails, fetchFixtureDetails } = useProductionStore()
  useEffect(() => { fetchRouteCards(); fetchBatches(); fetchProducts(); fetchProcessDetails(); fetchProcessMachineMappings(); fetchWorkOrders(); fetchTools(); fetchFixtureDetails(); fetchQuotations() }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const del = useDeleteConfirmation({ service: 'production', model: 'routecard', recordName: '', recordType: 'Route Card' })
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [preview, setPreview] = useState<{ url: string | null; title: string } | null>(null)
  const [showInactiveRevisionModal, setShowInactiveRevisionModal] = useState<{ productName: string; revision: string } | null>(null)
  const [expandedCards, setExpandedCards] = useState<Set<string>>(new Set())
  const [editingLine, setEditingLine] = useState<{ routeCardId: string; line: RouteCardLine } | null>(null)
  const [viewingLine, setViewingLine] = useState<{ routeCard: RouteCard; line: RouteCardLine } | null>(null)
  const [lineForm, setLineForm] = useState<Partial<RouteCardLine>>({})
  const [lineSaving, setLineSaving] = useState(false)
  const [saving, setSaving] = useState(false)

  const revisionsByProduct = useMemo(() => {
    const map = new Map<string, { revision: string; status: string; approvalStatus: string }[]>()
    products.forEach((p) => {
      if (!p.revision) return
      const existing = map.get(p.id) || []
      existing.push({ revision: p.revision, status: p.status || 'Active', approvalStatus: p.approvalStatus || 'Pending' })
      map.set(p.id, existing)
    })
    return map
  }, [products])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const selectedProduct = products.find((p) => p.id === form.productId)

  const routeCardWoIds = new Set(routeCards.map((rc) => rc.workOrderId).filter(Boolean))
  const selectedProductNo = selectedProduct?.productNo || ''
  const workOrderOpts = workOrders
    .filter((w) => {
      if (routeCardWoIds.has(w.id) && !(editId && routeCards.find((rc) => rc.id === editId)?.workOrderId === w.id)) return false
      if (!form.productId) return true
      if (w.productId === form.productId) return true
      if (selectedProductNo && w.productId === selectedProductNo) return true
      if (w.partNumberName && selectedProductNo && w.partNumberName.includes(selectedProductNo)) return true
      return false
    })
    .map((w) => ({
      value: w.id,
      label: `${w.workOrderBatchNumber} - ${w.partNumberName || 'No product'}`,
    }))
  const orderReceivedProductIds = useMemo(() => {
    const receivedNos = new Set<string>()
    const receivedIds = new Set<string>()
    quotations.forEach((q) => {
      (q.lines || []).forEach((l: any) => {
        if (l.orderReceived === true && l.productId) {
          receivedIds.add(l.productId)
        }
      })
    })
    products.forEach((p) => {
      if (receivedIds.has(p.id)) receivedNos.add(p.productNo)
    })
    receivedNos.forEach((no) => {
      products.filter((p) => p.productNo === no).forEach((p) => receivedIds.add(p.id))
    })
    return receivedIds
  }, [quotations, products])

  const woProduct = form.productId ? products.find((p) => p.id === form.productId) : null
  const productOpts = products
    .filter((p) => p.status !== 'Inactive' && (orderReceivedProductIds.has(p.id) || (woProduct && p.id === woProduct.id)))
    .map((p) => ({ value: p.id, label: `${p.productNo} - ${p.name}` }))

  const woBatches = batches.filter((b) => b.workOrderId === form.workOrderId)
  const selectedBatch = form.batchId ? woBatches.find((b) => b.id === form.batchId) : null
  const currentProduct = products.find((p) => p.id === form.productId)
  const currentProductNo = currentProduct?.productNo || ''
  const processOpts = processDetails
    .filter((p) => {
      if (form.lines.some((l) => l.processId === p.id || l.operationDetail === p.operationDetail)) return false
      if (p.productId === form.productId) return true
      if (currentProductNo && p.productId === currentProductNo) return true
      return false
    })
    .map((p) => ({ value: p.id, label: `${p.operationDetail}${p.machine ? ` - ${p.machine}` : ''}` }))

  function handleWorkOrderChange(id: string) {
    const wo = workOrders.find((w) => w.id === id)
    const linkedBatches = batches.filter((b) => b.workOrderId === id)
    setForm((prev) => {
      let matchedProductId = prev.productId
      if (!matchedProductId && wo?.productId && wo.productId.trim()) {
        const found = products.find((p) => p.id === wo.productId || p.productNo === wo.productId)
        if (found) matchedProductId = found.id
      }
      return {
        ...prev,
        workOrderId: id,
        productId: matchedProductId,
        batchId: linkedBatches.length === 1 ? linkedBatches[0].id : (linkedBatches.length > 1 ? '' : prev.batchId),
        workOrderBatchNumber: wo?.workOrderBatchNumber || prev.workOrderBatchNumber,
        partNumberName: wo?.partNumberName || prev.partNumberName,
        revision: wo?.revision || prev.revision,
        dateCreated: wo?.workOrderDate || prev.dateCreated,
      }
    })
  }

  function handleProductChange(id: string) {
    setForm((prev) => ({ ...prev, productId: id, workOrderId: '', batchId: '', lines: [] }))
  }

  function handleRevisionChange(revision: string) {
    const productId = form.productId
    if (!productId) { setVal('revision', revision); return }
    const allRevisions = revisionsByProduct.get(productId) || []
    const match = allRevisions.find((r) => r.revision.toLowerCase() === revision.toLowerCase())
    if (match && (match.status === 'Inactive' || match.approvalStatus === 'Closed')) {
      const productName = products.find((p) => p.id === productId)?.productNo || form.partNumberName
      setShowInactiveRevisionModal({ productName, revision: match.revision })
      return
    }
    setVal('revision', revision)
  }

  function addProcessLine(processId: string) {
    if (!processId) return
    const p = processDetails.find((x) => x.id === processId)
    if (!p) return
    const curProductNo = products.find((p) => p.id === form.productId)?.productNo || ''
    const mapping = processMachineMappings.find((m) => {
      if (m.processDetailId === processId) return true
      if (m.operationDetail !== p.operationDetail) return false
      if (m.productId === form.productId) return true
      if (curProductNo && m.productId === curProductNo) return true
      return false
    })
    const line: LineForm = {
      ...emptyLine(),
      sequenceNo: form.lines.length + 1,
      processId: p.id,
      operationDetail: p.operationDetail,
      description: p.description || '',
      fixtureUsed: p.fixtureUsed || '', fixtureIds: p.fixtureIds || [],
      toolList: p.toolList || '', toolIds: p.toolIds || [],
      machineAssigned: mapping?.machineName || p.machine || '',
      alternateMachines: [],
      setupTime: p.setupTime || '',
      machineTime: p.machineTime || '',
      ncProgram: p.ncProgram || '',
      operationImages: p.operationImages || [],
      isFinalInspection: p.isFinalInspection === true,
    }
    setForm((prev) => ({ ...prev, lines: [...prev.lines, line] }))
  }

  function getAltMachineOpts(line: LineForm) {
    const mapping = processMachineMappings.find((m) => {
      if (m.processDetailId === line.processId) return true
      const p = processDetails.find((x) => x.id === line.processId)
      if (!p) return false
      if (m.operationDetail !== p.operationDetail) return false
      if (m.productId === form.productId) return true
      const curProdNo = products.find((x) => x.id === form.productId)?.productNo || ''
      if (curProdNo && m.productId === curProdNo) return true
      return false
    })
    if (!mapping) return []
    const opts: { value: string; label: string }[] = []
    if (mapping.machineName) opts.push({ value: mapping.machineName, label: mapping.machineName })
    if (mapping.alternativeMachines) {
      mapping.alternativeMachines
        .filter((a) => a.name && a.name !== mapping.machineName)
        .forEach((a) => opts.push({ value: a.name, label: a.name }))
    }
    return opts
  }

  const tableRows = useMemo(() => {
    if (!routeCards.length) return []
    const grouped: (RouteCard & { lines: typeof routeCardLines })[] = []
    routeCards.forEach((rc) => {
      const lines = routeCardLines.filter((l) => l.routeCardId === rc.id)
      grouped.push({ ...rc, lines })
    })
    return grouped
  }, [routeCards, routeCardLines])

  function toggleExpand(id: string) {
    setExpandedCards((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return tableRows.filter(
      (r) =>
        inDateRange(r.dateCreated, dateFrom || fyStart, dateTo || fyEnd) &&
        (!statusFilter || r.status === statusFilter || r.lines.some((l) => l.status === statusFilter)) &&
        (!q ||
          r.routeCardNo.toLowerCase().includes(q) ||
          (r.workOrderBatchNumber || '').toLowerCase().includes(q) ||
          (r.partNumberName || '').toLowerCase().includes(q) ||
          r.lines.some((l) => (l.operationDetail || '').toLowerCase().includes(q)))
    )
  }, [tableRows, search, dateFrom, dateTo, fyStart, fyEnd, statusFilter])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function validate(): Errors {
    const e: Errors = {}
    if (!form.routeCardNo.trim()) e.routeCardNo = 'Route Card No is required'
    if (form.productId && form.revision) {
      const allRevisions = revisionsByProduct.get(form.productId) || []
      const match = allRevisions.find((r) => r.revision.toLowerCase() === form.revision.toLowerCase())
      if (match && (match.status === 'Inactive' || match.approvalStatus === 'Closed')) {
        e.revision = `Revision "${match.revision}" is ${match.status === 'Inactive' ? 'inactive' : 'closed'}. Please select an active revision.`
      }
    }
    const lineErrors: string[] = []
    const finalCount = form.lines.filter((l) => l.isFinalInspection).length
    if (finalCount > 1) lineErrors.push('Only one final inspection process is allowed per route card.')
    const allLinesCompleted = form.lines.length > 0 && form.lines.every((l) => (l.status || 'Pending') === 'Completed')
    form.lines.forEach((line, i) => {
      if (!line.operationDetail.trim()) lineErrors.push(`Line ${i + 1}: Operation Detail is required`)
      const acc = Number(line.acceptedQty)
      const rej = Number(line.rejectedQty)
      const nonConf = Number(line.nonConformingQty)
      if (line.acceptedQty !== '' && (Number.isNaN(acc) || acc < 0)) lineErrors.push(`Line ${i + 1}: Accepted Quantity must be a non-negative number`)
      if (line.rejectedQty !== '' && (Number.isNaN(rej) || rej < 0)) lineErrors.push(`Line ${i + 1}: Rejected Quantity must be a non-negative number`)
      if (rej > 0 && !line.rejectionRemarks.trim()) lineErrors.push(`Line ${i + 1}: Rejection Remarks is required when Rejected Quantity is more than 0`)
      if (line.nonConformingQty !== '' && (Number.isNaN(nonConf) || nonConf < 0)) lineErrors.push(`Line ${i + 1}: Non-Conforming Quantity must be a non-negative number`)
      if (nonConf > 0 && !line.nonConformingRemarks.trim()) lineErrors.push(`Line ${i + 1}: Non-Conforming Remarks is required when Non-Conforming Quantity is more than 0`)
      const isCompleted = (line.status || 'Pending') === 'Completed'
      const wasCompleted = line.originalStatus === 'Completed'
      if (isCompleted && (!wasCompleted || allLinesCompleted)) {
        if (line.acceptedQty === '' || line.acceptedQty == null) lineErrors.push(`Line ${i + 1}: Accepted Quantity is required to mark this process as Completed`)
        if (line.rejectedQty === '' || line.rejectedQty == null) lineErrors.push(`Line ${i + 1}: Rejected Quantity is required to mark this process as Completed`)
      }
      if (line.isFinalInspection && isCompleted && !wasCompleted) {
        const pending = form.lines.filter((l) => !l.isFinalInspection && (l.status || 'Pending') !== 'Completed')
        if (pending.length > 0) {
          const names = pending.map((l) => `"${l.operationDetail || `Line ${form.lines.indexOf(l) + 1}`}"`).join(', ')
          lineErrors.push(`Line ${i + 1}: Complete all other processes before final inspection process "${line.operationDetail}". Pending: ${names}.`)
        }
      }
    })
    if (lineErrors.length > 0) e.lines = lineErrors.join('; ')
    return e
  }

  async function assertCompletedLinesHaveSerials(
    lines: { operationDetail: string; status?: string | null; isFinalInspection?: boolean }[],
    meta: { routeCardNo?: string | null; batchId?: string | null; workOrderBatchNumber?: string | null }
  ): Promise<string | null> {
    const completed = lines.filter((l) => (l.status || 'Pending') === 'Completed')
    if (completed.length === 0) return null
    try {
      const finalCompleted = completed.filter((l) => l.isFinalInspection)
      const inprocCompleted = completed.filter((l) => !l.isFinalInspection)
      if (inprocCompleted.length > 0) {
        const params: Record<string, string> = { limit: '500' }
        if (meta.batchId) params.batchId = meta.batchId
        else if (meta.routeCardNo) params.routeCardNo = meta.routeCardNo
        const res = await getInprocessInspections(params)
        const inspections: InprocessInspection[] = Array.isArray(res?.data) ? res.data : []
        for (const line of inprocCompleted) {
          const matching = inspections.filter((i) =>
            i.operationDetail === line.operationDetail &&
            (
              (meta.batchId && i.batchId === meta.batchId) ||
              (meta.routeCardNo && i.routeCardNo === meta.routeCardNo) ||
              (meta.workOrderBatchNumber && i.batchNumber === meta.workOrderBatchNumber)
            )
          )
          const serials = new Set<string>()
          for (const insp of matching) {
            const readings = (insp.readings || []) as InspectionReading[]
            for (const r of readings) {
              if (r.serialNumber) serials.add(r.serialNumber)
            }
          }
          if (serials.size < 1) {
            return `Process "${line.operationDetail}" cannot be marked Completed. Complete in-process inspection or test at least one serial number for this process and batch first.`
          }
        }
      }
      if (finalCompleted.length > 0) {
        if (!meta.workOrderBatchNumber) {
          return `Process "${finalCompleted[0].operationDetail}" cannot be marked Completed. The route card has no Work Order / Batch Number to verify final inspection against.`
        }
        const res = await getFinalInspections({ workOrderBatchNumber: meta.workOrderBatchNumber, limit: '500' })
        const inspections: FinalInspection[] = Array.isArray(res?.data) ? res.data : []
        const serials = new Set<string>()
        for (const insp of inspections) {
          for (const r of (insp.readings || []) as InspectionReading[]) {
            if (r.serialNumber) serials.add(r.serialNumber)
          }
        }
        if (serials.size < 1) {
          return `Process "${finalCompleted[0].operationDetail}" cannot be marked Completed. Please complete final inspection and test at least one serial number for this process and batch first.`
        }
      }
      return null
    } catch {
      return null
    }
  }

  function openCreate() {
    setForm({ ...emptyForm, lines: [] })
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

function openEdit(item: RouteCard & { line?: typeof routeCardLines[0] | null }) {
    setMode('edit')
    const lines = routeCardLines.filter((l) => l.routeCardId === item.id)
    setForm({
      routeCardNo: item.routeCardNo, workOrderId: item.workOrderId, batchId: item.batchId || '',
      productId: item.productId || '',
      workOrderBatchNumber: item.workOrderBatchNumber || '',
      partNumberName: item.partNumberName || '', revision: item.revision || '',
      dateCreated: item.dateCreated || '',
      lines: lines.length > 0
        ? lines.map((l) => ({
            id: l.id, key: l.id, processId: '', sequenceNo: l.sequenceNo, operationDetail: l.operationDetail,
            description: l.description || '', fixtureUsed: l.fixtureUsed || '', fixtureIds: l.fixtureIds || [], toolList: l.toolList || '', toolIds: l.toolIds || [],
            machineAssigned: l.machineAssigned || '', alternateMachines: l.alternateMachines || [], setupTime: l.setupTime || '',
            machineTime: l.machineTime || '', ncProgram: l.ncProgram || '',
            operationImages: l.operationImages || [], status: l.status || 'Pending',
            acceptedQty: l.acceptedQty || '', rejectedQty: l.rejectedQty || '',
            rejectionRemarks: l.rejectionRemarks || '', nonConformingQty: l.nonConformingQty || '',
            nonConformingRemarks: l.nonConformingRemarks || '', originalStatus: l.status || 'Pending',
            isFinalInspection: l.isFinalInspection === true,
          }))
        : [emptyLine()],
    })
    setErrors({})
    setEditId(item.id)
    setShowForm(true)
  }

function openView(item: RouteCard & { line?: typeof routeCardLines[0] | null }) {
    setMode('view')
    const lines = routeCardLines.filter((l) => l.routeCardId === item.id)
    setForm({
      routeCardNo: item.routeCardNo, workOrderId: item.workOrderId, batchId: item.batchId || '',
      productId: item.productId || '',
      workOrderBatchNumber: item.workOrderBatchNumber || '',
      partNumberName: item.partNumberName || '', revision: item.revision || '',
      dateCreated: item.dateCreated || '',
      lines: lines.length > 0
        ? lines.map((l) => ({
            id: l.id, key: l.id, processId: '', sequenceNo: l.sequenceNo, operationDetail: l.operationDetail,
            description: l.description || '', fixtureUsed: l.fixtureUsed || '', fixtureIds: l.fixtureIds || [], toolList: l.toolList || '', toolIds: l.toolIds || [],
            machineAssigned: l.machineAssigned || '', alternateMachines: l.alternateMachines || [], setupTime: l.setupTime || '',
            machineTime: l.machineTime || '', ncProgram: l.ncProgram || '',
            operationImages: l.operationImages || [], status: l.status || 'Pending',
            acceptedQty: l.acceptedQty || '', rejectedQty: l.rejectedQty || '',
            rejectionRemarks: l.rejectionRemarks || '', nonConformingQty: l.nonConformingQty || '',
            nonConformingRemarks: l.nonConformingRemarks || '',
            isFinalInspection: l.isFinalInspection === true,
          }))
        : [emptyLine()],
    })
    setErrors({})
    setEditId(item.id)
    setShowForm(true)
  }

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      const headerStatus = form.lines.every((l) => l.status === 'Completed')
        ? 'Completed'
        : form.lines.some((l) => l.status === 'In Progress')
          ? 'In Progress'
          : form.lines.some((l) => l.status === 'On Hold')
            ? 'On Hold'
            : 'Pending'
      const header = {
        routeCardNo: form.routeCardNo, workOrderId: form.workOrderId,
        batchId: form.batchId || null, productId: form.productId || null,
        workOrderBatchNumber: form.workOrderBatchNumber || null,
        partNumberName: form.partNumberName || null, revision: form.revision || null,
        dateCreated: form.dateCreated || null, totalOperations: form.lines.length,
        status: headerStatus,
      }
      const lines = form.lines.map((l, i) => ({
        id: l.id || undefined,
        sequenceNo: i + 1, operationDetail: l.operationDetail,
        description: l.description || null, fixtureUsed: l.fixtureUsed || null,
        fixtureIds: l.fixtureIds.length > 0 ? l.fixtureIds : null, toolList: l.toolList || null,
        machineAssigned: l.machineAssigned || null,
        alternateMachines: l.alternateMachines.filter(Boolean).length > 0 ? l.alternateMachines.filter(Boolean) : null,
        toolIds: l.toolIds.length > 0 ? l.toolIds : null,
        setupTime: l.setupTime || null, machineTime: l.machineTime || null,
        ncProgram: l.ncProgram || null,
        operationImages: l.operationImages.length > 0 ? l.operationImages : null,
        status: l.status || 'Pending',
        acceptedQty: l.acceptedQty === '' ? null : l.acceptedQty,
        rejectedQty: l.rejectedQty === '' ? null : l.rejectedQty,
        rejectionRemarks: l.rejectionRemarks || null,
        nonConformingQty: l.nonConformingQty === '' ? null : l.nonConformingQty,
        nonConformingRemarks: l.nonConformingRemarks || null,
        isFinalInspection: l.isFinalInspection === true,
      }))
      const serialErr = await assertCompletedLinesHaveSerials(
        lines.map((l) => ({ operationDetail: l.operationDetail || '', status: l.status, isFinalInspection: l.isFinalInspection })),
        { routeCardNo: form.routeCardNo, batchId: form.batchId, workOrderBatchNumber: form.workOrderBatchNumber }
      )
      if (serialErr) {
        toast.error(serialErr)
        return
      }
      if (editId) {
        await updateRouteCard(editId, { header, lines })
      } else {
        await addRouteCard({ header, lines })
      }
      toast.success(editId ? 'Route card updated' : 'Route card created')
      setShowForm(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!del.deleteTarget) return
    try {
      await del.confirmDelete(async (id) => { await deleteRouteCard(id) })
      toast.success('Route card deleted')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete route card')
    }
  }

  function openLineEdit(routeCardId: string, line: RouteCardLine) {
    setEditingLine({ routeCardId, line })
    setLineForm({
      operationDetail: line.operationDetail || '',
      description: line.description || '',
      machineAssigned: line.machineAssigned || '',
      setupTime: line.setupTime || '',
      machineTime: line.machineTime || '',
      status: line.status || 'Pending',
      acceptedQty: line.acceptedQty ?? '',
      rejectedQty: line.rejectedQty ?? '',
      rejectionRemarks: line.rejectionRemarks || '',
      nonConformingQty: line.nonConformingQty ?? '',
      nonConformingRemarks: line.nonConformingRemarks || '',
    })
  }

  function openLineView(routeCard: RouteCard, line: RouteCardLine) {
    setViewingLine({ routeCard, line })
  }

  async function handleLineSave() {
    if (!editingLine) return
    const status = lineForm.status || 'Pending'
    const wasCompleted = editingLine.line.status === 'Completed'
    if (status === 'Completed' && !wasCompleted) {
      const isFinal = editingLine.line.isFinalInspection === true
      if (isFinal) {
        const siblings = routeCardLines.filter((l) => l.routeCardId === editingLine.routeCardId)
        const pending = siblings.filter((l) => l.isFinalInspection !== true && (l.status || 'Pending') !== 'Completed')
        if (pending.length > 0) {
          const names = pending.map((l) => `"${l.operationDetail || l.sequenceNo}"`).join(', ')
          toast.error(`Complete all other processes before final inspection process "${editingLine.line.operationDetail}". Pending: ${names}.`)
          return
        }
      }
      const accRaw = lineForm.acceptedQty
      const rejRaw = lineForm.rejectedQty
      if (accRaw === '' || accRaw == null) {
        toast.error('Accepted Quantity is required to mark this process as Completed')
        return
      }
      if (rejRaw === '' || rejRaw == null) {
        toast.error('Rejected Quantity is required to mark this process as Completed')
        return
      }
      const rc = routeCards.find((r) => r.id === editingLine.routeCardId)
      const serialErr = await assertCompletedLinesHaveSerials(
        [{ operationDetail: lineForm.operationDetail || editingLine.line.operationDetail || '', status, isFinalInspection: isFinal }],
        { routeCardNo: rc?.routeCardNo, batchId: rc?.batchId, workOrderBatchNumber: rc?.workOrderBatchNumber }
      )
      if (serialErr) {
        toast.error(serialErr)
        return
      }
    }
    setLineSaving(true)
    try {
      await updateRouteCardLine(editingLine.routeCardId, editingLine.line.id, lineForm)
      toast.success('Operation updated')
      setEditingLine(null)
      fetchRouteCards()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to update')
    } finally {
      setLineSaving(false)
    }
  }

  function updateLine(key: string, field: keyof LineForm, value: string) {
    setForm((prev) => ({
      ...prev,
      lines: prev.lines.map((l) => (l.key === key ? { ...l, [field]: value } : l)),
    }))
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Production</span><span>/</span><span className="text-text-primary font-medium">{getName('route_card')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('route_card')}</h1><p className="text-sm text-text-muted mt-0.5">Route card / operation routing records</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search route cards..."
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
              <label className="block text-[11px] font-medium text-text-muted mb-1">Status</label>
              <Select className="w-44" options={[{ value: '', label: 'All Statuses' }, { value: 'Pending', label: 'Pending' }, { value: 'In Progress', label: 'In Progress' }, { value: 'Completed', label: 'Completed' }]} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} />
            </div>
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching route cards found' : 'No records yet. Click "Create New" to add a route card.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted w-8"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Route Card No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Work Order</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Batch</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Operations</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((r) => {
                    const isExpanded = expandedCards.has(r.id)
                    const completedLines = r.lines.filter((l) => l.status === 'Completed').length
                    return (
                      <Fragment key={r.id}>
                        <tr onClick={() => toggleExpand(r.id)} className={`transition-colors cursor-pointer ${isExpanded ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`}>
                          <td className="px-3 py-2">
                            <ChevronDown className={`w-4 h-4 transition-transform ${isExpanded ? '' : '-rotate-90'}`} />
                          </td>
                          <td className="px-3 py-2 text-text-primary font-medium">{r.routeCardNo}</td>
                          <td className="px-3 py-2 text-text-muted">{r.workOrderBatchNumber || '-'}</td>
                          <td className="px-3 py-2 text-text-primary">{r.partNumberName || '-'}</td>
                          <td className="px-3 py-2 text-text-muted">{batches.find((b) => b.id === r.batchId)?.batchNumber || r.batchId?.slice(0, 8) || '-'}</td>
                          <td className="px-3 py-2 text-text-muted">{r.revision || '-'}</td>
                          <td className="px-3 py-2 text-text-muted">{completedLines}/{r.lines.length}</td>
                          <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${r.status === 'Completed' ? 'bg-success/10 text-success' : r.status === 'In Progress' ? 'bg-warning/10 text-warning' : 'bg-text-muted/10 text-text-muted'}`}>{r.status}</span></td>
                          <td className="px-3 py-2 text-right">
                            <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                              <button onClick={() => openView(r)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                              <button onClick={() => openEdit(r)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                              <button onClick={() => del.openDeleteModal(r.id, r.routeCardNo)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                            </div>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr>
                            <td colSpan={9} className="px-6 py-3 bg-surface-muted">
                              <table className="w-full text-xs border border-border rounded-lg overflow-hidden">
                                <thead>
                                  <tr className="border-b border-border bg-surface">
                                    <th className="px-3 py-1.5 text-left font-medium text-text-muted w-8">#</th>
                                    <th className="px-3 py-1.5 text-left font-medium text-text-muted">Operation</th>
                                    <th className="px-3 py-1.5 text-left font-medium text-text-muted">Machine</th>
                                    <th className="px-3 py-1.5 text-left font-medium text-text-muted">Description</th>
                                    <th className="px-3 py-1.5 text-left font-medium text-text-muted">Setup Time</th>
                                    <th className="px-3 py-1.5 text-left font-medium text-text-muted">Machine Time</th>
                                    <th className="px-3 py-1.5 text-left font-medium text-text-muted">Status</th>
                                    <th className="px-3 py-1.5 text-right font-medium text-text-muted">Actions</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                  {r.lines.map((line, idx) => (
                                    <tr key={line.id} className="hover:bg-sidebar-hover/50 transition-colors">
                                      <td className="px-3 py-1.5 text-text-muted">{idx + 1}</td>
                                      <td className="px-3 py-1.5 text-text-primary font-medium">{line.operationDetail}</td>
                                      <td className="px-3 py-1.5 text-text-muted">{line.machineAssigned || '-'}</td>
                                      <td className="px-3 py-1.5 text-text-muted max-w-[200px] truncate">{line.description || '-'}</td>
                                      <td className="px-3 py-1.5 text-text-muted">{line.setupTime || '-'}</td>
                                      <td className="px-3 py-1.5 text-text-muted">{line.machineTime || '-'}</td>
                                      <td className="px-3 py-1.5"><span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${line.status === 'Completed' ? 'bg-success/10 text-success' : line.status === 'In Progress' ? 'bg-warning/10 text-warning' : 'bg-text-muted/10 text-text-muted'}`}>{line.status || 'Pending'}</span></td>
                                      <td className="px-3 py-1.5 text-right">
                                        <div className="flex items-center justify-end gap-1">
                                          <button onClick={() => openLineView(r, line)} className="p-1 text-text-muted hover:text-primary rounded hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                                          <button onClick={() => openLineEdit(r.id, line)} className="p-1 text-text-muted hover:text-primary rounded hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                                        </div>
                                      </td>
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
          )}
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Route Card' : 'Add Route Card'}
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="space-y-5">
          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Header</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Input id="rcNo" label="Route Card No *" placeholder="e.g. RC-001" value={form.routeCardNo} onChange={(e) => setVal('routeCardNo', e.target.value)} error={errors.routeCardNo} />
              <Input id="rcDate" label="Date Created" type="date" value={form.dateCreated} onChange={(e) => setVal('dateCreated', e.target.value)} />
              <SearchableSelect id="rcProduct" label="Product No (load processes)" entity="product" options={productOpts} placeholder="Search product to fetch its processes..." value={form.productId} onChange={handleProductChange} disabled={mode === 'view'} />
              <SearchableSelect id="rcWorkOrder" label="Work Order" entity="work order" options={workOrderOpts} placeholder={workOrderOpts.length > 0 ? 'Search and select work order...' : 'No work orders available'} value={form.workOrderId} onChange={handleWorkOrderChange} disabled={mode === 'view'} />
              {woBatches.length === 0 ? (
                <Input id="rcBatch" label="Batch" placeholder="No batch linked to this work order" disabled />
              ) : woBatches.length === 1 ? (
                <Input id="rcBatch" label="Batch (auto)" value={`${woBatches[0].batchNumber} (${woBatches[0].batchQuantity ?? '-'})`} disabled />
              ) : (
                <Select id="rcBatch" label="Batch (select)" placeholder="Select batch..." options={woBatches.map((b) => ({ value: b.id, label: `${b.batchNumber}  —  Qty: ${b.batchQuantity ?? '-'}` }))} value={form.batchId} onChange={(e) => setVal('batchId', e.target.value)} disabled={mode === 'view'} />
              )}
              <Input id="rcRevision" label="Revision" placeholder="e.g. Rev A" value={form.revision} onChange={(e) => handleRevisionChange(e.target.value)} error={errors.revision} />
            </div>
            {selectedBatch && (
              <p className="text-[11px] text-text-muted mt-2">
                Selected batch: <span className="text-text-primary font-medium">{selectedBatch.batchNumber}</span> — Quantity: <span className="text-text-primary font-medium">{selectedBatch.batchQuantity ?? '-'}</span>
              </p>
            )}
            <p className="text-[11px] text-text-muted mt-3">Product Number/Name and date are fetched from the selected Work Order.</p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-text-primary">Operations / Lines</h3>
              {mode !== 'view' ? (
                <Select id="rcAddOp" className="w-72" placeholder="Select an operation to add..." options={processOpts} value="" onChange={(e) => addProcessLine(e.target.value)} disabled={processOpts.length === 0} />
              ) : (
                <span className="text-[11px] text-text-muted">Fetched from Process Detail</span>
              )}
            </div>
            {errors.lines && <p className="text-sm text-error mb-2">{errors.lines}</p>}
            <div className="space-y-3">
              {form.lines.length === 0 && (
                <p className="text-xs text-text-muted">{form.productId ? 'No operations added yet. Pick one from the dropdown above.' : 'Select a product first, then add its operations from the dropdown.'}</p>
              )}
              {form.lines.map((line, idx) => (
                <div key={line.key} className="p-3 rounded-lg border border-border bg-background/50">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-xs text-text-muted font-medium">Operation #{idx + 1}{line.isFinalInspection && <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-warning/10 text-warning">Final Inspection</span>}</p>
                    {mode === 'view' && (
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${line.status === 'Completed' ? 'bg-success/10 text-success' : line.status === 'In Progress' ? 'bg-warning/10 text-warning' : line.status === 'On Hold' ? 'bg-error/10 text-error' : 'bg-text-muted/10 text-text-muted'}`}>{line.status || 'Pending'}</span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <Input id={`line-op-${line.key}`} label="Operation Detail" placeholder="e.g. CNC Turning" value={line.operationDetail} disabled />
                    <div className="col-span-2">
                      <label className="block text-sm font-medium text-text-primary mb-1">Machine Assigned</label>
                      {getAltMachineOpts(line).length === 0 ? (
                        <p className="text-sm text-text-muted">No machine mapped for this process</p>
                      ) : mode !== 'view' ? (
                        <Select id={`line-alt-${line.key}`} options={getAltMachineOpts(line)} value={line.machineAssigned || line.alternateMachines[0] || ''} onChange={(e) => {
                          const val = e.target.value
                          setForm((prev) => ({
                            ...prev,
                            lines: prev.lines.map((l) =>
                              l.key === line.key ? { ...l, machineAssigned: val, alternateMachines: [] } : l
                            ),
                          }))
                        }} />
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {line.machineAssigned && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-primary/10 text-primary font-medium">{line.machineAssigned}</span>
                          )}
                          {line.alternateMachines.filter(Boolean).map((m, i) => (
                            <span key={m + i} className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-text-muted/10 text-text-muted">{m}</span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="col-span-2"><Input id={`line-desc-${line.key}`} label="Description" placeholder="e.g. Rough cut on billet" value={line.description} disabled /></div>
                    <Input id={`line-fixture-${line.key}`} label="Fixture Used" placeholder="e.g. VMC-3Jaw Chuck" value={line.fixtureUsed} disabled />
                    <div className="col-span-2">
                      <label className="block text-sm font-medium text-text-primary mb-1">Fixtures <span className="text-text-muted font-normal">(from process detail)</span></label>
                      {line.fixtureIds.length === 0 ? (
                        <p className="text-sm text-text-muted">-</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {line.fixtureIds.map((fid) => {
                            const f = fixtureDetails.find((x) => x.id === fid)
                            return f ? (
                              <span key={fid} className="inline-flex items-center px-2 py-0.5 rounded bg-success/10 text-success text-xs font-medium">{f.fixtureId} - {f.fixtureName}</span>
                            ) : null
                          })}
                        </div>
                      )}
                    </div>
                    <Input id={`line-tools-${line.key}`} label="Tool List" placeholder="e.g. T01 - Face Mill, T02 - Drill" value={line.toolList} disabled />
                    <div className="col-span-2">
                      <label className="block text-sm font-medium text-text-primary mb-1">Tools <span className="text-text-muted font-normal">(from process detail)</span></label>
                      {line.toolIds.length === 0 ? (
                        <p className="text-sm text-text-muted">-</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {line.toolIds.map((tid) => {
                            const t = tools.find((x) => x.id === tid)
                            return t ? (
                              <span key={tid} className="inline-flex items-center px-2 py-0.5 rounded bg-primary/10 text-primary text-xs font-medium">{t.partNumber}{t.description ? ` - ${t.description}` : ''}</span>
                            ) : null
                          })}
                        </div>
                      )}
                    </div>
                    <Input id={`line-setup-${line.key}`} label="Setup Time" placeholder="e.g. 30 min" value={line.setupTime} onChange={(e) => updateLine(line.key, 'setupTime', e.target.value)} />
                    <Input id={`line-mt-${line.key}`} label="Machine Time" placeholder="e.g. 15 min" value={line.machineTime} onChange={(e) => updateLine(line.key, 'machineTime', e.target.value)} />
                    <div className="col-span-2">
                      <Textarea id={`line-nc-${line.key}`} label="NC Program" rows={3} placeholder={line.ncProgram ? '' : 'None - fetched from process detail'} value={line.ncProgram} disabled className="resize-y min-h-[60px]" />
                    </div>
                    {(line.operationImages || []).length > 0 && (
                      <div className="col-span-2">
                        <label className="block text-sm font-medium text-text-primary mb-1">Operation Images</label>
                        <div className="flex flex-wrap gap-2">
                          {line.operationImages.map((url, imgIdx) => (
                            <button key={url + imgIdx} onClick={() => setPreview({ url, title: `${line.operationDetail || 'Operation'} - Image ${imgIdx + 1}` })} className="w-16 h-16 rounded-lg border border-border overflow-hidden hover:border-primary">
                              <img src={resolveFileUrl(url)} alt={`Operation ${imgIdx + 1}`} className="w-full h-full object-cover" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="col-span-2">
                      <p className="text-[11px] font-medium text-text-muted mb-2 border-t border-border pt-3">Operation Result</p>
                    </div>
                    <Input id={`line-acceptedQty-${line.key}`} label="Accepted Quantity" type="number" min="0" placeholder="e.g. 0" value={line.acceptedQty} onChange={(e) => updateLine(line.key, 'acceptedQty', e.target.value)} disabled={mode === 'view'} />
                    <Input id={`line-rejectedQty-${line.key}`} label="Rejected Quantity" type="number" min="0" placeholder="e.g. 0" value={line.rejectedQty} onChange={(e) => updateLine(line.key, 'rejectedQty', e.target.value)} disabled={mode === 'view'} />
                    <Input id={`line-rejectionRemarks-${line.key}`} label="Rejection Remarks" placeholder="e.g. Surface defect" value={line.rejectionRemarks} onChange={(e) => updateLine(line.key, 'rejectionRemarks', e.target.value)} disabled={mode === 'view'} />
                    <Input id={`line-nonConformingQty-${line.key}`} label="Non-Conforming Quantity" type="number" min="0" placeholder="e.g. 0" value={line.nonConformingQty} onChange={(e) => updateLine(line.key, 'nonConformingQty', e.target.value)} disabled={mode === 'view'} />
                    <Input id={`line-nonConformingRemarks-${line.key}`} label="Non-Conforming Remarks" placeholder="e.g. Dimensional variation" value={line.nonConformingRemarks} onChange={(e) => updateLine(line.key, 'nonConformingRemarks', e.target.value)} disabled={mode === 'view'} />
                    {mode !== 'view' && (
                      <Select id={`line-status-${line.key}`} label="Status" options={statusOpts} value={line.status || 'Pending'} onChange={(e) => updateLine(line.key, 'status', e.target.value)} />
                    )}
                    {mode !== 'view' && (
                      <div className="col-span-2 flex items-center gap-3 py-1">
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={line.isFinalInspection}
                            onChange={(e) => {
                              const checked = e.target.checked
                              setForm((prev) => ({
                                ...prev,
                                lines: prev.lines.map((l) => l.key === line.key
                                  ? { ...l, isFinalInspection: checked }
                                  : checked ? { ...l, isFinalInspection: false } : l),
                              }))
                            }}
                            className="sr-only peer"
                          />
                          <div className="w-9 h-5 bg-text-muted/30 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary"></div>
                        </label>
                        <div>
                          <span className="text-xs font-medium text-text-primary">Final Inspection Process</span>
                          <p className="text-[11px] text-text-muted">Only one per route card — unlocks after all other processes are Completed.</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </SlidePanel>

      <DeleteConfirmModal
        open={del.showDeleteModal}
        onClose={del.closeDeleteModal}
        onConfirm={handleDelete}
        recordName={del.recordName}
        recordType={del.recordType}
        dependencies={del.dependencies}
        loading={del.loadingDeps}
        deleting={del.deleting}
      />

      {/* Per-operation Edit SlidePanel */}
      <SlidePanel
        open={!!editingLine}
        onClose={() => setEditingLine(null)}
        title={`Edit Operation — ${editingLine?.line.operationDetail || ''}`}
        width="md"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setEditingLine(null)}>Cancel</Button>
            <Button onClick={handleLineSave} disabled={lineSaving}>{lineSaving ? 'Saving...' : 'Update'}</Button>
          </div>
        }
      >
        {editingLine && (
          <div className="space-y-5">
            <div>
              <h3 className="text-xs font-semibold text-text-primary mb-3">Operation Details</h3>
              <div className="grid grid-cols-2 gap-x-4 gap-y-4">
                <div className="col-span-2">
                  <Input id="leOpDetail" label="Operation Detail *" placeholder="e.g. CNC Turning" value={lineForm.operationDetail || ''} onChange={(e) => setLineForm((p) => ({ ...p, operationDetail: e.target.value }))} />
                </div>
                <div className="col-span-2">
                  <Input id="leOpDesc" label="Description" placeholder="e.g. Rough cut on billet to near net shape" value={lineForm.description || ''} onChange={(e) => setLineForm((p) => ({ ...p, description: e.target.value }))} />
                </div>
                <Input id="leOpMachine" label="Machine Assigned" placeholder="e.g. CNC-01" value={lineForm.machineAssigned || ''} onChange={(e) => setLineForm((p) => ({ ...p, machineAssigned: e.target.value }))} />
                <Select id="leOpStatus" label="Status" options={statusOpts} value={lineForm.status || 'Pending'} onChange={(e) => setLineForm((p) => ({ ...p, status: e.target.value }))} />
                <div className="flex items-end pb-1">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${editingLine.line.isFinalInspection ? 'bg-warning/10 text-warning' : 'bg-text-muted/10 text-text-muted'}`}>{editingLine.line.isFinalInspection ? 'Final Inspection Process' : 'Standard Process'}</span>
                </div>
                <Input id="leOpSetup" label="Setup Time" placeholder="e.g. 30 min" value={lineForm.setupTime || ''} onChange={(e) => setLineForm((p) => ({ ...p, setupTime: e.target.value }))} />
                <Input id="leOpMachTime" label="Machine Time" placeholder="e.g. 2 hours" value={lineForm.machineTime || ''} onChange={(e) => setLineForm((p) => ({ ...p, machineTime: e.target.value }))} />
              </div>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-text-primary mb-3">Operation Result</h3>
              <div className="grid grid-cols-2 gap-x-4 gap-y-4">
                <Input id="leOpAccepted" label="Accepted Quantity" type="number" min="0" placeholder="e.g. 100" value={lineForm.acceptedQty ?? ''} onChange={(e) => setLineForm((p) => ({ ...p, acceptedQty: e.target.value }))} />
                <Input id="leOpRejected" label="Rejected Quantity" type="number" min="0" placeholder="e.g. 2" value={lineForm.rejectedQty ?? ''} onChange={(e) => setLineForm((p) => ({ ...p, rejectedQty: e.target.value }))} />
                <div className="col-span-2">
                  <Input id="leOpRejRemarks" label="Rejection Remarks" placeholder="e.g. Surface defect on leading edge" value={lineForm.rejectionRemarks || ''} onChange={(e) => setLineForm((p) => ({ ...p, rejectionRemarks: e.target.value }))} />
                </div>
                <Input id="leOpNonConf" label="Non-Conforming Quantity" type="number" min="0" placeholder="e.g. 1" value={lineForm.nonConformingQty ?? ''} onChange={(e) => setLineForm((p) => ({ ...p, nonConformingQty: e.target.value }))} />
                <Input id="leOpNonConfRem" label="Non-Conforming Remarks" placeholder="e.g. Dimensional variation" value={lineForm.nonConformingRemarks || ''} onChange={(e) => setLineForm((p) => ({ ...p, nonConformingRemarks: e.target.value }))} />
              </div>
            </div>
          </div>
        )}
      </SlidePanel>

      {/* Per-operation View SlidePanel */}
      <SlidePanel
        open={!!viewingLine}
        onClose={() => setViewingLine(null)}
        title={`View Operation — ${viewingLine?.line.operationDetail || ''}`}
        width="md"
        footer={<Button variant="secondary" onClick={() => setViewingLine(null)}>Close</Button>}
      >
        {viewingLine && (
          <div className="space-y-5">
            <div>
              <h3 className="text-xs font-semibold text-text-primary mb-3">Route Card Info</h3>
              <div className="grid grid-cols-2 gap-x-4 gap-y-4">
                <div><p className="text-[11px] text-text-muted mb-1">Route Card No</p><p className="text-sm font-medium text-text-primary">{viewingLine.routeCard.routeCardNo}</p></div>
                <div><p className="text-[11px] text-text-muted mb-1">Product</p><p className="text-sm font-medium text-text-primary">{viewingLine.routeCard.partNumberName || '-'}</p></div>
                <div><p className="text-[11px] text-text-muted mb-1">Revision</p><p className="text-sm font-medium text-text-primary">{viewingLine.routeCard.revision || '-'}</p></div>
                <div><p className="text-[11px] text-text-muted mb-1">Work Order</p><p className="text-sm font-medium text-text-primary">{viewingLine.routeCard.workOrderBatchNumber || '-'}</p></div>
              </div>
            </div>
            <div className="border-t border-border pt-4">
              <h3 className="text-xs font-semibold text-text-primary mb-3">Operation Details</h3>
              <div className="grid grid-cols-2 gap-x-4 gap-y-4">
                <div className="col-span-2"><p className="text-[11px] text-text-muted mb-1">Operation</p><p className="text-sm font-medium text-text-primary">{viewingLine.line.operationDetail}</p></div>
                <div><p className="text-[11px] text-text-muted mb-1">Machine</p><p className="text-sm font-medium text-text-primary">{viewingLine.line.machineAssigned || '-'}</p></div>
                <div><p className="text-[11px] text-text-muted mb-1">Status</p><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${viewingLine.line.status === 'Completed' ? 'bg-success/10 text-success' : viewingLine.line.status === 'In Progress' ? 'bg-warning/10 text-warning' : 'bg-text-muted/10 text-text-muted'}`}>{viewingLine.line.status || 'Pending'}</span></div>
                <div><p className="text-[11px] text-text-muted mb-1">Final Inspection</p><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${viewingLine.line.isFinalInspection ? 'bg-warning/10 text-warning' : 'bg-text-muted/10 text-text-muted'}`}>{viewingLine.line.isFinalInspection ? 'Yes' : 'No'}</span></div>
                <div className="col-span-2"><p className="text-[11px] text-text-muted mb-1">Description</p><p className="text-sm text-text-primary">{viewingLine.line.description || '-'}</p></div>
                <div><p className="text-[11px] text-text-muted mb-1">Setup Time</p><p className="text-sm text-text-primary">{viewingLine.line.setupTime || '-'}</p></div>
                <div><p className="text-[11px] text-text-muted mb-1">Machine Time</p><p className="text-sm text-text-primary">{viewingLine.line.machineTime || '-'}</p></div>
              </div>
            </div>
            <div className="border-t border-border pt-4">
              <h3 className="text-xs font-semibold text-text-primary mb-3">Operation Result</h3>
              <div className="grid grid-cols-3 gap-x-4 gap-y-4">
                <div><p className="text-[11px] text-text-muted mb-1">Accepted</p><p className="text-sm font-medium text-text-primary">{viewingLine.line.acceptedQty ?? '-'}</p></div>
                <div><p className="text-[11px] text-text-muted mb-1">Rejected</p><p className="text-sm font-medium text-text-primary">{viewingLine.line.rejectedQty ?? '-'}</p></div>
                <div><p className="text-[11px] text-text-muted mb-1">Non-Conforming</p><p className="text-sm font-medium text-text-primary">{viewingLine.line.nonConformingQty ?? '-'}</p></div>
              </div>
              {viewingLine.line.rejectionRemarks && <div className="mt-3"><p className="text-[11px] text-text-muted mb-1">Rejection Remarks</p><p className="text-sm text-text-primary">{viewingLine.line.rejectionRemarks}</p></div>}
              {viewingLine.line.nonConformingRemarks && <div className="mt-3"><p className="text-[11px] text-text-muted mb-1">Non-Conforming Remarks</p><p className="text-sm text-text-primary">{viewingLine.line.nonConformingRemarks}</p></div>}
            </div>
            {(viewingLine.line.fixtureUsed || (viewingLine.line.toolIds || []).length > 0) && (
              <div className="border-t border-border pt-4">
                <h3 className="text-xs font-semibold text-text-primary mb-3">Resources</h3>
                {viewingLine.line.fixtureUsed && <div className="mb-3"><p className="text-[11px] text-text-muted mb-1">Fixture</p><p className="text-sm text-text-primary">{viewingLine.line.fixtureUsed}</p></div>}
                {(viewingLine.line.toolIds || []).length > 0 && (
                  <div><p className="text-[11px] text-text-muted mb-1">Tools</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(viewingLine.line.toolIds || []).map((tid) => { const t = tools.find((x) => x.id === tid); return t ? <span key={tid} className="inline-flex items-center px-2 py-0.5 rounded bg-primary/10 text-primary text-xs font-medium">{t.partNumber}{t.description ? ` - ${t.description}` : ''}</span> : null })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </SlidePanel>

      <DocumentViewer
        open={!!preview}
        url={preview?.url}
        title={preview?.title}
        onClose={() => setPreview(null)}
      />

      <Modal
        open={showInactiveRevisionModal !== null}
        onClose={() => setShowInactiveRevisionModal(null)}
        title="Revision Closed / Inactive"
        footer={<Button onClick={() => setShowInactiveRevisionModal(null)}>OK</Button>}
      >
        {showInactiveRevisionModal && (
          <div className="space-y-3">
            <p className="text-sm text-text-muted">
              Revision <strong className="text-text-primary">{showInactiveRevisionModal.revision}</strong> for product <strong className="text-text-primary">{showInactiveRevisionModal.productName}</strong> is <span className="text-error font-semibold">closed / inactive</span>.
            </p>
            <p className="text-sm text-text-muted">
              You cannot use a closed or inactive revision. Please select an active revision or contact your administrator to create a new revision in Product Detail.
            </p>
          </div>
        )}
      </Modal>
    </div>
  )
}
