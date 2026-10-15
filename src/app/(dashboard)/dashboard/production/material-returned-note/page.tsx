'use client'

import { useState, useMemo, useEffect, Fragment } from 'react'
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
import { Eye, Plus, Pencil, Trash2, Printer, X, ChevronDown } from 'lucide-react'
import { inDateRange, fmtQty } from '@/lib/utils'
import { toast } from '@/components/ui/Toast'
import { useFY } from '@/store/fyStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { getMaterialRequirements, createMaterialReturnedNote, updateMaterialReturnedNote, deleteMaterialReturnedNote, withPickerFallback, getMaterialRequirementOptions } from '@/lib/api'
import type { MaterialReturnedNote, MaterialRequirement } from '@/types'

interface NoteRow {
  key: string
  mrRequirementId: string | null
  componentPartNo: string
  componentPartName: string
  unit: string
  quantityRequired: number | null
  quantityIssued: number | null
  returnedQty: string
}

interface PreviewRecord {
  returnNoteNo: string
  date: string
  mrNumber: string
  workOrderBatchNumber: string
  reason: string
  rows: {
    componentPartNo: string
    componentPartName: string | null
    quantityRequired: number | null
    quantityIssued: number | null
    quantityReturned: number
  }[]
}

interface FormData {
  returnNoteNo: string; date: string; mrNumber: string; workOrderBatchNumber: string; reason: string; remarks: string
}
type Errors = Partial<Record<keyof FormData, string>> & { rows?: string }

const emptyForm: FormData = {
  returnNoteNo: '', date: '', mrNumber: '', workOrderBatchNumber: '', reason: '', remarks: '',
}

const genKey = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

