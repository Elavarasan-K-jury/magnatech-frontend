'use client'

import { docNoFooterHtml } from '@/lib/documentSeries'

import { useState, useMemo, useEffect, useCallback, Fragment, useRef } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { UnitSelect } from '@/components/ui/UnitSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useAuthStore } from '@/store/authStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { Eye, Plus, Pencil, Trash2, X, ChevronDown, Printer, Layers, RefreshCw, Lock, RotateCcw, Search, FileDown, Upload, AlertTriangle } from 'lucide-react'
import { toast } from '@/components/ui/Toast'
import { inDateRange, resolveFileUrl } from '@/lib/utils'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { getCompany, getSubAssemblies, getPartOptions } from '@/lib/api'
import type { BOM, Company, SubAssembly, SubAssemblyMaterial } from '@/types'

interface BomLine {
  id?: string
  key: string
  componentPartId: string
  componentPartNo: string
  componentPartName: string
  revision: string
  quantityRequired: number | null
  unit: string
  make: string
  manufacturingNo: string
  imported?: boolean
  importMissing?: boolean
}

interface SubAssyLine {
  id?: string
  key: string
  componentPartId: string
  componentPartNo: string
  componentPartName: string
  revision: string
  unitQty: number
  quantityRequired: number
  unit: string
}

interface BomSubAssy {
  key: string
  subAssemblyId: string
  code: string
  name: string
  qtyPerProduct: number | null
  lines: SubAssyLine[]
  originalLineIds: string[]
  masterMaterials: SubAssemblyMaterial[]
  sequenceNo: number
}

interface FormData {
  productPartId: string
  productPartNo: string
  productPartType: string
  revision: string
  lines: BomLine[]
  subAssemblies: BomSubAssy[]
}

interface GroupSubAssy {
  subAssemblyId: string
  code: string
  name: string
  qtyPerProduct: number
  items: BOM[]
  totalItems?: number
  sequenceNo: number
}

type Errors = Record<string, string>

const genKey = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

function errorMessage(err: unknown, fallback: string) {
  const error = err as { response?: { data?: { message?: string } }; message?: string }
  return error?.response?.data?.message || error?.message || fallback
}

const toQty = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : parseFloat(String(v))
  return Number.isFinite(n) ? n : null
}

const roundQty = (v: number): number => Math.round((Number.isFinite(v) ? v : 0) * 10000) / 10000

const fmtList = (v: unknown): string =>
  Array.isArray(v) ? v.filter(Boolean).join(', ') : typeof v === 'string' ? v : ''

const emptyLine = (): BomLine => ({
  key: genKey(),
  componentPartId: '', componentPartNo: '', componentPartName: '',
  revision: '', quantityRequired: null, unit: '', make: '', manufacturingNo: '',
})

const emptyForm = (): FormData => ({
  productPartId: '', productPartNo: '', productPartType: 'product', revision: '',
  lines: [emptyLine()],
  subAssemblies: [],
})

const BOM_RM_CSV_HEADERS = ['Part No', 'Quantity Required']

const BOM_RM_CSV_SAMPLE = [
  BOM_RM_CSV_HEADERS.join(','),
  'RM-AL6061,4',
  'RM-SS304,2',
  'RM-BEARING-6204,8',
].join('\n')

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cur += '"'; i++ } else { inQuotes = false }
      } else cur += ch
    } else if (ch === '"') inQuotes = true
    else if (ch === ',') { row.push(cur); cur = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cur); rows.push(row); row = []; cur = ''
    } else cur += ch
  }
  if (cur.length || row.length) { row.push(cur); rows.push(row) }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

const BOM_DRAFT_VERSION = 1
const BOM_DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

interface BomDraft {
  version: number
  savedAt: number
  form: FormData
}

function createBomDraftKey(userId?: string | null, plantId?: string | null) {
  return `bom:create-draft:v${BOM_DRAFT_VERSION}:${userId || 'anon'}:${plantId || 'none'}`
}

function hasDraftContent(form: FormData) {
  return Boolean(
    form.productPartId ||
    form.productPartNo ||
    form.revision ||
    form.subAssemblies.length ||
    form.lines.some((line) => line.componentPartId || line.componentPartNo || line.quantityRequired != null || line.unit)
  )
}

function readBomDraft(key: string): FormData | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<BomDraft>
    const age = parsed.savedAt ? Date.now() - parsed.savedAt : null
    const form = parsed.form
    const valid =
      parsed.version === BOM_DRAFT_VERSION &&
      age !== null &&
      age <= BOM_DRAFT_MAX_AGE_MS &&
      !!form &&
      Array.isArray(form.lines) &&
      Array.isArray(form.subAssemblies) &&
      hasDraftContent(form)
    if (!valid) {
      window.localStorage.removeItem(key)
      return null
    }
    return form
  } catch {
    window.localStorage.removeItem(key)
    return null
  }
}

function writeBomDraft(key: string, form: FormData) {
  if (typeof window === 'undefined') return
  try {
    if (!hasDraftContent(form)) {
      window.localStorage.removeItem(key)
      return
    }
    const draft: BomDraft = { version: BOM_DRAFT_VERSION, savedAt: Date.now(), form }
    window.localStorage.setItem(key, JSON.stringify(draft))
  } catch {
    return
  }
}

function clearBomDraft(key: string) {
  if (typeof window === 'undefined') return
  window.localStorage.removeItem(key)
}

