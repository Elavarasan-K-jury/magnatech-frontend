'use client'

import { useState, useMemo, useEffect, useRef, Fragment } from 'react'
import { createPortal } from 'react-dom'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { CascadingSearch } from '@/components/ui/CascadingSearch'
import type { CascadingFilters } from '@/components/ui/CascadingSearch'
import type { QualityPlanLine } from '@/types'
import { useQualityStore } from '@/store/qualityStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useSettingsStore } from '@/store/settingsStore'
import { useAuthStore } from '@/store/authStore'
import { normalizeUnitValue } from '@/lib/units'
import { getPartOptions } from '@/lib/api'
import { Eye, Plus, Pencil, Trash2, Copy, Upload, FileDown, Info, ChevronDown, X, Check, Search } from 'lucide-react'
import { toast } from '@/components/ui/Toast'
import { inDateRange } from '@/lib/utils'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'

interface LineForm {
  balloonNo: string
  zone: string
  dimnDesc: string
  characteristic: string
  basicDimn: string
  unit: string
  tolLower: string
  tolUpper: string
  instrumentRequired: string
}

interface FormData {
  planId: string
  productPartNo: string
  productName: string
  revision: string
  processId: string
  processName: string
  samplesRequired: string
  finalInspection: boolean
  lines: LineForm[]
}

type Errors = Partial<Record<'productPartNo' | 'processId' | 'lines' | 'samplesRequired', string>>

const emptyLine = (): LineForm => ({
  balloonNo: '', zone: '', dimnDesc: '', characteristic: '',
  basicDimn: '', unit: '', tolLower: '', tolUpper: '', instrumentRequired: '',
})

const emptyForm: FormData = {
  planId: '', productPartNo: '', productName: '', revision: '',
  processId: '', processName: '', samplesRequired: '', finalInspection: false, lines: [emptyLine()],
}

const CSV_HEADERS = ['BalloonNo', 'Zone', 'DimnDesc', 'Characteristic', 'BasicDimn', 'Unit', 'TolLower', 'TolUpper', 'Instrument']

function errorMessage(err: unknown, fallback: string) {
  const error = err as { response?: { data?: { message?: string } }; message?: string }
  return error?.response?.data?.message || error?.message || fallback
}

function orderedPlanLines<T extends { sequenceNo?: number; createdAt?: string; id?: string; characteristic?: string }>(lines: T[] | null | undefined) {
  return [...(lines || [])].sort((a, b) => {
    const sequence = (a.sequenceNo ?? 0) - (b.sequenceNo ?? 0)
    if (sequence) return sequence
    const created = new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
    if (created) return created
    return String(a.id || '').localeCompare(String(b.id || ''))
  })
}

const SAMPLE_CSV = [
  CSV_HEADERS.join(','),
  '1,A,Outer Diameter,Diameter,25.40,mm,-0.05,+0.05,Vernier Caliper',
  '2,B,Hole Position,Position,10.00,mm,-0.02,+0.02,CMM',
  '3,A,Surface Finish,Roughness,3.20,um,0,0,Roughness Tester',
  '4,C,Length,Overall Length,100.00,mm,-0.10,+0.10,Vernier Caliper',
].join('\n')

const HEADER_MAP: Record<string, keyof LineForm> = {
  balloonno: 'balloonNo', balloon: 'balloonNo', ballonno: 'balloonNo',
  zone: 'zone',
  dimndesc: 'dimnDesc', dimensiondesc: 'dimnDesc', dimensiondescription: 'dimnDesc',
  characteristic: 'characteristic', char: 'characteristic',
  basicdimn: 'basicDimn', basicdimension: 'basicDimn', basic: 'basicDimn',
  unit: 'unit',
  tollower: 'tolLower', tolower: 'tolLower', tolerancelower: 'tolLower',
  tolupper: 'tolUpper', toupper: 'tolUpper', toleranceupper: 'tolUpper',
  instrument: 'instrumentRequired', instrumentrequired: 'instrumentRequired',
}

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

