'use client'

import { useState, useMemo, useEffect, Fragment } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useMaterialStore } from '@/store/materialStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { Eye, Plus, Pencil, Trash2, Printer, X, ChevronDown } from 'lucide-react'
import { inDateRange, fmtQty } from '@/lib/utils'
import { toast } from '@/components/ui/Toast'
import { useFY } from '@/store/fyStore'
import { createMaterialReturn, updateMaterialReturn, deleteMaterialReturn } from '@/lib/api'
import type { MaterialReturn, MaterialReturnedNote } from '@/types'
import { useFeatureNames } from '@/hooks/useFeatureNames'

interface ReturnRow {
  key: string
  noteId: string | null
  partNumber: string
  description: string
  quantityIssued: number | null
  noteQty: number
  returnedQty: string
  make: string
  manufacturer: string
}

interface PreviewRecord {
  returnNo: string
  returnNoteNo: string
  date: string
  issueNo: string
  mrNumber: string
  reason: string
  rows: {
    partNumber: string
    description: string | null
    quantityIssued: number | null
    quantityReturned: number
  }[]
}

interface FormData {
  returnNo: string; date: string; returnNoteNo: string; mrNumber: string; reason: string; remarks: string
}
type Errors = Partial<Record<keyof FormData, string>> & { rows?: string }

const todayStr = () => new Date().toISOString().slice(0, 10)

const emptyForm: FormData = {
  returnNo: '', date: todayStr(), returnNoteNo: '', mrNumber: '', reason: '', remarks: '',
}

const genKey = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