export default function BOMPage() {
  const can = useAuthStore((s) => s.can)
  const userId = useAuthStore((s) => s.user?.id)
  const activePlantId = useAuthStore((s) => s.activePlantId)
  const draftKey = useMemo(() => createBomDraftKey(userId, activePlantId), [userId, activePlantId])
  const { getName } = useFeatureNames()
  const { products, parts, boms, addBOM, updateBOM, activateBOMRevision, deleteBOM, fetchProducts, fetchParts, fetchAllBoms } = useEngineeringStore()
  const [companyData, setCompanyData] = useState<Company | null>(null)
  useEffect(() => {
    fetchProducts({ limit: '200' }); fetchParts({ limit: '200' }); fetchAllBoms({ includeInactive: 'true' })
    getCompany().then((c) => setCompanyData(c)).catch(() => {})
  }, [fetchAllBoms, fetchParts, fetchProducts])

  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [activateItem, setActivateItem] = useState<BOM | null>(null)
  const [activating, setActivating] = useState(false)
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())
  const [accordionSearch, setAccordionSearch] = useState<Record<string, string>>({})
  const [groupEditIds, setGroupEditIds] = useState<string[]>([])
  const [form, setForm] = useState<FormData>(emptyForm())
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [bomImport, setBomImport] = useState<{ fileName: string; rows: { partNo: string; quantity: number }[] } | null>(null)
  const [bomImportError, setBomImportError] = useState('')
  const [importing, setImporting] = useState(false)
  const [missingRmConfirm, setMissingRmConfirm] = useState<{ matched: number; missing: string[] } | null>(null)
  const importFileRef = useRef<HTMLInputElement | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [productSubAssemblies, setProductSubAssemblies] = useState<SubAssembly[]>([])
  const [subAssyProductId, setSubAssyProductId] = useState('')
  const [loadingSubAssys, setLoadingSubAssys] = useState(false)
  const [subAssyPick, setSubAssyPick] = useState('')
  const subAssyReqRef = useRef(0)

  const productOpts = useMemo(() => {
    const opts = products.filter((p) => p.status !== 'Inactive').map((p) => ({ value: p.id, label: `${p.productNo}${p.internalPn ? ` · ${p.internalPn}` : ''} - ${p.name}` }))
    if (form.productPartId && !opts.some((o) => o.value === form.productPartId)) {
      const p = products.find((x) => x.id === form.productPartId)
      opts.push({ value: form.productPartId, label: p ? `${p.productNo}${p.internalPn ? ` · ${p.internalPn}` : ''} - ${p.name}` : (form.productPartNo || form.productPartId) })
    }
    return opts
  }, [products, form.productPartId, form.productPartNo])

  const partOpts = useMemo(() => {
    const opts = parts.map((p) => ({ value: p.id, label: `${p.partNo} - ${p.name}` }))
    for (const line of form.lines) {
      if (line.componentPartId && !opts.some((o) => o.value === line.componentPartId)) {
        const p = parts.find((x) => x.id === line.componentPartId)
        const label = p
          ? `${p.partNo} - ${p.name}`
          : `${line.componentPartNo || ''}${line.componentPartName ? ` - ${line.componentPartName}` : ''}`.trim() || line.componentPartId
        opts.push({ value: line.componentPartId, label })
      }
    }
    return opts
  }, [parts, form.lines])

  const availableSubAssyOpts = useMemo(() => {
    const added = new Set(form.subAssemblies.map((s) => s.subAssemblyId))
    return productSubAssemblies
      .filter((s) => s.status !== 'Inactive' && !added.has(s.id))
      .map((s) => ({ value: s.id, label: `${s.code} - ${s.name}${s.revision ? ` · Rev ${s.revision}` : ''}` }))
  }, [productSubAssemblies, form.subAssemblies])

  const productInfo = useCallback((bom: BOM) => {
    const product = products.find((p) => String(p.id) === String(bom.productPartId))
    const raw = String(bom.productPartNo || '').trim()
    const [fallbackNo, ...fallbackName] = raw.split(' - ')
    return {
      productNo: product?.productNo || fallbackNo || '-',
      internalPn: product?.internalPn || '-',
      name: product?.name || fallbackName.join(' - ') || '-',
    }
  }, [products])

  function bomGroupKey(bom: BOM) {
    return `${bom.productPartId || bom.productPartNo || 'unknown'}||${bom.revision || ''}`
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return boms.filter(
      (b) =>
        inDateRange(b.createdAt, dateFrom, dateTo) &&
        (!q ||
          (b.productPartNo || '').toLowerCase().includes(q) ||
          (productInfo(b).productNo || '').toLowerCase().includes(q) ||
          (productInfo(b).internalPn || '').toLowerCase().includes(q) ||
          (productInfo(b).name || '').toLowerCase().includes(q) ||
          (b.componentPartNo || '').toLowerCase().includes(q) ||
          (b.componentPartName || '').toLowerCase().includes(q) ||
          (b.subAssemblyCode || '').toLowerCase().includes(q) ||
          (b.subAssemblyName || '').toLowerCase().includes(q))
    )
  }, [boms, productInfo, search, dateFrom, dateTo])

  const groups = useMemo(() => {
    const map = new Map<string, BOM[]>()
    for (const b of filtered) {
      const key = bomGroupKey(b)
      map.set(key, [...(map.get(key) || []), b])
    }
    return [...map.entries()].map(([key, items]) => ({
      key,
      items: [...items].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    }))
  }, [filtered])

  const safePage = Math.min(page, Math.max(1, Math.ceil(groups.length / pageSize)))
  const pagedGroups = groups.slice((safePage - 1) * pageSize, safePage * pageSize)

  function toggleGroup(key: string) {
    setExpandedKeys((prev) => {
      const n = new Set(prev)
      if (n.has(key)) n.delete(key); else n.add(key)
      return n
    })
  }

  const loadProductSubAssemblies = useCallback(async (productId: string) => {
    if (!productId) {
      setProductSubAssemblies([])
      setSubAssyProductId('')
      return [] as SubAssembly[]
    }
    const reqId = ++subAssyReqRef.current
    setLoadingSubAssys(true)
    try {
      const res = await getSubAssemblies({ productId, limit: '500', includeInactive: 'true' })
      if (reqId !== subAssyReqRef.current) return [] as SubAssembly[]
      const rows = res.data || []
      setProductSubAssemblies(rows)
      setSubAssyProductId(productId)
      return rows
    } catch (err: unknown) {
      if (reqId === subAssyReqRef.current) {
        setProductSubAssemblies([])
        setSubAssyProductId(productId)
        toast.error(errorMessage(err, 'Failed to load Sub Assemblies'))
      }
      return [] as SubAssembly[]
    } finally {
      if (reqId === subAssyReqRef.current) setLoadingSubAssys(false)
    }
  }, [])

  useEffect(() => {
    const draft = readBomDraft(draftKey)
    if (!draft) return
    const timer = window.setTimeout(() => {
      setForm(draft)
      setErrors({})
      setEditId(null)
      setGroupEditIds([])
      setSubAssyPick('')
      setMode('create')
      setShowForm(true)
      if (draft.productPartId) void loadProductSubAssemblies(draft.productPartId)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [draftKey, loadProductSubAssemblies])

  useEffect(() => {
    if (!showForm || mode !== 'create' || editId) return
    writeBomDraft(draftKey, form)
  }, [draftKey, editId, form, mode, showForm])

  function enrichFormWithMasters(current: FormData, masters: SubAssembly[]): FormData {
    return {
      ...current,
      subAssemblies: current.subAssemblies.map((section) => {
        const master = masters.find((m) => m.id === section.subAssemblyId)
        if (!master) return section
        return {
          ...section,
          code: section.code || master.code,
          name: section.name || master.name,
          masterMaterials: master.materials || [],
        }
      }),
    }
  }

  function buildFormFromItems(items: BOM[], masters: SubAssembly[]): FormData {
    if (items.length === 0) return emptyForm()
    const first = items[0]

    const direct = items
      .filter((item) => !item.subAssemblyId)
      .sort((a, b) => (a.sequenceNo ?? 0) - (b.sequenceNo ?? 0) || String(a.componentPartNo || '').localeCompare(String(b.componentPartNo || '')))
      .map((item) => {
        const part = parts.find((x) => x.id === item.componentPartId)
        return {
          id: item.id,
          key: item.id,
          componentPartId: item.componentPartId,
          componentPartNo: item.componentPartNo || '',
          componentPartName: item.componentPartName || '',
          revision: item.componentRevision || '',
          quantityRequired: toQty(item.quantityRequired),
          unit: item.unit || '',
          make: fmtList(part?.make),
          manufacturingNo: fmtList(part?.manufacturingNo),
        }
      })

    const grouped = new Map<string, BOM[]>()
    for (const item of items) {
      if (!item.subAssemblyId) continue
      const key = String(item.subAssemblyId)
      grouped.set(key, [...(grouped.get(key) || []), item])
    }

    const subAssemblies = [...grouped.entries()].map(([subAssemblyId, rows], index) => {
      const ordered = [...rows].sort((a, b) => (a.sequenceNo ?? 0) - (b.sequenceNo ?? 0) || String(a.componentPartNo || '').localeCompare(String(b.componentPartNo || '')))
      const master = masters.find((m) => m.id === subAssemblyId)
      const qtyRaw = ordered.find((row) => row.subAssemblyQty !== null && row.subAssemblyQty !== undefined)?.subAssemblyQty
      const qtyPerProduct = Number(qtyRaw) || 1
      const code = ordered.find((row) => row.subAssemblyCode)?.subAssemblyCode || master?.code || ''
      const name = ordered.find((row) => row.subAssemblyName)?.subAssemblyName || master?.name || ''
      const minSequence = ordered.reduce((min, row) => (row.sequenceNo !== null && row.sequenceNo !== undefined ? Math.min(min, Number(row.sequenceNo)) : min), Number.MAX_SAFE_INTEGER)
      return {
        key: subAssemblyId,
        subAssemblyId,
        code,
        name,
        qtyPerProduct,
        lines: ordered.map((row) => {
          const total = Number(row.quantityRequired) || 0
          const unitQty = qtyPerProduct > 0 ? total / qtyPerProduct : total
          return {
            id: row.id,
            key: row.id,
            componentPartId: row.componentPartId,
            componentPartNo: row.componentPartNo || '',
            componentPartName: row.componentPartName || '',
            revision: row.componentRevision || '',
            unitQty: roundQty(unitQty),
            quantityRequired: roundQty(total),
            unit: row.unit || '',
          }
        }),
        originalLineIds: ordered.map((row) => row.id),
        masterMaterials: master?.materials || [],
        sequenceNo: minSequence === Number.MAX_SAFE_INTEGER ? index : minSequence,
      }
    }).sort((a, b) => a.sequenceNo - b.sequenceNo || a.code.localeCompare(b.code))

    const matched = products.find((p) => String(p.id) === String(first.productPartId))
    return {
      productPartId: first.productPartId,
      productPartNo: matched?.productNo || String(first.productPartNo || '').split(' - ')[0].trim(),
      productPartType: first.productPartType || 'product',
      revision: first.revision || '',
      lines: direct,
      subAssemblies,
    }
  }

  function openGroup(items: BOM[], nextMode: 'view' | 'edit') {
    if (items.length === 0) return
    const productId = items[0].productPartId
    const groupKey = bomGroupKey(items[0])
    const allItems = boms.filter((b) => bomGroupKey(b) === groupKey)
    const source = allItems.length >= items.length ? allItems : items
    const cached = subAssyProductId === productId ? productSubAssemblies : []
    setForm(buildFormFromItems(source, cached))
    setGroupEditIds(source.map((item) => item.id))
    setErrors({})
    setEditId(source[0].id)
    setMode(nextMode)
    setSubAssyPick('')
    setShowForm(true)
    if (subAssyProductId !== productId) {
      loadProductSubAssemblies(productId).then((masters) => {
        setForm((prev) => (prev.productPartId === productId ? enrichFormWithMasters(prev, masters) : prev))
      })
    }
  }

  function openCreate() {
    const draft = readBomDraft(draftKey)
    setForm(draft ?? emptyForm())
    setErrors({})
    setBomImport(null)
    setBomImportError('')
    setEditId(null)
    setGroupEditIds([])
    setProductSubAssemblies([])
    setSubAssyProductId('')
    setSubAssyPick('')
    setMode('create')
    setShowForm(true)
    if (draft?.productPartId) void loadProductSubAssemblies(draft.productPartId)
  }

  function cancelForm() {
    if (mode === 'create' && !editId) clearBomDraft(draftKey)
    setShowForm(false)
  }

  function handleProductChange(id: string) {
    const p = products.find((x) => x.id === id)
    setForm((prev) => ({
      ...prev,
      productPartId: id,
      productPartNo: p ? p.productNo : '',
      productPartType: 'product',
      revision: p && p.revision ? p.revision : '',
      subAssemblies: [],
    }))
    setProductSubAssemblies([])
    setSubAssyProductId('')
    setSubAssyPick('')
    if (id) loadProductSubAssemblies(id)
    if (errors.productPartId) setErrors((prev) => { const n = { ...prev }; delete n.productPartId; return n })
  }

  function updateLine(key: string, field: keyof BomLine, value: unknown) {
    setForm((prev) => ({
      ...prev,
      lines: prev.lines.map((l) => (l.key === key ? { ...l, [field]: value } : l)),
    }))
  }

  function addLine() {
    setForm((prev) => ({ ...prev, lines: [...prev.lines, emptyLine()] }))
  }

  function removeLine(key: string) {
    setForm((prev) => ({ ...prev, lines: prev.lines.filter((l) => l.key !== key) }))
  }

  function downloadSampleCsv() {
    const blob = new Blob([BOM_RM_CSV_SAMPLE], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'bom-raw-materials-sample.csv'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function handleCsvFile(file: File) {
    setBomImportError('')
    setBomImport(null)
    try {
      const text = await file.text()
      const rows = parseCsv(text)
      if (rows.length === 0) {
        setBomImportError('CSV file is empty.')
        return
      }
      const normalizeHeader = (value: string) => value.replace(/^\ufeff/, '').trim().toLowerCase().replace(/\s+/g, ' ')
      const expected = BOM_RM_CSV_HEADERS.map(normalizeHeader)
      const headers = rows[0].map(normalizeHeader)
      const headersMatch = headers.length === expected.length && expected.every((header) => headers.includes(header))
      if (!headersMatch) {
        setBomImportError(`Column mismatch. Expected headers: ${BOM_RM_CSV_HEADERS.join(', ')}.`)
        return
      }
      const partIndex = headers.indexOf(expected[0])
      const qtyIndex = headers.indexOf(expected[1])
      const seen = new Set<string>()
      const parsed: { partNo: string; quantity: number }[] = []
      for (let rowIndex = 1; rowIndex < rows.length; rowIndex++) {
        const row = rows[rowIndex]
        const partNo = (row[partIndex] || '').trim()
        const rawQty = (row[qtyIndex] || '').trim()
        if (!partNo) {
          setBomImportError(`Row ${rowIndex + 1}: Part No is required.`)
          return
        }
        if (!rawQty) {
          setBomImportError(`Row ${rowIndex + 1}: Quantity Required is required.`)
          return
        }
        const quantity = Number(rawQty)
        if (!Number.isFinite(quantity) || quantity <= 0) {
          setBomImportError(`Row ${rowIndex + 1}: Quantity Required must be a number greater than 0.`)
          return
        }
        const key = partNo.toUpperCase()
        if (seen.has(key)) {
          setBomImportError(`Row ${rowIndex + 1}: duplicate Part No "${partNo}" in the CSV.`)
          return
        }
        seen.add(key)
        parsed.push({ partNo, quantity: roundQty(quantity) })
      }
      if (parsed.length === 0) {
        setBomImportError('No data rows found in the CSV.')
        return
      }
      setBomImport({ fileName: file.name, rows: parsed })
    } catch {
      setBomImportError('Could not read the CSV file.')
    }
  }

  async function proceedImport() {
    if (!bomImport) return
    setImporting(true)
    try {
      const master = await getPartOptions()
      const byPartNo = new Map(master.map((part) => [String(part.partNo || '').trim().toUpperCase(), part]))
      const importedLines: BomLine[] = bomImport.rows.map((row) => {
        const part = byPartNo.get(row.partNo.trim().toUpperCase())
        return {
          key: genKey(),
          componentPartId: part?.id || '',
          componentPartNo: part?.partNo || row.partNo,
          componentPartName: part?.name || '',
          revision: part?.revision || '',
          quantityRequired: row.quantity,
          unit: part?.unit || '',
          make: fmtList(part?.make),
          manufacturingNo: fmtList(part?.manufacturingNo),
          imported: true,
          importMissing: !part,
        }
      })
      const missingCount = importedLines.filter((line) => line.importMissing).length
      setForm((prev) => {
        const existing = prev.lines.filter((line) =>
          line.componentPartId || line.componentPartNo || line.componentPartName || line.quantityRequired != null || line.unit
        )
        return { ...prev, lines: [...existing, ...importedLines] }
      })
      setErrors((prev) => {
        if (!prev.lines) return prev
        const next = { ...prev }
        delete next.lines
        return next
      })
      setBomImport(null)
      if (importFileRef.current) importFileRef.current.value = ''
      toast.success(`Imported ${importedLines.length} raw material${importedLines.length !== 1 ? 's' : ''}${missingCount > 0 ? ` — ${missingCount} not found` : ''}`)
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to import raw materials'))
    } finally {
      setImporting(false)
    }
  }

  function handlePartChange(key: string, id: string) {
    const p = parts.find((x) => x.id === id)
    setForm((prev) => ({
      ...prev,
      lines: prev.lines.map((l) =>
        l.key === key
          ? {
              ...l, componentPartId: id,
              componentPartNo: p ? p.partNo : '',
              componentPartName: p ? p.name : '',
              revision: p && p.revision ? p.revision : '',
              make: fmtList(p?.make),
              manufacturingNo: fmtList(p?.manufacturingNo),
              unit: p?.unit || l.unit,
              importMissing: false,
            }
          : l
      ),
    }))
  }

  function addSubAssy(subAssemblyId: string) {
    const master = productSubAssemblies.find((s) => s.id === subAssemblyId)
    if (!master) return
    if (form.subAssemblies.some((s) => s.subAssemblyId === subAssemblyId)) {
      setSubAssyPick('')
      return
    }
    const section: BomSubAssy = {
      key: master.id,
      subAssemblyId: master.id,
      code: master.code,
      name: master.name,
      qtyPerProduct: 1,
      lines: (master.materials || []).map((material) => ({
        key: genKey(),
        componentPartId: material.partId,
        componentPartNo: material.partNo,
        componentPartName: material.partName,
        revision: '',
        unitQty: Number(material.quantityRequired) || 0,
        quantityRequired: roundQty(Number(material.quantityRequired) || 0),
        unit: material.unit || '',
      })),
      originalLineIds: [],
      masterMaterials: master.materials || [],
      sequenceNo: form.subAssemblies.length,
    }
    setForm((prev) => ({ ...prev, subAssemblies: [...prev.subAssemblies, section] }))
    setSubAssyPick('')
  }

  function updateSubAssyQty(key: string, value: number | null) {
    setForm((prev) => ({
      ...prev,
      subAssemblies: prev.subAssemblies.map((section) => {
        if (section.key !== key) return section
        const qty = value !== null && Number.isFinite(value) ? value : null
        return {
          ...section,
          qtyPerProduct: qty,
          lines: section.lines.map((line) => ({
            ...line,
            quantityRequired: qty !== null ? roundQty(line.unitQty * qty) : 0,
          })),
        }
      }),
    }))
  }

  function refreshSubAssy(key: string) {
    const section = form.subAssemblies.find((s) => s.key === key)
    if (!section) return
    const master = productSubAssemblies.find((s) => s.id === section.subAssemblyId)
    if (!master) {
      toast.error('Sub Assy master is not loaded. Re-open the BOM and try again.')
      return
    }
    const qty = Number(section.qtyPerProduct) || 1
    const lines: SubAssyLine[] = (master.materials || []).map((material) => {
      const existing = section.lines.find((line) => line.componentPartId === material.partId)
      const unitQty = Number(material.quantityRequired) || 0
      return {
        id: existing?.id,
        key: existing?.key || genKey(),
        componentPartId: material.partId,
        componentPartNo: material.partNo,
        componentPartName: material.partName,
        revision: existing?.revision || '',
        unitQty,
        quantityRequired: roundQty(unitQty * qty),
        unit: material.unit || '',
      }
    })
    setForm((prev) => ({
      ...prev,
      subAssemblies: prev.subAssemblies.map((row) => row.key === key
        ? { ...row, code: master.code, name: master.name, masterMaterials: master.materials || [], lines }
        : row),
    }))
    toast.success(`Refreshed ${master.code} - ${master.name} from Sub Assy master`)
  }

  function removeSubAssy(key: string) {
    setForm((prev) => ({ ...prev, subAssemblies: prev.subAssemblies.filter((section) => section.key !== key) }))
  }

  function validate(): Errors {
    const e: Errors = {}
    if (!form.productPartId) e.productPartId = 'Product is required'

    const lineErrors: string[] = []
    const directRows = form.lines.filter((line) =>
      line.componentPartId || line.componentPartNo || line.componentPartName || line.quantityRequired != null || line.unit
    )
    directRows.forEach((line, i) => {
      if (!line.componentPartId && !line.importMissing) lineErrors.push(`Raw Material ${i + 1}: select a raw material`)
      if (!(Number(line.quantityRequired) > 0)) lineErrors.push(`Raw Material ${i + 1}: quantity must be greater than 0`)
    })
    form.subAssemblies.forEach((section, i) => {
      if (!(Number(section.qtyPerProduct) > 0)) {
        lineErrors.push(`Sub Assy ${section.code || i + 1}: Qty per Product must be greater than 0`)
      }
      if (section.lines.length === 0) {
        lineErrors.push(`Sub Assy ${section.code || i + 1}: no raw materials found`)
      }
    })
    if (directRows.length === 0 && form.subAssemblies.length === 0) {
      lineErrors.push('Add at least one Sub Assy or direct Raw Material')
    }
    if (lineErrors.length > 0) e.lines = lineErrors.join('; ')
    return e
  }

  async function handleSave(skipMissing = false) {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return

    let linesForSave = form.lines
    const importedLines = linesForSave.filter((line) => line.imported)
    if (importedLines.length > 0 && !skipMissing) {
      try {
        const master = await getPartOptions()
        const byPartNo = new Map(master.map((part) => [String(part.partNo || '').trim().toUpperCase(), part]))
        linesForSave = linesForSave.map((line) => {
          if (!line.imported) return line
          const part = byPartNo.get(String(line.componentPartNo || '').trim().toUpperCase())
          if (!part) return { ...line, componentPartId: '', importMissing: true }
          return {
            ...line,
            componentPartId: part.id,
            componentPartNo: part.partNo,
            componentPartName: part.name,
            revision: part.revision || '',
            unit: part.unit || '',
            make: fmtList(part.make),
            manufacturingNo: fmtList(part.manufacturingNo),
            importMissing: false,
          }
        })
        setForm((prev) => ({ ...prev, lines: linesForSave }))
        const missingLines = linesForSave.filter((line) => line.imported && (!line.componentPartId || line.importMissing))
        if (missingLines.length > 0) {
          const matchedCount = linesForSave.filter((line) => line.imported && line.componentPartId && !line.importMissing).length
          if (matchedCount === 0) {
            setErrors({ lines: 'None of the imported raw materials match the RM master. Correct the CSV or select valid RMs.' })
            return
          }
          setMissingRmConfirm({
            matched: matchedCount,
            missing: [...new Set(missingLines.map((line) => line.componentPartNo || 'Unknown'))],
          })
          return
        }
      } catch (err: unknown) {
        toast.error(errorMessage(err, 'Failed to validate imported raw materials'))
        return
      }
    }

    setSaving(true)
    try {
      const presentIds: string[] = []
      const directRows = linesForSave.filter((line) => line.componentPartId && line.quantityRequired != null && !(skipMissing && line.importMissing))

      for (const [index, line] of directRows.entries()) {
        const payload = {
          productPartId: form.productPartId,
          productPartNo: form.productPartNo,
          productPartType: form.productPartType,
          componentPartId: line.componentPartId,
          componentPartNo: line.componentPartNo,
          componentPartName: line.componentPartName,
          quantityRequired: Number(line.quantityRequired),
          unit: line.unit || null,
          revision: form.revision || null,
          componentRevision: line.revision || null,
          subAssemblyId: null,
          subAssemblyCode: null,
          subAssemblyName: null,
          subAssemblyQty: null,
          sequenceNo: form.subAssemblies.length + index,
        }
        if (line.id) {
          presentIds.push(line.id)
          await updateBOM(line.id, payload)
        } else {
          await addBOM(payload)
        }
      }

      for (const [sectionIndex, section] of form.subAssemblies.entries()) {
        const qty = Number(section.qtyPerProduct)
        if (!(qty > 0)) continue
        for (const line of section.lines) {
          const payload = {
            productPartId: form.productPartId,
            productPartNo: form.productPartNo,
            productPartType: form.productPartType,
            componentPartId: line.componentPartId,
            componentPartNo: line.componentPartNo,
            componentPartName: line.componentPartName,
            quantityRequired: roundQty(line.unitQty * qty),
            unit: line.unit || null,
            revision: form.revision || null,
            componentRevision: line.revision || null,
            subAssemblyId: section.subAssemblyId,
            subAssemblyCode: section.code || null,
            subAssemblyName: section.name || null,
            subAssemblyQty: qty,
            sequenceNo: sectionIndex,
          }
          if (line.id) {
            presentIds.push(line.id)
            await updateBOM(line.id, payload)
          } else {
            await addBOM(payload)
          }
        }
      }

      for (const id of groupEditIds) {
        if (!presentIds.includes(id)) await deleteBOM(id)
      }
      await fetchAllBoms({ includeInactive: 'true' })
      toast.success(editId ? 'BOM updated' : 'BOM created')
      if (!editId) clearBomDraft(draftKey)
      setMissingRmConfirm(null)
      setShowForm(false)
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to save BOM'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deleteBOM(deleteId)
      await fetchAllBoms({ includeInactive: 'true' })
      setDeleteId(null)
      toast.success('BOM deleted')
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to delete BOM'))
    }
  }

  async function handleActivateRevision() {
    if (!activateItem) return
    setActivating(true)
    try {
      await activateBOMRevision(activateItem.id)
      toast.success(`BOM revision ${activateItem.revision || '-'} activated — the previous revision is now inactive`)
      setActivateItem(null)
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to activate BOM revision'))
    } finally {
      setActivating(false)
    }
  }

  function groupSections(items: BOM[]) {
    const direct = items
      .filter((item) => !item.subAssemblyId)
      .sort((a, b) => (a.sequenceNo ?? 0) - (b.sequenceNo ?? 0) || String(a.componentPartNo || '').localeCompare(String(b.componentPartNo || '')))
    const map = new Map<string, BOM[]>()
    for (const item of items) {
      if (!item.subAssemblyId) continue
      const key = String(item.subAssemblyId)
      map.set(key, [...(map.get(key) || []), item])
    }
    const subs: GroupSubAssy[] = [...map.entries()].map(([subAssemblyId, rows]) => {
      const ordered = [...rows].sort((a, b) => (a.sequenceNo ?? 0) - (b.sequenceNo ?? 0) || String(a.componentPartNo || '').localeCompare(String(b.componentPartNo || '')))
      const first = ordered[0]
      const minSequence = ordered.reduce((min, row) => (row.sequenceNo !== null && row.sequenceNo !== undefined ? Math.min(min, Number(row.sequenceNo)) : min), Number.MAX_SAFE_INTEGER)
      return {
        subAssemblyId,
        code: first.subAssemblyCode || '',
        name: first.subAssemblyName || '',
        qtyPerProduct: first.subAssemblyQty != null ? Number(first.subAssemblyQty) : 1,
        items: ordered,
        sequenceNo: minSequence === Number.MAX_SAFE_INTEGER ? 0 : minSequence,
      }
    }).sort((a, b) => a.sequenceNo - b.sequenceNo || a.code.localeCompare(b.code))
    return { subs, direct }
  }

  function filterGroupSections(subs: GroupSubAssy[], direct: BOM[], query: string) {
    const q = query.toLowerCase().trim()
    if (!q) return { subs, direct, hasFilter: false }
    const matchesLine = (item: BOM) =>
      [item.componentPartNo, item.componentPartName, item.componentRevision, item.subAssemblyCode, item.subAssemblyName]
        .some((value) => String(value || '').toLowerCase().includes(q))
    const visibleSubs = subs
      .map((section) => {
        const totalItems = section.items.length
        const sectionMatches = `${section.code} ${section.name}`.toLowerCase().includes(q)
        const items = sectionMatches ? section.items : section.items.filter(matchesLine)
        return { ...section, items, totalItems }
      })
      .filter((section) => section.items.length > 0)
    return { subs: visibleSubs, direct: direct.filter(matchesLine), hasFilter: true }
  }

  function buildBomPrint(targetGroups: { key: string; items: BOM[] }[], scope: 'all' | 'single') {
    const c = companyData
    const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'
    const logoTag = c?.logoUrl ? `<img src="${resolveFileUrl(c.logoUrl)}" alt="Logo" style="height:48px;object-fit:contain;margin-right:12px" />` : ''
    const totalLines = targetGroups.reduce((sum, group) => sum + group.items.length, 0)
    const firstInfo = targetGroups[0]?.items[0] ? productInfo(targetGroups[0].items[0]) : null
    const firstRevision = targetGroups[0]?.items[0]?.revision
    const singleTitle = firstInfo ? `Bill of Materials — ${firstInfo.productNo}` : 'Bill of Materials'
    const singleMeta = firstInfo ? `${firstInfo.internalPn !== '-' ? `${firstInfo.internalPn} · ` : ''}${firstInfo.name}${firstRevision ? ` · Rev ${firstRevision}` : ''}` : ''

    const body = targetGroups.map((group, groupIndex) => {
      const { subs, direct } = groupSections(group.items)
      const info = productInfo(group.items[0])
      const revision = group.items[0]?.revision
      const productBlock = `
        <div class="product-header">
          <div>
            ${scope === 'all' ? `<span class="bom-serial">BOM ${groupIndex + 1}</span>` : ''}
            <span class="product-no">${info.productNo}</span>
            ${info.internalPn !== '-' ? `<span class="product-meta"> · ${info.internalPn}</span>` : ''}
            <span class="product-meta"> · ${info.name}</span>
            ${revision ? `<span class="product-meta"> · Rev ${revision}</span>` : ''}
          </div>
          <div class="product-meta">${group.items.length} BOM line${group.items.length !== 1 ? 's' : ''}</div>
        </div>`

      const subBlocks = subs.map((section) => {
        const rows = section.items.map((item, index) => {
          const qtyPerProduct = section.qtyPerProduct
          const total = Number(item.quantityRequired) || 0
          const unitQty = qtyPerProduct > 0 ? total / qtyPerProduct : total
          return `
            <tr>
              <td class="center">${index + 1}</td>
              <td><span class="part-no">${item.componentPartNo || '-'}</span>${item.componentPartName ? `<span class="part-name">${item.componentPartName}</span>` : ''}</td>
              <td>${item.componentRevision || '-'}</td>
              <td class="right">${roundQty(unitQty)}</td>
              <td class="right">${roundQty(total)}</td>
              <td>${item.unit || '-'}</td>
            </tr>`
        }).join('')
        return `
          <div class="section">
            <div class="section-title">
              <span>Sub Assembly: ${section.code}${section.name ? ` - ${section.name}` : ''}</span>
              <span>Qty / Product: ${section.qtyPerProduct} · ${section.items.length} RM</span>
            </div>
            <table>
              <thead><tr>
                <th style="width:40px">S.No</th><th>Raw Material</th><th>Material Revision</th>
                <th style="text-align:right">Qty / Sub Assy</th><th style="text-align:right">Qty / Product</th><th>Unit</th>
              </tr></thead>
              <tbody>${rows || '<tr><td colspan="6" class="empty">No raw materials.</td></tr>'}</tbody>
            </table>
          </div>`
      }).join('')

      const directRows = direct.map((item, index) => `
        <tr>
          <td class="center">${index + 1}</td>
          <td><span class="part-no">${item.componentPartNo || '-'}</span>${item.componentPartName ? `<span class="part-name">${item.componentPartName}</span>` : ''}</td>
          <td>${item.componentRevision || '-'}</td>
          <td class="right">${toQty(item.quantityRequired) ?? '-'}</td>
          <td>${item.unit || '-'}</td>
          <td>${fmtDate(item.createdAt)}</td>
        </tr>`).join('')
      const directBlock = `
        <div class="section direct-section">
          <div class="section-title">
            <span>Direct Raw Materials (Product Level)</span>
            <span>${direct.length} RM</span>
          </div>
          <table>
            <thead><tr>
              <th style="width:40px">S.No</th><th>Raw Material</th><th>Material Revision</th>
              <th style="text-align:right">Qty / Product</th><th>Unit</th><th>Created On</th>
            </tr></thead>
            <tbody>${directRows || '<tr><td colspan="6" class="empty">No direct raw materials.</td></tr>'}</tbody>
          </table>
        </div>`

      return `<div class="product-block">${productBlock}${subBlocks}${directBlock}</div>`
    }).join('')

    const printHtml = `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<title>${scope === 'single' ? singleTitle : 'Bill of Materials Report'}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Segoe UI', system-ui, sans-serif; font-size: 11px; color: #1a1a2e; background: #fff; padding: 24px; }
  @page { size: A4 landscape; margin: 12mm; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; padding-bottom: 12px; border-bottom: 2px solid #b8860b; }
  .company { font-size: 18px; font-weight: 700; color: #0f172a; }
  .company-sub { font-size: 10px; color: #64748b; margin-top: 2px; }
  .report-title { text-align: right; }
  .report-title h1 { font-size: 16px; font-weight: 700; color: #0f172a; }
  .report-title p { font-size: 10px; color: #64748b; margin-top: 2px; }
  .product-block { margin-bottom: 24px; page-break-inside: avoid; }
  .product-header { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding: 8px 10px; margin-bottom: 10px; background: #0f172a; color: #fff; border-radius: 4px; }
  .product-no { font-size: 12px; font-weight: 700; }
  .bom-serial { display: inline-block; margin-right: 8px; padding: 1px 7px; border: 1px solid #b8860b; border-radius: 10px; font-size: 9px; font-weight: 700; color: #eab308; }
  .product-meta { font-size: 10px; color: #cbd5e1; }
  .section { border: 1px solid #e2e8f0; border-radius: 4px; overflow: hidden; margin-bottom: 10px; page-break-inside: avoid; }
  .section-title { display: flex; justify-content: space-between; gap: 12px; padding: 6px 10px; background: #eef2f7; font-size: 10px; font-weight: 700; color: #0f172a; border-bottom: 1px solid #e2e8f0; }
  .direct-section .section-title { background: #f8fafc; color: #475569; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; }
  th { background: #334155; color: #fff; padding: 5px 10px; text-align: left; font-weight: 600; font-size: 9px; text-transform: uppercase; letter-spacing: 0.3px; }
  td { padding: 5px 10px; font-size: 10px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
  tbody tr:nth-child(even) { background: #f8fafc; }
  .part-no { font-weight: 600; color: #0f172a; }
  .part-name { display: block; font-size: 9px; color: #64748b; margin-top: 1px; }
  .right { text-align: right; }
  .center { text-align: center; color: #64748b; }
  .empty { text-align: center; color: #94a3b8; padding: 10px; }
  .footer { margin-top: 20px; padding-top: 8px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; font-size: 9px; color: #94a3b8; }
  @media print { body { padding: 0; } .no-print { display: none !important; } }
</style>
</head><body>
  <div class="no-print" style="text-align:right;margin-bottom:12px">
    <button onclick="window.print()" style="background:#0f172a;color:#fff;border:none;padding:8px 20px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600">Print / Save PDF</button>
    <button onclick="window.close()" style="background:#e2e8f0;color:#0f172a;border:none;padding:8px 20px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600;margin-left:8px">Close</button>
  </div>
  <div class="header">
    <div style="display:flex;align-items:center">
      ${logoTag}
      <div>
        <div class="company">${c?.name || 'ERP'}</div>
        <div class="company-sub">${c?.address || ''}${c?.pincode ? ' - ' + c.pincode : ''}</div>
        <div class="company-sub">${c?.state || ''}${c?.country ? ', ' + c.country : ''}</div>
        <div class="company-sub">GSTIN: ${c?.gstNumber || '-'} | Phone: ${c?.phone || '-'}</div>
      </div>
    </div>
    <div class="report-title">
      <h1>${scope === 'single' ? singleTitle : 'Bill of Materials Report'}</h1>
      ${scope === 'single' ? `<p>${singleMeta}</p>` : ''}
      <p>Generated: ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
      <p>Total: ${totalLines} BOM line${totalLines !== 1 ? 's' : ''} across ${targetGroups.length} product${targetGroups.length !== 1 ? 's' : ''}</p>
    </div>
  </div>
  ${body}
  <div class="footer">
    <span>${scope === 'single' ? singleTitle : 'Bill of Materials Report'} — ${c?.name || 'ERP'}</span>
    <span>Sub Assembly RMs are managed in Engineering → Sub Assy</span>
  </div>
${docNoFooterHtml('engineering.bom')}</body></html>`

    const w = window.open('', '_blank')
    if (w) { w.document.write(printHtml); w.document.close() }
  }

  function handlePrint() {
    buildBomPrint(groups, 'all')
  }

  function handlePrintGroup(group: { key: string; items: BOM[] }) {
    buildBomPrint([group], 'single')
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Engineering / Planning</span><span>/</span><span className="text-text-primary font-medium">{getName('bom')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('bom')}</h1><p className="text-sm text-text-muted mt-0.5">Sub Assemblies and raw materials required per product</p></div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={handlePrint}><Printer className="w-4 h-4 mr-1" />Export PDF</Button>
              {can('ENGINEERING_BOM_CREATE') && (
                <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search product, sub Assy or raw material..."
            searchValue={search}
            onSearchChange={(v) => { setSearch(v); setPage(1) }}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setPage(1); setAccordionSearch({}) }}
            count={filtered.length}
          />

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching BOM records found' : 'No records yet. Click "Create New" to add a BOM entry.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 w-8"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Internal P/N</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Structure</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {pagedGroups.map((group) => {
                    const open = expandedKeys.has(group.key)
                    const { subs, direct } = groupSections(group.items)
                    const accordionQ = accordionSearch[group.key] || ''
                    const filteredSections = filterGroupSections(subs, direct, accordionQ)
                    const visibleSubs = filteredSections.subs
                    const visibleDirect = filteredSections.direct
                    const hasAccordionSearch = filteredSections.hasFilter
                    const isActive = group.items.some((item) => item.status !== 'Inactive')
                    return (
                      <Fragment key={group.key}>
                        <tr className={`transition-colors cursor-pointer ${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`} onClick={() => toggleGroup(group.key)}>
                          <td className="px-3 py-2">
                            <button onClick={(e) => { e.stopPropagation(); toggleGroup(group.key) }} className="p-1 text-text-muted hover:text-primary rounded"><ChevronDown className={`w-4 h-4 transition-transform ${open ? '' : '-rotate-90'}`} /></button>
                          </td>
                          <td className="px-3 py-2 text-text-primary font-medium">{productInfo(group.items[0]).productNo}</td>
                          <td className="px-3 py-2 text-text-primary">{productInfo(group.items[0]).internalPn}</td>
                          <td className="px-3 py-2 text-text-primary">{productInfo(group.items[0]).name}</td>
                          <td className="px-3 py-2 text-text-primary">{group.items[0].revision || '-'}</td>
                          <td className="px-3 py-2">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${isActive ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>{isActive ? 'Active' : 'Inactive'}</span>
                          </td>
                          <td className="px-3 py-2">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium mr-1">{subs.length} Sub Assembl{subs.length === 1 ? 'y' : 'ies'}</span>
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-sidebar-hover text-text-muted text-[10px] font-medium">{direct.length} Direct RM</span>
                          </td>
                          <td className="px-3 py-2 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button onClick={(e) => { e.stopPropagation(); openGroup(group.items, 'view') }} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="View BOM"><Eye className="w-3.5 h-3.5" /></button>
                              <button onClick={(e) => { e.stopPropagation(); handlePrintGroup(group) }} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Export this BOM"><Printer className="w-3.5 h-3.5" /></button>
                              {can('ENGINEERING_BOM_EDIT') && (
                                <button onClick={(e) => { e.stopPropagation(); openGroup(group.items, 'edit') }} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Edit entire BOM structure"><Pencil className="w-3.5 h-3.5" /></button>
                              )}
                              {!isActive && can('ENGINEERING_BOM_EDIT') && (
                                <button onClick={(e) => { e.stopPropagation(); setActivateItem(group.items[0]) }} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Activate this BOM revision"><RotateCcw className="w-3.5 h-3.5" /></button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {open && (
                          <tr>
                            <td colSpan={8} className="px-6 py-3 bg-surface-muted">
                              <div className="space-y-4">
                                <div className="flex flex-wrap items-center gap-2">
                                  <div className="relative w-full max-w-sm">
                                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-muted pointer-events-none" />
                                    <Input
                                      value={accordionQ}
                                      onChange={(e) => setAccordionSearch((prev) => ({ ...prev, [group.key]: e.target.value }))}
                                      placeholder="Search raw materials in this BOM..."
                                      className="h-8 pl-8 text-xs"
                                      aria-label={`Search raw materials in ${productInfo(group.items[0]).productNo}`}
                                    />
                                  </div>
                                  {accordionQ && (
                                    <button onClick={() => setAccordionSearch((prev) => ({ ...prev, [group.key]: '' }))} className="inline-flex items-center gap-1 text-[10px] text-text-muted hover:text-primary">
                                      <X className="w-3 h-3" /> Clear
                                    </button>
                                  )}
                                  {hasAccordionSearch && (
                                    <span className="text-[10px] text-text-muted">{visibleSubs.reduce((sum, section) => sum + section.items.length, 0) + visibleDirect.length} matching RM</span>
                                  )}
                                </div>
                                {subs.length === 0 && direct.length === 0 && (
                                  <p className="text-xs text-text-muted text-center py-2">No BOM lines.</p>
                                )}
                                {hasAccordionSearch && visibleSubs.length === 0 && visibleDirect.length === 0 && (
                                  <p className="text-xs text-text-muted text-center py-2">No matching raw materials in this BOM.</p>
                                )}

                                {visibleSubs.map((section) => (
                                  <div key={section.subAssemblyId} className="rounded-lg border border-border overflow-hidden bg-surface">
                                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-surface-muted border-b border-border">
                                      <div className="flex items-center gap-2">
                                        <Layers className="w-3.5 h-3.5 text-primary" />
                                        <span className="text-xs font-semibold text-text-primary">{section.code}{section.name ? ` - ${section.name}` : ''}</span>
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium">{hasAccordionSearch && section.totalItems !== section.items.length ? `${section.items.length} of ${section.totalItems} RM` : `${section.items.length} RM`}</span>
                                      </div>
                                      <div className="flex items-center gap-3 text-[10px] text-text-muted">
                                        <span>Qty / Product: <span className="font-semibold text-text-primary">{section.qtyPerProduct}</span></span>
                                        <span className="inline-flex items-center gap-1"><Lock className="w-3 h-3" />Managed in Sub Assy</span>
                                      </div>
                                    </div>
                                    <table className="w-full text-xs">
                                      <thead><tr className="border-b border-border">
                                        <th className="px-3 py-2 text-left font-medium text-text-muted">Raw Material</th>
                                        <th className="px-3 py-2 text-left font-medium text-text-muted">Material Revision</th>
                                        <th className="px-3 py-2 text-right font-medium text-text-muted">Qty / Sub Assy</th>
                                        <th className="px-3 py-2 text-right font-medium text-text-muted">Qty / Product</th>
                                        <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                                      </tr></thead>
                                      <tbody className="divide-y divide-border">
                                        {section.items.map((item) => {
                                          const total = Number(item.quantityRequired) || 0
                                          const unitQty = section.qtyPerProduct > 0 ? total / section.qtyPerProduct : total
                                          return (
                                            <tr key={item.id} className="hover:bg-sidebar-hover/40">
                                              <td className="px-3 py-2 text-text-primary font-medium">{item.componentPartNo || '-'}<span className="block text-[10px] text-text-muted font-normal">{item.componentPartName || ''}</span></td>
                                              <td className="px-3 py-2 text-text-muted">{item.componentRevision || '-'}</td>
                                              <td className="px-3 py-2 text-right text-text-muted">{roundQty(unitQty)}</td>
                                              <td className="px-3 py-2 text-right text-text-primary font-medium">{roundQty(total)}</td>
                                              <td className="px-3 py-2 text-text-muted">{item.unit || '-'}</td>
                                            </tr>
                                          )
                                        })}
                                      </tbody>
                                    </table>
                                  </div>
                                ))}

                                <div className="rounded-lg border border-border overflow-hidden bg-surface">
                                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-surface-muted border-b border-border">
                                    <div>
                                      <span className="text-xs font-semibold text-text-primary">Direct Raw Materials (Product Level)</span>
                                      <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full bg-sidebar-hover text-text-muted text-[10px] font-medium">{hasAccordionSearch && direct.length !== visibleDirect.length ? `${visibleDirect.length} of ${direct.length} RM` : `${direct.length} RM`}</span>
                                    </div>
                                    <span className="text-[10px] text-text-muted">Add or edit these on the BOM</span>
                                  </div>
                                  {visibleDirect.length === 0 ? (
                                    <p className="text-xs text-text-muted px-3 py-3">{hasAccordionSearch ? 'No matching direct raw materials.' : 'No direct raw materials.'}</p>
                                  ) : (
                                    <table className="w-full text-xs">
                                      <thead><tr className="border-b border-border">
                                        <th className="px-3 py-2 text-left font-medium text-text-muted">Raw Material</th>
                                        <th className="px-3 py-2 text-left font-medium text-text-muted">Material Revision</th>
                                        <th className="px-3 py-2 text-right font-medium text-text-muted">Qty / Product</th>
                                        <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                                        <th className="px-3 py-2 text-left font-medium text-text-muted">Created On</th>
                                        <th className="px-3 py-2 text-right font-medium text-text-muted"></th>
                                      </tr></thead>
                                      <tbody className="divide-y divide-border">
                                        {visibleDirect.map((item) => (
                                          <tr key={item.id} className="hover:bg-sidebar-hover/40">
                                            <td className="px-3 py-2 text-text-primary font-medium">{item.componentPartNo || '-'}<span className="block text-[10px] text-text-muted font-normal">{item.componentPartName || ''}</span></td>
                                            <td className="px-3 py-2 text-text-muted">{item.componentRevision || '-'}</td>
                                            <td className="px-3 py-2 text-right text-text-primary font-medium">{toQty(item.quantityRequired) ?? '-'}</td>
                                            <td className="px-3 py-2 text-text-muted">{item.unit || '-'}</td>
                                            <td className="px-3 py-2 text-text-muted whitespace-nowrap">{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}</td>
                                            <td className="px-3 py-2 text-right">
                                              {can('ENGINEERING_BOM_DELETE') && (
                                                <button onClick={() => setDeleteId(item.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover" title="Delete direct raw material"><Trash2 className="w-3.5 h-3.5" /></button>
                                              )}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  )}
                                </div>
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
          <Pagination total={groups.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? (mode === 'view' ? 'View BOM' : 'Edit BOM') : 'Add BOM'}
        width="xl"
        footer={
          <div className="flex items-center justify-end gap-3">
            {mode === 'create' && !editId && hasDraftContent(form) && (
              <span className="mr-auto text-[10px] text-text-muted">Draft saved automatically</span>
            )}
            <Button variant="secondary" onClick={cancelForm}>Cancel</Button>
            {mode !== 'view' && <Button onClick={() => handleSave()} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="space-y-5">
          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Product</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <div className="col-span-2">
                <SearchableSelect
                  id="bomProduct"
                  label="Product *"
                  placeholder={productOpts.length > 0 ? 'Search & select product...' : 'No products yet'}
                  options={productOpts}
                  value={form.productPartId}
                  onChange={handleProductChange}
                  error={errors.productPartId}
                  maxResults={20}
                  openOnFocus={false}
                />
              </div>
              <Input id="bomRevision" label="Revision" placeholder="Auto-fetched from product" value={form.revision} disabled />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-xs font-semibold text-text-primary">Sub Assemblies</h3>
                <p className="text-[11px] text-text-muted mt-0.5">Raw materials are copied from the Sub Assy master and stay read-only here.</p>
              </div>
            </div>

            {!form.productPartId ? (
              <p className="text-xs text-text-muted py-4 text-center border border-dashed border-border rounded-lg bg-surface-muted">
                Select a product to load its Sub Assemblies.
              </p>
            ) : (
              <>
                <div className="p-3 rounded-lg border border-dashed border-border bg-surface-muted mb-3">
                  <label className="block text-[11px] font-medium text-text-muted mb-1">Add Sub Assembly</label>
                  <SearchableSelect
                    id="bomAddSubAssy"
                    options={availableSubAssyOpts}
                    value={subAssyPick}
                    onChange={addSubAssy}
                    openOnFocus={false}
                    placeholder={
                      loadingSubAssys
                        ? 'Loading Sub Assemblies...'
                        : availableSubAssyOpts.length > 0
                          ? 'Search & select Sub Assy to add...'
                          : productSubAssemblies.length > 0
                            ? 'All Sub Assemblies are already added'
                            : 'No Sub Assemblies linked to this product'
                    }
                    disabled={mode === 'view' || loadingSubAssys || availableSubAssyOpts.length === 0}
                    maxResults={20}
                  />
                  {mode !== 'view' && productSubAssemblies.length === 0 && !loadingSubAssys && (
                    <p className="text-[10px] text-text-muted mt-1">Create Sub Assemblies under Engineering → Sub Assy first.</p>
                  )}
                </div>

                <div className="space-y-3">
                  {form.subAssemblies.map((section) => (
                    <div key={section.key} className="rounded-lg border border-border overflow-hidden">
                      <div className="flex flex-wrap items-start justify-between gap-3 p-3 bg-surface-muted">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Layers className="w-3.5 h-3.5 text-primary shrink-0" />
                            <span className="text-xs font-semibold text-text-primary">{section.code}{section.name ? ` - ${section.name}` : ''}</span>
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium">{section.lines.length} RM</span>
                            {productSubAssemblies.find((s) => s.id === section.subAssemblyId)?.status === 'Inactive' && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-error/10 text-error text-[10px] font-medium">Inactive source</span>
                            )}
                          </div>
                          <p className="text-[10px] text-text-muted mt-1">Raw materials, quantity and unit are managed on the Sub Assy page.</p>
                        </div>
                        <div className="flex items-end gap-2">
                          <div className="w-32">
                            <Input
                              label="Qty per Product *"
                              type="number"
                              min="0"
                              step="any"
                              value={section.qtyPerProduct ?? ''}
                              onChange={(e) => updateSubAssyQty(section.key, e.target.value === '' ? null : Number(e.target.value))}
                            />
                          </div>
                          {mode !== 'view' && (
                            <>
                              <Button variant="secondary" size="sm" onClick={() => refreshSubAssy(section.key)} disabled={!productSubAssemblies.some((s) => s.id === section.subAssemblyId)} title="Reload raw materials from Sub Assy master">
                                <RefreshCw className="w-3.5 h-3.5 mr-1" />Refresh
                              </Button>
                              <button onClick={() => removeSubAssy(section.key)} className="p-2 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover" title="Remove Sub Assy from BOM">
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead><tr className="border-b border-border bg-surface">
                            <th className="px-3 py-2 text-left font-medium text-text-muted">Raw Material</th>
                            <th className="px-3 py-2 text-left font-medium text-text-muted">Material Revision</th>
                            <th className="px-3 py-2 text-right font-medium text-text-muted">Qty / Sub Assy</th>
                            <th className="px-3 py-2 text-right font-medium text-text-muted">Qty / Product</th>
                            <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                          </tr></thead>
                          <tbody className="divide-y divide-border">
                            {section.lines.map((line) => (
                              <tr key={line.key}>
                                <td className="px-3 py-2 text-text-primary font-medium">{line.componentPartNo || '-'}<span className="block text-[10px] text-text-muted font-normal">{line.componentPartName || ''}</span></td>
                                <td className="px-3 py-2 text-text-muted">{line.revision || '-'}</td>
                                <td className="px-3 py-2 text-right text-text-muted">{roundQty(line.unitQty)}</td>
                                <td className="px-3 py-2 text-right text-text-primary font-medium">{roundQty(line.quantityRequired)}</td>
                                <td className="px-3 py-2 text-text-muted">{line.unit || '-'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-xs font-semibold text-text-primary">Direct Raw Materials (Product Level)</h3>
                <p className="text-[11px] text-text-muted mt-0.5">Only product-level raw materials belong here. Sub Assy raw materials are added through the Sub Assy section.</p>
              </div>
              {mode !== 'view' && (
                <div className="flex items-center gap-2">
                  {mode === 'create' && !editId && (
                    <>
                      <Button variant="secondary" size="sm" onClick={downloadSampleCsv}><FileDown className="w-3.5 h-3.5 mr-1" />Sample CSV</Button>
                      <Button variant="secondary" size="sm" onClick={() => importFileRef.current?.click()} disabled={importing || !form.productPartId}><Upload className="w-3.5 h-3.5 mr-1" />Import CSV</Button>
                      <input
                        ref={importFileRef}
                        type="file"
                        accept=".csv,text/csv"
                        className="hidden"
                        onChange={(event) => {
                          const file = event.target.files?.[0]
                          if (file) void handleCsvFile(file)
                          event.currentTarget.value = ''
                        }}
                      />
                    </>
                  )}
                  <Button variant="secondary" size="sm" onClick={addLine}><Plus className="w-3.5 h-3.5 mr-1" />Add Raw Material</Button>
                </div>
              )}
            </div>
            {bomImportError && <p className="text-xs text-error mb-2">{bomImportError}</p>}
            {bomImport && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
                <div>
                  <p className="text-xs font-medium text-text-primary">{bomImport.fileName}</p>
                  <p className="text-[11px] text-text-muted">{bomImport.rows.length} row{bomImport.rows.length !== 1 ? 's' : ''} ready to import: {bomImport.rows.slice(0, 3).map((row) => `${row.partNo} (${row.quantity})`).join(', ')}{bomImport.rows.length > 3 ? `, +${bomImport.rows.length - 3} more` : ''}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setBomImport(null)}>Cancel</Button>
                  <Button size="sm" onClick={proceedImport} loading={importing}>Proceed to Import</Button>
                </div>
              </div>
            )}
            {errors.lines && <p className="text-sm text-error mb-2">{errors.lines}</p>}
            {form.lines.length === 0 ? (
              <p className="text-xs text-text-muted py-4 text-center border border-dashed border-border rounded-lg bg-surface-muted">
                No direct raw materials. Add a product-level raw material if needed.
              </p>
            ) : (
              <div className="space-y-3">
                {form.lines.map((line, idx) => (
                  <div key={line.key} className="p-3 rounded-lg border border-border bg-background/50 relative">
                    {form.lines.length > 1 && mode !== 'view' && (
                      <button onClick={() => removeLine(line.key)} className="absolute top-2 right-2 p-1 text-text-muted hover:text-error rounded"><X className="w-3.5 h-3.5" /></button>
                    )}
                    <div className="text-xs text-text-muted mb-2 font-medium">Direct Raw Material #{idx + 1}</div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                      {line.importMissing && (
                        <div className="col-span-2 flex items-start gap-2 rounded-lg border border-error/30 bg-error/5 px-3 py-2 text-[11px] text-error">
                          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                          <span>Imported RM “{line.componentPartNo}” was not found in the RM master. Select a valid RM or it will be skipped after confirmation.</span>
                        </div>
                      )}
                      <div className="col-span-2">
                        <SearchableSelect
                          id={`line-part-${line.key}`}
                          label="Raw Material *"
                          placeholder={partOpts.length > 0 ? 'Search & select raw material...' : 'No raw materials yet'}
                          options={partOpts}
                          value={line.componentPartId}
                          onChange={(v) => handlePartChange(line.key, v)}
                          maxResults={20}
                          openOnFocus={false}
                        />
                      </div>
                      <Input id={`line-desc-${line.key}`} label="Description" placeholder="Auto-fetched from raw material" value={line.componentPartName} disabled />
                      <Input id={`line-rev-${line.key}`} label="Revision" placeholder="Auto-fetched from raw material" value={line.revision} disabled />
                      <Input id={`line-make-${line.key}`} label="Make" placeholder="Auto-fetched from raw material" value={line.make} disabled />
                      <Input id={`line-mfgno-${line.key}`} label="Manufacturing No" placeholder="Auto-fetched from raw material" value={line.manufacturingNo} disabled />
                      <Input id={`line-qty-${line.key}`} label="Quantity for Assembly *" type="number" placeholder="e.g. 4" value={line.quantityRequired ?? ''} onChange={(e) => updateLine(line.key, 'quantityRequired', e.target.value ? parseFloat(e.target.value) : null)} />
                      <UnitSelect id={`line-unit-${line.key}`} label="Unit" value={line.unit} onChange={(value) => updateLine(line.key, 'unit', value)} disabled />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </SlidePanel>

      <Modal
        open={!!missingRmConfirm}
        onClose={() => setMissingRmConfirm(null)}
        title="Some imported RMs were not found"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setMissingRmConfirm(null)}>Cancel</Button>
            <Button onClick={() => { setMissingRmConfirm(null); void handleSave(true) }} loading={saving}>
              Proceed with {missingRmConfirm?.matched ?? 0}
            </Button>
          </div>
        }
      >
        <p className="text-sm text-text-primary">
          {missingRmConfirm?.matched ?? 0} imported RM{(missingRmConfirm?.matched ?? 0) !== 1 ? 's' : ''} matched the RM master, and{' '}
          {missingRmConfirm?.missing.length ?? 0} could not be found.
        </p>
        {missingRmConfirm && missingRmConfirm.missing.length > 0 && (
          <div className="mt-3 rounded-lg border border-error/30 bg-error/5 px-3 py-2">
            <p className="text-[11px] font-medium text-error mb-1">Not found in RM master:</p>
            <p className="text-[11px] text-text-muted break-words">
              {missingRmConfirm.missing.slice(0, 10).join(', ')}
              {missingRmConfirm.missing.length > 10 ? ` and ${missingRmConfirm.missing.length - 10} more` : ''}
            </p>
          </div>
        )}
        <p className="mt-3 text-xs text-text-muted">
          Proceeding will create the BOM using only the matched RM rows. Unmatched rows will be skipped.
        </p>
      </Modal>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete BOM Entry" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this direct raw material BOM line? This action cannot be undone.</p>
      </Modal>

      <Modal
        open={!!activateItem}
        onClose={() => setActivateItem(null)}
        title="Activate BOM Revision"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setActivateItem(null)}>Cancel</Button>
            <Button onClick={handleActivateRevision} loading={activating}>Activate</Button>
          </div>
        }
      >
        <p className="text-xs text-text-muted">
          Activate revision <span className="font-semibold text-text-primary">{activateItem?.revision || '-'}</span> for{' '}
          <span className="font-semibold text-text-primary">{activateItem?.productPartNo || 'this product'}</span>?
        </p>
        <p className="text-xs text-text-muted mt-2">
          Other BOM revisions for this product will be set inactive. Continue?
        </p>
      </Modal>
    </div>
  )
}
