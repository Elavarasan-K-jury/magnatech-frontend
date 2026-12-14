'use client'

import { docNoFooterHtml } from '@/lib/documentSeries'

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
import { useAuthStore } from '@/store/authStore'
import { DocumentViewer } from '@/components/ui/DocumentViewer'
import { FilterBar } from '@/components/ui/FilterBar'
import { Eye, Plus, Pencil, Trash2, ChevronDown, Printer } from 'lucide-react'
import { inDateRange, resolveFileUrl } from '@/lib/utils'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'
import type { RouteCard, RouteCardLine, LogEntry, SaleInvoice, Company } from '@/types'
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
import { updateRouteCardLine, getInprocessInspections, getFinalInspections, getLogEntries, getSaleInvoices, getCompany } from '@/lib/api'
import type { InprocessInspection, InspectionReading, FinalInspection } from '@/types'

interface LineForm {
  id: string; key: string; processId: string; sequenceNo: number; operationDetail: string; description: string; fixtureUsed: string; fixtureIds: string[]; toolList: string; toolIds: string[]; machineAssigned: string; alternateMachines: string[]; setupTime: string; machineTime: string; ncProgram: string; operationImages: string[]; status: string; acceptedQty: string; rejectedQty: string; rejectionRemarks: string; nonConformingQty: string; nonConformingRemarks: string; originalStatus?: string; isFinalInspection: boolean
}

interface FormData {
  routeCardNo: string; workOrderId: string; batchId: string; productId: string; workOrderBatchNumber: string; partNumberName: string; unit: string; revision: string; dateCreated: string; lines: LineForm[]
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
  routeCardNo: '', workOrderId: '', batchId: '', productId: '', workOrderBatchNumber: '', partNumberName: '', unit: 'pcs',
  revision: '', dateCreated: new Date().toISOString().slice(0, 10), lines: [],
}

const uniqueMachineNames = (values: (string | null | undefined)[]) =>
  [...new Set(values.map((value) => String(value || '').trim()).filter(Boolean))]

const statusOpts = [
  { value: 'Pending', label: 'Pending' },
  { value: 'In Progress', label: 'In Progress' },
  { value: 'Completed', label: 'Completed' },
  { value: 'On Hold', label: 'On Hold' },
]

