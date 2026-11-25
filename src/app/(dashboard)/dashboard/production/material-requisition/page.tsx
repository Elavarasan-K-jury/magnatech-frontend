'use client'

import { useState, useMemo, useEffect, useCallback, useRef, Fragment } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { Eye, Plus, Pencil, Trash2, Printer, X, ChevronDown, Layers, Boxes } from 'lucide-react'
import { inDateRange, fmtQty } from '@/lib/utils'
import { toast } from '@/components/ui/Toast'
import { useAuthStore } from '@/store/authStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { getMaterialRequirements, createMaterialRequirements, updateMaterialRequirement, deleteMaterialRequirement, getRouteCards, getBoms, getNextMrId, getProductionBatch, getStockRegister, withPickerFallback, getMaterialRequirementOptions, getRouteCardOptions, getStockRegisterOptions } from '@/lib/api'
import type { MaterialRequirement, RouteCard, BOM, StockRegister, SubAssemblyBreakdownEntry } from '@/types'

interface BomRow {
  key: string
  id?: string
  componentPartNo: string
  componentPartName: string
  unit: string
  quantityRequired: string
  breakdown?: SubAssemblyBreakdownEntry[]
  sourceQty?: number
}

interface PreviewRecord {
  mrNumber: string
  date: string
  routeCardNo: string
  workOrderBatchNumber: string
  productPartNo: string
  productPartName: string
  quantity: number | null
  sections: MRDetailSection[]
}

interface HeaderData {
  mrNumber: string; routeCardNo: string; workOrderBatchNumber: string; batchNumber: string
  productPartNo: string; productPartName: string; quantity: string
}
type Errors = Partial<Record<keyof HeaderData, string>> & { rows?: string }

interface MRGroup {
  key: string
  mrNumber: string | null
  records: MaterialRequirement[]
}

interface MRDetailLine {
  key: string
  componentPartNo: string
  componentPartName: string
  unit: string
  qtyPerProduct: number
  qtyTotal: number
  mrTotal: number
  currentStock: number | null
  shortage: number | null
}

interface MRDetailSection {
  key: string
  code: string
  name: string
  isDirect: boolean
  qtyTotal: number
  shortageQty: number | null
  lines: MRDetailLine[]
}

const roundQty = (value: number) => Math.round((Number.isFinite(value) ? value : 0) * 10000) / 10000

function breakdownOf(record: MaterialRequirement): SubAssemblyBreakdownEntry[] {
  const fromRecord = Array.isArray(record.subAssemblyBreakdown) ? record.subAssemblyBreakdown : []
  if (fromRecord.length > 0) return fromRecord
  return [{
    subAssemblyId: record.subAssemblyId || null,
    code: record.subAssemblyCode || null,
    name: record.subAssemblyName || 'Direct',
    qtyPerProduct: Number(record.quantityRequired) || 0,
    qtyTotal: Number(record.quantityTotal) || 0,
  }]
}

function breakdownLabel(entry: SubAssemblyBreakdownEntry): string {
  const name = String(entry.name || '').trim()
  const code = String(entry.code || '').trim()
  if (!entry.subAssemblyId && (!name || name === 'Direct')) return 'Direct'
  if (code && name) return `${code} - ${name}`
  return code || name || 'Direct'
}

function breakdownSectionKey(entry: SubAssemblyBreakdownEntry): string {
  if (entry.subAssemblyId) return `id:${entry.subAssemblyId}`
  const name = String(entry.name || '').trim()
  if (!name || name === 'Direct') return 'direct'
  return `name:${String(entry.code || '').toLowerCase()}|${name.toLowerCase()}`
}

function breakdownIsDirect(entry: SubAssemblyBreakdownEntry): boolean {
  const name = String(entry.name || '').trim()
  return !entry.subAssemblyId && (!name || name === 'Direct')
}

function allocateShortage(shortage: number, quantities: number[]): number[] {
  if (quantities.length <= 1) return [roundQty(shortage)]
  const totalQty = quantities.reduce((sum, value) => sum + value, 0)
  if (totalQty <= 0) {
    const result = quantities.map(() => 0)
    result[result.length - 1] = roundQty(shortage)
    return result
  }

  const wholeShortage = Math.round(shortage)
  if (Math.abs(shortage - wholeShortage) < 1e-9) {
    const raw = quantities.map((value) => (wholeShortage * value) / totalQty)
    const result = raw.map((value) => Math.floor(value))
    const remaining = wholeShortage - result.reduce((sum, value) => sum + value, 0)
    const order = raw
      .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
      .sort((a, b) => b.fraction - a.fraction)
    for (let i = 0; i < remaining; i += 1) result[order[i % order.length].index] += 1
    return result.map((value) => roundQty(value))
  }

  let allocated = 0
  return quantities.map((value, index) => {
    const share = index === quantities.length - 1
      ? roundQty(Math.max(0, shortage - allocated))
      : roundQty(shortage * (value / totalQty))
    allocated = roundQty(allocated + share)
    return share
  })
}

function bomQtyFor(bomQtyMap: Map<string, number>, productPartNo: string | null | undefined, subAssemblyId: string | null | undefined): number | null {
  if (!subAssemblyId) return null
  const productKey = String(productPartNo || '').split(' - ')[0].trim().toLowerCase()
  if (!productKey) return null
  const value = bomQtyMap.get(`${productKey}::${subAssemblyId}`)
  return value != null && Number.isFinite(value) ? value : null
}

function subAssemblyRequiredQty(record: MaterialRequirement, entry: SubAssemblyBreakdownEntry, bomQtyMap: Map<string, number>): number {
  if (entry.subAssemblyQtyTotal != null) return roundQty(Number(entry.subAssemblyQtyTotal) || 0)
  const perProduct = entry.subAssemblyQtyPerProduct != null
    ? Number(entry.subAssemblyQtyPerProduct)
    : bomQtyFor(bomQtyMap, record.productPartNo, entry.subAssemblyId)
  const required = Number(record.quantityRequired) || 0
  const total = Number(record.quantityTotal) || 0
  const batchQty = required > 0 ? total / required : 0
  return perProduct != null && batchQty > 0 ? roundQty(perProduct * batchQty) : 0
}

