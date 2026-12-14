'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal'
import { Modal } from '@/components/ui/Modal'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useSalesStore } from '@/store/salesStore'
import { useProductionStore } from '@/store/productionStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useAuthStore } from '@/store/authStore'
import { Eye, Plus, Pencil, Trash2, Repeat2 } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { toast } from '@/components/ui/Toast'
import { fmtQty, inDateRange } from '@/lib/utils'
import * as api from '@/lib/api'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'
import type { BOM, MaterialRequirement, RouteCardLine, WorkOrder } from '@/types'

interface FormData {
  customerOrderId: string; customerOrderNumber: string; productId: string; date: string; workOrderBatchNumber: string
  workOrderDate: string; partNumberName: string; unit: string; revision: string; quantity: number | null; deliveryDate: string
}
type Errors = Partial<Record<keyof FormData, string>>

interface SetupBatchRow {
  key: string
  batchNumber: string
  batchQuantity: string
  seriesPrefix: string
  seriesStart: string
  seriesEnd: string
  heatCode: string
  committedDate: string
  routeCardNo: string
}

type SetupStage = 'prompt' | 'form' | null

const genKey = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

const emptyForm: FormData = {
  customerOrderId: '', customerOrderNumber: '', productId: '', date: '', workOrderBatchNumber: '',
  workOrderDate: '', partNumberName: '', unit: 'pcs', revision: '', quantity: null, deliveryDate: '',
}

function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function makeSetupBatch(wo: WorkOrder, index: number, batchQuantity = ''): SetupBatchRow {
  const suffix = String(index).padStart(2, '0')
  return {
    key: genKey(),
    batchNumber: `${wo.workOrderBatchNumber}-B${suffix}`,
    batchQuantity,
    seriesPrefix: '',
    seriesStart: '',
    seriesEnd: '',
    heatCode: '',
    committedDate: wo.deliveryDate || '',
    routeCardNo: `RC-${wo.workOrderBatchNumber}-${suffix}`,
  }
}

function getErrorMessage(err: unknown, fallback: string) {
  const body = err as { response?: { data?: { message?: string } }; message?: string } | undefined
  return body?.response?.data?.message || body?.message || fallback
}