export default function RouteCardPage() {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const { routeCards, routeCardLines, batches, addRouteCard, updateRouteCard, deleteRouteCard, fetchRouteCards, fetchBatches } = useProductionStore()
  const { products, processDetails, processMachineMappings, fetchProducts, fetchProcessDetails, fetchProcessMachineMappings } = useEngineeringStore()
  const { workOrders, fetchWorkOrders, quotations, fetchQuotations } = useSalesStore()
  const { tools, fetchTools } = useProductionStore()
  const { fixtureDetails, fetchFixtureDetails } = useProductionStore()
  const [rcLogs, setRcLogs] = useState<Record<string, LogEntry[]>>({})
  const [companyData, setCompanyData] = useState<Company | null>(null)
  useEffect(() => {
    fetchRouteCards(); fetchBatches(); fetchProducts(); fetchProcessDetails(); fetchProcessMachineMappings(); fetchWorkOrders(); fetchTools(); fetchFixtureDetails(); fetchQuotations()
    getCompany().then((c) => setCompanyData(c)).catch(() => {})
  }, [])
  const [search, setSearch] = useState('')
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

  const editRc = editId ? routeCards.find((rc) => rc.id === editId) : null
  const editWoId = editRc?.workOrderId || null
  const rcBatchKeys = new Set<string>()
  routeCards.forEach((rc) => {
    if (rc.batchId) rcBatchKeys.add(rc.batchId)
    if (rc.workOrderBatchNumber) rcBatchKeys.add(`no:${rc.workOrderBatchNumber}`)
  })
  const batchHasRc = (b: { id: string; batchNumber: string }) =>
    rcBatchKeys.has(b.id) || rcBatchKeys.has(`no:${b.batchNumber}`)
  const batchAvailable = (b: { id: string; batchNumber: string }) =>
    (editRc && (editRc.batchId === b.id || editRc.workOrderBatchNumber === b.batchNumber)) || !batchHasRc(b)
  const selectedProductNo = selectedProduct?.productNo || ''
  const workOrderOpts = workOrders
    .filter((w) => {
      // Hide the work order only when its FULL quantity is covered by batches that all have route cards
      // (e.g. WO 100 → batches 50+30+20 each with an RC → hidden; any batch missing or lacking RC → still shown)
      const wBatches = batches.filter((b) => b.workOrderId === w.id)
      const coveredQty = wBatches
        .filter((b) => batchHasRc(b))
        .reduce((sum, b) => sum + (Number(b.batchQuantity) || 0), 0)
      const woQty = Number(w.quantity) || 0
      const fullyConsumed = woQty > 0
        ? coveredQty >= woQty
        : wBatches.length > 0 && wBatches.every((b) => batchHasRc(b))
      if (fullyConsumed && w.id !== editWoId) return false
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
      (q.lines || []).forEach((l) => {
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

  const woBatches = batches.filter((b) => b.workOrderId === form.workOrderId && batchAvailable(b))
  const woBatchesAll = batches.filter((b) => b.workOrderId === form.workOrderId)
  const selectedBatch = form.batchId ? woBatches.find((b) => b.id === form.batchId) : null
  const processOpts = matchingProcessDetails(form.productId)
    .filter((p) => !form.lines.some((l) => l.processId === p.id || l.operationDetail === p.operationDetail))
    .map((p) => ({ value: p.id, label: `${p.operationDetail}${p.machine ? ` - ${p.machine}` : ''}` }))

  function sortProcessDetails(list: typeof processDetails) {
    return list.slice().sort((a, b) => {
      const sa = a.sequenceNo ?? Number.MAX_SAFE_INTEGER
      const sb = b.sequenceNo ?? Number.MAX_SAFE_INTEGER
      if (sa !== sb) return sa - sb
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    })
  }

  function matchingProcessDetails(productId: string) {
    if (!productId) return []
    const productNo = products.find((p) => p.id === productId)?.productNo || ''
    return sortProcessDetails(
      processDetails.filter((p) => p.productId === productId || (productNo && p.productId === productNo))
    )
  }

  function buildLineFromProcess(p: (typeof processDetails)[number], sequenceNo: number, productId: string): LineForm {
    const productNo = products.find((x) => x.id === productId)?.productNo || ''
    const mapping = processMachineMappings.find((m) => {
      if (m.processDetailId === p.id) return true
      if (m.operationDetail !== p.operationDetail) return false
      if (m.productId === productId) return true
      if (productNo && m.productId === productNo) return true
      return false
    })
    const mappedMachineNames = uniqueMachineNames([
      mapping?.machineName,
      ...(mapping?.alternativeMachines || []).map((alt) => alt.name),
      ...(p.alternateMachines || []),
    ])
    const machineAssigned = mapping?.machineName || p.machine || mappedMachineNames[0] || ''
    return {
      ...emptyLine(),
      sequenceNo,
      processId: p.id,
      operationDetail: p.operationDetail,
      description: p.description || '',
      fixtureUsed: p.fixtureUsed || '', fixtureIds: p.fixtureIds || [],
      toolList: p.toolList || '', toolIds: p.toolIds || [],
      machineAssigned,
      alternateMachines: mappedMachineNames.filter((name) => name !== machineAssigned),
      setupTime: p.setupTime || '',
      machineTime: p.machineTime || '',
      ncProgram: p.ncProgram || '',
      operationImages: p.operationImages || [],
      isFinalInspection: p.isFinalInspection === true,
    }
  }

  function loadProcessesForProduct(productId: string): LineForm[] {
    return matchingProcessDetails(productId).map((p, i) => buildLineFromProcess(p, i + 1, productId))
  }

  function handleWorkOrderChange(id: string) {
    const wo = workOrders.find((w) => w.id === id)
    const linkedBatches = batches.filter((b) => b.workOrderId === id && batchAvailable(b))
    setForm((prev) => {
      let matchedProductId = prev.productId
      if (!matchedProductId && wo?.productId && wo.productId.trim()) {
        const found = products.find((p) => p.id === wo.productId || p.productNo === wo.productId)
        if (found) matchedProductId = found.id
      }
      const lines = prev.lines.length === 0 && matchedProductId && matchedProductId !== prev.productId
        ? loadProcessesForProduct(matchedProductId)
        : prev.lines
      return {
        ...prev,
        workOrderId: id,
        productId: matchedProductId,
        lines,
        batchId: linkedBatches.length === 1 ? linkedBatches[0].id : (linkedBatches.length > 1 ? '' : prev.batchId),
        workOrderBatchNumber: wo?.workOrderBatchNumber || prev.workOrderBatchNumber,
        partNumberName: wo?.partNumberName || prev.partNumberName,
        revision: wo?.revision || prev.revision,
        dateCreated: wo?.workOrderDate || prev.dateCreated,
      }
    })
  }

  function handleProductChange(id: string) {
    if (mode === 'view') {
      const unit = products.find((p) => p.id === id)?.unit || 'pcs'
      setForm((prev) => ({ ...prev, productId: id, unit }))
      return
    }
    setForm((prev) => ({
      ...prev,
      productId: id,
      workOrderId: '',
      batchId: '',
      lines: loadProcessesForProduct(id),
    }))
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
    const line = buildLineFromProcess(p, form.lines.length + 1, form.productId)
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
    return uniqueMachineNames([
      line.machineAssigned,
      ...(line.alternateMachines || []),
      mapping?.machineName,
      ...(mapping?.alternativeMachines || []).map((alt) => alt.name),
    ]).map((name) => ({ value: name, label: name }))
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
    const opening = !expandedCards.has(id)
    setExpandedCards((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
    if (opening) {
      const rc = tableRows.find((x) => x.id === id)
      if (rc) {
        getLogEntries({ routeCardNo: rc.routeCardNo, limit: '500' })
          .then((res) => setRcLogs((p) => ({ ...p, [rc.routeCardNo]: Array.isArray(res?.data) ? (res.data as LogEntry[]) : [] })))
          .catch(() => {})
      }
    }
  }

  const opsMatch = (a: string | null | undefined, b: string | null | undefined) => {
    const na = (a || '').trim().toLowerCase()
    const nb = (b || '').trim().toLowerCase()
    if (!na || !nb) return false
    return na === nb || na.includes(nb) || nb.includes(na)
  }
  const fmtQty = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, ''))

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return tableRows.filter(
      (r) =>
        inDateRange(r.dateCreated, dateFrom, dateTo) &&
        (!statusFilter || r.status === statusFilter || r.lines.some((l) => l.status === statusFilter)) &&
        (!q ||
          r.routeCardNo.toLowerCase().includes(q) ||
          (r.workOrderBatchNumber || '').toLowerCase().includes(q) ||
          (r.partNumberName || '').toLowerCase().includes(q) ||
          r.lines.some((l) => (l.operationDetail || '').toLowerCase().includes(q)))
    )
  }, [tableRows, search, dateFrom, dateTo, statusFilter])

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
      partNumberName: item.partNumberName || '', unit: item.unit || 'pcs', revision: item.revision || '',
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
      partNumberName: item.partNumberName || '', unit: item.unit || 'pcs', revision: item.revision || '',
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
        partNumberName: form.partNumberName || null, unit: form.unit || null, revision: form.revision || null,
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
        rejectedQty: l.rejectedQty === '' ? (l.acceptedQty !== '' && l.acceptedQty != null ? '0' : null) : l.rejectedQty,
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
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to save'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!del.deleteTarget) return
    try {
      await del.confirmDelete(async (id) => { await deleteRouteCard(id) })
      toast.success('Route card deleted')
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to delete route card'))
    }
  }

  function escapeHtml(v: unknown): string {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }

  async function handleExportPdf(rc: RouteCard & { lines?: RouteCardLine[] }) {
    try {
      const lines = (rc.lines && rc.lines.length > 0 ? rc.lines : routeCardLines.filter((l) => l.routeCardId === rc.id))
        .slice()
        .sort((a, b) => (a.sequenceNo || 0) - (b.sequenceNo || 0))
      const product = rc.productId ? products.find((p) => p.id === rc.productId) : null
      const batch = rc.batchId ? batches.find((b) => b.id === rc.batchId) : null
      const wo = rc.workOrderId ? workOrders.find((w) => w.id === rc.workOrderId) : null
      const company = companyData || await getCompany().catch(() => null)
      const [logsRes, inprocRes, finalRes, invoiceRes] = await Promise.all([
        getLogEntries({ routeCardNo: rc.routeCardNo, limit: '500' }).catch(() => ({ data: [] as LogEntry[] })),
        getInprocessInspections({ routeCardNo: rc.routeCardNo, limit: '500' }).catch(() => ({ data: [] as InprocessInspection[] })),
        rc.workOrderBatchNumber
          ? getFinalInspections({ workOrderBatchNumber: rc.workOrderBatchNumber, limit: '500' }).catch(() => ({ data: [] as FinalInspection[] }))
          : Promise.resolve({ data: [] as FinalInspection[] }),
        getSaleInvoices({ limit: '500' }).catch(() => ({ data: [] as SaleInvoice[] })),
      ])
      const logs = (Array.isArray(logsRes?.data) ? logsRes.data : []) as LogEntry[]
      const inprocs = (Array.isArray(inprocRes?.data) ? inprocRes.data : []) as InprocessInspection[]
      const finals = (Array.isArray(finalRes?.data) ? finalRes.data : []) as FinalInspection[]
      const saleInvoices = (Array.isArray(invoiceRes?.data) ? invoiceRes.data : []) as SaleInvoice[]

      const esc = escapeHtml
      const fmtDate = (d?: string | null) => {
        if (!d) return '—'
        const dt = new Date(d)
        if (Number.isNaN(dt.getTime())) return '—'
        return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      }
      const num = (v: string | number | null | undefined): number | null => {
        if (v === '' || v == null) return null
        const n = Number(v)
        return Number.isFinite(n) ? n : null
      }
      const showQty = (v: string | number | null | undefined): string => {
        const n = num(v)
        if (n == null) return '—'
        return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '')
      }
      const showNum = (n: number | null): string => (n == null || n <= 0 ? (n === 0 ? '0' : '—') : Number.isInteger(n) ? String(n) : String(n))
      const norm = (s: string | null | undefined) => (s || '').trim().toLowerCase()
      const opsMatch = (a: string | null | undefined, b: string | null | undefined) => {
        const na = norm(a)
        const nb = norm(b)
        if (!na || !nb) return false
        return na === nb || na.includes(nb) || nb.includes(na)
      }
      const c = company as Company | null
      const logoTag = c?.logoUrl ? `<img src="${esc(resolveFileUrl(c.logoUrl))}" alt="Logo" style="height:48px;object-fit:contain;margin-right:12px" />` : ''

      const productNo = product?.productNo || batch?.productNo || ''
      const productDesc =
        rc.partNumberName ||
        (productNo && product?.name ? `${productNo} / ${product.name}` : product?.name) ||
        (batch?.productNo && batch?.productName ? `${batch.productNo} / ${batch.productName}` : batch?.productName) ||
        wo?.partNumberName ||
        ''
      const headerDate = rc.dateCreated || wo?.workOrderDate || rc.createdAt
      const batchQty = batch?.batchQuantity ? num(batch.batchQuantity) : null
      const woQty = wo?.quantity != null ? num(wo.quantity) : null

      const invoiceKeys = new Set(
        [rc.workOrderBatchNumber, wo?.workOrderBatchNumber, batch?.batchNumber]
          .map((v) => norm(v))
          .filter(Boolean)
      )
      const matchedInvoices = saleInvoices.filter((inv) => {
        const invWo = norm(inv.workOrderBatchNumber)
        if (invWo && invoiceKeys.has(invWo)) return true
        if (!invWo && wo?.customerOrderNumber && norm(inv.poReference) === norm(wo.customerOrderNumber)) return true
        return false
      })
      const invoiceRows = matchedInvoices.length > 0
        ? matchedInvoices.map((inv) => `
            <tr>
              <td>${esc(inv.invoiceNumber) || '—'}</td>
              <td>${fmtDate(inv.date)}</td>
              <td>${showQty(inv.quantity)}</td>
              <td>${esc(inv.customerName) || '—'}</td>
            </tr>`).join('')
        : `<tr><td colspan="4" style="color:#94a3b8;text-align:center;background:#f8fafc">No sales invoice recorded for this work order / batch</td></tr>`

      const processBlocks = lines.map((line, idx) => {
        const status = line.status || 'Pending'
        const isCompleted = status === 'Completed'
        const lineLogs = logs.filter(
          (l) => l.routeCardNo === rc.routeCardNo && opsMatch(l.operationDetail, line.operationDetail)
        )
        const startDates = lineLogs.map((l) => l.date).filter(Boolean).sort() as string[]
        const endDates = lineLogs.map((l) => l.endDate || l.date).filter(Boolean).sort() as string[]
        const processStart = startDates[0] || null
        const processEnd = endDates[endDates.length - 1] || null

        const logInput = lineLogs.reduce((s, l) => s + (num(l.quantityProduced) || 0), 0)
        const logAccepted = lineLogs.reduce((s, l) => s + (num(l.acceptedQty) || 0), 0)
        const logRejected = lineLogs.reduce((s, l) => s + (num(l.quantityRejected) || 0), 0)
        const lineAccepted = num(line.acceptedQty)
        const lineRejected = num(line.rejectedQty)
        const lineNc = num(line.nonConformingQty)

        const inputQty = lineAccepted != null || logInput > 0
          ? (logInput > 0 ? logInput : lineAccepted)
          : lineAccepted
        const hasQaLogs = lineLogs.some((l) => (l.qaBy || '').trim() !== '')
        const acceptedQty = hasQaLogs ? logAccepted : (lineAccepted ?? (logAccepted > 0 ? logAccepted : (isCompleted && logInput > 0 ? logInput - logRejected : null)))
        const rejectedQty = hasQaLogs ? logRejected : (lineRejected ?? (logRejected > 0 ? logRejected : null))
        const outputQty = acceptedQty ?? (isCompleted && logInput > 0 ? logInput - logRejected : logInput > 0 ? logInput : null)
        const ncQty = lineNc
        const printReasons = Array.from(new Set(lineLogs.map((l) => (l.rejectionReason || '').trim()).filter(Boolean))).join(' · ')

        const operatorRows = lineLogs.length > 0
          ? lineLogs.map((l) => `
              <tr>
                <td>${esc(l.operatorName) || '—'}</td>
                <td>${showQty(l.quantityProduced)}</td>
                <td>${fmtDate(l.date)}</td>
                <td>${esc(l.logNo) || '—'}</td>
                <td>${showNum(num(l.acceptedQty))}</td>
                <td>${showNum(num(l.quantityRejected))}</td>
                <td>${esc(l.rejectionReason) || '—'}</td>
              </tr>`).join('')
          : `<tr><td colspan="7" style="color:#94a3b8;text-align:center;background:#f8fafc">No operator logs recorded</td></tr>`

        let inspectedBy = '—'
        let qualDate: string | null = null
        let inspNote = ''
        if (line.isFinalInspection) {
          const fi = finals.find((f) => !f.workOrderBatchNumber || f.workOrderBatchNumber === rc.workOrderBatchNumber) || finals[0]
          if (fi) {
            inspectedBy = fi.inspectedBy || '—'
            qualDate = fi.date
            if (fi.result) inspNote = `Result: ${fi.result}`
          }
        } else {
          const ip =
            inprocs.find((i) => i.routeCardNo === rc.routeCardNo && opsMatch(i.operationDetail, line.operationDetail)) ||
            inprocs.find((i) => opsMatch(i.operationDetail, line.operationDetail))
          if (ip) {
            inspectedBy = ip.inspectedBy || '—'
            qualDate = ip.date
            if (ip.result) inspNote = `Result: ${ip.result}`
          }
        }
        if (inspectedBy === '—') {
          const qa = lineLogs.find((l) => l.qaBy)
          if (qa?.qaBy) {
            inspectedBy = qa.qaBy
            qualDate = qa.qaAt || qa.date
          }
        }
        if (inspectedBy === '—' && isCompleted && finals[0]?.inspectedBy) {
          inspectedBy = finals[0].inspectedBy
          qualDate = qualDate || finals[0].date
        }

        const notes = [line.description, line.rejectionRemarks, line.nonConformingRemarks, inspNote]
          .filter(Boolean)
          .join(' · ')

        const statusCell = isCompleted
          ? ''
          : `<div class="cell"><span class="lbl">Status</span><span class="val status-pending">${esc(status)}</span></div>`

        return `
          <section class="process-block">
            <div class="proc-head">
              <div class="proc-title">
                <span class="proc-no">${idx + 1}.</span>
                <span>${esc(line.operationDetail)}</span>
                ${line.isFinalInspection ? '<span class="fi-tag">Final Inspection</span>' : ''}
              </div>
              <span class="badge ${isCompleted ? 'badge-ok' : 'badge-pending'}">${esc(status)}</span>
            </div>
            <div class="proc-grid">
              <div class="cell"><span class="lbl">Machine / Process</span><span class="val">${esc(line.machineAssigned) || '—'}</span></div>
              <div class="cell"><span class="lbl">Process Start Date</span><span class="val">${fmtDate(processStart)}</span></div>
              <div class="cell"><span class="lbl">Process End Date</span><span class="val">${fmtDate(processEnd)}</span></div>
              ${statusCell}
            </div>
            <div class="proc-grid">
              <div class="cell"><span class="lbl">Input Qty</span><span class="val">${showNum(inputQty)}</span></div>
              <div class="cell"><span class="lbl">Output Qty</span><span class="val">${showNum(outputQty)}</span></div>
              <div class="cell"><span class="lbl">NC Qty</span><span class="val">${showNum(ncQty)}</span></div>
              <div class="cell"><span class="lbl">Accepted Qty</span><span class="val">${showNum(acceptedQty)}</span></div>
              <div class="cell"><span class="lbl">Rejected Qty</span><span class="val">${showNum(rejectedQty)}</span></div>
              <div class="cell"><span class="lbl">Rejection Reason</span><span class="val">${esc(printReasons) || '—'}</span></div>
              <div class="cell"><span class="lbl">Inspected by</span><span class="val">${esc(inspectedBy)}</span></div>
              <div class="cell"><span class="lbl">Qualification Date</span><span class="val">${fmtDate(qualDate)}</span></div>
              <div class="cell"><span class="lbl">Log Entries</span><span class="val">${lineLogs.length || '—'}</span></div>
            </div>
            <div class="sub-h">Operators</div>
            <table class="ops">
              <thead><tr><th>Operator</th><th>Qty</th><th>Date</th><th>Log No</th><th>Approved</th><th>Rejected</th><th>Reason</th></tr></thead>
              <tbody>${operatorRows}</tbody>
            </table>
            <div class="notes"><span class="lbl">Notes:</span> ${esc(notes) || '—'}</div>
          </section>`
      }).join('')

      const printHtml = `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<title>Production Route Card — ${esc(rc.routeCardNo)}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  html, body { background: #ffffff !important; }
  body { font-family: 'Segoe UI', system-ui, sans-serif; font-size: 11px; color: #333333; padding: 24px; }
  @page { size: A4 portrait; margin: 12mm; }
  .title-bar { background: #1B2A4A; color: #ffffff; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
  .title-bar h1 { font-size: 14px; font-weight: 700; letter-spacing: 0.3px; text-transform: uppercase; }
  .title-bar .t-meta { font-size: 10px; text-align: right; line-height: 1.5; }
  .gold-rule { height: 2px; background: #D4AF37; margin-bottom: 12px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 14px; }
  .company { font-size: 18px; font-weight: 700; color: #1B2A4A; }
  .company-sub { font-size: 10px; color: #666666; margin-top: 2px; }
  .report-title { text-align: right; }
  .report-title p { font-size: 10px; color: #666666; margin-top: 2px; }
  .meta { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px 16px; margin-bottom: 16px; padding: 10px 12px; background: #F5F5F5; border: 1px solid #e5e5e5; }
  .meta .cell { display: flex; flex-direction: column; gap: 2px; }
  .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: 0.4px; color: #666666; font-weight: 600; }
  .val { font-size: 11px; color: #222222; font-weight: 600; word-break: break-word; }
  .process-block { border: 1px solid #e5e5e5; margin-bottom: 12px; overflow: hidden; break-inside: avoid; page-break-inside: avoid; }
  .proc-head { display: flex; justify-content: space-between; align-items: center; background: #1B2A4A; color: #fff; padding: 7px 12px; }
  .proc-title { font-size: 12px; font-weight: 700; display: flex; align-items: center; gap: 6px; }
  .proc-no { color: #D4AF37; }
  .fi-tag { font-size: 9px; font-weight: 600; background: rgba(212,175,55,0.25); color: #D4AF37; padding: 2px 6px; margin-left: 4px; }
  .badge { font-size: 9px; font-weight: 700; padding: 3px 8px; border-radius: 999px; text-transform: uppercase; letter-spacing: 0.3px; }
  .badge-ok { background: #dcfce7; color: #166534; }
  .badge-pending { background: #fef3c7; color: #92400e; }
  .proc-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px 12px; padding: 10px 12px; }
  .proc-grid + .proc-grid { padding-top: 0; }
  .proc-grid .cell { display: flex; flex-direction: column; gap: 2px; }
  .status-pending { color: #b45309; }
  .sub-h { font-size: 10px; font-weight: 700; color: #1B2A4A; padding: 0 12px 6px; text-transform: uppercase; letter-spacing: 0.3px; }
  table.ops, table.dispatch { width: calc(100% - 24px); margin: 0 12px 10px; border-collapse: collapse; }
  th { background: #F5F5F5; color: #666666; padding: 6px 10px; text-align: left; font-weight: 700; font-size: 10px; text-transform: uppercase; letter-spacing: 0.3px; border-bottom: 1px solid #ddd; }
  td { padding: 5px 10px; font-size: 10px; color: #333; border-bottom: 1px solid #e5e5e5; }
  tr:nth-child(even) td { background: #fafafa; }
  .notes { padding: 0 12px 10px; font-size: 10px; color: #333; }
  .dispatch { margin-top: 4px; }
  .section-title { font-size: 12px; font-weight: 700; color: #1B2A4A; margin: 14px 0 8px; padding-bottom: 4px; border-bottom: 1.5px solid #D4AF37; }
  .footer { margin-top: 18px; padding-top: 8px; border-top: 1.5px solid #D4AF37; display: flex; justify-content: space-between; font-size: 9px; color: #666666; }
  .sign { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 36px; }
  .sign div { border-top: 1px solid #999; padding-top: 6px; font-size: 10px; color: #666666; text-align: center; }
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
      ${logoTag}
      <h1>Production Route Card / Traveler</h1>
    </div>
    <div class="t-meta">
      <div>Route Card No: <b>${esc(rc.routeCardNo)}</b></div>
      <div>Generated: ${fmtDate(new Date().toISOString())}</div>
    </div>
  </div>
  <div class="gold-rule"></div>
  <div class="header">
    <div>
      <div class="company">${esc(c?.name) || 'ERP'}</div>
      <div class="company-sub">${esc(c?.address) || ''}${c?.pincode ? ' - ' + esc(c.pincode) : ''}</div>
      <div class="company-sub">${esc(c?.state) || ''}${c?.country ? ', ' + esc(c.country) : ''}</div>
      <div class="company-sub">GSTIN: ${esc(c?.gstNumber) || '-'} | Phone: ${esc(c?.phone) || '-'}</div>
    </div>
  </div>

  <div class="meta">
    <div class="cell"><span class="lbl">Route Card No</span><span class="val">${esc(rc.routeCardNo)}</span></div>
    <div class="cell"><span class="lbl">Date</span><span class="val">${fmtDate(headerDate)}</span></div>
    <div class="cell"><span class="lbl">Product No</span><span class="val">${esc(productNo) || '—'}</span></div>
    <div class="cell"><span class="lbl">Revision No</span><span class="val">${esc(rc.revision || product?.revision || batch?.revision) || '—'}</span></div>
    <div class="cell"><span class="lbl">Product Description</span><span class="val">${esc(productDesc) || '—'}</span></div>
    <div class="cell"><span class="lbl">Heat Code</span><span class="val">${esc(batch?.heatCode) || '—'}</span></div>
    <div class="cell"><span class="lbl">Work Order</span><span class="val">${esc(rc.workOrderBatchNumber || wo?.workOrderBatchNumber) || '—'}</span></div>
    <div class="cell"><span class="lbl">Batch No</span><span class="val">${esc(batch?.batchNumber) || '—'}</span></div>
    <div class="cell"><span class="lbl">Batch Qty</span><span class="val">${showNum(batchQty ?? woQty)}</span></div>
    <div class="cell"><span class="lbl">Customer Order</span><span class="val">${esc(wo?.customerOrderNumber) || '—'}</span></div>
    <div class="cell"><span class="lbl">Card Status</span><span class="val">${esc(rc.status) || '—'}</span></div>
    <div class="cell"><span class="lbl">Operations</span><span class="val">${lines.length}</span></div>
  </div>

  ${processBlocks || '<p style="color:#94a3b8;text-align:center;padding:16px">No process lines on this route card.</p>'}

  <div class="section-title">Sales Invoice</div>
  <table class="dispatch">
    <thead><tr><th>Sale Invoice No</th><th>Sale Invoice Date</th><th>Quantity</th><th>Customer</th></tr></thead>
    <tbody>${invoiceRows}</tbody>
  </table>

  <div class="sign">
    <div>Prepared By</div>
    <div>Quality / Inspected By</div>
    <div>Approved By</div>
  </div>

  <div class="footer">
    <span>Production Route Card / Traveler — ${esc(c?.name) || 'ERP'}</span>
    <span>${esc(rc.routeCardNo)}</span>
  </div>
${docNoFooterHtml('production.route_card')}</body></html>`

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
      const rejNum = rejRaw === '' || rejRaw == null ? 0 : Number(rejRaw)
      if (rejNum > 0 && !(lineForm.rejectionRemarks || '').trim()) {
        toast.error('Rejection Remarks is required when Rejected Quantity is more than 0')
        return
      }
      if (rejRaw === '' || rejRaw == null) {
        lineForm.rejectedQty = '0'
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
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to update'))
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
            {can('PRODUCTION_ROUTE_CARD_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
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
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Created</th>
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
                          <td className="px-3 py-2 text-text-primary">{r.partNumberName || '-'}{r.unit ? ` · ${r.unit}` : ''}</td>
                          <td className="px-3 py-2 text-text-muted">{batches.find((b) => b.id === r.batchId)?.batchNumber || r.batchId?.slice(0, 8) || '-'}</td>
                          <td className="px-3 py-2 text-text-muted">{r.revision || '-'}</td>
                          <td className="px-3 py-2 text-text-muted">{completedLines}/{r.lines.length}</td>
                          <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${r.status === 'Completed' ? 'bg-success/10 text-success' : r.status === 'In Progress' ? 'bg-warning/10 text-warning' : 'bg-text-muted/10 text-text-muted'}`}>{r.status}</span></td>
                          <td className="px-3 py-2 text-text-muted whitespace-nowrap">{r.createdAt ? new Date(r.createdAt).toLocaleDateString() : '-'}</td>
                          <td className="px-3 py-2 text-right">
                            <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                              <button onClick={() => openView(r)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="View"><Eye className="w-3.5 h-3.5" /></button>
                              {can('PRODUCTION_ROUTE_CARD_EDIT') && (
                                <button onClick={() => openEdit(r)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Edit"><Pencil className="w-3.5 h-3.5" /></button>
                              )}
                              <button onClick={() => handleExportPdf(r)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Export PDF"><Printer className="w-3.5 h-3.5" /></button>
                              {can('PRODUCTION_ROUTE_CARD_DELETE') && (
                                <button onClick={() => del.openDeleteModal(r.id, r.routeCardNo)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover" title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr>
                            <td colSpan={11} className="px-6 py-3 bg-surface-muted">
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
                                    <th className="px-3 py-1.5 text-right font-medium text-text-muted">Approved Qty</th>
                                    <th className="px-3 py-1.5 text-right font-medium text-text-muted">Rejected Qty</th>
                                    <th className="px-3 py-1.5 text-left font-medium text-text-muted">Reason</th>
                                    <th className="px-3 py-1.5 text-right font-medium text-text-muted">Actions</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                  {r.lines.map((line, idx) => {
                                    const logs = (rcLogs[r.routeCardNo] || []).filter((l) => l.routeCardNo === r.routeCardNo && opsMatch(l.operationDetail, line.operationDetail))
                                    const qaLogs = logs.filter((l) => (l.qaBy || '').trim() !== '')
                                    const approvedSum = qaLogs.reduce((s, l) => s + (Number(l.acceptedQty) || 0), 0)
                                    const rejectedSum = qaLogs.reduce((s, l) => s + (Number(l.quantityRejected) || 0), 0)
                                    const reasons = Array.from(new Set(qaLogs.map((l) => (l.rejectionReason || '').trim()).filter(Boolean)))
                                    const byOp = new Map<string, { produced: number; approved: number; rejected: number; qaCount: number; reasons: string[] }>()
                                    for (const l of logs) {
                                      const k = (l.operatorName || '').trim() || 'Unknown'
                                      const cur = byOp.get(k) || { produced: 0, approved: 0, rejected: 0, qaCount: 0, reasons: [] }
                                      cur.produced += Number(l.quantityProduced) || 0
                                      if ((l.qaBy || '').trim() !== '') {
                                        cur.qaCount += 1
                                        cur.approved += Number(l.acceptedQty) || 0
                                        cur.rejected += Number(l.quantityRejected) || 0
                                        const rr = (l.rejectionReason || '').trim()
                                        if (rr && !cur.reasons.includes(rr)) cur.reasons.push(rr)
                                      }
                                      byOp.set(k, cur)
                                    }
                                    return (
                                    <Fragment key={line.id}>
                                    <tr className="hover:bg-sidebar-hover/50 transition-colors">
                                      <td className="px-3 py-1.5 text-text-muted">{idx + 1}</td>
                                      <td className="px-3 py-1.5 text-text-primary font-medium">{line.operationDetail}</td>
                                      <td className="px-3 py-1.5 text-text-muted">{line.machineAssigned || '-'}</td>
                                      <td className="px-3 py-1.5 text-text-muted max-w-[200px] truncate">{line.description || '-'}</td>
                                      <td className="px-3 py-1.5 text-text-muted">{line.setupTime || '-'}</td>
                                      <td className="px-3 py-1.5 text-text-muted">{line.machineTime || '-'}</td>
                                      <td className="px-3 py-1.5"><span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${line.status === 'Completed' ? 'bg-success/10 text-success' : line.status === 'In Progress' ? 'bg-warning/10 text-warning' : 'bg-text-muted/10 text-text-muted'}`}>{line.status || 'Pending'}</span></td>
                                      <td className="px-3 py-1.5 text-right text-text-primary">{qaLogs.length > 0 ? fmtQty(approvedSum) : '—'}</td>
                                      <td className="px-3 py-1.5 text-right text-text-primary">{qaLogs.length > 0 ? fmtQty(rejectedSum) : '—'}</td>
                                      <td className="px-3 py-1.5 text-text-muted max-w-[180px] truncate" title={reasons.join(' · ')}>{reasons.length > 0 ? reasons.join(' · ') : '—'}</td>
                                      <td className="px-3 py-1.5 text-right">
                                        <div className="flex items-center justify-end gap-1">
                                          <button onClick={() => openLineView(r, line)} className="p-1 text-text-muted hover:text-primary rounded hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                                          {can('PRODUCTION_ROUTE_CARD_EDIT') && (
                                            <button onClick={() => openLineEdit(r.id, line)} className="p-1 text-text-muted hover:text-primary rounded hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                                          )}
                                        </div>
                                      </td>
                                    </tr>
                                    {logs.length > 0 && (
                                      <tr className="bg-sidebar-hover/30">
                                        <td colSpan={11} className="px-3 py-1.5 text-[11px] text-text-muted">
                                          <span className="font-medium">Operator logs:</span>{' '}
                                          {Array.from(byOp.entries()).map(([name, v], i, arr) => (
                                            <span key={name} className="mr-3 inline-flex items-center gap-1">
                                              <span className="font-medium text-text-primary">{name}</span>
                                              <span>{fmtQty(v.produced)}{v.qaCount > 0 ? ` · approved ${fmtQty(v.approved)} · rejected ${fmtQty(v.rejected)}` : ''}{v.reasons.length > 0 ? ` · ${v.reasons.join('; ')}` : ''}</span>
                                              {i < arr.length - 1 && <span className="text-text-muted">|</span>}
                                            </span>
                                          ))}
                                        </td>
                                      </tr>
                                    )}
                                    </Fragment>
                                    )
                                  })}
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
            {mode === 'view' && editId && (() => {
              const rc = tableRows.find((x) => x.id === editId)
              return rc ? (
                <Button variant="secondary" onClick={() => handleExportPdf(rc)}><Printer className="w-4 h-4 mr-1" />Export PDF</Button>
              ) : null
            })()}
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
                <Input id="rcBatch" label="Batch" placeholder={woBatchesAll.length > 0 ? 'All batches already have a route card' : 'No batch linked to this work order'} disabled />
              ) : woBatches.length === 1 ? (
                <Input id="rcBatch" label="Batch (auto)" value={`${woBatches[0].batchNumber} (${woBatches[0].batchQuantity ?? '-'})`} disabled />
              ) : (
                <Select id="rcBatch" label="Batch (select)" placeholder="Select batch..." options={woBatches.map((b) => ({ value: b.id, label: `${b.batchNumber}  —  Qty: ${b.batchQuantity ?? '-'}` }))} value={form.batchId} onChange={(e) => setVal('batchId', e.target.value)} disabled={mode === 'view'} />
              )}
              <Input id="rcRevision" label="Revision" placeholder="e.g. Rev A" value={form.revision} onChange={(e) => handleRevisionChange(e.target.value)} error={errors.revision} />
              <Input id="rcUnit" label="Unit" value={form.unit} readOnly />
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
                          const alternatives = uniqueMachineNames([
                            ...getAltMachineOpts(line).map((opt) => opt.value),
                            ...line.alternateMachines,
                          ]).filter((name) => name !== val)
                          setForm((prev) => ({
                            ...prev,
                            lines: prev.lines.map((l) =>
                              l.key === line.key ? { ...l, machineAssigned: val, alternateMachines: alternatives } : l
                            ),
                          }))
                        }} />
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {line.machineAssigned && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-primary/10 text-primary font-medium">{line.machineAssigned}</span>
                          )}
                          {line.alternateMachines.filter((m) => m && m !== line.machineAssigned).map((m, i) => (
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