function InstrumentPicker({ options, value, onChange, disabled = false }: { options: { value: string; label: string }[]; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [pos, setPos] = useState<{ top: number; left: number; below: boolean } | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const selected = options.find((o) => o.value === value)

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node) && triggerRef.current && !triggerRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  useEffect(() => {
    if (!open || !triggerRef.current) return
    const rect = triggerRef.current.getBoundingClientRect()
    const panelH = 320
    const below = rect.bottom + panelH < window.innerHeight - 8
    setPos({
      left: Math.min(rect.left, window.innerWidth - 340),
      top: below ? rect.bottom + 4 : Math.max(8, rect.top - panelH - 4),
      below,
    })
  }, [open])

  const filtered = options.filter((o) => {
    const q = query.trim().toLowerCase()
    return !q || o.label.toLowerCase().includes(q)
  })

  return (
    <div className="relative">
      <button
        type="button"
        ref={triggerRef}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex h-8 w-full min-w-[170px] items-center justify-between gap-2 rounded-md border px-2 text-left text-xs transition-colors ${disabled ? 'cursor-default border-transparent' : 'border-border bg-background text-text-primary hover:border-primary'} ${value ? 'text-text-primary' : 'text-text-muted'}`}
      >
        <span className="truncate">{selected ? selected.label : 'Select instrument...'}</span>
        <ChevronDown className={`w-3.5 h-3.5 shrink-0 text-text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && pos && createPortal(
        <div
          ref={panelRef}
          className={`fixed z-[100] w-[320px] rounded-lg border border-border bg-surface-muted shadow-xl flex flex-col ${pos.below ? '' : 'flex-col-reverse'}`}
          style={{ top: pos.top, left: pos.left }}
        >
          <div className="relative p-2 border-b border-border shrink-0">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-muted pointer-events-none" />
            <input
              type="text"
              autoFocus
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search instrument..."
              className="w-full rounded-md border border-border bg-background pl-8 pr-2 py-1.5 text-xs text-text-primary outline-none focus:border-primary focus:ring-1 focus:ring-primary/40"
            />
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto">
            <ul className="py-1">
              {filtered.length === 0 ? (
                <li className="px-3 py-2 text-xs text-text-muted">No instruments found</li>
              ) : (
                filtered.map((o) => (
                  <li key={o.value}>
                    <button
                      type="button"
                      className={`w-full text-left px-3 py-2 text-xs hover:bg-sidebar-hover ${o.value === value ? 'bg-primary/10 text-primary font-medium' : 'text-text-primary'}`}
                      onClick={() => { onChange(o.value); setOpen(false); setQuery('') }}
                    >
                      {o.label}
                    </button>
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}

export default function QualityPlanPage() {
  const can = useAuthStore((s) => s.can)
  const { qualityPlans, instruments, addQualityPlan, updateQualityPlan, deleteQualityPlan, fetchQualityPlans, fetchInstruments, fetchNextQualityPlanId } = useQualityStore()
  const { products, processDetails, fetchProducts, fetchProcessDetails } = useEngineeringStore()
  const [allParts, setAllParts] = useState<{ id: string; partNo: string; name: string; revision?: string | null }[]>([])
  const { units: unitMaster, fetchUnits } = useSettingsStore()
  useEffect(() => {
    fetchProducts(); fetchProcessDetails(); fetchQualityPlans({ limit: '200' }); fetchInstruments()
    getPartOptions().then(setAllParts).catch(() => setAllParts([]))
  }, [])
  useEffect(() => { fetchUnits() }, [fetchUnits])
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [applied, setApplied] = useState<CascadingFilters>({ product: '', process: '', batch: '' })
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const del = useDeleteConfirmation({ service: 'quality', model: 'qualityplan', recordName: '', recordType: 'Quality Plan' })
  const [form, setForm] = useState<FormData>({ ...emptyForm, lines: [emptyLine()] })
  const [errors, setErrors] = useState<Errors>({})
  const [uploadError, setUploadError] = useState('')
  const [saving, setSaving] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const isPart = allParts.some((p) => p.partNo === form.productPartNo)

  const { getName } = useFeatureNames()

  const instOpts = instruments.map((i) => ({ value: i.instrumentId, label: `${i.instrumentName}${i.instrumentId ? ` (${i.instrumentId})` : ''}` }))

  const unitOptions = useMemo(() => unitMaster
    .filter((unit) => unit.isActive)
    .slice()
    .sort((a, b) => a.category.localeCompare(b.category) || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    .map((unit) => ({ value: unit.code, label: `${unit.code} (${unit.name})` })), [unitMaster])

  function unitOptionsFor(current: string) {
    if (current && !unitOptions.some((option) => option.value === current)) {
      return [...unitOptions, { value: current, label: `${current} (not configured)` }]
    }
    return unitOptions
  }

  const productOpts = useMemo(() => {
    const opts: { value: string; label: string }[] = []
    products.filter((p) => p.status !== 'Inactive').forEach((p) => opts.push({ value: p.productNo, label: `[Product] ${p.productNo} - ${p.name}${p.revision ? ` (Rev ${p.revision})` : ''}` }))
    allParts.forEach((p) => opts.push({ value: p.partNo, label: `[Part] ${p.partNo} - ${p.name}` }))
    return opts
  }, [products, allParts])

  function getProcessOptionsFor(productNo: string) {
    if (!productNo) return []
    const product = products.find((p) => p.productNo === productNo)
    return processDetails
      .filter((pd) => (product ? pd.productId === product.id : false) || (pd.productNumber && pd.productNumber === productNo))
      .slice()
      .sort((a, b) => {
        const sa = a.sequenceNo ?? Number.MAX_SAFE_INTEGER
        const sb = b.sequenceNo ?? Number.MAX_SAFE_INTEGER
        if (sa !== sb) return sa - sb
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      })
      .map((pd) => ({
        value: pd.id,
        label: `${pd.operationDetail}${pd.machine ? ` | ${pd.machine}` : ''}${pd.description ? ` | ${pd.description}` : ''}`,
      }))
  }

  const processOpts = useMemo(() => getProcessOptionsFor(form.productPartNo), [processDetails, form.productPartNo, products])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return qualityPlans.filter(
      (p) =>
        inDateRange(p.createdAt, dateFrom, dateTo) &&
        (!applied.product || p.productPartNo === applied.product) &&
        (!applied.process || p.processId === applied.process) &&
        (!q ||
          p.planId.toLowerCase().includes(q) ||
          p.productPartNo.toLowerCase().includes(q) ||
          (p.productName || '').toLowerCase().includes(q) ||
          (p.processName || '').toLowerCase().includes(q))
    )
  }, [qualityPlans, search, dateFrom, dateTo, applied])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.productPartNo.trim()) e.productPartNo = 'Select a product / part'
    if (!isPart && !form.processId) e.processId = 'Select a process'
    if (form.samplesRequired && (Number.isNaN(parseInt(form.samplesRequired, 10)) || parseInt(form.samplesRequired, 10) < 0)) e.samplesRequired = 'Enter a valid number of samples to test'
    const emptyLineIdx = form.lines.findIndex((l) => !l.characteristic.trim())
    if (form.lines.length === 0) e.lines = 'Add at least one inspection line'
    else if (emptyLineIdx >= 0) e.lines = `Row ${emptyLineIdx + 1}: Characteristic is required`
    return e
  }

  function setProduct(partNo: string) {
    if (!partNo) {
      setForm((prev) => ({ ...prev, productPartNo: '', productName: '', revision: '', processId: '', processName: '' }))
      if (errors.productPartNo) setErrors((prev) => { const n = { ...prev }; delete n.productPartNo; return n })
      return
    }
    const product = products.find((p) => p.productNo === partNo)
    const part = allParts.find((p) => p.partNo === partNo)
    const name = product ? product.name : part ? part.name : ''
    const revision = product ? (product.revision || '') : part ? (part.revision || '') : ''
    setForm((prev) => ({ ...prev, productPartNo: partNo, productName: name, revision, processId: '', processName: '' }))
    if (errors.productPartNo) setErrors((prev) => { const n = { ...prev }; delete n.productPartNo; return n })
  }

  function setProcess(processId: string) {
    const pd = processDetails.find((p) => p.id === processId)
    setForm((prev) => ({
      ...prev,
      processId,
      processName: pd ? pd.operationDetail : '',
      finalInspection: pd && pd.isFinalInspection === true ? true : prev.finalInspection,
    }))
    if (errors.processId) setErrors((prev) => { const n = { ...prev }; delete n.processId; return n })
  }

  function setLine(idx: number, key: keyof LineForm, val: string) {
    setForm((prev) => ({ ...prev, lines: prev.lines.map((l, i) => (i === idx ? { ...l, [key]: val } : l)) }))
    if (errors.lines) setErrors((prev) => { const n = { ...prev }; delete n.lines; return n })
  }

  function duplicateLine(idx: number) {
    setForm((prev) => {
      const copy = { ...prev.lines[idx] }
      const lines = [...prev.lines]
      lines.splice(idx + 1, 0, copy)
      return { ...prev, lines }
    })
  }

  function removeLine(idx: number) {
    setForm((prev) => ({ ...prev, lines: prev.lines.length > 1 ? prev.lines.filter((_, i) => i !== idx) : [emptyLine()] }))
  }

  function downloadSampleCsv() {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'quality-plan-lines-sample.csv'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function handleCsvFile(file: File) {
    setUploadError('')
    const reader = new FileReader()
    reader.onload = () => {
      const text = String(reader.result || '')
      const rows = parseCsv(text)
      if (rows.length === 0) { setUploadError('CSV file is empty'); return }
      const headerIdx = rows.findIndex((r) => r.some((c) => HEADER_MAP[c.trim().toLowerCase().replace(/\s+/g, '')] !== undefined))
      if (headerIdx < 0) { setUploadError('No recognized header row found. Use the sample CSV format.'); return }
      const headers = rows[headerIdx].map((h) => HEADER_MAP[h.trim().toLowerCase().replace(/\s+/g, '')] || null)
      const parsed: LineForm[] = []
      for (let r = headerIdx + 1; r < rows.length; r++) {
        const line: LineForm = emptyLine()
        let hasData = false
        rows[r].forEach((cell, i) => {
          const key = headers[i]
          if (key && cell.trim() !== '') { line[key] = cell.trim(); hasData = true }
        })
        if (hasData) {
          const instName = line.instrumentRequired.toLowerCase().trim()
          const match = instruments.find((i) => i.instrumentId.toLowerCase() === instName || i.instrumentName.toLowerCase() === instName)
          if (match) line.instrumentRequired = match.instrumentId
          line.unit = normalizeUnitValue(line.unit)
          parsed.push(line)
        }
      }
      if (parsed.length === 0) { setUploadError('No valid data rows found in the CSV.'); return }
      setForm((prev) => ({ ...prev, lines: [...prev.lines.filter((l) => l.characteristic.trim() !== ''), ...parsed] }))
      if (errors.lines) setErrors((prev) => { const n = { ...prev }; delete n.lines; return n })
    }
    reader.onerror = () => setUploadError('Could not read the file.')
    reader.readAsText(file)
  }

  async function openCreate() {
    try {
      const planId = await fetchNextQualityPlanId()
      setForm({ ...emptyForm, planId, lines: [emptyLine()] })
    } catch {
      setForm({ ...emptyForm, planId: 'QP-NEW', lines: [emptyLine()] })
    }
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(item: typeof qualityPlans[0]) {
    setForm({
      planId: item.planId,
      productPartNo: item.productPartNo,
      productName: item.productName || '',
      revision: item.revision || '',
      processId: item.processId || '',
      processName: item.processName || '',
      samplesRequired: item.samplesRequired != null ? item.samplesRequired.toString() : '',
      finalInspection: item.finalInspection === true,
      lines: orderedPlanLines<LineForm | QualityPlanLine>(item.lines && item.lines.length ? item.lines : [{ ...emptyLine(), characteristic: '' }]).map((l) => ({
        balloonNo: l.balloonNo || '', zone: l.zone || '', dimnDesc: l.dimnDesc || '',
        characteristic: l.characteristic, basicDimn: l.basicDimn || '', unit: l.unit || '',
        tolLower: l.tolLower || '', tolUpper: l.tolUpper || '', instrumentRequired: l.instrumentRequired || '',
      })),
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: typeof qualityPlans[0]) {
    setForm({
      planId: item.planId,
      productPartNo: item.productPartNo,
      productName: item.productName || '',
      revision: item.revision || '',
      processId: item.processId || '',
      processName: item.processName || '',
      samplesRequired: item.samplesRequired != null ? item.samplesRequired.toString() : '',
      finalInspection: item.finalInspection === true,
      lines: orderedPlanLines(item.lines).map((l) => ({
        balloonNo: l.balloonNo || '', zone: l.zone || '', dimnDesc: l.dimnDesc || '',
        characteristic: l.characteristic, basicDimn: l.basicDimn || '', unit: l.unit || '',
        tolLower: l.tolLower || '', tolUpper: l.tolUpper || '', instrumentRequired: l.instrumentRequired || '',
      })),
    })
    setErrors({})
    setEditId(item.id)
    setMode('view')
    setShowForm(true)
  }

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    const header = {
      planId: form.planId,
      productPartNo: form.productPartNo,
      productName: form.productName || null,
      revision: form.revision || null,
      processId: isPart ? null : (form.processId || null),
      processName: isPart ? null : (form.processName || null),
      samplesRequired: form.samplesRequired ? parseInt(form.samplesRequired, 10) : null,
      finalInspection: isPart ? false : form.finalInspection,
    }
    const lines = form.lines
      .filter((l) => l.characteristic.trim() !== '')
      .map((l) => ({
        balloonNo: l.balloonNo, zone: l.zone, dimnDesc: l.dimnDesc,
        characteristic: l.characteristic, basicDimn: l.basicDimn, unit: l.unit,
        tolLower: l.tolLower, tolUpper: l.tolUpper, instrumentRequired: l.instrumentRequired,
      }))
    setSaving(true)
    try {
      if (editId && mode === 'edit') {
        await updateQualityPlan(editId, { header, lines })
      } else {
        await addQualityPlan({ header, lines })
      }
      setShowForm(false)
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to save'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    await del.confirmDelete(async (id) => {
      await deleteQualityPlan(id)
    })
  }

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)
  const [viewPlanId, setViewPlanId] = useState<string | null>(null)
  const [viewLines, setViewLines] = useState<LineForm[]>([])
  const [editingRow, setEditingRow] = useState<number | null>(null)
  const [viewerError, setViewerError] = useState('')

  const viewPlan = viewPlanId ? qualityPlans.find((p) => p.id === viewPlanId) : null

  function openLinesViewer(item: typeof qualityPlans[0]) {
    setViewLines(orderedPlanLines(item.lines).map((l) => ({
      balloonNo: l.balloonNo || '', zone: l.zone || '', dimnDesc: l.dimnDesc || '',
      characteristic: l.characteristic, basicDimn: l.basicDimn || '', unit: l.unit || '',
      tolLower: l.tolLower || '', tolUpper: l.tolUpper || '', instrumentRequired: l.instrumentRequired || '',
    })))
    setEditingRow(null)
    setViewerError('')
    setViewPlanId(item.id)
  }

  function setViewLine(idx: number, key: keyof LineForm, val: string) {
    setViewLines((prev) => prev.map((l, i) => (i === idx ? { ...l, [key]: val } : l)))
    setViewerError('')
  }

  function deleteViewLine(idx: number) {
    setViewLines((prev) => prev.filter((_, i) => i !== idx))
    setEditingRow((prev) => (prev === idx ? null : prev))
    setViewerError('')
  }

  async function saveViewerLines() {
    if (!viewPlan) return
    const invalidIdx = viewLines.findIndex((l) => !l.characteristic.trim())
    if (invalidIdx >= 0) { setViewerError(`Row ${invalidIdx + 1}: Characteristic is required`); return }
    setSaving(true)
    try {
      await updateQualityPlan(viewPlan.id, {
        header: {},
        lines: viewLines.map((l) => ({
          balloonNo: l.balloonNo, zone: l.zone, dimnDesc: l.dimnDesc,
          characteristic: l.characteristic, basicDimn: l.basicDimn, unit: l.unit,
          tolLower: l.tolLower, tolUpper: l.tolUpper, instrumentRequired: l.instrumentRequired,
        })),
      })
      setViewPlanId(null)
    } finally {
      setSaving(false)
    }
  }

  const lineInputCls = 'h-8 w-full min-w-16 rounded-md border border-border bg-background px-2 text-xs text-text-primary outline-none focus:border-primary focus:ring-1 focus:ring-primary/40'
  const isView = mode === 'view'

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Quality</span><span>/</span><span className="text-text-primary font-medium">{getName('quality_plan')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('quality_plan')}</h1><p className="text-sm text-text-muted mt-0.5">Plan ID auto-generates; pick product, revision auto-fetches, then select process and add inspection lines</p></div>
            {can('QUALITY_PLAN_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search plan ID, product, process..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setApplied({ product: '', process: '', batch: '' }) }}
            count={filtered.length}
          >
            <CascadingSearch
              productOptions={productOpts}
              processOptions={getProcessOptionsFor}
              batchOptions={() => []}
              applied={applied}
              onApply={setApplied}
              onClear={() => setApplied({ product: '', process: '', batch: '' })}
              productLabel="Product/Part"
              isPart={(v) => allParts.some((p) => p.partNo === v)}
            />
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching plans found' : 'No records yet. Click "Create New" to add a quality plan.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-2 py-2 w-8"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Plan ID</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product / Part</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Process</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Lines</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Created</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => (
                    <Fragment key={item.id}>
                    <tr className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-2 py-2">
                        <button onClick={() => openLinesViewer(item)} className="p-1 text-text-muted hover:text-primary rounded-md hover:bg-sidebar-hover" title="View / edit lines">
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                      </td>
                      <td className="px-3 py-2 text-text-primary font-medium">{item.planId}</td>
                      <td className="px-3 py-2 text-text-primary">
                        {item.productName ? <span className="font-medium">{item.productName}</span> : null}
                        <span className={item.productName ? 'block text-text-muted' : ''}>{item.productPartNo}</span>
                      </td>
                      <td className="px-3 py-2 text-text-muted">{item.revision || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{item.processName || '-'}{item.finalInspection && <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-warning/10 text-warning">Final</span>}</td>
                      <td className="px-3 py-2">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-primary/10 text-primary">{item.lineCount ?? 0} lines</span>
                      </td>
                      <td className="px-3 py-2 text-text-muted">{new Date(item.createdAt).toLocaleDateString()}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                          {can('QUALITY_PLAN_EDIT') && (
                          <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                          )}
                          {can('QUALITY_PLAN_DELETE') && (
                          <button onClick={() => del.openDeleteModal(item.id, item.planId)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                          )}
                        </div>
                      </td>
                    </tr>
                    </Fragment>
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
              <div>
                <h2 className="text-sm font-semibold text-text-primary">{mode === 'view' ? 'Quality Plan' : editId ? 'Edit Quality Plan' : 'Create Quality Plan'}</h2>
                <p className="text-xs text-text-muted mt-0.5">{form.planId || 'Plan ID auto-generates'}</p>
              </div>
              <button onClick={() => setShowForm(false)} className="p-1.5 text-text-muted hover:text-text-primary rounded-lg hover:bg-sidebar-hover"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex-1 overflow-auto min-h-0 p-6">
              <div className="space-y-4">
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            <div>
              <label className="block text-sm font-medium text-text-primary mb-1">Plan ID <span className="text-text-muted font-normal">(auto)</span></label>
              <Input id="qpPlanId" value={form.planId} readOnly disabled placeholder="Auto-generated" />
            </div>
            <div>
              <label className="block text-sm font-medium text-text-primary mb-1">Revision</label>
              <Input id="qpRevision" value={form.revision} readOnly disabled placeholder="Auto-fetched from product" />
            </div>
          </div>

          <div>
            <SearchableSelect
              id="qpProduct"
              label="Product / Part *"
              entity="product"
              options={productOpts}
              placeholder="Search product or part..."
              value={form.productPartNo}
              onChange={(v) => setProduct(v)}
              disabled={isView}
            />
            {errors.productPartNo && <p className="mt-1 text-xs text-error">{errors.productPartNo}</p>}
            <p className="mt-1 flex items-center gap-1 text-[11px] text-text-muted"><Info className="w-3 h-3" />Revision &amp; details auto-fetch on selection</p>
          </div>

          <div>
            {isPart ? (
              <Input id="qpProcess" label="Process (optional)" placeholder="Parts don't require a process — select one if needed" value={form.processId ? (processOpts.find((p) => p.value === form.processId)?.label || form.processId) : ''} readOnly disabled />
            ) : processOpts.length > 0 ? (
              <Select id="qpProcess" label="Process *" options={processOpts} placeholder="Select process..." value={form.processId} onChange={(e) => setProcess(e.target.value)} disabled={isView} />
            ) : (
              <Input id="qpProcess" label="Process *" placeholder={form.productPartNo ? 'No processes found for this product' : 'Select a product to load processes'} disabled />
            )}
            {errors.processId && <p className="mt-1 text-xs text-error">{errors.processId}</p>}
          </div>

          <div>
            <div className="rounded-lg border border-border bg-sidebar-hover/50 px-3 py-2.5">
              <label className="block text-[11px] font-medium text-text-muted mb-1">Batch Selection</label>
              <p className="text-xs text-text-muted flex items-center gap-1"><Info className="w-3.5 h-3.5 text-primary shrink-0" />Batch is selected during in-process inspection, not at plan creation.</p>
            </div>
          </div>

          <div>
            <Input id="qpSamples" label="Samples to Test (per inspection)" type="number" min={0} placeholder="e.g. 5" value={form.samplesRequired} onChange={(e) => setForm((prev) => ({ ...prev, samplesRequired: e.target.value }))} disabled={isView} />
            {errors.samplesRequired && <p className="mt-1 text-xs text-error">{errors.samplesRequired}</p>}
            {!errors.samplesRequired && <p className="mt-1 text-[11px] text-text-muted">Inspection cannot be completed until this many serial numbers have been tested (leave blank for no limit).</p>}
            {errors.samplesRequired && <p className="mt-1 text-xs text-error">{errors.samplesRequired}</p>}
          </div>

          <div className={`flex items-center gap-3 py-2 ${isPart ? 'opacity-50' : ''}`}>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={isPart ? false : form.finalInspection}
                onChange={(e) => setForm((prev) => ({ ...prev, finalInspection: e.target.checked }))}
                disabled={isView || isPart}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-text-muted/30 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary"></div>
            </label>
            <div>
              <span className="text-sm font-medium text-text-primary">Final Inspection</span>
              <p className="text-[11px] text-text-muted">{isPart ? 'Not available for parts — final inspection runs only for products on a production batch / route card.' : 'Auto-enabled when the selected process is marked as a Final Inspection process. Route card: all other processes must be Completed first.'}</p>
            </div>
          </div>

          <div className="pt-2">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h3 className="text-sm font-semibold text-text-primary">Inspection Lines</h3>
                <p className="text-[11px] text-text-muted mt-0.5">{form.lines.length} line{form.lines.length !== 1 ? 's' : ''} — add, duplicate or bulk upload</p>
              </div>
              {!isView && (
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={downloadSampleCsv}><FileDown className="w-3.5 h-3.5 mr-1" />Sample CSV</Button>
                  <Button variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()}><Upload className="w-3.5 h-3.5 mr-1" />Bulk Upload</Button>
                  <Button size="sm" onClick={() => setForm((prev) => ({ ...prev, lines: [...prev.lines, emptyLine()] }))}><Plus className="w-3.5 h-3.5 mr-1" />Add Row</Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) handleCsvFile(f); e.target.value = '' }}
                  />
                </div>
              )}
            </div>
            {uploadError && <p className="mb-2 text-xs text-error">{uploadError}</p>}

            <div className="border border-border rounded-lg overflow-hidden">
              <div className="max-h-80 overflow-auto">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-surface-muted border-b border-border">
                      <th className="px-2 py-2 text-left font-medium text-text-muted w-8">#</th>
                      <th className="px-2 py-2 text-left font-medium text-text-muted">Balloon No</th>
                      <th className="px-2 py-2 text-left font-medium text-text-muted">Zone</th>
                      <th className="px-2 py-2 text-left font-medium text-text-muted">Dimn Desc</th>
                      <th className="px-2 py-2 text-left font-medium text-text-muted">Characteristic *</th>
                      <th className="px-2 py-2 text-left font-medium text-text-muted">Basic Dimn</th>
                      <th className="px-2 py-2 text-left font-medium text-text-muted">Unit</th>
                      <th className="px-2 py-2 text-left font-medium text-text-muted">Tol Lower</th>
                      <th className="px-2 py-2 text-left font-medium text-text-muted">Tol Upper</th>
                      <th className="px-2 py-2 text-left font-medium text-text-muted min-w-[180px]">Instrument</th>
                      {!isView && <th className="px-2 py-2 text-right font-medium text-text-muted w-16">Actions</th>}
                    </tr>
                  </thead>
                   <tbody className="divide-y divide-border">
                    {form.lines.map((line, idx) => (
                      <tr key={idx} className="hover:bg-sidebar-hover">
                        <td className="px-2 py-1.5 text-text-muted">{idx + 1}</td>
                        {(['balloonNo', 'zone', 'dimnDesc', 'characteristic', 'basicDimn'] as const).map((key) => (
                          <td key={key} className="px-2 py-1.5">
                            {isView ? (
                              <span className={line[key] ? '' : 'text-text-muted'}>{line[key] || '-'}</span>
                            ) : (
                              <input
                                className={lineInputCls}
                                value={line[key]}
                                placeholder={key === 'characteristic' ? 'required' : ''}
                                onChange={(e) => setLine(idx, key, e.target.value)}
                              />
                            )}
                          </td>
                        ))}
                        <td className="px-2 py-1.5">
                          {isView ? (
                            <span className={line.unit ? '' : 'text-text-muted'}>{line.unit || '-'}</span>
                          ) : (
                            <select
                              className={lineInputCls}
                              value={line.unit}
                              onChange={(e) => setLine(idx, 'unit', e.target.value)}
                            >
                              <option value="">Select...</option>
                              {unitOptionsFor(line.unit).map((unit) => (
                                <option key={unit.value} value={unit.value}>{unit.label}</option>
                              ))}
                            </select>
                          )}
                        </td>
                        {(['tolLower', 'tolUpper'] as const).map((key) => (
                          <td key={key} className="px-2 py-1.5">
                            {isView ? (
                              <span className={line[key] ? '' : 'text-text-muted'}>{line[key] || '-'}</span>
                            ) : (
                              <input
                                className={lineInputCls}
                                value={line[key]}
                                onChange={(e) => setLine(idx, key, e.target.value)}
                              />
                            )}
                          </td>
                        ))}
                        <td className="px-2 py-1.5">
                          {isView ? (
                            <span className={line.instrumentRequired ? '' : 'text-text-muted'}>{line.instrumentRequired || '-'}</span>
                          ) : (
                            <InstrumentPicker
                              options={instOpts}
                              value={line.instrumentRequired}
                              onChange={(v) => setLine(idx, 'instrumentRequired', v)}
                            />
                          )}
                        </td>
                        {!isView && (
                          <td className="px-2 py-1.5">
                            <div className="flex items-center justify-end gap-0.5">
                              <button type="button" title="Duplicate row" onClick={() => duplicateLine(idx)} className="p-1.5 text-text-muted hover:text-primary rounded-md hover:bg-sidebar-hover"><Copy className="w-3.5 h-3.5" /></button>
                              <button type="button" title="Remove row" onClick={() => removeLine(idx)} className="p-1.5 text-text-muted hover:text-error rounded-md hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            {errors.lines && <p className="mt-1 text-xs text-error">{errors.lines}</p>}
            {!isView && (
              <p className="mt-1.5 text-[11px] text-text-muted">Bulk upload: use the sample CSV format — headers {CSV_HEADERS.join(', ')}.</p>
            )}
          </div>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-border shrink-0 flex items-center justify-between">
              <div className="text-xs text-text-muted">Plan: {form.planId}</div>
              <div className="flex items-center gap-3">
                <Button variant="secondary" size="sm" onClick={() => setShowForm(false)}>Cancel</Button>
                {!isView && <Button size="sm" onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
              </div>
            </div>
          </div>
        </div>
      )}

      <DeleteConfirmModal open={del.showDeleteModal} onClose={del.closeDeleteModal} onConfirm={handleDelete} recordName={del.recordName} recordType={del.recordType} dependencies={del.dependencies} loading={del.loadingDeps || del.deleting} />

      {viewPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-black/70" onClick={() => setViewPlanId(null)} />
          <div className="relative bg-surface shadow-xl w-full h-[92vh] mx-4 rounded-xl border border-border flex flex-col animate-slide-in">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-semibold text-text-primary">{viewPlan.planId}</h2>
                <span className="text-xs text-text-muted">{viewPlan.productName || viewPlan.productPartNo} · Rev {viewPlan.revision || '-'} · {viewPlan.processName || '-'}</span>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => setViewLines((prev) => { const next = [...prev, emptyLine()]; setTimeout(() => setEditingRow(next.length - 1), 0); return next })}><Plus className="w-3.5 h-3.5 mr-1" />Add Row</Button>
                <button onClick={() => setViewPlanId(null)} className="p-1.5 text-text-muted hover:text-text-primary rounded-lg hover:bg-sidebar-hover"><X className="w-4 h-4" /></button>
              </div>
            </div>
            <div className="flex-1 overflow-auto min-h-0">
              {viewLines.length > 0 ? (
                <table className="w-full text-xs">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-surface-muted border-b border-border">
                      <th className="px-3 py-2 text-left font-medium text-text-muted w-10">#</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Balloon No</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Zone</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Dimn Desc</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Characteristic</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Basic Dimn</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Tol Lower</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Tol Upper</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted min-w-[180px]">Instrument</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted w-16">Actions</th>
                    </tr>
                  </thead>
                   <tbody className="divide-y divide-border">
                    {viewLines.map((l, i) => (
                      <tr key={i} className="hover:bg-sidebar-hover transition-colors">
                        <td className="px-3 py-2 text-text-muted">{i + 1}</td>
                        {(['balloonNo', 'zone', 'dimnDesc', 'characteristic', 'basicDimn'] as const).map((key) => (
                          <td key={key} className="px-3 py-2">
                            {editingRow === i ? (
                              <input
                                className="h-8 w-full min-w-16 rounded-md border border-border bg-background px-2 text-xs text-text-primary outline-none focus:border-primary focus:ring-1 focus:ring-primary/40"
                                value={l[key]}
                                onChange={(e) => setViewLine(i, key, e.target.value)}
                              />
                            ) : (
                              <span className={l[key] ? '' : 'text-text-muted'}>{l[key] || '-'}</span>
                            )}
                          </td>
                        ))}
                        <td className="px-3 py-2">
                          {editingRow === i ? (
                            <select
                              className="h-8 w-full min-w-16 rounded-md border border-border bg-background px-2 text-xs text-text-primary outline-none focus:border-primary focus:ring-1 focus:ring-primary/40"
                              value={l.unit}
                              onChange={(e) => setViewLine(i, 'unit', e.target.value)}
                            >
                              <option value="">Select...</option>
                              {unitOptionsFor(l.unit).map((unit) => (
                                <option key={unit.value} value={unit.value}>{unit.label}</option>
                              ))}
                            </select>
                          ) : (
                            <span className={l.unit ? '' : 'text-text-muted'}>{l.unit || '-'}</span>
                          )}
                        </td>
                        {(['tolLower', 'tolUpper'] as const).map((key) => (
                          <td key={key} className="px-3 py-2">
                            {editingRow === i ? (
                              <input
                                className="h-8 w-full min-w-16 rounded-md border border-border bg-background px-2 text-xs text-text-primary outline-none focus:border-primary focus:ring-1 focus:ring-primary/40"
                                value={l[key]}
                                onChange={(e) => setViewLine(i, key, e.target.value)}
                              />
                            ) : (
                              <span className={l[key] ? '' : 'text-text-muted'}>{l[key] || '-'}</span>
                            )}
                          </td>
                        ))}
                        <td className="px-3 py-2">
                          {editingRow === i ? (
                            <InstrumentPicker
                              options={instOpts}
                              value={l.instrumentRequired}
                              onChange={(v) => setViewLine(i, 'instrumentRequired', v)}
                            />
                          ) : (
                            <span className={l.instrumentRequired ? '' : 'text-text-muted'}>{l.instrumentRequired || '-'}</span>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center justify-end gap-0.5">
                            <button type="button" title={editingRow === i ? 'Done' : 'Edit row'} onClick={() => setEditingRow(editingRow === i ? null : i)} className={`p-1.5 rounded-md hover:bg-sidebar-hover ${editingRow === i ? 'text-success' : 'text-text-muted hover:text-primary'}`}>
                              {editingRow === i ? <Check className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                            </button>
                            {editingRow !== i && (
                              <button type="button" title="Delete row" onClick={() => deleteViewLine(i)} className="p-1.5 text-text-muted hover:text-error rounded-md hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="text-xs text-text-muted py-6 text-center">No lines in this plan. Click &quot;Add Row&quot; to add inspection lines.</p>
              )}
            </div>
            <div className="px-5 py-3 border-t border-border shrink-0 flex items-center justify-between">
              <div>
                {viewerError && <span className="text-xs text-error">{viewerError}</span>}
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-text-muted">{viewLines.length} inspection line{viewLines.length !== 1 ? 's' : ''}</span>
                <Button variant="secondary" size="sm" onClick={() => setViewPlanId(null)}>Cancel</Button>
                <Button variant="secondary" size="sm" onClick={saveViewerLines} loading={saving}>Save</Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