export default function WorkOrderPage() {
  const can = useAuthStore((s) => s.can)
  const { workOrders, addWorkOrder, updateWorkOrder, deleteWorkOrder, customerOrders, fetchCustomerOrders, fetchWorkOrders } = useSalesStore()
  const { addBatch, addRouteCard, deleteBatch } = useProductionStore()
  const {
    products, fetchProducts, processDetails, fetchProcessDetails,
    processMachineMappings, fetchProcessMachineMappings,
  } = useEngineeringStore()
  useEffect(() => {
    fetchCustomerOrders(); fetchWorkOrders(); fetchProducts()
    fetchProcessDetails(); fetchProcessMachineMappings()
  }, [])
  const [search, setSearch] = useState('')
  const { getName } = useFeatureNames()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const del = useDeleteConfirmation({ service: 'sales', model: 'workorder', recordName: 'Work Order', recordType: 'Work Order' })
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [showInactiveRevisionModal, setShowInactiveRevisionModal] = useState<{ productName: string; revision: string } | null>(null)
  const [createdWo, setCreatedWo] = useState<WorkOrder | null>(null)
  const [setupStage, setSetupStage] = useState<SetupStage>(null)
  const [setupBatches, setSetupBatches] = useState<SetupBatchRow[]>([])
  const [setupBomRows, setSetupBomRows] = useState<BOM[]>([])
  const [setupBomLoading, setSetupBomLoading] = useState(false)
  const [setupSaving, setSetupSaving] = useState(false)
  const [setupError, setSetupError] = useState('')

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

  const coOpts = customerOrders.map((c) => ({ value: c.id, label: `${c.orderNumber} - ${c.customerName}${c.partNumberName ? ` - ${c.partNumberName}` : ''}${c.isRepeatOrder === true ? ' · Repeat Order' : ''}` }))

  const selectedCo = useMemo(() => customerOrders.find((c) => c.id === form.customerOrderId), [customerOrders, form.customerOrderId])

  const productOpts = useMemo(() => {
    if (!selectedCo) return []
    if (selectedCo.lines && selectedCo.lines.length) {
      return selectedCo.lines.map((l) => ({ value: l.productNoName, label: l.productNoName }))
    }
    return selectedCo.partNumberName ? [{ value: selectedCo.partNumberName, label: selectedCo.partNumberName }] : []
  }, [selectedCo])

  const splitInfo = useMemo(() => {
    if (!selectedCo) return null
    const lineQty = selectedCo.lines?.find((l) => l.productNoName === form.partNumberName)?.quantity
    const orderQty = lineQty ?? selectedCo.orderQuantity ?? selectedCo.quantity ?? 0
    const allocated = workOrders
      .filter((w) => (w.customerOrderId === selectedCo.id || w.customerOrderId === selectedCo.orderNumber || w.customerOrderNumber === selectedCo.orderNumber) && w.partNumberName === form.partNumberName)
      .reduce((sum, w) => sum + (w.quantity || 0), 0)
    return { orderQty, allocated, pending: orderQty - allocated }
  }, [selectedCo, workOrders, form.partNumberName])

  const maxQuantity = useMemo(() => {
    if (!splitInfo) return null
    const ownQty = editId ? workOrders.find((w) => w.id === editId)?.quantity || 0 : 0
    return splitInfo.pending + ownQty
  }, [splitInfo, editId, workOrders])

  const setupProduct = useMemo(() => {
    if (!createdWo) return null
    const raw = String(createdWo.productId || '').trim()
    const partNo = String(createdWo.partNumberName || '').split(' - ')[0].trim()
    const matches = products.filter((p) => p.id === raw || p.productNo === raw || (partNo && p.productNo === partNo))
    if (matches.length === 0) return null
    return matches.find((p) => p.id === raw) ||
      matches.find((p) => createdWo.revision && p.revision === createdWo.revision) ||
      matches.find((p) => p.status === 'Active') ||
      matches[0]
  }, [createdWo, products])

  const setupProcesses = useMemo(() => {
    if (!createdWo) return []
    const productId = setupProduct?.id || ''
    const productNo = setupProduct?.productNo || createdWo.productId || ''
    const revision = String(createdWo.revision || setupProduct?.revision || '').trim().toLowerCase()
    const revisionMatches = (processRevision: string | null) => {
      const normalized = String(processRevision || '').trim().toLowerCase()
      return !revision || !normalized || normalized === revision
    }
    const sortProcesses = (a: (typeof processDetails)[number], b: (typeof processDetails)[number]) => {
      const sa = a.sequenceNo ?? Number.MAX_SAFE_INTEGER
      const sb = b.sequenceNo ?? Number.MAX_SAFE_INTEGER
      return sa !== sb ? sa - sb : new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    }
    const byProductId = productId
      ? processDetails.filter((p) => p.productId === productId && revisionMatches(p.revision))
      : []
    if (byProductId.length > 0) return byProductId.slice().sort(sortProcesses)
    return processDetails
      .filter((p) =>
        productNo &&
        (p.productId === productNo || p.productNumber === productNo) &&
        revisionMatches(p.revision)
      )
      .slice()
      .sort(sortProcesses)
  }, [createdWo, setupProduct, processDetails])

  const setupRouteLines = useMemo<Omit<RouteCardLine, 'id' | 'routeCardId'>[]>(() => {
    const productId = setupProduct?.id || ''
    const productNo = setupProduct?.productNo || createdWo?.productId || ''
    return setupProcesses.map((process, index) => {
      const mapping = processMachineMappings.find((m) => {
        if (m.processDetailId === process.id) return true
        if (m.operationDetail !== process.operationDetail) return false
        return (productId && m.productId === productId) || (productNo && m.productId === productNo)
      })
      return {
        sequenceNo: index + 1,
        operationDetail: process.operationDetail,
        description: process.description || null,
        fixtureUsed: process.fixtureUsed || null,
        fixtureIds: process.fixtureIds || null,
        toolList: process.toolList || null,
        toolIds: process.toolIds || null,
        machineAssigned: mapping?.machineName || process.machine || null,
        alternateMachines: null,
        setupTime: process.setupTime || null,
        machineTime: process.machineTime || null,
        ncProgram: process.ncProgram || null,
        operationImages: process.operationImages || null,
        status: 'Pending',
        acceptedQty: null,
        rejectedQty: null,
        rejectionRemarks: null,
        nonConformingQty: null,
        nonConformingRemarks: null,
        isFinalInspection: process.isFinalInspection === true,
      }
    })
  }, [createdWo, setupProduct, setupProcesses, processMachineMappings])



  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return workOrders.filter(
      (r) =>
        inDateRange(r.date, dateFrom, dateTo) &&
        (!q ||
          r.workOrderBatchNumber.toLowerCase().includes(q) ||
          (r.customerOrderNumber || '').toLowerCase().includes(q) ||
          (r.partNumberName || '').toLowerCase().includes(q))
    )
  }, [workOrders, search, dateFrom, dateTo])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.workOrderBatchNumber.trim()) e.workOrderBatchNumber = 'Work Order / Batch Number is required'
    if (splitInfo && splitInfo.pending <= 0 && !editId) {
      e.quantity = 'Order is fully allocated. Cannot create another work order.'
    }
    if (form.quantity != null && form.quantity <= 0) e.quantity = 'Quantity must be greater than 0'
    if (form.quantity != null && maxQuantity != null && form.quantity > maxQuantity) {
      e.quantity = `Quantity cannot exceed the pending balance (${maxQuantity}). Order quantity: ${splitInfo?.orderQty}, already allocated: ${splitInfo?.allocated}`
    }
    if (form.productId && form.revision) {
      const allRevisions = revisionsByProduct.get(form.productId) || []
      const match = allRevisions.find((r) => r.revision.toLowerCase() === form.revision.toLowerCase())
      if (match && (match.status === 'Inactive' || match.approvalStatus === 'Closed')) {
        e.revision = `Revision "${match.revision}" is ${match.status === 'Inactive' ? 'inactive' : 'closed'}. Please select an active revision.`
      }
    }
    return e
  }

  function handleCustomerOrderChange(id: string) {
    setVal('customerOrderId', id)
    const co = customerOrders.find((c) => c.id === id)
    if (co) {
      setVal('customerOrderNumber', co.orderNumber)
      const firstLine = co.lines?.[0]
      setVal('productId', firstLine?.productId || co.productId || '')
      setVal('partNumberName', firstLine?.productNoName || co.partNumberName || '')
      setVal('unit', firstLine?.unit || 'pcs')
      setVal('revision', co.revision ?? '')
      setVal('deliveryDate', co.deliveryDate || '')
    }
  }

  function handleProductChange(value: string) {
    setVal('partNumberName', value)
    const line = selectedCo?.lines?.find((l) => l.productNoName === value)
    if (line) {
      setVal('productId', line.productId || '')
      setVal('unit', line.unit || 'pcs')
    }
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

  async function loadSetupBomRows(productId: string, productNo: string, productPartNo: string) {
    if (productId) {
      const res = await api.getBoms({ productPartId: productId, limit: '500' })
      const rows = (res.data || []).filter((row) => row.componentPartNo)
      if (rows.length) return rows
    }
    const candidates = [...new Set([productNo, productPartNo].map((value) => value.trim()).filter(Boolean))]
    for (const candidate of candidates) {
      const res = await api.getBoms({ productPartNo: candidate, limit: '500' })
      const rows = (res.data || []).filter((row) => row.componentPartNo)
      if (rows.length) return rows
    }
    return []
  }

  async function beginSetup() {
    if (!createdWo) return
    setSetupError('')
    setSetupStage('form')
    const productId = setupProduct?.id || createdWo.productId || ''
    const productNo = setupProduct?.productNo || createdWo.productId || ''
    const productPartNo = createdWo.partNumberName || ''
    if (!productId && !productNo && !productPartNo) {
      setSetupBomRows([])
      return
    }
    setSetupBomRows([])
    setSetupBomLoading(true)
    try {
      setSetupBomRows(await loadSetupBomRows(productId, productNo, productPartNo))
    } catch (err) {
      setSetupBomRows([])
      toast.error(getErrorMessage(err, 'Failed to load BOM for production setup'))
    } finally {
      setSetupBomLoading(false)
    }
  }

  function resetSetup() {
    setCreatedWo(null)
    setSetupStage(null)
    setSetupBatches([])
    setSetupBomRows([])
    setSetupError('')
  }

  function closePanel() {
    setShowForm(false)
    resetSetup()
  }

  function openCreate() {
    resetSetup()
    setForm({ ...emptyForm, date: todayStr(), workOrderDate: todayStr() })
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(item: WorkOrder) {
    resetSetup()
    setForm({
      customerOrderId: item.customerOrderId, customerOrderNumber: item.customerOrderNumber || '',
      productId: item.productId || '',
      date: item.date || '', workOrderBatchNumber: item.workOrderBatchNumber,
      workOrderDate: item.workOrderDate || '', partNumberName: item.partNumberName || '', unit: item.unit || 'pcs',
      revision: item.revision || '', quantity: item.quantity, deliveryDate: item.deliveryDate || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: WorkOrder) {
    resetSetup()
    setForm({
      customerOrderId: item.customerOrderId, customerOrderNumber: item.customerOrderNumber || '',
      productId: item.productId || '',
      date: item.date || '', workOrderBatchNumber: item.workOrderBatchNumber,
      workOrderDate: item.workOrderDate || '', partNumberName: item.partNumberName || '', unit: item.unit || 'pcs',
      revision: item.revision || '', quantity: item.quantity, deliveryDate: item.deliveryDate || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('view')
    setShowForm(true)

  }
  async function handleSave() {
    if (saving) return
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      if (editId) {
        await updateWorkOrder(editId, form)
        toast.success('Work order updated')
        closePanel()
      } else {
        const created = await addWorkOrder(form)
        toast.success('Work order created')
        setCreatedWo(created)
        setSetupBatches([makeSetupBatch(created, 1, created.quantity != null ? String(created.quantity) : '')])
        setSetupError('')
        setSetupStage('prompt')
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to save work order'))
    } finally {
      setSaving(false)
    }
  }

  function addSetupBatch() {
    if (!createdWo) return
    const allocated = setupBatches.reduce((sum, row) => sum + (Number(row.batchQuantity) || 0), 0)
    const remaining = Math.max(0, Number(createdWo.quantity || 0) - allocated)
    setSetupBatches((prev) => [
      ...prev,
      makeSetupBatch(createdWo, prev.length + 1, remaining > 0 ? String(remaining) : ''),
    ])
    setSetupError('')
  }

  function updateSetupBatch(key: string, field: keyof SetupBatchRow, value: string) {
    setSetupBatches((prev) => prev.map((row) => row.key === key ? { ...row, [field]: value } : row))
    setSetupError('')
  }

  function removeSetupBatch(key: string) {
    setSetupBatches((prev) => prev.filter((row) => row.key !== key))
    setSetupError('')
  }

  function validateSetup(): string {
    if (!createdWo) return 'Create the work order first'
    if (setupBatches.length === 0) return 'Add at least one batch'
    if (!setupBomRows.length) return 'No BOM components found for this product. Add a BOM before creating production setup.'
    if (setupRouteLines.filter((line) => line.isFinalInspection).length > 1) {
      return 'Multiple final inspection processes were found for this product revision. Keep only one final inspection process in Engineering → Process Details.'
    }
    const batchNumbers = new Set<string>()
    const routeCardNumbers = new Set<string>()
    let totalQty = 0
    for (const [index, row] of setupBatches.entries()) {
      const name = row.batchNumber.trim()
      const routeCardNo = row.routeCardNo.trim()
      const qty = Number(row.batchQuantity)
      if (!name) return `Batch ${index + 1}: Batch Number is required`
      if (!(qty > 0)) return `Batch ${index + 1}: Batch Quantity must be greater than 0`
      if (!routeCardNo) return `Batch ${index + 1}: Route Card No is required`
      const batchKey = name.toLowerCase()
      const routeKey = routeCardNo.toLowerCase()
      if (batchNumbers.has(batchKey)) return `Duplicate batch number: ${name}`
      if (routeCardNumbers.has(routeKey)) return `Duplicate route card number: ${routeCardNo}`
      batchNumbers.add(batchKey)
      routeCardNumbers.add(routeKey)
      totalQty += qty
    }
    if (createdWo.quantity != null && totalQty > Number(createdWo.quantity)) {
      return `Total batch quantity (${fmtQty(totalQty)}) cannot exceed work order quantity (${fmtQty(Number(createdWo.quantity))})`
    }
    return ''
  }

  async function handleCreateSetup() {
    if (!createdWo || setupSaving) return
    const message = validateSetup()
    if (message) {
      setSetupError(message)
      toast.error(message)
      return
    }
    setSetupSaving(true)
    setSetupError('')
    try {
      const productId = setupProduct?.id || createdWo.productId || ''
      const productNo = setupProduct?.productNo || createdWo.productId || ''
      const productName = setupProduct?.name || createdWo.partNumberName || ''
      let createdCount = 0
      for (const row of setupBatches) {
        const batchQty = Number(row.batchQuantity)
        let batchId = ''
        let routeCardCreated = false
        try {
          const batch = await addBatch({
            workOrderId: createdWo.id,
            productId,
            productNo: productNo || null,
            productName: productName || null,
            unit: createdWo.unit || setupProduct?.unit || 'pcs',
            batchNumber: row.batchNumber.trim(),
            seriesPrefix: row.seriesPrefix.trim() || null,
            seriesStart: row.seriesStart.trim() || null,
            seriesEnd: row.seriesEnd.trim() || null,
            challanNumber: null,
            challanQuantity: null,
            batchQuantity: row.batchQuantity,
            heatCode: row.heatCode.trim() || null,
            committedDate: row.committedDate || null,
            processId: null,
            processName: null,
            revision: createdWo.revision || null,
          })
          batchId = batch.id
          await addRouteCard({
            header: {
              routeCardNo: row.routeCardNo.trim(),
              workOrderId: createdWo.id,
              batchId: batch.id,
              productId: productId || null,
              workOrderBatchNumber: createdWo.workOrderBatchNumber || null,
              partNumberName: createdWo.partNumberName || null,
              unit: createdWo.unit || setupProduct?.unit || 'pcs',
              revision: createdWo.revision || null,
              dateCreated: createdWo.workOrderDate || todayStr(),
              totalOperations: setupRouteLines.length,
              status: 'Pending',
            },
            lines: setupRouteLines,
          })
          routeCardCreated = true
          const mrRows: Partial<MaterialRequirement>[] = setupBomRows.map((bom) => {
            const qtyPerProduct = Number(bom.quantityRequired) || 0
            const isSub = Boolean(bom.subAssemblyId || bom.subAssemblyCode || (bom.subAssemblyName && bom.subAssemblyName !== 'Direct'))
            const subAssemblyId = bom.subAssemblyId || null
            const subAssemblyCode = isSub ? bom.subAssemblyCode || null : null
            const subAssemblyName = isSub ? (bom.subAssemblyName || bom.subAssemblyCode || 'Sub Assy') : 'Direct'
            const subAssemblyQty = isSub ? (bom.subAssemblyQty != null ? Number(bom.subAssemblyQty) : 1) : null
            return {
              workOrderId: createdWo.id,
              workOrderBatchNumber: createdWo.workOrderBatchNumber || null,
              batchNumber: batch.batchNumber,
              workOrderDate: createdWo.workOrderDate || todayStr(),
              productPartNo: productNo || null,
              productPartName: productName || null,
              componentPartNo: bom.componentPartNo || '',
              componentPartName: bom.componentPartName || null,
              unit: bom.unit || null,
              subAssemblyId,
              subAssemblyCode,
              subAssemblyName,
              subAssemblyBreakdown: [{
                subAssemblyId,
                code: subAssemblyCode,
                name: subAssemblyName,
                qtyPerProduct,
                qtyTotal: qtyPerProduct * batchQty,
                subAssemblyQtyPerProduct: subAssemblyQty,
                subAssemblyQtyTotal: subAssemblyQty != null ? Math.round(subAssemblyQty * batchQty * 10000) / 10000 : null,
              }],
              quantityRequired: qtyPerProduct,
              quantityTotal: qtyPerProduct * batchQty,
              issuedQuantity: 0,
              status: 'Open',
            }
          })
          await api.createMaterialRequirements(mrRows)
          createdCount += 1
        } catch (err) {
          if (batchId && !routeCardCreated) {
            await deleteBatch(batchId).catch(() => {})
          }
          throw err
        }
      }
      toast.success(`Work order setup created for ${createdCount} batch${createdCount !== 1 ? 'es' : ''}`)
      closePanel()
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to create production setup'))
    } finally {
      setSetupSaving(false)
    }
  }

  async function handleDelete() {
    await del.confirmDelete(async (id) => {
      await deleteWorkOrder(id)
    })
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Sales / Marketing</span><span>/</span><span className="text-text-primary font-medium">{getName('work_order')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('work_order')}</h1><p className="text-sm text-text-muted mt-0.5">Work order records</p></div>
            {can('SALES_WORK_ORDER_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search work orders..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo('') }}
            count={filtered.length}
          />

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching work orders found' : 'No records yet. Click "Create New" to add a work order.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Customer Order</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Work Order/Batch No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">WO Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product Number/Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Quantity</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Delivery Date</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => {
                    const co = customerOrders.find((c) => c.orderNumber === item.customerOrderNumber || c.id === item.customerOrderId)
                    return (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-muted">
                        {item.customerOrderNumber || '-'}
                        {co?.isRepeatOrder === true && (
                          <Badge variant="info" className="ml-2 align-middle"><Repeat2 className="w-3 h-3 mr-1" />Repeat Order</Badge>
                        )}
                      </td>
                      <td className="px-3 py-2 text-text-muted">{item.date || '-'}</td>
                      <td className="px-3 py-2 text-text-primary font-medium">{item.workOrderBatchNumber}</td>
                      <td className="px-3 py-2 text-text-muted">{item.workOrderDate || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.partNumberName || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.revision || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.unit || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quantity != null ? item.quantity : '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.deliveryDate || '-'}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                          {can('SALES_WORK_ORDER_EDIT') && (
                            <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                          )}
                          {can('SALES_WORK_ORDER_DELETE') && (
                            <button onClick={() => del.openDeleteModal(item.id, item.workOrderBatchNumber)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                          )}
                        </div>
                      </td>
                    </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} /></>
          )}
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={closePanel}
        title={editId ? 'Edit Work Order' : 'Add Work Order'}
        footer={
          <div className="flex justify-end gap-3">
            {setupStage === 'prompt' ? (
              <>
                <Button variant="secondary" onClick={closePanel}>No, Close</Button>
                <Button onClick={beginSetup}>Yes, Continue</Button>
              </>
            ) : setupStage === 'form' ? (
              <>
                <Button variant="secondary" onClick={closePanel} disabled={setupSaving}>Skip</Button>
                <Button onClick={handleCreateSetup} loading={setupSaving}>Create Setup</Button>
              </>
            ) : (
              <>
                <Button variant="secondary" onClick={closePanel}>Cancel</Button>
                {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
              </>
            )}
          </div>
        }
      >
        {!createdWo && (
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <div className="col-span-2">
            <SearchableSelect
              id="woCustomerOrder"
              label="Customer Order"
              placeholder={customerOrders.length > 0 ? 'Type at least 1 letter to search customer orders...' : 'No customer orders yet'}
              options={coOpts}
              value={form.customerOrderId}
              onChange={handleCustomerOrderChange}
              maxResults={20}
            />
          </div>
          {splitInfo && (
            <div className="col-span-2 flex items-center gap-4 rounded-lg bg-surface border border-border px-3 py-2 text-xs">
              <span className="text-text-muted">Order Qty: <span className="font-medium text-text-primary">{splitInfo.orderQty}</span></span>
              <span className="text-text-muted">Allocated: <span className="font-medium text-text-primary">{splitInfo.allocated}</span></span>
              <span className="text-text-muted">Pending Balance: <span className={`font-medium ${splitInfo.pending > 0 ? 'text-success' : 'text-error'}`}>{splitInfo.pending}</span></span>
              {splitInfo.pending <= 0 && <span className="text-error">Order fully allocated</span>}
            </div>
          )}
          <Input id="woDate" label="Date" type="date" value={form.date || todayStr()} onChange={(e) => setVal('date', e.target.value)} disabled />
          <Input id="woBatchNo" label="Work Order / Batch Number *" placeholder="e.g. WO-001" value={form.workOrderBatchNumber} onChange={(e) => setVal('workOrderBatchNumber', e.target.value)} error={errors.workOrderBatchNumber} />
          <Input id="woWoDate" label="WO Date" type="date" value={form.workOrderDate} onChange={(e) => setVal('workOrderDate', e.target.value)} />
          <div className="col-span-2">
            <Select id="woPart" label="Product Number / Name (from Customer Order)" options={productOpts} placeholder={selectedCo ? 'Select product...' : 'Select a customer order first...'} value={form.partNumberName || ''} onChange={(e) => handleProductChange(e.target.value)} />
          </div>
          <Input id="woRevision" label="Revision" placeholder="e.g. Rev A" value={form.revision} onChange={(e) => handleRevisionChange(e.target.value)} error={errors.revision} />
          <Input id="woUnit" label="Unit" value={form.unit} readOnly />
          <Input id="woQty" label="Quantity" type="number" placeholder={maxQuantity != null ? `Max ${maxQuantity}` : 'e.g. 100'} value={form.quantity ?? ''} onChange={(e) => setVal('quantity', e.target.value ? parseFloat(e.target.value) : null)} error={errors.quantity} />
          <Input id="woDeliveryDate" label="Delivery Date" type="date" value={form.deliveryDate} onChange={(e) => setVal('deliveryDate', e.target.value)} />
        </div>
        )}

        {createdWo && (
          <div className="col-span-2 mt-4 rounded-lg border border-success/30 bg-success/5 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-success">Work order created</p>
                <p className="text-sm font-bold text-text-primary mt-0.5">{createdWo.workOrderBatchNumber}</p>
                <p className="text-xs text-text-muted mt-0.5">{createdWo.partNumberName || 'No product'}{createdWo.revision ? ` · Rev ${createdWo.revision}` : ''}</p>
              </div>
              <div className="text-right text-xs text-text-muted">
                <p>Quantity: <span className="font-semibold text-text-primary">{createdWo.quantity != null ? fmtQty(Number(createdWo.quantity)) : '-'}</span></p>
                <p>WO Date: <span className="font-medium text-text-primary">{createdWo.workOrderDate || '-'}</span></p>
              </div>
            </div>
          </div>
        )}

        {setupStage === 'prompt' && (
          <div className="col-span-2 mt-4 rounded-lg border border-primary/30 bg-primary/5 p-4">
            <h3 className="text-sm font-semibold text-text-primary">Create production setup now?</h3>
            <p className="text-xs text-text-muted mt-1">
              You can add multiple production batches below. Each batch will get one route card with operations auto-filled from the product process,
              and one material requisition generated from the BOM and batch quantity.
            </p>
          </div>
        )}

        {setupStage === 'form' && createdWo && (
          <div className="col-span-2 mt-4 space-y-4 rounded-lg border border-border p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-text-primary">Production Setup</h3>
                <p className="text-xs text-text-muted mt-0.5">One route card and one material requisition will be created for each batch.</p>
              </div>
              <Button variant="secondary" size="sm" onClick={addSetupBatch}>
                <Plus className="w-3.5 h-3.5 mr-1" />Add Batch
              </Button>
            </div>

            {setupError && <p className="rounded-md bg-error/10 px-3 py-2 text-xs font-medium text-error">{setupError}</p>}
            {!setupBomLoading && setupBomRows.length === 0 && (
              <p className="rounded-md bg-error/10 px-3 py-2 text-xs font-medium text-error">
                No BOM components found for this product. Add a BOM before creating the material requisition.
              </p>
            )}
            {!setupBomLoading && setupProcesses.length === 0 && (
              <p className="rounded-md bg-warning/10 px-3 py-2 text-xs font-medium text-warning">
                No process operations found for this product. The route card will be created without operations.
              </p>
            )}

            <div className="space-y-3">
              {setupBatches.map((row, index) => {
                const qty = Number(row.batchQuantity) || 0
                return (
                  <div key={row.key} className="rounded-lg border border-border bg-surface-muted/40 p-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-text-primary">Batch #{index + 1}</p>
                      {setupBatches.length > 1 && (
                        <button onClick={() => removeSetupBatch(row.key)} className="p-1 text-text-muted hover:text-error rounded" title="Remove batch">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                      <Input id={`setup-batch-no-${row.key}`} label="Batch Number *" value={row.batchNumber} onChange={(e) => updateSetupBatch(row.key, 'batchNumber', e.target.value)} />
                      <Input id={`setup-batch-qty-${row.key}`} label="Batch Quantity *" type="number" min="0" step="any" value={row.batchQuantity} onChange={(e) => updateSetupBatch(row.key, 'batchQuantity', e.target.value)} />
                      <Input id={`setup-route-no-${row.key}`} label="Route Card No *" value={row.routeCardNo} onChange={(e) => updateSetupBatch(row.key, 'routeCardNo', e.target.value)} />
                      <Input id={`setup-series-prefix-${row.key}`} label="Series Prefix" placeholder="e.g. SN" value={row.seriesPrefix} onChange={(e) => updateSetupBatch(row.key, 'seriesPrefix', e.target.value)} />
                      <Input id={`setup-series-start-${row.key}`} label="Series Start" value={row.seriesStart} onChange={(e) => updateSetupBatch(row.key, 'seriesStart', e.target.value)} />
                      <Input id={`setup-series-end-${row.key}`} label="Series End" value={row.seriesEnd} onChange={(e) => updateSetupBatch(row.key, 'seriesEnd', e.target.value)} />
                      <Input id={`setup-heat-${row.key}`} label="Heat Code" value={row.heatCode} onChange={(e) => updateSetupBatch(row.key, 'heatCode', e.target.value)} />
                      <Input id={`setup-committed-${row.key}`} label="Committed Date" type="date" value={row.committedDate} onChange={(e) => updateSetupBatch(row.key, 'committedDate', e.target.value)} />
                    </div>
                    <div className="rounded-md border border-border bg-background px-3 py-2 text-[11px] text-text-muted space-y-1">
                      <p>
                        <span className="font-semibold text-text-primary">Route card:</span>{' '}
                        {setupRouteLines.length} operation{setupRouteLines.length !== 1 ? 's' : ''} will be auto-added from the product process.
                      </p>
                      <p>
                        <span className="font-semibold text-text-primary">Material requisition:</span>{' '}
                        {setupBomLoading ? 'Loading BOM...' : setupBomRows.length > 0
                          ? setupBomRows.map((bom) => `${bom.componentPartNo}: ${fmtQty((Number(bom.quantityRequired) || 0) * qty)}${bom.unit ? ` ${bom.unit}` : ''}`).join(' · ')
                          : 'No BOM components found'}
                        <span className="block mt-1">MR number will be generated automatically.</span>
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </SlidePanel>

      <DeleteConfirmModal
        open={del.showDeleteModal}
        onClose={del.closeDeleteModal}
        onConfirm={handleDelete}
        recordName={del.recordName}
        recordType={del.recordType}
        dependencies={del.dependencies}
        loading={del.loadingDeps}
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