function buildMrSections(records: MaterialRequirement[], stockMap: Map<string, number>, bomQtyMap: Map<string, number>): MRDetailSection[] {
  const sections = new Map<string, MRDetailSection>()
  const countedSubBatches = new Set<string>()
  for (const record of records) {
    const componentTotal = Number(record.quantityTotal) || 0
    const stockKey = String(record.componentPartNo || '').trim()
    const currentStock = stockMap.has(stockKey) ? stockMap.get(stockKey)! : null
    const shortage = currentStock != null ? Math.max(0, componentTotal - currentStock) : null
    const entries = breakdownOf(record)
    const entryQuantities = entries.map((entry) => Number(entry.qtyTotal) || 0)
    const lineShortages = shortage != null ? allocateShortage(shortage, entryQuantities) : entries.map(() => null)
    entries.forEach((entry, index) => {
      const key = breakdownSectionKey(entry)
      const isDirect = breakdownIsDirect(entry)
      if (!sections.has(key)) {
        sections.set(key, {
          key,
          code: String(entry.code || '').trim(),
          name: isDirect ? 'Direct' : String(entry.name || 'Sub Assy').trim(),
          isDirect,
          qtyTotal: 0,
          shortageQty: 0,
          lines: [],
        })
      }
      const section = sections.get(key)!
      if (!isDirect) {
        const batchKey = record.batchNumber || record.workOrderBatchNumber || record.mrNumber || record.id
        const countKey = `${key}::${batchKey}`
        if (!countedSubBatches.has(countKey)) {
          countedSubBatches.add(countKey)
          section.qtyTotal = roundQty(section.qtyTotal + subAssemblyRequiredQty(record, entry, bomQtyMap))
        }
        return
      }
      const qtyTotal = Number(entry.qtyTotal) || 0
      section.qtyTotal = roundQty(section.qtyTotal + qtyTotal)
      const lineShortage = lineShortages[index]
      section.lines.push({
        key: `${record.id || record.componentPartNo}:${key}`,
        componentPartNo: record.componentPartNo,
        componentPartName: record.componentPartName || '',
        unit: record.unit || '',
        qtyPerProduct: Number(entry.qtyPerProduct) || 0,
        qtyTotal,
        mrTotal: componentTotal,
        currentStock,
        shortage: lineShortage,
      })
    })
  }
  for (const section of sections.values()) {
    if (section.isDirect) {
      section.shortageQty = section.lines.every((line) => line.shortage != null)
        ? roundQty(section.lines.reduce((sum, line) => sum + (line.shortage || 0), 0))
        : null
    } else {
      section.shortageQty = section.qtyTotal
    }
  }
  return [...sections.values()].sort((a, b) => {
    if (a.isDirect !== b.isDirect) return a.isDirect ? 1 : -1
    return a.code.localeCompare(b.code) || a.name.localeCompare(b.name)
  })
}

function subAssemblyLabels(records: MaterialRequirement[]): string[] {
  const labels = new Set<string>()
  for (const record of records) {
    for (const entry of breakdownOf(record)) {
      if (!breakdownIsDirect(entry)) labels.add(breakdownLabel(entry))
    }
  }
  return [...labels]
}

function rowBreakdownLabels(row: BomRow): string[] {
  return (row.breakdown || []).map(breakdownLabel)
}

const genKey = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