export default function MaterialReturnedPage() {
  const { getName } = useFeatureNames()
  const { stockRegister, materialReturns, materialReturnedNotes, fetchStockRegister, fetchMaterialReturns, fetchMaterialReturnedNotes } = useMaterialStore()
  useEffect(() => { fetchStockRegister(); fetchMaterialReturns(); fetchMaterialReturnedNotes() }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [rows, setRows] = useState<ReturnRow[]>([])
  const [preview, setPreview] = useState<PreviewRecord | null>(null)
  const [deleteGroup, setDeleteGroup] = useState<{ key: string; records: MaterialReturn[] } | null>(null)
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)

  function toggleGroup(key: string) {
    setExpandedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const noteGroups = useMemo(() => {
    const map = new Map<string, MaterialReturnedNote[]>()
    materialReturnedNotes.forEach((n) => {
      const list = map.get(n.returnNoteNo) || []
      list.push(n)
      map.set(n.returnNoteNo, list)
    })
    return map
  }, [materialReturnedNotes])
  const processedNoteNos = useMemo(
    () => new Set(materialReturns.map((r) => r.returnNoteNo).filter(Boolean) as string[]),
    [materialReturns],
  )
  const noteOpts = Array.from(noteGroups.entries())
    .filter(([value]) => !processedNoteNos.has(value))
    .map(([value, list]) => {
      const parts = list.map((n) => n.componentPartNo)
      const shown = parts.slice(0, 3).join(', ')
      const more = parts.length > 3 ? ` +${parts.length - 3} more` : ''
      return { value, label: `${value} (${parts.length} part${parts.length !== 1 ? 's' : ''}) - ${shown}${more}` }
    })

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

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return materialReturns.filter(
      (r) =>
        inDateRange(r.date, dateFrom || fyStart, dateTo || fyEnd) &&
        (!q ||
          r.returnNo.toLowerCase().includes(q) ||
          r.partNumber.toLowerCase().includes(q) ||
          (r.issueNo || '').toLowerCase().includes(q) ||
          (r.returnNoteNo || '').toLowerCase().includes(q) ||
          (r.mrNumber || '').toLowerCase().includes(q))
    )
  }, [materialReturns, search, dateFrom, dateTo, fyStart, fyEnd])

  const groups = useMemo(() => {
    const map = new Map<string, MaterialReturn[]>()
    filtered.forEach((r) => {
      const list = map.get(r.returnNo) || []
      list.push(r)
      map.set(r.returnNo, list)
    })
    return Array.from(map.entries()).map(([key, records]) => ({ key, records }))
  }, [filtered])

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(groups.length / pageSize)))
  const paged = groups.slice((safePage - 1) * pageSize, safePage * pageSize)

  function validate(): Errors {
    const e: Errors = {}
    if (!form.returnNo.trim()) e.returnNo = 'Return No is required'
    if (rows.length === 0) e.rows = 'Select a Returned Note to load its parts'
    if (!editId && form.returnNoteNo && materialReturns.some((r) => r.returnNoteNo === form.returnNoteNo)) {
      e.rows = `Returned Note ${form.returnNoteNo} is already processed`
    }
    rows.forEach((r) => {
      const qty = Number(r.returnedQty)
      if (r.returnedQty === '' || !(qty > 0)) e.rows = 'Returned quantity must be greater than 0 for every part'
      if (r.quantityIssued != null && qty > r.quantityIssued) e.rows = `Returned qty for ${r.partNumber} cannot exceed issued (${fmtQty(r.quantityIssued)})`
    })
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm, date: todayStr() })
    setErrors({})
    setRows([])
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: MaterialReturn) {
    const note = noteGroups.get(item.returnNoteNo || '')?.[0]
    setForm({
      returnNo: item.returnNo, date: item.date || todayStr(),
      returnNoteNo: item.returnNoteNo || '', mrNumber: item.mrNumber || '',
      reason: note?.reason ?? item.reason ?? '', remarks: note?.remarks ?? item.remarks ?? '',
    })
    setRows([{
      key: genKey(),
      noteId: null,
      partNumber: item.partNumber,
      description: item.description || '',
      quantityIssued: item.quantityIssued != null ? Number(item.quantityIssued) : null,
      noteQty: 0,
      returnedQty: String(item.quantityReturned),
      make: item.make || '',
      manufacturer: item.manufacturer || '',
    }])
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: MaterialReturn) {
    openEdit(item)
    setMode('view')
  }

  function handleNoteChange(val: string) {
    const list = noteGroups.get(val) || []
    setForm((prev) => ({
      ...prev,
      returnNoteNo: val,
      mrNumber: list[0]?.mrNumber || '',
      reason: list[0]?.reason || '',
      remarks: list[0]?.remarks || '',
    }))
    setRows(list.map((n) => ({
      key: genKey(),
      noteId: n.id,
      partNumber: n.componentPartNo,
      description: n.componentPartName || '',
      quantityIssued: n.quantityIssued != null ? Number(n.quantityIssued) : null,
      noteQty: Number(n.quantityReturned),
      returnedQty: String(Number(n.quantityReturned)),
      make: '',
      manufacturer: '',
    })))
    setErrors((prev) => { const n = { ...prev }; delete n.rows; return n })
  }

  function removeRow(key: string) {
    setRows((prev) => prev.filter((r) => r.key !== key))
  }

  function refreshReturns() {
    fetchMaterialReturns({ limit: '500' })
  }

  function doSave(): boolean {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return false
    setSaving(true)
    if (editId) {
      const row = rows[0]
      updateMaterialReturn(editId, {
        returnNo: form.returnNo, date: form.date || null,
        returnNoteNo: form.returnNoteNo || null,
        issueNo: null, msIssueId: null,
        mrNumber: form.mrNumber || null,
        partNumber: row.partNumber, description: row.description || null,
        quantityIssued: row.quantityIssued, quantityReturned: Number(row.returnedQty),
        reason: form.reason || null, remarks: form.remarks || null,
        make: row.make || null, manufacturer: row.manufacturer || null,
      }).then(() => {
        refreshReturns(); fetchMaterialReturnedNotes(); fetchStockRegister()
        toast.success('Material return updated')
      }).catch((err: any) => { toast.error(err?.response?.data?.message || err?.message || 'Failed to save material return') })
        .finally(() => { setSaving(false) })
      return true
    }
    Promise.all(rows.map((r) =>
      createMaterialReturn({
        returnNo: form.returnNo, date: form.date || null,
        returnNoteNo: form.returnNoteNo || null,
        issueNo: null, msIssueId: null,
        mrNumber: form.mrNumber || null,
        partNumber: r.partNumber, description: r.description || null,
        quantityIssued: r.quantityIssued, quantityReturned: Number(r.returnedQty),
        reason: form.reason || null, remarks: form.remarks || null,
        make: r.make || null, manufacturer: r.manufacturer || null,
      })
    )).then(() => {
      refreshReturns()
      fetchMaterialReturnedNotes()
      fetchStockRegister()
      toast.success('Material return created')
    }).catch((err: any) => { toast.error(err?.response?.data?.message || err?.message || 'Failed to save material return') })
      .finally(() => { setSaving(false) })
    return true
  }

  function submitAndPrint() {
    if (!doSave()) return
    setShowForm(false)
    setPreview({
      returnNo: form.returnNo, returnNoteNo: form.returnNoteNo, date: form.date || '', issueNo: '',
      mrNumber: form.mrNumber, reason: form.reason,
      rows: rows.map((r) => ({
        partNumber: r.partNumber, description: r.description,
        quantityIssued: r.quantityIssued, quantityReturned: Number(r.returnedQty),
      })),
    })
  }

  function formPreviewRecord(): PreviewRecord {
    return {
      returnNo: form.returnNo, returnNoteNo: form.returnNoteNo, date: form.date || '', issueNo: '',
      mrNumber: form.mrNumber, reason: form.reason,
      rows: rows.map((r) => ({
        partNumber: r.partNumber, description: r.description,
        quantityIssued: r.quantityIssued, quantityReturned: Number(r.returnedQty),
      })),
    }
  }

  function handlePrint(r: PreviewRecord) {
    const w = window.open('', '_blank', 'width=820,height=640')
    if (!w) return
    const lineRows = r.rows.map((row) => `<tr>
        <td>${row.partNumber}</td>
        <td>${row.description || '-'}</td>
        <td style="text-align:right">${row.quantityIssued != null ? fmtQty(row.quantityIssued) : '-'}</td>
        <td style="text-align:right">${fmtQty(row.quantityReturned)}</td>
      </tr>`).join('')
    w.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Material Returned Note - ${r.returnNo}</title>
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
  <h1>Material Returned Note</h1>
  <div class="sub">Material Return Voucher</div>
  <div class="meta">
    <div><b>Return No:</b> ${r.returnNo}</div>
    <div><b>Date:</b> ${r.date || new Date().toLocaleDateString()}</div>
    <div><b>Returned Note:</b> ${r.returnNoteNo || '-'}</div>
    <div><b>MR Number:</b> ${r.mrNumber || '-'}</div>
    <div><b>Reason:</b> ${r.reason || '-'}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Part Number</th>
        <th>Description</th>
        <th style="text-align:right">Issued Qty</th>
        <th style="text-align:right">Returned Qty</th>
      </tr>
    </thead>
    <tbody>
      ${lineRows}
    </tbody>
  </table>
  <div class="sign">
    <div>Issued By<div class="line"></div></div>
    <div>Received By<div class="line"></div></div>
    <div>Store Incharge<div class="line"></div></div>
  </div>
</body>
</html>`)
    w.document.close()
  }

  async function confirmDelete() {
    if (!deleteGroup) return
    try {
      await Promise.all(deleteGroup.records.map((r) => deleteMaterialReturn(r.id)))
      setDeleteGroup(null)
      refreshReturns()
      fetchMaterialReturnedNotes()
      fetchStockRegister()
      toast.success('Material return deleted')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete material return')
    }
  }

  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <div><h1 className="text-lg font-bold text-text-primary">{getName('material_returned')}</h1><p className="text-sm text-text-muted mt-0.5">Returned material records</p></div>
        <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
      </div>

      <Card>
        <CardHeader>
          <FilterBar
            searchPlaceholder="Search return notes..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo('') }}
            count={filtered.length}
          />
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching returns found' : 'No records yet. Click "Create New" to return material.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 w-8"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Return No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Note No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">MR Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Parts</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Total Returned</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((g) => {
                    const first = g.records[0]
                    const open = expandedKeys.has(g.key)
                    const totalReturned = g.records.reduce((s, r) => s + (Number(r.quantityReturned) || 0), 0)
                    return (
                      <Fragment key={g.key}>
                      <tr className={`transition-colors cursor-pointer ${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`} onClick={() => toggleGroup(g.key)}>
                        <td className="px-3 py-2">
                          <button onClick={(e) => { e.stopPropagation(); toggleGroup(g.key) }} className="p-1 text-text-muted hover:text-primary rounded"><ChevronDown className={`w-4 h-4 transition-transform ${open ? '' : '-rotate-90'}`} /></button>
                        </td>
                        <td className="px-3 py-2 text-text-primary font-medium">{g.key}</td>
                        <td className="px-3 py-2 text-text-muted">{first.date || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{first.returnNoteNo || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{first.mrNumber || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">
                          <span>{g.records.length} part{g.records.length !== 1 ? 's' : ''}</span>
                        </td>
                        <td className="px-3 py-2 text-text-primary font-medium">{fmtQty(totalReturned)}</td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={(e) => { e.stopPropagation(); openView(first) }} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                            <button onClick={(e) => { e.stopPropagation(); openEdit(first) }} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                            <button onClick={(e) => { e.stopPropagation(); setDeleteGroup(g) }} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                          </div>
                        </td>
                      </tr>
                      {open && (
                        <tr>
                          <td colSpan={8} className="px-6 py-3 bg-surface-muted">
                            <div className="overflow-x-auto border border-border rounded-lg">
                              <table className="w-full text-xs">
                                <thead><tr className="border-b border-border bg-surface">
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Make</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Manufacturer</th>
                                  <th className="px-3 py-2 text-right font-medium text-text-muted">Issued Qty</th>
                                  <th className="px-3 py-2 text-right font-medium text-text-muted">Returned Qty</th>
                                  <th className="px-3 py-2 text-right font-medium text-text-muted">Balance Stock</th>
                                </tr></thead>
                                <tbody className="divide-y divide-border">
                                  {g.records.map((r) => (
                                    <tr key={r.id}>
                                      <td className="px-3 py-2 text-text-primary font-medium">{r.partNumber}</td>
                                      <td className="px-3 py-2 text-text-muted">{r.description || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{r.make || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{r.manufacturer || '-'}</td>
                                      <td className="px-3 py-2 text-right text-text-muted">{r.quantityIssued != null ? fmtQty(r.quantityIssued) : '-'}</td>
                                      <td className="px-3 py-2 text-right text-text-primary font-medium">{fmtQty(r.quantityReturned)}</td>
                                      <td className="px-3 py-2 text-right text-text-muted">{balanceStock.get(`${r.partNumber}|${r.make || ''}|${r.manufacturer || ''}`) ?? '-'}</td>
                                    </tr>
                                  ))}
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
        title={editId ? 'Edit Material Return' : 'Material Returned Note'}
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
          <Input id="mrReturnNo" label="Return No *" placeholder="e.g. MRN-001" value={form.returnNo} onChange={(e) => setVal('returnNo', e.target.value)} error={errors.returnNo} />
          <Input id="mrDate" label="Date" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} disabled={mode === 'create'} />
          {mode === 'create' && (
            noteOpts.length > 0 ? (
              <div className="col-span-2">
                <SearchableSelect
                  id="mrNoteNo"
                  label="Returned Note *"
                  entity="material returned note"
                  placeholder={noteOpts.length > 0 ? 'Type at least 1 letter to search returned notes...' : 'All returned notes are already processed'}
                  options={noteOpts}
                  value={form.returnNoteNo}
                  onChange={handleNoteChange}
                  maxResults={20}
                />
              </div>
            ) : (
              <Input id="mrNoteNo" label="Returned Note" placeholder="No returned notes to process; all notes are already processed" disabled value={form.returnNoteNo} />
            )
          )}
        </div>

        <div className="mt-4">
          <p className="text-[11px] font-medium text-text-muted mb-1">Parts to Return</p>
          {rows.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center border border-dashed border-border rounded-lg bg-surface-muted">Select an Issue No to load its parts automatically.</p>
          ) : (
            <div className="overflow-x-auto border border-border rounded-lg">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border bg-surface">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Make</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Manufacturer</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Issued Qty</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Note Qty</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Returning Qty</th>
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
                        <td className="px-3 py-2 text-text-muted">{r.quantityIssued != null ? fmtQty(r.quantityIssued) : '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{fmtQty(r.noteQty)}</td>
                        <td className="px-3 py-2 text-text-primary font-medium">{fmtQty(Number(r.returnedQty))}</td>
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

        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="mrReason" label="Reason" placeholder="Auto from returned note" value={form.reason} disabled />
          <Input id="mrRemarks" label="Remarks" placeholder="Auto from returned note" value={form.remarks} disabled />
        </div>
      </SlidePanel>

      <Modal open={!!preview} onClose={() => setPreview(null)} title={`Material Returned Note - ${preview?.returnNo || ''}`} size="lg" footer={
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setPreview(null)}>Cancel</Button>
          <Button onClick={() => preview && handlePrint(preview)}><Printer className="w-4 h-4 mr-1" />Print</Button>
        </div>
      }>
        {preview && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
              <div className="text-text-primary"><span className="text-text-muted">Return No:</span> {preview.returnNo}</div>
              <div className="text-text-primary"><span className="text-text-muted">Date:</span> {preview.date || new Date().toLocaleDateString()}</div>
              <div className="text-text-primary"><span className="text-text-muted">Issue No:</span> {preview.issueNo || '-'}</div>
              <div className="text-text-primary"><span className="text-text-muted">MR Number:</span> {preview.mrNumber || '-'}</div>
              <div className="text-text-primary"><span className="text-text-muted">Reason:</span> {preview.reason || '-'}</div>
            </div>
            <div className="overflow-x-auto border border-border rounded-lg">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border bg-background/50">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Issued Qty</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Returned Qty</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {preview.rows.map((row, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 text-text-primary">{row.partNumber}</td>
                      <td className="px-3 py-2 text-text-muted">{row.description || '-'}</td>
                      <td className="px-3 py-2 text-right text-text-muted">{row.quantityIssued != null ? fmtQty(row.quantityIssued) : '-'}</td>
                      <td className="px-3 py-2 text-right text-text-primary font-medium">{fmtQty(row.quantityReturned)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!deleteGroup} onClose={() => setDeleteGroup(null)} title="Delete Material Return" footer={
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setDeleteGroup(null)}>Cancel</Button>
          <Button variant="danger" onClick={confirmDelete} disabled={false}>Delete</Button>
        </div>
      }>
        <p className="text-sm text-text-muted">Delete return <b>{deleteGroup?.key}</b> ({deleteGroup?.records.length} part{deleteGroup?.records.length !== 1 ? 's' : ''})? Returned stock will be deducted back.</p>
      </Modal>
    </>
  )

  function setVal(k: keyof FormData, v: string) {
    setForm((prev) => ({ ...prev, [k]: v }))
    setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }
}