export default function MaterialReturnedNotePage() {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const { materialReturnedNotes, fetchMaterialReturnedNotes, fetchStockRegister, fetchMaterialIssues } = useMaterialStore()
  useEffect(() => { fetchMaterialReturnedNotes(); fetchStockRegister(); fetchMaterialIssues() }, [])
  const [requisitions, setRequisitions] = useState<MaterialRequirement[]>([])
  useEffect(() => {
    withPickerFallback(getMaterialRequirements(), getMaterialRequirementOptions as () => Promise<MaterialRequirement[]>)
      .then((rows) => setRequisitions(rows))
      .catch(() => setRequisitions([]))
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
  const [rows, setRows] = useState<NoteRow[]>([])
  const [preview, setPreview] = useState<PreviewRecord | null>(null)
  const [deleteGroup, setDeleteGroup] = useState<{ key: string; records: MaterialReturnedNote[] } | null>(null)
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())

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

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return materialReturnedNotes.filter(
      (r) =>
        inDateRange(r.date, dateFrom || fyStart, dateTo || fyEnd) &&
        (!q ||
          r.returnNoteNo.toLowerCase().includes(q) ||
          r.componentPartNo.toLowerCase().includes(q) ||
          (r.mrNumber || '').toLowerCase().includes(q) ||
          (r.workOrderBatchNumber || '').toLowerCase().includes(q))
    )
  }, [materialReturnedNotes, search, dateFrom, dateTo, fyStart, fyEnd])

  const groups = useMemo(() => {
    const map = new Map<string, MaterialReturnedNote[]>()
    filtered.forEach((r) => {
      const list = map.get(r.returnNoteNo) || []
      list.push(r)
      map.set(r.returnNoteNo, list)
    })
    return Array.from(map.entries()).map(([key, records]) => ({ key, records }))
  }, [filtered])

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(groups.length / pageSize)))
  const paged = groups.slice((safePage - 1) * pageSize, safePage * pageSize)

  const returnedByPart = useMemo(() => {
    const map = new Map<string, number>()
    materialReturnedNotes.forEach((n) => {
      if (editId && n.id === editId) return
      map.set(n.componentPartNo, (map.get(n.componentPartNo) || 0) + (Number(n.quantityReturned) || 0))
    })
    return map
  }, [materialReturnedNotes, editId])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.returnNoteNo.trim()) e.returnNoteNo = 'Return Note No is required'
    if (rows.length === 0) e.rows = 'Select an MR Number to load its parts'
    rows.forEach((r) => {
      const qty = Number(r.returnedQty)
      if (r.returnedQty === '' || !(qty > 0)) e.rows = 'Returned quantity must be greater than 0 for every part'
      const remaining = Math.max(0, (Number(r.quantityIssued) || 0) - (returnedByPart.get(r.componentPartNo) || 0))
      if (qty > remaining) e.rows = `Returned qty for ${r.componentPartNo} cannot exceed remaining (${fmtQty(remaining)})`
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

  function openEdit(item: MaterialReturnedNote) {
    setForm({
      returnNoteNo: item.returnNoteNo, date: item.date || '',
      mrNumber: item.mrNumber || '', workOrderBatchNumber: item.workOrderBatchNumber || '',
      reason: item.reason || '', remarks: item.remarks || '',
    })
    setRows([{
      key: genKey(),
      mrRequirementId: item.mrRequirementId || null,
      componentPartNo: item.componentPartNo,
      componentPartName: item.componentPartName || '',
      unit: item.unit || '',
      quantityRequired: item.quantityRequired ?? null,
      quantityIssued: item.quantityIssued ?? null,
      returnedQty: String(item.quantityReturned),
    }])
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: MaterialReturnedNote) {
    openEdit(item)
    setMode('view')
  }

  function handleMrChange(val: string) {
    const list = mrGroups.get(val) || []
    setForm((prev) => ({ ...prev, mrNumber: val, workOrderBatchNumber: list[0]?.workOrderBatchNumber || '' }))
    setRows(list.map((r) => ({
      key: genKey(),
      mrRequirementId: r.id,
      componentPartNo: r.componentPartNo,
      componentPartName: r.componentPartName || '',
      unit: r.unit || '',
      quantityRequired: Number(r.quantityRequired),
      quantityIssued: Number(r.issuedQuantity),
      returnedQty: String(Math.max(0, Number(r.issuedQuantity) - (returnedByPart.get(r.componentPartNo) || 0))),
    })))
    setErrors((prev) => { const n = { ...prev }; delete n.rows; return n })
  }

  function removeRow(key: string) {
    setRows((prev) => prev.filter((r) => r.key !== key))
  }

  function setRowQty(key: string, value: string) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, returnedQty: value } : r)))
  }

  function doSave(): boolean {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return false
    if (editId) {
      const row = rows[0]
      updateMaterialReturnedNote(editId, {
        returnNoteNo: form.returnNoteNo, date: form.date || null,
        mrNumber: form.mrNumber || null, mrRequirementId: row.mrRequirementId,
        workOrderBatchNumber: form.workOrderBatchNumber || null,
        componentPartNo: row.componentPartNo, componentPartName: row.componentPartName || null,
        unit: row.unit || null, quantityRequired: row.quantityRequired, quantityIssued: row.quantityIssued,
        quantityReturned: Number(row.returnedQty),
        reason: form.reason || null, remarks: form.remarks || null,
      }).then(() => {
        fetchMaterialReturnedNotes()
        toast.success('Material returned note updated')
      }).catch((err: any) => { toast.error(err?.response?.data?.message || err?.message || 'Failed to save material returned note') })
      return true
    }
    Promise.all(rows.map((r) =>
      createMaterialReturnedNote({
        returnNoteNo: form.returnNoteNo, date: form.date || null,
        mrNumber: form.mrNumber || null, mrRequirementId: r.mrRequirementId,
        workOrderBatchNumber: form.workOrderBatchNumber || null,
        componentPartNo: r.componentPartNo, componentPartName: r.componentPartName || null,
        unit: r.unit || null, quantityRequired: r.quantityRequired, quantityIssued: r.quantityIssued,
        quantityReturned: Number(r.returnedQty),
        reason: form.reason || null, remarks: form.remarks || null,
      })
    )).then(() => {
      fetchMaterialReturnedNotes()
      toast.success('Material returned note created')
    }).catch((err: any) => { toast.error(err?.response?.data?.message || err?.message || 'Failed to save material returned note') })
    return true
  }

  function submitAndPrint() {
    if (!doSave()) return
    setShowForm(false)
    setPreview({
      returnNoteNo: form.returnNoteNo, date: form.date || '', mrNumber: form.mrNumber,
      workOrderBatchNumber: form.workOrderBatchNumber, reason: form.reason,
      rows: rows.map((r) => ({
        componentPartNo: r.componentPartNo, componentPartName: r.componentPartName,
        quantityRequired: r.quantityRequired, quantityIssued: r.quantityIssued,
        quantityReturned: Number(r.returnedQty),
      })),
    })
  }

  function formPreviewRecord(): PreviewRecord {
    return {
      returnNoteNo: form.returnNoteNo, date: form.date || '', mrNumber: form.mrNumber,
      workOrderBatchNumber: form.workOrderBatchNumber, reason: form.reason,
      rows: rows.map((r) => ({
        componentPartNo: r.componentPartNo, componentPartName: r.componentPartName,
        quantityRequired: r.quantityRequired, quantityIssued: r.quantityIssued,
        quantityReturned: Number(r.returnedQty),
      })),
    }
  }

  function handlePrint(r: PreviewRecord) {
    const w = window.open('', '_blank', 'width=820,height=640')
    if (!w) return
    const lineRows = r.rows.map((row) => `<tr>
        <td>${row.componentPartNo}</td>
        <td>${row.componentPartName || '-'}</td>
        <td style="text-align:right">${row.quantityRequired != null ? fmtQty(row.quantityRequired) : '-'}</td>
        <td style="text-align:right">${row.quantityIssued != null ? fmtQty(row.quantityIssued) : '-'}</td>
        <td style="text-align:right">${fmtQty(row.quantityReturned)}</td>
      </tr>`).join('')
    w.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Material Returned Note - ${r.returnNoteNo}</title>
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
  <div class="sub">Return Note Voucher</div>
  <div class="meta">
    <div><b>Note No:</b> ${r.returnNoteNo}</div>
    <div><b>Date:</b> ${r.date || new Date().toLocaleDateString()}</div>
    <div><b>MR Number:</b> ${r.mrNumber || '-'}</div>
    <div><b>Work Order Batch:</b> ${r.workOrderBatchNumber || '-'}</div>
    <div><b>Reason:</b> ${r.reason || '-'}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Part Number</th>
        <th>Description</th>
        <th style="text-align:right">Required Qty</th>
        <th style="text-align:right">Issued Qty</th>
        <th style="text-align:right">Returned Qty</th>
      </tr>
    </thead>
    <tbody>
      ${lineRows}
    </tbody>
  </table>
  <div class="sign">
    <div>Prepared By<div class="line"></div></div>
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
      await Promise.all(deleteGroup.records.map((r) => deleteMaterialReturnedNote(r.id)))
      setDeleteGroup(null)
      fetchMaterialReturnedNotes()
      toast.success('Material returned note deleted')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete material returned note')
    }
  }

  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <div><h1 className="text-lg font-bold text-text-primary">{getName('material_returned_note')}</h1><p className="text-sm text-text-muted mt-0.5">Return notes against material requisitions</p></div>
        {can('MATERIAL_RETURNED_NOTES_CREATE') && (
          <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
        )}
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
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching notes found' : 'No records yet. Click "Create New" to note returned material.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 w-8"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Note No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">MR Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Work Order Batch</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Parts</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Qty Returned</th>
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
                        <td className="px-3 py-2 text-text-muted">{first.mrNumber || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{first.workOrderBatchNumber || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">
                          <span>{g.records.length} part{g.records.length !== 1 ? 's' : ''}</span>
                        </td>
                        <td className="px-3 py-2 text-text-primary font-medium">{fmtQty(totalReturned)}</td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={(e) => { e.stopPropagation(); openView(first) }} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                            {can('MATERIAL_RETURNED_NOTES_EDIT') && (
                              <button onClick={(e) => { e.stopPropagation(); openEdit(first) }} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                            )}
                            {can('MATERIAL_RETURNED_NOTES_DELETE') && (
                              <button onClick={(e) => { e.stopPropagation(); setDeleteGroup(g) }} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                            )}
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
                                  <th className="px-3 py-2 text-right font-medium text-text-muted">Required Qty</th>
                                  <th className="px-3 py-2 text-right font-medium text-text-muted">Issued Qty</th>
                                  <th className="px-3 py-2 text-right font-medium text-text-muted">Returned Qty</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Reason</th>
                                </tr></thead>
                                <tbody className="divide-y divide-border">
                                  {g.records.map((r) => (
                                    <tr key={r.id}>
                                      <td className="px-3 py-2 text-text-primary font-medium">{r.componentPartNo}</td>
                                      <td className="px-3 py-2 text-text-muted">{r.componentPartName || '-'}</td>
                                      <td className="px-3 py-2 text-right text-text-muted">{r.quantityRequired != null ? fmtQty(r.quantityRequired) : '-'}</td>
                                      <td className="px-3 py-2 text-right text-text-muted">{r.quantityIssued != null ? fmtQty(r.quantityIssued) : '-'}</td>
                                      <td className="px-3 py-2 text-right text-text-primary font-medium">{fmtQty(r.quantityReturned)}</td>
                                      <td className="px-3 py-2 text-text-muted">{r.reason || '-'}</td>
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
        title={editId ? 'Edit Material Returned Note' : 'Material Returned Note'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode === 'view' ? (
              <Button onClick={() => handlePrint(formPreviewRecord())}><Printer className="w-4 h-4 mr-1" />Print</Button>
            ) : editId ? (
              <Button onClick={() => { if (doSave()) setShowForm(false) }}>{'Update'}</Button>
            ) : (
              <Button onClick={submitAndPrint}><Printer className="w-4 h-4 mr-1" />Submit &amp; Print</Button>
            )}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="nrnNoteNo" label="Note No *" placeholder="e.g. RNT-001" value={form.returnNoteNo} onChange={(e) => setVal('returnNoteNo', e.target.value)} error={errors.returnNoteNo} />
          <Input id="nrnDate" label="Date" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} />
          {mode === 'create' && (
            mrOpts.length > 0 ? (
              <div className="col-span-2">
                <SearchableSelect
                  id="nrnMrNumber"
                  label="MR Number *"
                  entity="material requisition"
                  placeholder={requisitions.length > 0 ? 'Type at least 1 letter to search MR numbers...' : 'No material requisitions yet; create one in Material Requisition'}
                  options={mrOpts}
                  value={form.mrNumber}
                  onChange={handleMrChange}
                  maxResults={20}
                />
              </div>
            ) : (
              <Input id="nrnMrNumber" label="MR Number" placeholder="No requisitions yet; create one in Material Requisition" disabled value={form.mrNumber} />
            )
          )}
        </div>

        <div className="mt-4">
          <p className="text-[11px] font-medium text-text-muted mb-1">Parts to Return</p>
          {rows.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center border border-dashed border-border rounded-lg bg-surface-muted">Select an MR Number to load its parts automatically.</p>
          ) : (
            <div className="overflow-x-auto border border-border rounded-lg">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border bg-surface">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Required Qty</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Issued Qty</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Remaining</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Returning Qty</th>
                  {mode === 'create' && <th className="px-3 py-2 text-right font-medium text-text-muted"></th>}
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {rows.map((r) => {
                    const remaining = Math.max(0, (Number(r.quantityIssued) || 0) - (returnedByPart.get(r.componentPartNo) || 0))
                    return (
                      <tr key={r.key}>
                        <td className="px-3 py-2 text-text-primary font-medium">{r.componentPartNo}</td>
                        <td className="px-3 py-2 text-text-muted">{r.componentPartName || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{r.unit || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{r.quantityRequired != null ? fmtQty(r.quantityRequired) : '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{r.quantityIssued != null ? fmtQty(r.quantityIssued) : '-'}</td>
                        <td className="px-3 py-2 text-text-primary font-medium">{fmtQty(remaining)}</td>
                      <td className="px-3 py-2">
                        <input type="number" min="0" className="w-28 rounded-lg border border-border bg-surface px-2 py-1 text-sm text-text-primary focus:border-primary focus:ring-1 focus:ring-primary" placeholder="e.g. 10" value={r.returnedQty} onChange={(e) => setRowQty(r.key, e.target.value)} />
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

        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="nrnReason" label="Reason" placeholder="e.g. Excess material at shop floor" value={form.reason} onChange={(e) => setVal('reason', e.target.value)} />
          <Input id="nrnRemarks" label="Remarks" placeholder="Any additional notes..." value={form.remarks} onChange={(e) => setVal('remarks', e.target.value)} />
        </div>
      </SlidePanel>

      <Modal open={!!preview} onClose={() => setPreview(null)} title={`Material Returned Note - ${preview?.returnNoteNo || ''}`} size="lg" footer={
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setPreview(null)}>Cancel</Button>
          <Button onClick={() => preview && handlePrint(preview)}><Printer className="w-4 h-4 mr-1" />Print</Button>
        </div>
      }>
        {preview && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
              <div className="text-text-primary"><span className="text-text-muted">Note No:</span> {preview.returnNoteNo}</div>
              <div className="text-text-primary"><span className="text-text-muted">Date:</span> {preview.date || new Date().toLocaleDateString()}</div>
              <div className="text-text-primary"><span className="text-text-muted">MR Number:</span> {preview.mrNumber || '-'}</div>
              <div className="text-text-primary"><span className="text-text-muted">Work Order Batch:</span> {preview.workOrderBatchNumber || '-'}</div>
              <div className="text-text-primary"><span className="text-text-muted">Reason:</span> {preview.reason || '-'}</div>
            </div>
            <div className="overflow-x-auto border border-border rounded-lg">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border bg-background/50">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Required Qty</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Issued Qty</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Returned Qty</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {preview.rows.map((row, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 text-text-primary">{row.componentPartNo}</td>
                      <td className="px-3 py-2 text-text-muted">{row.componentPartName || '-'}</td>
                      <td className="px-3 py-2 text-right text-text-muted">{row.quantityRequired != null ? fmtQty(row.quantityRequired) : '-'}</td>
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

      <Modal open={!!deleteGroup} onClose={() => setDeleteGroup(null)} title="Delete Material Returned Note" footer={
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setDeleteGroup(null)}>Cancel</Button>
          <Button variant="danger" onClick={confirmDelete}>Delete</Button>
        </div>
      }>
        <p className="text-sm text-text-muted">Delete note <b>{deleteGroup?.key}</b> ({deleteGroup?.records.length} part{deleteGroup?.records.length !== 1 ? 's' : ''})? Stock is unaffected; it updates only when this note is processed in Material Returned.</p>
      </Modal>
    </>
  )

  function setVal(k: keyof FormData, v: string) {
    setForm((prev) => ({ ...prev, [k]: v }))
    setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }
}