const fmtDate = (d?: string | null): string => {
  if (!d) return '-'
  const dt = new Date(d)
  if (Number.isNaN(dt.getTime())) return String(d).slice(0, 10)
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function MaterialRequisitionPage() {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const [items, setItems] = useState<MaterialRequirement[]>([])
  const [routeCards, setRouteCards] = useState<RouteCard[]>([])
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editGroup, setEditGroup] = useState<MRGroup | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteGroup, setDeleteGroup] = useState<MRGroup | null>(null)
  const [header, setHeader] = useState<HeaderData>({ mrNumber: '', routeCardNo: '', workOrderBatchNumber: '', batchNumber: '', productPartNo: '', productPartName: '', quantity: '' })
  const [rows, setRows] = useState<BomRow[]>([])
  const [errors, setErrors] = useState<Errors>({})
  const [loadingBom, setLoadingBom] = useState(false)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const routeCardReqRef = useRef(0)
  const [preview, setPreview] = useState<PreviewRecord | null>(null)
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())
  const [stockMap, setStockMap] = useState<Map<string, number>>(new Map())
  const [bomQtyMap, setBomQtyMap] = useState<Map<string, number>>(new Map())

  function toggleGroup(key: string) {
    setExpandedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  useEffect(() => {
    withPickerFallback(getMaterialRequirements(), getMaterialRequirementOptions as () => Promise<MaterialRequirement[]>)
      .then((rows) => setItems(rows || []))
      .catch((err) => { toast.error('Failed to load material requisitions: ' + (err?.response?.data?.message || err?.message || 'Unknown error')); setItems([]) })
    withPickerFallback(getRouteCards(), getRouteCardOptions as () => Promise<RouteCard[]>)
      .then((rows) => setRouteCards(rows || []))
      .catch(() => setRouteCards([]))
    withPickerFallback(getStockRegister({ limit: '1000' }), getStockRegisterOptions as () => Promise<StockRegister[]>)
      .then((rows) => {
        const m = new Map<string, number>()
        for (const s of rows || []) m.set(s.partNumber, Number(s.currentStock) || 0)
        setStockMap(m)
      })
      .catch(() => setStockMap(new Map()))
    getBoms({ limit: '1000' })
      .then((res) => {
        const m = new Map<string, number>()
        for (const bom of res.data || []) {
          if (!bom.subAssemblyId || bom.subAssemblyQty == null) continue
          const productKey = String(bom.productPartNo || '').split(' - ')[0].trim().toLowerCase()
          if (!productKey) continue
          m.set(`${productKey}::${bom.subAssemblyId}`, Number(bom.subAssemblyQty) || 1)
        }
        setBomQtyMap(m)
      })
      .catch(() => setBomQtyMap(new Map()))
  }, [])

  const routeCardOpts = routeCards.map((r) => ({ value: r.routeCardNo, label: `${r.routeCardNo} - ${r.partNumberName || ''}${r.workOrderBatchNumber ? ` (${r.workOrderBatchNumber})` : ''}` }))

  const groups = useMemo<MRGroup[]>(() => {
    const map = new Map<string, MRGroup>()
    for (const r of items) {
      const key = r.mrNumber || r.id
      const existing = map.get(key)
      if (existing) existing.records.push(r)
      else map.set(key, { key, mrNumber: r.mrNumber, records: [r] })
    }
    return Array.from(map.values())
  }, [items])

  const filteredGroups = useMemo(() => {
    const q = search.toLowerCase().trim()
    return groups.filter((g) => {
      const first = g.records[0]
      const createdDate = first.createdAt || first.workOrderDate || ''
      return inDateRange(createdDate, dateFrom, dateTo) &&
        (!q ||
          g.records.some((r) =>
            (r.mrNumber || '').toLowerCase().includes(q) ||
            r.componentPartNo.toLowerCase().includes(q) ||
            (r.componentPartName || '').toLowerCase().includes(q) ||
            (r.productPartNo || '').toLowerCase().includes(q) ||
            (r.productPartName || '').toLowerCase().includes(q) ||
            (r.workOrderBatchNumber || '').toLowerCase().includes(q) ||
            ((r as any).batchNumber || '').toLowerCase().includes(q) ||
            (r.subAssemblyCode || '').toLowerCase().includes(q) ||
            (r.subAssemblyName || '').toLowerCase().includes(q) ||
            (r.subAssemblyBreakdown || []).some((entry) =>
              (entry.code || '').toLowerCase().includes(q) ||
              (entry.name || '').toLowerCase().includes(q)
            )
          ))
    })
  }, [groups, search, dateFrom, dateTo])

  const productNoFromName = useCallback((partNumberName: string | null) => {
    const first = String(partNumberName || '').split('/')[0]
    return first.trim()
  }, [])

  async function handleRouteCardChange(routeCardNo: string) {
    const reqId = ++routeCardReqRef.current
    setHeader((prev) => ({ ...prev, routeCardNo, workOrderBatchNumber: '', batchNumber: '', productPartNo: '', productPartName: '', quantity: '' }))
    setRows([])
    setErrors((prev) => { const n = { ...prev }; delete n.rows; return n })
    const rc = routeCards.find((r) => r.routeCardNo === routeCardNo)
    if (!rc) return
    const productPartNo = productNoFromName(rc.partNumberName)
    let batchNumber = ''
    let batchQty: number | null = null
    if (rc.batchId) {
      try {
        const batch = await getProductionBatch(rc.batchId)
        if (reqId !== routeCardReqRef.current) return
        batchNumber = batch?.batchNumber || ''
        batchQty = batch?.batchQuantity ? Number(batch.batchQuantity) : null
      } catch { /* ignore */ }
    }
    if (reqId !== routeCardReqRef.current) return
    setHeader((prev) => ({
      ...prev,
      workOrderBatchNumber: rc.workOrderBatchNumber || '',
      batchNumber,
      productPartNo,
      productPartName: rc.partNumberName || '',
      quantity: batchQty != null ? String(batchQty) : '',
    }))
    if (batchNumber || rc.workOrderBatchNumber) {
      const existingMr = items.find((r) =>
        (batchNumber ? r.batchNumber === batchNumber : r.workOrderBatchNumber === rc.workOrderBatchNumber) &&
        (!productPartNo || r.productPartNo === productPartNo)
      )
      if (existingMr?.mrNumber) {
        setErrors((prev) => ({
          ...prev,
          rows: `Material requisition ${existingMr.mrNumber} already exists for batch ${batchNumber || rc.workOrderBatchNumber}. Edit that MR instead of creating a duplicate.`,
        }))
        setLoadingBom(false)
        return
      }
    }
    if (!productPartNo) return
    setLoadingBom(true)
    try {
      const res = await getBoms({ productPartNo })
      if (reqId !== routeCardReqRef.current) return
      const boms: BOM[] = res.data || []
      const productionQty = Number(batchQty) || 0
      const byPart = new Map<string, BomRow>()
      for (const bom of boms) {
        const partNo = (bom.componentPartNo || '').trim()
        if (!partNo) continue
        const key = partNo.toLowerCase()
        const qtyPerProduct = Number(bom.quantityRequired) || 0
        const isSub = Boolean(bom.subAssemblyId || bom.subAssemblyCode || (bom.subAssemblyName && bom.subAssemblyName !== 'Direct'))
        const subAssemblyQty = isSub ? (bom.subAssemblyQty != null ? Number(bom.subAssemblyQty) : 1) : null
        const entry: SubAssemblyBreakdownEntry = {
          subAssemblyId: bom.subAssemblyId || null,
          code: bom.subAssemblyCode || null,
          name: isSub ? (bom.subAssemblyName || bom.subAssemblyCode || 'Sub Assy') : 'Direct',
          qtyPerProduct,
          qtyTotal: roundQty(qtyPerProduct * productionQty),
          subAssemblyQtyPerProduct: subAssemblyQty,
          subAssemblyQtyTotal: subAssemblyQty != null ? roundQty(subAssemblyQty * productionQty) : null,
        }
        const existing = byPart.get(key)
        if (!existing) {
          byPart.set(key, {
            key: genKey(),
            componentPartNo: partNo,
            componentPartName: bom.componentPartName || '',
            unit: bom.unit || '',
            quantityRequired: String(roundQty(qtyPerProduct)),
            breakdown: [entry],
            sourceQty: roundQty(qtyPerProduct),
          })
          continue
        }
        existing.quantityRequired = String(roundQty((Number(existing.quantityRequired) || 0) + qtyPerProduct))
        existing.sourceQty = roundQty((existing.sourceQty || 0) + qtyPerProduct)
        if (!existing.componentPartName && bom.componentPartName) existing.componentPartName = bom.componentPartName
        if (!existing.unit && bom.unit) existing.unit = bom.unit
        const entryKey = breakdownSectionKey(entry)
        const match = (existing.breakdown || []).find((e) => breakdownSectionKey(e) === entryKey)
        if (match) {
          match.qtyPerProduct = roundQty((Number(match.qtyPerProduct) || 0) + qtyPerProduct)
          match.qtyTotal = roundQty((Number(match.qtyTotal) || 0) + qtyPerProduct * productionQty)
          if (match.subAssemblyQtyPerProduct == null && entry.subAssemblyQtyPerProduct != null) {
            match.subAssemblyQtyPerProduct = entry.subAssemblyQtyPerProduct
            match.subAssemblyQtyTotal = entry.subAssemblyQtyTotal
          }
        } else {
          existing.breakdown = [...(existing.breakdown || []), entry]
        }
      }
      setRows([...byPart.values()])
      setErrors((prev) => {
        const n = { ...prev }
        delete n.rows
        return n
      })
      if (byPart.size === 0) setErrors((prev) => ({ ...prev, rows: `No BOM found for product ${productPartNo}` }))
    } catch {
      if (reqId !== routeCardReqRef.current) return
      setErrors((prev) => ({ ...prev, rows: 'Failed to load BOM. Check the engineering service.' }))
    } finally {
      if (reqId === routeCardReqRef.current) setLoadingBom(false)
    }
  }

  function setHeaderVal(k: keyof HeaderData, v: string) {
    setHeader((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  function setRow(key: string, patch: Partial<BomRow>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  }

  function removeRow(key: string) {
    setRows((prev) => prev.filter((r) => r.key !== key))
  }

  const batchQty = useMemo(() => {
    const v = Number(header.quantity)
    return Number.isFinite(v) ? v : 0
  }, [header.quantity])

  function validateCreate(): Errors {
    const e: Errors = {}
    if (!header.routeCardNo.trim()) e.routeCardNo = 'Route Card Number is required'
    if (!header.productPartNo.trim()) e.productPartNo = 'Select a route card to load the product'
    if (!(batchQty > 0)) e.quantity = 'Batch Quantity must be greater than 0'
    if (rows.length === 0) e.rows = 'No BOM components loaded'
    rows.forEach((r) => {
      if (!r.componentPartNo.trim()) e.rows = 'Component Part No is required for every row'
      if (!(Number(r.quantityRequired) > 0)) e.rows = 'Quantity Required must be greater than 0 for every row'
    })
    return e
  }

  async function openCreate() {
    setHeader({ mrNumber: '', routeCardNo: '', workOrderBatchNumber: '', batchNumber: '', productPartNo: '', productPartName: '', quantity: '' })
    setRows([])
    setErrors({})
    setEditGroup(null)
    setMode('create')
    setShowForm(true)
    try {
      const { mrNumber } = await getNextMrId()
      setHeader((prev) => ({ ...prev, mrNumber }))
    } catch (err: any) {
      toast.error('Failed to generate MR number: ' + (err?.response?.data?.message || err?.message || 'Unknown error'))
    }
  }

  function rowsFromRecords(records: MaterialRequirement[]): BomRow[] {
    return records.map((r) => ({
      key: genKey(),
      id: r.id,
      componentPartNo: r.componentPartNo,
      componentPartName: r.componentPartName || '',
      unit: r.unit || '',
      quantityRequired: String(r.quantityRequired),
      breakdown: breakdownOf(r),
      sourceQty: Number(r.quantityRequired) || 0,
    }))
  }

  function openView(g: MRGroup) {
    const first = g.records[0]
    setHeader({
      mrNumber: g.mrNumber || '', routeCardNo: '', workOrderBatchNumber: first.workOrderBatchNumber || '',
      batchNumber: (first as any).batchNumber || '',
      productPartNo: first.productPartNo || '', productPartName: first.productPartName || '',
      quantity: String((Number(first.quantityTotal) || 0) / (Number(first.quantityRequired) || 1)),
    })
    setRows(rowsFromRecords(g.records))
    setEditGroup(g)
    setMode('view')
    setShowForm(true)
  }

  function openEdit(g: MRGroup) {
    const first = g.records[0]
    setHeader({
      mrNumber: g.mrNumber || '', routeCardNo: '', workOrderBatchNumber: first.workOrderBatchNumber || '',
      batchNumber: (first as any).batchNumber || '',
      productPartNo: first.productPartNo || '', productPartName: first.productPartName || '',
      quantity: String((Number(first.quantityTotal) || 0) / (Number(first.quantityRequired) || 1)),
    })
    setRows(rowsFromRecords(g.records))
    setErrors({})
    setEditGroup(g)
    setMode('edit')
    setShowForm(true)
  }

  async function handleCreate() {
    if (savingRef.current) return
    const e = validateCreate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    savingRef.current = true
    setSaving(true)
    const payload = rows.map((r) => {
      const qtyPerProduct = Number(r.quantityRequired) || 0
      const quantityTotal = qtyPerProduct * batchQty
      const sourceQty = Number(r.sourceQty) || qtyPerProduct
      const factor = sourceQty > 0 ? qtyPerProduct / sourceQty : 1
      const breakdown = (r.breakdown || []).map((entry) => ({
        subAssemblyId: entry.subAssemblyId || null,
        code: entry.code || null,
        name: entry.name || 'Direct',
        qtyPerProduct: roundQty((Number(entry.qtyPerProduct) || 0) * factor),
        qtyTotal: roundQty((Number(entry.qtyPerProduct) || 0) * factor * batchQty),
        subAssemblyQtyPerProduct: entry.subAssemblyQtyPerProduct != null ? Number(entry.subAssemblyQtyPerProduct) : null,
        subAssemblyQtyTotal: entry.subAssemblyQtyPerProduct != null
          ? roundQty(Number(entry.subAssemblyQtyPerProduct) * batchQty)
          : (entry.subAssemblyQtyTotal != null ? Number(entry.subAssemblyQtyTotal) : null),
      }))
      if (breakdown.length === 0) {
        breakdown.push({
          subAssemblyId: null,
          code: null,
          name: 'Direct',
          qtyPerProduct,
          qtyTotal: quantityTotal,
          subAssemblyQtyPerProduct: null,
          subAssemblyQtyTotal: null,
        })
      }
      const subEntries = breakdown.filter((entry) => entry.subAssemblyId || (entry.name && entry.name !== 'Direct'))
      return {
        mrNumber: header.mrNumber.trim(),
        workOrderBatchNumber: header.workOrderBatchNumber.trim() || null,
        batchNumber: header.batchNumber.trim() || null,
        workOrderDate: new Date().toISOString().slice(0, 10),
        productPartNo: header.productPartNo.trim(),
        productPartName: header.productPartName.trim() || null,
        componentPartNo: r.componentPartNo.trim(),
        componentPartName: r.componentPartName.trim() || null,
        unit: r.unit.trim() || null,
        subAssemblyId: subEntries.length === 1 ? subEntries[0].subAssemblyId || null : null,
        subAssemblyCode: subEntries.length === 1
          ? subEntries[0].code || null
          : subEntries.map((entry) => entry.code).filter(Boolean).join(', ') || null,
        subAssemblyName: subEntries.length === 1
          ? subEntries[0].name || null
          : subEntries.map((entry) => entry.name).filter(Boolean).join(', ') || 'Direct',
        subAssemblyBreakdown: breakdown,
        quantityRequired: qtyPerProduct,
        quantityTotal,
      }
    })
    try {
      const created = await createMaterialRequirements(payload)
      setItems(await withPickerFallback(getMaterialRequirements(), getMaterialRequirementOptions as () => Promise<MaterialRequirement[]>))
      setShowForm(false)
      setPreview(buildPreview(payload.map((p, i) => ({ ...(created[i] || {}), ...p })), true))
      toast.success('Material requisition created')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to create material requisition')
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  async function handleEditSave() {
    if (savingRef.current) return
    const e: Errors = {}
    if (!(batchQty > 0)) e.quantity = 'Batch Quantity must be greater than 0'
    rows.forEach((r) => {
      if (!r.componentPartNo.trim()) e.rows = 'Component Part No is required for every row'
      if (!(Number(r.quantityRequired) > 0)) e.rows = 'Quantity Required must be greater than 0 for every row'
    })
    setErrors(e)
    if (Object.keys(e).length > 0) return
    savingRef.current = true
    setSaving(true)
    const base = {
      mrNumber: header.mrNumber.trim(),
      workOrderBatchNumber: header.workOrderBatchNumber.trim() || null,
      batchNumber: header.batchNumber.trim() || null,
      productPartNo: header.productPartNo.trim() || null,
      productPartName: header.productPartName.trim() || null,
    }
    try {
      await Promise.all(rows.map((r) => {
        if (!r.id) return Promise.resolve(undefined)
        const qtyPerProduct = Number(r.quantityRequired) || 0
        const quantityTotal = qtyPerProduct * batchQty
        const sourceQty = Number(r.sourceQty) || qtyPerProduct
        const factor = sourceQty > 0 ? qtyPerProduct / sourceQty : 1
        const breakdown = (r.breakdown || []).map((entry) => ({
          subAssemblyId: entry.subAssemblyId || null,
          code: entry.code || null,
          name: entry.name || 'Direct',
          qtyPerProduct: roundQty((Number(entry.qtyPerProduct) || 0) * factor),
          qtyTotal: roundQty((Number(entry.qtyPerProduct) || 0) * factor * batchQty),
          subAssemblyQtyPerProduct: entry.subAssemblyQtyPerProduct != null ? Number(entry.subAssemblyQtyPerProduct) : null,
          subAssemblyQtyTotal: entry.subAssemblyQtyPerProduct != null
            ? roundQty(Number(entry.subAssemblyQtyPerProduct) * batchQty)
            : (entry.subAssemblyQtyTotal != null ? Number(entry.subAssemblyQtyTotal) : null),
        }))
        if (breakdown.length === 0) {
          breakdown.push({ subAssemblyId: null, code: null, name: 'Direct', qtyPerProduct, qtyTotal: quantityTotal, subAssemblyQtyPerProduct: null, subAssemblyQtyTotal: null })
        }
        const subEntries = breakdown.filter((entry) => entry.subAssemblyId || (entry.name && entry.name !== 'Direct'))
        return updateMaterialRequirement(r.id, {
          ...base,
          componentPartNo: r.componentPartNo.trim(),
          componentPartName: r.componentPartName.trim() || null,
          unit: r.unit.trim() || null,
          subAssemblyId: subEntries.length === 1 ? subEntries[0].subAssemblyId || null : null,
          subAssemblyCode: subEntries.length === 1
            ? subEntries[0].code || null
            : subEntries.map((entry) => entry.code).filter(Boolean).join(', ') || null,
          subAssemblyName: subEntries.length === 1
            ? subEntries[0].name || null
            : subEntries.map((entry) => entry.name).filter(Boolean).join(', ') || 'Direct',
          subAssemblyBreakdown: breakdown,
          quantityRequired: qtyPerProduct,
          quantityTotal,
        })
      }))
      setItems(await withPickerFallback(getMaterialRequirements(), getMaterialRequirementOptions as () => Promise<MaterialRequirement[]>))
      setShowForm(false)
      toast.success('Material requisition updated')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to update material requisition')
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteGroup) return
    try {
      await Promise.all(deleteGroup.records.map((r) => deleteMaterialRequirement(r.id)))
      setItems((prev) => prev.filter((r) => !deleteGroup.records.some((d) => d.id === r.id)))
      setDeleteGroup(null)
      toast.success('Material requisition deleted')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete material requisition')
    }
  }

  function buildPreview(records: MaterialRequirement[], created = false): PreviewRecord {
    const first = records[0]
    const qty = created ? batchQty : (Number(first?.quantityTotal) || 0) / (Number(first?.quantityRequired) || 1)
    const sections = buildMrSections(records, stockMap, bomQtyMap)
    return {
      mrNumber: first?.mrNumber || header.mrNumber || '-',
      date: new Date().toLocaleDateString(),
      routeCardNo: created ? header.routeCardNo : '-',
      workOrderBatchNumber: first?.workOrderBatchNumber || '-',
      productPartNo: first?.productPartNo || '-',
      productPartName: first?.productPartName || '-',
      quantity: Number.isFinite(qty) ? qty : null,
      sections,
    }
  }

  function sectionLabel(section: MRDetailSection): string {
    return section.isDirect
      ? 'Direct (Product Level)'
      : `${section.code}${section.name ? ` - ${section.name}` : ''}`
  }

  function handlePrint(r: PreviewRecord) {
    const w = window.open('', '_blank', 'width=980,height=680')
    if (!w) return
    const subSections = r.sections.filter((section) => !section.isDirect)
    const directSections = r.sections.filter((section) => section.isDirect)
    const subRows = subSections.map((section) => `<tr>
        <td>${sectionLabel(section)}</td>
        <td style="text-align:right">${fmtQty(section.qtyTotal)}</td>
        <td style="text-align:right${section.shortageQty != null && section.shortageQty > 0 ? ';color:#c0392b;font-weight:600' : ''}">${section.shortageQty != null ? fmtQty(section.shortageQty) : '-'}</td>
      </tr>`).join('')
    const directRows = directSections.flatMap((section) => section.lines.map((line) => `<tr>
        <td>Direct (Product Level)</td>
        <td>${line.componentPartNo}</td>
        <td>${line.componentPartName || '-'}</td>
        <td>${line.unit || '-'}</td>
        <td style="text-align:right">${line.qtyPerProduct != null ? fmtQty(line.qtyPerProduct) : '-'}</td>
        <td style="text-align:right">${line.qtyTotal != null ? fmtQty(line.qtyTotal) : '-'}</td>
        <td style="text-align:right">${line.mrTotal != null ? fmtQty(line.mrTotal) : '-'}</td>
        <td style="text-align:right">${line.currentStock != null ? fmtQty(line.currentStock) : '-'}</td>
        <td style="text-align:right${line.shortage != null && line.shortage > 0 ? ';color:#c0392b;font-weight:600' : ''}">${line.shortage != null ? fmtQty(line.shortage) : '-'}</td>
      </tr>`)).join('')
    w.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Material Requisition - ${r.mrNumber}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; padding: 24px; color: #111; }
    h1 { font-size: 18px; margin: 0 0 4px; }
    .sub { color: #555; font-size: 12px; margin-bottom: 18px; }
    .meta { display: flex; flex-wrap: wrap; gap: 10px 40px; font-size: 13px; margin-bottom: 20px; }
    .meta b { font-weight: 600; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #999; padding: 7px 8px; text-align: left; }
    th { background: #f0f0f0; }
    h2 { font-size: 13px; margin: 20px 0 8px; color: #444; text-transform: uppercase; letter-spacing: .04em; }
    .sign { display: flex; justify-content: space-between; margin-top: 60px; font-size: 13px; }
    .sign div { width: 30%; }
    .sign .line { border-top: 1px solid #333; margin-top: 32px; text-align: center; padding-top: 6px; }
  </style>
</head>
<body>
  <h1>Material Requisition</h1>
  <div class="sub">Material Requisition Slip</div>
  <div class="meta">
    <div><b>MR Number:</b> ${r.mrNumber}</div>
    <div><b>Date:</b> ${r.date}</div>
    <div><b>Route Card No:</b> ${r.routeCardNo}</div>
    <div><b>Work Order Batch:</b> ${r.workOrderBatchNumber}</div>
    <div><b>Product Part No:</b> ${r.productPartNo}</div>
    <div><b>Product Part Name:</b> ${r.productPartName}</div>
    ${r.quantity != null ? `<div><b>Batch Quantity:</b> ${fmtQty(r.quantity)}</div>` : ''}
  </div>
  ${subRows ? `<h2>Sub Assemblies</h2>
  <table>
    <thead><tr><th>Sub Assembly</th><th style="text-align:right">Required Qty</th><th style="text-align:right">Shortage Qty</th></tr></thead>
    <tbody>${subRows}</tbody>
  </table>` : ''}
  ${directRows ? `<h2>Direct Raw Materials (Product Level)</h2>
  <table>
    <thead><tr><th>Sub Assembly</th><th>Component Part No</th><th>Component Name</th><th>Unit</th><th style="text-align:right">Qty / Product</th><th style="text-align:right">Qty Total</th><th style="text-align:right">MR Total</th><th style="text-align:right">Current Stock</th><th style="text-align:right">Shortage Qty</th></tr></thead>
    <tbody>${directRows}</tbody>
  </table>` : ''}
  <div class="sign">
    <div class="line">Prepared By</div>
    <div class="line">Approved By</div>
    <div class="line">Store In-charge</div>
  </div>
</body>
</html>`)
    w.document.close()
    w.focus()
    setTimeout(() => w.print(), 300)
  }

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(filteredGroups.length / pageSize)))
  const paged = filteredGroups.slice((safePage - 1) * pageSize, safePage * pageSize)

  function renderMrSectionTables(records: MaterialRequirement[]) {
    const sections = buildMrSections(records, stockMap, bomQtyMap)
    if (sections.length === 0) {
      return <p className="text-xs text-text-muted py-3 text-center">No components.</p>
    }
    return (
      <div className="space-y-3">
        {sections.map((section) => (
          <div key={section.key} className="rounded-lg border border-border overflow-hidden bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-surface-muted border-b border-border">
              <div className="flex items-center gap-2">
                {section.isDirect ? <Boxes className="w-3.5 h-3.5 text-text-muted" /> : <Layers className="w-3.5 h-3.5 text-primary" />}
                <span className="text-xs font-semibold text-text-primary">
                  {section.isDirect ? 'Direct Raw Materials (Product Level)' : sectionLabel(section)}
                </span>
                {section.isDirect && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium">
                    {section.lines.length} component{section.lines.length !== 1 ? 's' : ''}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[10px] text-text-muted">
                <span>Required Qty: <span className="font-semibold text-text-primary">{fmtQty(section.qtyTotal)}</span></span>
                <span>
                  Shortage Qty: <span className={`font-semibold ${section.shortageQty != null && section.shortageQty > 0 ? 'text-error' : 'text-text-muted'}`}>
                    {section.shortageQty != null ? fmtQty(section.shortageQty) : '-'}
                  </span>
                </span>
              </div>
            </div>
            {section.isDirect && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 z-10 bg-surface"><tr className="border-b border-border">
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Component No</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Component Name</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                    <th className="px-3 py-2 text-right font-medium text-text-muted">Qty / Product</th>
                    <th className="px-3 py-2 text-right font-medium text-text-muted">Qty Total</th>
                    <th className="px-3 py-2 text-right font-medium text-text-muted">MR Total</th>
                    <th className="px-3 py-2 text-right font-medium text-text-muted">Stock</th>
                    <th className="px-3 py-2 text-right font-medium text-text-muted">Shortage</th>
                  </tr></thead>
                  <tbody className="divide-y divide-border">
                    {section.lines.map((line) => (
                      <tr key={line.key} className="hover:bg-sidebar-hover/40">
                        <td className="px-3 py-2 text-text-primary font-medium whitespace-nowrap">{line.componentPartNo}</td>
                        <td className="px-3 py-2 text-text-muted">{line.componentPartName || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{line.unit || '-'}</td>
                        <td className="px-3 py-2 text-right text-text-muted">{fmtQty(line.qtyPerProduct)}</td>
                        <td className="px-3 py-2 text-right text-text-primary font-medium">{fmtQty(line.qtyTotal)}</td>
                        <td className="px-3 py-2 text-right text-text-muted">{fmtQty(line.mrTotal)}</td>
                        <td className="px-3 py-2 text-right text-text-primary">{line.currentStock != null ? fmtQty(line.currentStock) : '-'}</td>
                        <td className={`px-3 py-2 text-right font-medium ${line.shortage != null && line.shortage > 0 ? 'text-error' : 'text-text-muted'}`}>
                          {line.shortage != null ? fmtQty(line.shortage) : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-border bg-surface-muted">
                      <td colSpan={4} className="px-3 py-2 text-[10px] font-semibold text-text-muted uppercase tracking-wide">Direct Total</td>
                      <td className="px-3 py-2 text-right text-text-primary font-semibold">{fmtQty(section.qtyTotal)}</td>
                      <td colSpan={3} className="px-3 py-2"></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Production</span><span>/</span><span className="text-text-primary font-medium">{getName('material_requisition')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('material_requisition')}</h1><p className="text-sm text-text-muted mt-0.5">Material required for production work orders</p></div>
            {can('MATERIAL_REQUIREMENTS_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search by MR, part, product, work order..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo('') }}
            count={filteredGroups.length}
          />

          {filteredGroups.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching requisitions found' : 'No records yet. Click "Create New" to add a material requisition.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 w-8"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">MR Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Created</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Work Order / Batch</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Sub Assemblies</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Components</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Total Required</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((g) => {
                    const first = g.records[0]
                    const open = expandedKeys.has(g.key)
                    const subLabels = subAssemblyLabels(g.records)
                    const totalRequired = g.records.reduce((s, r) => s + (Number(r.quantityTotal) || 0), 0)
                    return (
                      <Fragment key={g.key}>
                      <tr className={`transition-colors cursor-pointer ${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`} onClick={() => toggleGroup(g.key)}>
                        <td className="px-3 py-2">
                          <button onClick={(e) => { e.stopPropagation(); toggleGroup(g.key) }} className="p-1 text-text-muted hover:text-primary rounded"><ChevronDown className={`w-4 h-4 transition-transform ${open ? '' : '-rotate-90'}`} /></button>
                        </td>
                        <td className="px-3 py-2 text-text-primary font-medium whitespace-nowrap">{g.mrNumber || '-'}</td>
                        <td className="px-3 py-2 text-text-muted whitespace-nowrap">{fmtDate(first.createdAt)}</td>
                        <td className="px-3 py-2">
                          <span className="block text-text-primary font-medium">{first.productPartNo || '-'}</span>
                          <span className="block text-[10px] text-text-muted">{first.productPartName || ''}</span>
                        </td>
                        <td className="px-3 py-2">
                          <span className="block text-text-primary">{first.workOrderBatchNumber || '-'}</span>
                          <span className="block text-[10px] text-text-muted">{first.batchNumber || 'No batch linked'}</span>
                        </td>
                        <td className="px-3 py-2">
                          {subLabels.length === 0 ? (
                            <span className="text-[10px] text-text-muted">Direct only</span>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1 max-w-[240px]">
                              {subLabels.slice(0, 2).map((label) => (
                                <span key={label} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium">
                                  <Layers className="w-2.5 h-2.5" />{label}
                                </span>
                              ))}
                              {subLabels.length > 2 && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-sidebar-hover text-text-muted text-[10px] font-medium">+{subLabels.length - 2} more</span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium">
                            {g.records.length} component{g.records.length !== 1 ? 's' : ''}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right text-text-primary font-semibold whitespace-nowrap">{fmtQty(totalRequired)}</td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={(e) => { e.stopPropagation(); openView(g) }} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="View"><Eye className="w-3.5 h-3.5" /></button>
                            {can('MATERIAL_REQUIREMENTS_CREATE') && (
                              <button onClick={(e) => { e.stopPropagation(); openEdit(g) }} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Edit"><Pencil className="w-3.5 h-3.5" /></button>
                            )}
                            {can('MATERIAL_REQUIREMENTS_CREATE') && (
                              <button onClick={(e) => { e.stopPropagation(); setDeleteGroup(g) }} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover" title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {open && (
                        <tr>
                          <td colSpan={9} className="px-6 py-3 bg-surface-muted">
                            {renderMrSectionTables(g.records)}
                          </td>
                        </tr>
                      )}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          <Pagination total={filteredGroups.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} /></>
          )}
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={mode === 'create' ? 'Add Material Requisition' : mode === 'edit' ? `Edit Material Requisition - ${header.mrNumber}` : `View Material Requisition - ${header.mrNumber}`}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode === 'view' ? (
              <Button onClick={() => editGroup && handlePrint(buildPreview(editGroup.records))}><Printer className="w-4 h-4 mr-1" />Print</Button>
            ) : mode === 'edit' ? (
              <Button onClick={handleEditSave} disabled={saving}>{saving ? 'Saving...' : 'Update'}</Button>
            ) : (
              <Button onClick={handleCreate} disabled={saving}>{saving ? 'Creating...' : 'Create & Print'}</Button>
            )}
          </div>
        }
      >
        {mode === 'create' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Input id="mrMrNumber" label="MR Number" value={header.mrNumber} disabled />
              <div className="col-span-2">
                <SearchableSelect
                  id="mrRouteCard"
                  label="Route Card Number *"
                  placeholder={routeCards.length > 0 ? 'Type at least 1 letter to search route cards...' : 'No route cards yet'}
                  options={routeCardOpts}
                  value={header.routeCardNo}
                  onChange={handleRouteCardChange}
                  error={errors.routeCardNo}
                  maxResults={20}
                />
              </div>
              <Input id="mrWoBatch" label="Work Order Batch Number" value={header.workOrderBatchNumber} disabled />
              <Input id="mrBatchNumber" label="Batch Number" value={header.batchNumber} disabled placeholder={header.batchNumber ? '' : 'No batch linked'} />
              <Input id="mrBatchQty" label="Batch Quantity" type="number" placeholder="Auto from batch" value={header.quantity} onChange={(e) => setHeaderVal('quantity', e.target.value)} error={errors.quantity} />
              <div className="col-span-2">
                <Input id="mrProductPartNo" label="Product Part No (from Route Card)" value={header.productPartNo} disabled error={errors.productPartNo} />
              </div>
              <div className="col-span-2">
                <Input id="mrProductPartName" label="Product Part Name" value={header.productPartName} disabled />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-[11px] font-medium text-text-muted">BOM Components ({rows.length})</label>
                {rows.length > 0 && <span className="text-[11px] text-text-muted">Qty Total = Qty Required &times; Batch Quantity</span>}
              </div>
              {loadingBom && <p className="text-xs text-text-muted py-4 text-center">Loading BOM...</p>}
              {!loadingBom && rows.length === 0 && !errors.rows && (
                <p className="text-xs text-text-muted py-4 text-center border border-dashed border-border rounded-lg bg-surface-muted">Select a route card — all BOM components for its product will load here.</p>
              )}
              {errors.rows && <p className="text-xs text-error mb-2">{errors.rows}</p>}
              {rows.length > 0 && (
                <div className="overflow-x-auto border border-border rounded-lg">
                  <table className="w-full text-xs">
                    <thead><tr className="border-b border-border bg-surface">
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Component Part No</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Component Name</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Sub Assembly Attribution</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Qty / Product</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Qty Total</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted"></th>
                    </tr></thead>
                    <tbody className="divide-y divide-border">
                      {rows.map((r) => (
                        <tr key={r.key}>
                          <td className="px-3 py-2 text-text-primary font-medium">{r.componentPartNo}</td>
                          <td className="px-3 py-2 text-text-muted">{r.componentPartName || '-'}</td>
                          <td className="px-3 py-2 text-text-muted">{r.unit || '-'}</td>
                          <td className="px-3 py-2">
                            {rowBreakdownLabels(r).length === 0 ? (
                              <span className="text-[10px] text-text-muted">Direct</span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {rowBreakdownLabels(r).map((label) => (
                                  <span key={label} className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${label === 'Direct' ? 'bg-sidebar-hover text-text-muted' : 'bg-primary/10 text-primary'}`}>
                                    {label}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <input type="number" min="0" className="w-28 rounded-lg border border-border bg-surface px-2 py-1 text-sm text-text-primary focus:border-primary focus:ring-1 focus:ring-primary" value={r.quantityRequired} onChange={(e) => setRow(r.key, { quantityRequired: e.target.value })} />
                          </td>
                          <td className="px-3 py-2 text-text-primary font-medium">{fmtQty((Number(r.quantityRequired) || 0) * batchQty)}</td>
                          <td className="px-3 py-2 text-right">
                            <button onClick={() => removeRow(r.key)} className="p-1 text-text-muted hover:text-error rounded hover:bg-sidebar-hover" title="Remove component"><X className="w-3.5 h-3.5" /></button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Input id="mrMrNumber" label="MR Number" value={header.mrNumber} onChange={(e) => setHeaderVal('mrNumber', e.target.value)} error={errors.mrNumber} disabled={mode === 'view'} />
              <Input id="mrWoBatch" label="Work Order Batch Number" value={header.workOrderBatchNumber} disabled />
              <Input id="mrBatchNumber2" label="Batch Number" value={header.batchNumber} disabled />
              <Input id="mrBatchQty" label="Batch Quantity" type="number" value={header.quantity} onChange={(e) => setHeaderVal('quantity', e.target.value)} disabled={mode === 'view'} error={errors.quantity} />
              <div className="col-span-2">
                <Input id="mrProductPartNo" label="Product Part No" value={header.productPartNo} disabled />
              </div>
              <div className="col-span-2">
                <Input id="mrProductPartName" label="Product Part Name" value={header.productPartName} disabled />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-[11px] font-medium text-text-muted">Components ({editGroup?.records.length || 0})</label>
                {mode === 'edit' && (
                  <span className="text-[10px] text-text-muted">One row per component. Attribution is read-only; changing Qty / Product scales the Sub Assembly breakdown.</span>
                )}
              </div>
              {errors.rows && <p className="text-xs text-error mb-2">{errors.rows}</p>}
              {mode === 'view' && editGroup ? (
                renderMrSectionTables(editGroup.records)
              ) : (
                <div className="overflow-x-auto border border-border rounded-lg">
                  <table className="w-full text-xs">
                    <thead><tr className="border-b border-border bg-surface">
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Component Part No</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Component Name</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Sub Assembly Attribution</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">Qty / Product</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">Qty Total</th>
                    </tr></thead>
                    <tbody className="divide-y divide-border">
                      {rows.map((r) => (
                        <tr key={r.key}>
                          <td className="px-3 py-2 text-text-primary font-medium">{r.componentPartNo}</td>
                          <td className="px-3 py-2 text-text-muted">{r.componentPartName || '-'}</td>
                          <td className="px-3 py-2 text-text-muted">{r.unit || '-'}</td>
                          <td className="px-3 py-2">
                            {rowBreakdownLabels(r).length === 0 ? (
                              <span className="text-[10px] text-text-muted">Direct</span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {rowBreakdownLabels(r).map((label) => (
                                  <span key={label} className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${label === 'Direct' ? 'bg-sidebar-hover text-text-muted' : 'bg-primary/10 text-primary'}`}>
                                    {label}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <input type="number" min="0" className="w-28 rounded-lg border border-border bg-surface px-2 py-1 text-sm text-text-primary focus:border-primary focus:ring-1 focus:ring-primary" value={r.quantityRequired} onChange={(e) => setRow(r.key, { quantityRequired: e.target.value })} />
                          </td>
                          <td className="px-3 py-2 text-right text-text-primary font-medium">{fmtQty((Number(r.quantityRequired) || 0) * batchQty)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </SlidePanel>

      <Modal open={!!preview} onClose={() => setPreview(null)} title={`Material Requisition Preview - ${preview?.mrNumber || ''}`} size="lg" footer={
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setPreview(null)}>Close</Button>
          <Button onClick={() => preview && handlePrint(preview)}><Printer className="w-4 h-4 mr-1" />Print</Button>
        </div>
      }>
        {preview && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
              <div className="text-text-primary"><span className="text-text-muted">MR Number:</span> {preview.mrNumber}</div>
              <div className="text-text-primary"><span className="text-text-muted">Date:</span> {preview.date}</div>
              <div className="text-text-primary"><span className="text-text-muted">Route Card No:</span> {preview.routeCardNo}</div>
              <div className="text-text-primary"><span className="text-text-muted">Work Order Batch:</span> {preview.workOrderBatchNumber}</div>
              <div className="text-text-primary"><span className="text-text-muted">Batch Number:</span> {header.batchNumber || '-'}</div>
              <div className="text-text-primary"><span className="text-text-muted">Product Part No:</span> {preview.productPartNo}</div>
              <div className="text-text-primary"><span className="text-text-muted">Product Part Name:</span> {preview.productPartName}</div>
              {preview.quantity != null && <div className="text-text-primary"><span className="text-text-muted">Batch Quantity:</span> {fmtQty(preview.quantity)}</div>}
            </div>
            {preview.sections.some((section) => !section.isDirect) && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-text-muted uppercase tracking-wide">Sub Assemblies</p>
                <div className="overflow-x-auto border border-border rounded-lg">
                  <table className="w-full text-xs">
                    <thead><tr className="border-b border-border bg-background/50">
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Sub Assembly</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">Required Qty</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">Shortage Qty</th>
                    </tr></thead>
                    <tbody className="divide-y divide-border">
                      {preview.sections.filter((section) => !section.isDirect).map((section) => (
                        <tr key={section.key}>
                          <td className="px-3 py-2 text-text-primary font-medium">{sectionLabel(section)}</td>
                          <td className="px-3 py-2 text-right text-text-primary font-medium">{fmtQty(section.qtyTotal)}</td>
                          <td className={`px-3 py-2 text-right font-medium ${section.shortageQty != null && section.shortageQty > 0 ? 'text-error' : 'text-text-muted'}`}>
                            {section.shortageQty != null ? fmtQty(section.shortageQty) : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {preview.sections.some((section) => section.isDirect) && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-text-muted uppercase tracking-wide">Direct Raw Materials (Product Level)</p>
                <div className="overflow-x-auto border border-border rounded-lg">
                  <table className="w-full text-xs">
                    <thead><tr className="border-b border-border bg-background/50">
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Sub Assembly</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Component Part No</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Component Name</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">Qty / Product</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">Qty Total</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">MR Total</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">Current Stock</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">Shortage Qty</th>
                    </tr></thead>
                    <tbody className="divide-y divide-border">
                      {preview.sections.filter((section) => section.isDirect).flatMap((section) => section.lines.map((line) => (
                        <tr key={line.key}>
                          <td className="px-3 py-2 text-text-muted">Direct (Product Level)</td>
                          <td className="px-3 py-2 text-text-primary">{line.componentPartNo}</td>
                          <td className="px-3 py-2 text-text-muted">{line.componentPartName || '-'}</td>
                          <td className="px-3 py-2 text-text-muted">{line.unit || '-'}</td>
                          <td className="px-3 py-2 text-right text-text-muted">{fmtQty(line.qtyPerProduct)}</td>
                          <td className="px-3 py-2 text-right text-text-primary font-medium">{fmtQty(line.qtyTotal)}</td>
                          <td className="px-3 py-2 text-right text-text-muted">{fmtQty(line.mrTotal)}</td>
                          <td className="px-3 py-2 text-right text-text-primary font-medium">{line.currentStock != null ? fmtQty(line.currentStock) : '-'}</td>
                          <td className={`px-3 py-2 text-right font-medium ${line.shortage != null && line.shortage > 0 ? 'text-error' : 'text-text-muted'}`}>{line.shortage != null ? fmtQty(line.shortage) : '-'}</td>
                        </tr>
                      )))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal open={!!deleteGroup} onClose={() => setDeleteGroup(null)} title="Delete Material Requisition" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteGroup(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete {deleteGroup?.records.length} component{deleteGroup && deleteGroup.records.length !== 1 ? 's' : ''} under {deleteGroup?.mrNumber}? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}