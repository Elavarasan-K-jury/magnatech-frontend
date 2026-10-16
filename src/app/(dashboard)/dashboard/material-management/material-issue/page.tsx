'use client'

import { useState, useMemo, useEffect, useRef, Fragment } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useMaterialStore } from '@/store/materialStore'
import { useAuthStore } from '@/store/authStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { Eye, Plus, Pencil, Printer, X, ChevronDown } from 'lucide-react'
import { inDateRange, fmtQty } from '@/lib/utils'
import { toast } from '@/components/ui/Toast'
import { useFY } from '@/store/fyStore'
import { getMaterialRequirements, withPickerFallback, getMaterialRequirementOptions } from '@/lib/api'
import type { MaterialIssue, MaterialRequirement } from '@/types'
import { useFeatureNames } from '@/hooks/useFeatureNames'

interface IssueRow {
  key: string
  partNumber: string
  description: string
  requiredQty: number | null
  issuedQty: string
  mrRequirementId: string | null
  mrNumber: string | null
  make: string
  manufacturer: string
  heatCode: string
}

interface PreviewRow {
  partNumber: string
  description: string
  requiredQty: number | null
  issuedQty: number
  heatCode: string
}

interface PreviewRecord {
  issueNo: string
  date: string
  mrNumber: string
  remarks: string
  rows: PreviewRow[]
}

interface FormData {
  issueNo: string; date: string; mrNumber: string; remarks: string
}
type Errors = Partial<Record<keyof FormData, string>> & { rows?: string }

const emptyForm: FormData = {
  issueNo: '', date: '', mrNumber: '', remarks: '',
}

const genKey = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

export default function MaterialIssuePage() {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const { stockRegister, materialIssues, materialInwards, addMaterialIssue, updateMaterialIssue, fetchStockRegister, fetchMaterialIssues, fetchMaterialInwards } = useMaterialStore()
  useEffect(() => { fetchStockRegister(); fetchMaterialIssues(); fetchMaterialInwards() }, [])
  const [requisitions, setRequisitions] = useState<MaterialRequirement[]>([])
  useEffect(() => {
    withPickerFallback(getMaterialRequirements(), getMaterialRequirementOptions as () => Promise<MaterialRequirement[]>)
      .then((rows) => setRequisitions(rows || []))
      .catch((err) => { toast.error('Failed to load material requisitions: ' + (err?.response?.data?.message || err?.message || 'Unknown error')); setRequisitions([]) })
  }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [rows, setRows] = useState<IssueRow[]>([])
  const [preview, setPreview] = useState<PreviewRecord | null>(null)
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)

  function toggleGroup(key: string) {
    setExpandedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const mrGroups = useMemo(() => {
    const map = new Map<string, MaterialRequirement[]>()
    requisitions.forEach((r) => {
      if (!r.mrNumber) return
      if (r.status === 'Issued') return
      const list = map.get(r.mrNumber) || []
      list.push(r)
      map.set(r.mrNumber, list)
    })
    return map
  }, [requisitions])
  const mrOpts = Array.from(mrGroups.entries()).map(([value, list]) => {
    const parts = list.map((r) => r.componentPartNo)
    const shown = parts.slice(0, 3).join(', ')
    const more = parts.length > 3 ? ` +${parts.length - 3} more` : ''
    return { value, label: `${value} (${parts.length} part${parts.length !== 1 ? 's' : ''}) - ${shown}${more}` }
  })

  const currentStock = useMemo(() => {
    const map = new Map<string, number>()
    stockRegister.forEach((r) => {
      const current = map.get(r.partNumber) || 0
      map.set(r.partNumber, current + (Number(r.currentStock) || 0))
    })
    return map
  }, [stockRegister])

  const balanceStock = useMemo(() => {
    const map = new Map<string, number>()
    stockRegister.forEach((r) => {
      const key = `${r.partNumber}|${r.make || ''}|${r.manufacturer || ''}`
      const current = map.get(key) || 0
      map.set(key, current + (Number(r.currentStock) || 0))
    })
    return map
  }, [stockRegister])

  const stockOptions = useMemo(() => {
    const map = new Map<string, { make: string; manufacturer: string; stock: number }[]>()
    stockRegister.forEach((r) => {
      const list = map.get(r.partNumber) || []
      list.push({ make: r.make || '', manufacturer: r.manufacturer || '', stock: Number(r.currentStock) || 0 })
      map.set(r.partNumber, list)
    })
    return map
  }, [stockRegister])

  const latestHeatByPart = useMemo(() => {
    const map = new Map<string, string>()
    const inwards = materialInwards as unknown as Array<{
      createdAt?: string
      lines?: Array<{ partNumber?: string | null; heatCode?: string | null }>
    }>
    const sorted = [...inwards].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    for (const rec of sorted) {
      for (const l of rec.lines || []) {
        const pn = l.partNumber || ''
        if (pn && l.heatCode && !map.has(pn)) map.set(pn, l.heatCode)
      }
    }
    return map
  }, [materialInwards])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return materialIssues.filter(
      (i) =>
        inDateRange(i.date, dateFrom || fyStart, dateTo || fyEnd) &&
        (!q ||
          i.issueNo.toLowerCase().includes(q) ||
          i.partNumber.toLowerCase().includes(q) ||
          (i.mrNumber || '').toLowerCase().includes(q) ||
          (i.heatCode || '').toLowerCase().includes(q) ||
          (i.description || '').toLowerCase().includes(q))
    )
  }, [materialIssues, search, dateFrom, dateTo, fyStart, fyEnd])

  const groups = useMemo(() => {
    const map = new Map<string, MaterialIssue[]>()
    filtered.forEach((i) => {
      const list = map.get(i.issueNo) || []
      list.push(i)
      map.set(i.issueNo, list)
    })
    return Array.from(map.entries()).map(([key, records]) => ({ key, records }))
  }, [filtered])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.issueNo.trim()) e.issueNo = 'Issue No is required'
    if (rows.length === 0) e.rows = 'Select an MR Number to load parts'
    rows.forEach((r) => {
      const qty = Number(r.issuedQty)
      if (r.issuedQty === '' || !(qty > 0)) e.rows = 'Issued quantity must be greater than 0 for every part'
      if (r.requiredQty != null && qty > r.requiredQty) e.rows = `Issued qty for ${r.partNumber} cannot exceed required (${fmtQty(r.requiredQty)})`
    })
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setRows([])
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: MaterialIssue) {
    const req = requisitions.find((r) => r.id === item.mrRequirementId)
    setForm({
      issueNo: item.issueNo, date: item.date || '',
      mrNumber: item.mrNumber || '', remarks: item.remarks || '',
    })
    setRows([{
      key: genKey(),
      partNumber: item.partNumber,
      description: item.description || '',
      requiredQty: req ? Number(req.quantityTotal) : null,
      issuedQty: String(item.quantityIssued),
      mrRequirementId: item.mrRequirementId || null,
      mrNumber: item.mrNumber || null,
      make: item.make || '',
      manufacturer: item.manufacturer || '',
      heatCode: item.heatCode || '',
    }])
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: MaterialIssue) {
    openEdit(item)
    setMode('view')
  }

  function handleMrChange(val: string) {
    const list = mrGroups.get(val) || []
    const seen = new Set<string>()
    const unique = list.filter((r) => {
      if (seen.has(r.id)) return false
      seen.add(r.id)
      return true
    })
    setForm((prev) => ({ ...prev, mrNumber: val }))
    setRows(unique.map((r) => {
      const total = Number(r.quantityTotal) || 0
      const issued = Number(r.issuedQuantity ?? 0)
      return {
        key: genKey(),
        partNumber: r.componentPartNo,
        description: r.componentPartName || '',
        requiredQty: total,
        issuedQty: String(Math.max(0, total - issued)),
        mrRequirementId: r.id,
        mrNumber: val,
        make: '',
        manufacturer: '',
        heatCode: latestHeatByPart.get(r.componentPartNo) || '',
      }
    }))
    setErrors((prev) => { const n = { ...prev }; delete n.rows; return n })
  }

  function removeRow(key: string) {
    setRows((prev) => prev.filter((r) => r.key !== key))
  }

  function setRowQty(key: string, value: string) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, issuedQty: value } : r)))
  }

  function setRowHeat(key: string, value: string) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, heatCode: value } : r)))
  }

  function doSave(): boolean {
    if (savingRef.current) return false
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return false
    savingRef.current = true
    setSaving(true)
    if (editId) {
      const row = rows[0]
      updateMaterialIssue(editId, {
        issueNo: form.issueNo, date: form.date || null,
        partNumber: row.partNumber, description: row.description || null,
        quantityIssued: Number(row.issuedQty), remarks: form.remarks || null,
        mrNumber: row.mrNumber || null, mrRequirementId: row.mrRequirementId,
        make: row.make || null, manufacturer: row.manufacturer || null,
        heatCode: row.heatCode?.trim() || null,
      })
        .then(() => { toast.success('Material issue updated') })
        .catch((err: any) => { toast.error(err?.response?.data?.message || err?.message || 'Failed to save material issue') })
        .finally(() => { savingRef.current = false; setSaving(false) })
      return true
    }
    Promise.all(rows.map((r) =>
      addMaterialIssue({
        issueNo: form.issueNo, date: form.date || null,
        partNumber: r.partNumber, description: r.description || null,
        quantityIssued: Number(r.issuedQty), remarks: form.remarks || null,
        mrNumber: r.mrNumber, mrRequirementId: r.mrRequirementId,
        make: r.make || null, manufacturer: r.manufacturer || null,
        heatCode: r.heatCode?.trim() || null,
      })
    )).then(() => {
      toast.success('Material issue created')
      return fetchMaterialIssues()
    }).then(() => withPickerFallback(getMaterialRequirements(), getMaterialRequirementOptions as () => Promise<MaterialRequirement[]>)
        .then((rows) => setRequisitions(rows || []))
        .catch(() => {})
    ).catch((err: any) => { toast.error(err?.response?.data?.message || err?.message || 'Failed to save material issue') })
      .finally(() => { savingRef.current = false; setSaving(false) })
    return true
  }

  function submitAndPrint() {
    if (!doSave()) return
    setShowForm(false)
    setPreview({
      issueNo: form.issueNo, date: form.date || '', mrNumber: form.mrNumber,
      remarks: form.remarks,
      rows: rows.map((r) => ({
        partNumber: r.partNumber, description: r.description,
        requiredQty: r.requiredQty, issuedQty: Number(r.issuedQty),
        heatCode: r.heatCode,
      })),
    })
  }

  function formPreviewRecord(): PreviewRecord {
    return {
      issueNo: form.issueNo, date: form.date || '', mrNumber: form.mrNumber,
      remarks: form.remarks,
      rows: rows.map((r) => ({
        partNumber: r.partNumber, description: r.description,
        requiredQty: r.requiredQty, issuedQty: Number(r.issuedQty),
        heatCode: r.heatCode,
      })),
    }
  }

  function handlePrint(r: PreviewRecord) {
    const w = window.open('', '_blank', 'width=820,height=640')
    if (!w) return
    const lineRows = r.rows.map((row) => `<tr>
        <td>${row.partNumber}</td>
        <td>${row.description || '-'}</td>
        <td>${row.heatCode || '-'}</td>
        <td style="text-align:right">${row.requiredQty != null ? fmtQty(row.requiredQty) : '-'}</td>
        <td style="text-align:right">${fmtQty(row.issuedQty)}</td>
      </tr>`).join('')
    w.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Material Issue - ${r.issueNo}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; padding: 24px; color: #111; }
    h1 { font-size: 18px; margin: 0 0 4px; }
    .sub { color: #555; font-size: 12px; margin-bottom: 18px; }
    .meta { display: flex; flex-wrap: wrap; gap: 10px 40px; font-size: 13px; margin-bottom: 20px; }
    .meta b { font-weight: 600; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border: 1px solid #999; padding: 7px 10px; text-align: left; }
    th { background: #f0f0f0; }
    .sign { display: flex; justify-content: space-between; margin-top: 60px; font-size: 13px; }
    .sign div { width: 30%; }
    .sign .line { border-top: 1px solid #333; margin-top: 32px; text-align: center; padding-top: 6px; }
  </style>
</head>
<body>
  <h1>Material Issue</h1>
  <div class="sub">Material Issue Voucher</div>
  <div class="meta">
    <div><b>Issue No:</b> ${r.issueNo}</div>
    <div><b>Date:</b> ${r.date || new Date().toLocaleDateString()}</div>
    <div><b>MR Number:</b> ${r.mrNumber || '-'}</div>
    <div><b>Remarks:</b> ${r.remarks || '-'}</div>
  </div>
  <table>
    <thead><tr><th>Part Number</th><th>Description</th><th>Heat Code</th><th style="text-align:right">Required Qty</th><th style="text-align:right">Issued Qty</th></tr></thead>
    <tbody>${lineRows}</tbody>
  </table>
  <div class="sign">
    <div class="line">Issued By</div>
    <div class="line">Store In-charge</div>
    <div class="line">Received By</div>
  </div>
</body>
</html>`)
    w.document.close()
    w.focus()
    setTimeout(() => w.print(), 300)
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(groups.length / pageSize)))
  const paged = groups.slice((safePage - 1) * pageSize, safePage * pageSize)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Material Management</span><span>/</span><span className="text-text-primary font-medium">{getName('material_issue')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('material_issue')}</h1><p className="text-sm text-text-muted mt-0.5">Material issue records</p></div>
            {can('MATERIAL_ISSUES_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search issues..."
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
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching issues found' : 'No records yet. Click "Create New" to issue material.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 w-8"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Issue No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">MR Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Parts</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Total Issued</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((g) => {
                    const first = g.records[0]
                    const open = expandedKeys.has(g.key)
                    const totalIssued = g.records.reduce((s, r) => s + (Number(r.quantityIssued) || 0), 0)
                    return (
                      <Fragment key={g.key}>
                      <tr className={`transition-colors cursor-pointer ${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`} onClick={() => toggleGroup(g.key)}>
                        <td className="px-3 py-2">
                          <button onClick={(e) => { e.stopPropagation(); toggleGroup(g.key) }} className="p-1 text-text-muted hover:text-primary rounded"><ChevronDown className={`w-4 h-4 transition-transform ${open ? '' : '-rotate-90'}`} /></button>
                        </td>
                        <td className="px-3 py-2 text-text-primary font-medium">{g.key}</td>
                        <td className="px-3 py-2 text-text-muted">{first.date || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{first.mrNumber || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">
                          <span>{g.records.length} part{g.records.length !== 1 ? 's' : ''}</span>
                        </td>
                        <td className="px-3 py-2 text-text-primary font-medium">{fmtQty(totalIssued)}</td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={(e) => { e.stopPropagation(); openView(first) }} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                            {can('MATERIAL_ISSUES_EDIT') && (
                              <button onClick={(e) => { e.stopPropagation(); openEdit(first) }} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {open && (
                        <tr>
                          <td colSpan={7} className="px-6 py-3 bg-surface-muted">
                            <div className="overflow-x-auto border border-border rounded-lg">
                              <table className="w-full text-xs">
                                <thead><tr className="border-b border-border bg-surface">
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Make</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Manufacturer</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Heat Code</th>
                                  <th className="px-3 py-2 text-right font-medium text-text-muted">Required Qty</th>
                                  <th className="px-3 py-2 text-right font-medium text-text-muted">Issued Qty</th>
                                  <th className="px-3 py-2 text-right font-medium text-text-muted">Balance Stock</th>
                                </tr></thead>
                                <tbody className="divide-y divide-border">
                                  {g.records.map((r) => {
                                    const req = requisitions.find((x) => x.id === r.mrRequirementId)
                                    return (
                                      <tr key={r.id}>
                                        <td className="px-3 py-2 text-text-primary font-medium">{r.partNumber}</td>
                                        <td className="px-3 py-2 text-text-muted">{r.description || '-'}</td>
                                        <td className="px-3 py-2 text-text-muted">{r.make || '-'}</td>
                                        <td className="px-3 py-2 text-text-muted">{r.manufacturer || '-'}</td>
                                        <td className="px-3 py-2 text-text-primary">{r.heatCode || '-'}</td>
                                        <td className="px-3 py-2 text-right text-text-muted">{req ? fmtQty(Number(req.quantityTotal)) : '-'}</td>
                                        <td className="px-3 py-2 text-right text-text-primary font-medium">{fmtQty(r.quantityIssued)}</td>
                                        <td className="px-3 py-2 text-right text-text-muted">{balanceStock.get(`${r.partNumber}|${r.make || ''}|${r.manufacturer || ''}`) ?? '-'}</td>
                                      </tr>
                                    )
                                  })}
                                </tbody>
                              </table>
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
          <Pagination total={groups.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} /></>
          )}
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Material Issue' : 'Add Material Issue'}
        width="xl"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode === 'view' ? (
              <Button onClick={() => handlePrint(formPreviewRecord())}><Printer className="w-4 h-4 mr-1" />Print</Button>
            ) : editId ? (
              <Button onClick={() => { if (doSave()) setShowForm(false) }} loading={saving}>{'Update'}</Button>
            ) : (
              <Button onClick={submitAndPrint} loading={saving}><Printer className="w-4 h-4 mr-1" />Submit &amp; Print</Button>
            )}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="miIssueNo" label="Issue No *" placeholder="e.g. ISS-001" value={form.issueNo} onChange={(e) => setVal('issueNo', e.target.value)} error={errors.issueNo} />
          <Input id="miDate" label="Date" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} />
          {mode === 'create' && (
            mrOpts.length > 0 ? (
              <div className="col-span-2">
                <SearchableSelect
                  id="miMrNumber"
                  label="MR Number *"
                  entity="material requisition"
                  placeholder={requisitions.length > 0 ? 'Type at least 1 letter to search MR numbers...' : 'No open material requisitions found'}
                  options={mrOpts}
                  value={form.mrNumber}
                  onChange={handleMrChange}
                  maxResults={20}
                />
              </div>
            ) : (
              <Input id="miMrNumber" label="MR Number" placeholder={requisitions.length > 0 ? 'All material requisitions are fully issued' : 'No material requisitions yet; create one in Material Requisition'} disabled value={form.mrNumber} />
            )
          )}
        </div>

        <div className="mt-4">
          <p className="text-[11px] font-medium text-text-muted mb-1">Parts to Issue</p>
          {rows.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center border border-dashed border-border rounded-lg bg-surface-muted">Select an MR Number to load its parts automatically.</p>
          ) : (
            <div className="overflow-x-auto border border-border rounded-lg">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border bg-surface">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Make</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Manufacturer</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Heat Code</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Required Qty</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Issued Qty</th>
                  {mode === 'create' && <th className="px-3 py-2 text-right font-medium text-text-muted"></th>}
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {rows.map((r) => {
                    const opts = stockOptions.get(r.partNumber) || []
                    const makes = Array.from(new Set(opts.map((o) => o.make).filter(Boolean)))
                    const mfrs = Array.from(new Set(opts.filter((o) => !r.make || o.make === r.make).map((o) => o.manufacturer).filter(Boolean)))
                    return (
                    <tr key={r.key}>
                      <td className="px-3 py-2 text-text-primary font-medium">{r.partNumber}</td>
                      <td className="px-3 py-2 text-text-muted">{r.description || '-'}</td>
                      <td className="px-3 py-2">
                        {makes.length > 0 ? (
                          <select value={r.make} onChange={(e) => { const v = e.target.value; setRows((prev) => prev.map((row) => row.key === r.key ? { ...row, make: v, manufacturer: '' } : row)) }} className="w-full rounded-lg border border-border bg-surface px-2 py-1 text-sm text-text-primary">
                            <option value="">Select...</option>
                            {makes.map((m) => <option key={m} value={m}>{m}</option>)}
                          </select>
                        ) : <span className="text-text-muted">-</span>}
                      </td>
                      <td className="px-3 py-2">
                        {mfrs.length > 0 ? (
                          <select value={r.manufacturer} onChange={(e) => setRows((prev) => prev.map((row) => row.key === r.key ? { ...row, manufacturer: e.target.value } : row))} className="w-full rounded-lg border border-border bg-surface px-2 py-1 text-sm text-text-primary">
                            <option value="">Select...</option>
                            {mfrs.map((m) => <option key={m} value={m}>{m}</option>)}
                          </select>
                        ) : <span className="text-text-muted">-</span>}
                      </td>
                      <td className="px-3 py-2">
                        <input type="text" maxLength={100} className="w-28 rounded-lg border border-border bg-surface px-2 py-1 text-sm text-text-primary focus:border-primary focus:ring-1 focus:ring-primary" placeholder="e.g. H-12345" value={r.heatCode} onChange={(e) => setRowHeat(r.key, e.target.value)} disabled={mode === 'view'} />
                      </td>
                      <td className="px-3 py-2 text-text-muted">{r.requiredQty != null ? fmtQty(r.requiredQty) : '-'}</td>
                      <td className="px-3 py-2">
                        <input type="number" min="0" className="w-28 rounded-lg border border-border bg-surface px-2 py-1 text-sm text-text-primary focus:border-primary focus:ring-1 focus:ring-primary" placeholder="e.g. 10" value={r.issuedQty} onChange={(e) => setRowQty(r.key, e.target.value)} />
                      </td>
                      {mode === 'create' && (
                        <td className="px-3 py-2 text-right">
                          <button onClick={() => removeRow(r.key)} className="p-1 text-text-muted hover:text-error rounded hover:bg-sidebar-hover" title="Remove part"><X className="w-3.5 h-3.5" /></button>
                        </td>
                      )}
                    </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          {errors.rows && <p className="text-xs text-error mt-1">{errors.rows}</p>}
        </div>

        <div className="mt-4">
          <Input id="miRemarks" label="Remarks" placeholder="Any additional notes..." value={form.remarks} onChange={(e) => setVal('remarks', e.target.value)} />
        </div>
      </SlidePanel>

      <Modal open={!!preview} onClose={() => setPreview(null)} title={`Material Issue Preview - ${preview?.issueNo || ''}`} size="lg" footer={
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setPreview(null)}>Cancel</Button>
          <Button onClick={() => preview && handlePrint(preview)}><Printer className="w-4 h-4 mr-1" />Print</Button>
        </div>
      }>
        {preview && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
              <div className="text-text-primary"><span className="text-text-muted">Issue No:</span> {preview.issueNo}</div>
              <div className="text-text-primary"><span className="text-text-muted">Date:</span> {preview.date || new Date().toLocaleDateString()}</div>
              <div className="text-text-primary"><span className="text-text-muted">MR Number:</span> {preview.mrNumber || '-'}</div>
              <div className="text-text-primary"><span className="text-text-muted">Remarks:</span> {preview.remarks || '-'}</div>
            </div>
            <div className="overflow-x-auto border border-border rounded-lg">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border bg-background/50">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Heat Code</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Required Qty</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Issued Qty</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {preview.rows.map((row, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 text-text-primary">{row.partNumber}</td>
                      <td className="px-3 py-2 text-text-muted">{row.description || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{row.heatCode || '-'}</td>
                      <td className="px-3 py-2 text-right text-text-muted">{row.requiredQty != null ? fmtQty(row.requiredQty) : '-'}</td>
                      <td className="px-3 py-2 text-right text-text-primary font-medium">{fmtQty(row.issuedQty)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
