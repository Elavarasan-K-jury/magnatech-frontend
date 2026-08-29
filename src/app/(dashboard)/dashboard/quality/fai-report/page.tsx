'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useQualityStore } from '@/store/qualityStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useSalesStore } from '@/store/salesStore'
import { Eye, Plus, Pencil, Trash2, X } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import type { FAIReport } from '@/types'
import { useFeatureNames } from '@/hooks/useFeatureNames'

interface LineForm {
  key: string; characteristicNo: string; characteristicDesc: string
  specification: string; tolerance: string; actualValue: string; instrumentUsed: string; result: string
}

interface FormData {
  faiNo: string; date: string; partNumber: string; revision: string
  workOrderBatchNumber: string; preparedBy: string; overallStatus: string; remarks: string; lines: LineForm[]
}

type Errors = Record<string, string>

const emptyLine = (): LineForm => ({
  key: crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  characteristicNo: '', characteristicDesc: '', specification: '',
  tolerance: '', actualValue: '', instrumentUsed: '', result: 'Pass',
})

const emptyForm: FormData = {
  faiNo: '', date: '', partNumber: '', revision: '',
  workOrderBatchNumber: '', preparedBy: '', overallStatus: 'Approved', remarks: '', lines: [emptyLine()],
}

const statusOpts = [
  { value: 'Approved', label: 'Approved' },
  { value: 'Rejected', label: 'Rejected' },
  { value: 'Conditional', label: 'Conditional' },
]

const lineResultOpts = [
  { value: 'Pass', label: 'Pass' },
  { value: 'Fail', label: 'Fail' },
]

export default function FAIReportPage() {
  const { faiReports, faiLines, instruments, addFAIReport, updateFAIReport, deleteFAIReport, fetchFaiReports, fetchInstruments } = useQualityStore()
  const { parts, fetchParts } = useEngineeringStore()
  const { workOrders, fetchWorkOrders } = useSalesStore()
  useEffect(() => { fetchParts(); fetchWorkOrders(); fetchFaiReports(); fetchInstruments() }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm, lines: [emptyLine()] })
  const [errors, setErrors] = useState<Errors>({})

  const { getName } = useFeatureNames()

  const partOpts = parts.map((p) => ({ value: p.partNo, label: `${p.partNo} - ${p.name}` }))
  const woOpts = workOrders.map((w) => ({ value: w.workOrderBatchNumber, label: `${w.workOrderBatchNumber} - ${w.partNumberName || ''}` }))
  const instOpts = instruments.map((i) => ({ value: i.instrumentId, label: `${i.instrumentId} - ${i.instrumentName}` }))

  const tableRows = useMemo(() => {
    if (!faiReports.length || !faiLines.length) return []
    const rows: (FAIReport & { line: typeof faiLines[0] | null })[] = []
    faiReports.forEach((r) => {
      const lines = faiLines.filter((l) => l.faiReportId === r.id)
      if (lines.length > 0) {
        lines.forEach((l) => rows.push({ ...r, line: l }))
      } else {
        rows.push({ ...r, line: null })
      }
    })
    return rows
  }, [faiReports, faiLines])

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    return tableRows.filter(
      (r) =>
        inDateRange(r.date, dateFrom || fyStart, dateTo || fyEnd) &&
        (!q ||
          r.faiNo.toLowerCase().includes(q) ||
          r.partNumber.toLowerCase().includes(q) ||
          (r.line?.characteristicDesc || '').toLowerCase().includes(q))
    )
  }, [tableRows, search, dateFrom, dateTo, fyStart, fyEnd])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.faiNo.trim()) e.faiNo = 'FAI No is required'
    if (!form.date.trim()) e.date = 'Date is required'
    if (!form.partNumber.trim()) e.partNumber = 'Part Number is required'
    const lineErrors: string[] = []
    form.lines.forEach((line, i) => {
      if (!line.characteristicDesc.trim()) lineErrors.push(`Line ${i + 1}: Characteristic Description is required`)
    })
    if (lineErrors.length > 0) e.lines = lineErrors.join('; ')
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm, lines: [emptyLine()] })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: FAIReport & { line?: typeof faiLines[0] | null }) {
    setMode('edit')
    const lines = faiLines.filter((l) => l.faiReportId === item.id)
    setForm({
      faiNo: item.faiNo, date: item.date || '', partNumber: item.partNumber,
      revision: item.revision || '', workOrderBatchNumber: item.workOrderBatchNumber || '',
      preparedBy: item.preparedBy || '', overallStatus: item.overallStatus,
      remarks: item.remarks || '',
      lines: lines.length > 0
        ? lines.map((l) => ({
            key: l.id, characteristicNo: l.characteristicNo,
            characteristicDesc: l.characteristicDesc, specification: l.specification || '',
            tolerance: l.tolerance || '', actualValue: l.actualValue || '',
            instrumentUsed: l.instrumentUsed || '', result: l.result,
          }))
        : [emptyLine()],
    })
    setErrors({})
    setEditId(item.id)
    setShowForm(true)
  }

  function openView(item: FAIReport & { line?: typeof faiLines[0] | null }) {
    setMode('view')
    const lines = faiLines.filter((l) => l.faiReportId === item.id)
    setForm({
      faiNo: item.faiNo, date: item.date || '', partNumber: item.partNumber,
      revision: item.revision || '', workOrderBatchNumber: item.workOrderBatchNumber || '',
      preparedBy: item.preparedBy || '', overallStatus: item.overallStatus,
      remarks: item.remarks || '',
      lines: lines.length > 0
        ? lines.map((l) => ({
            key: l.id, characteristicNo: l.characteristicNo,
            characteristicDesc: l.characteristicDesc, specification: l.specification || '',
            tolerance: l.tolerance || '', actualValue: l.actualValue || '',
            instrumentUsed: l.instrumentUsed || '', result: l.result,
          }))
        : [emptyLine()],
    })
    setErrors({})
    setEditId(item.id)
    setShowForm(true)
  }

  function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    const header = {
      faiNo: form.faiNo, date: form.date || null, partNumber: form.partNumber,
      revision: form.revision || null, workOrderBatchNumber: form.workOrderBatchNumber || null,
      preparedBy: form.preparedBy || null, overallStatus: form.overallStatus,
      remarks: form.remarks || null,
    }
    const lines = form.lines.map((l) => ({
      characteristicNo: l.characteristicNo, characteristicDesc: l.characteristicDesc,
      specification: l.specification || null, tolerance: l.tolerance || null,
      actualValue: l.actualValue || null, instrumentUsed: l.instrumentUsed || null,
      result: l.result,
    }))
    if (editId) {
      updateFAIReport(editId, { header, lines })
    } else {
      addFAIReport({ header, lines })
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteFAIReport(deleteId)
    setDeleteId(null)
  }

  function addLine() {
    setForm((prev) => ({ ...prev, lines: [...prev.lines, emptyLine()] }))
  }

  function removeLine(key: string) {
    setForm((prev) => ({ ...prev, lines: prev.lines.filter((l) => l.key !== key) }))
  }

  function updateLine(key: string, field: keyof LineForm, value: string) {
    setForm((prev) => ({
      ...prev, lines: prev.lines.map((l) => (l.key === key ? { ...l, [field]: value } : l)),
    }))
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
        <span>Dashboard</span><span>/</span><span>Quality</span><span>/</span><span className="text-text-primary font-medium">{getName('fai_report')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('fai_report')}</h1><p className="text-sm text-text-muted mt-0.5">First Article Inspection — AS9102 style</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search FAI reports..."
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
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching FAI reports found' : 'No records yet. Click "Create New" to add an FAI report.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">FAI No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Work Order / Batch</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Characteristic</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Actual Value</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Result</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((r) => (
                    <tr key={`${r.id}-${r.line?.id || 'header'}`} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{r.faiNo}</td>
                      <td className="px-3 py-2 text-text-muted">{r.date || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{r.partNumber}</td>
                      <td className="px-3 py-2 text-text-muted">{r.revision || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{r.workOrderBatchNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{r.line?.characteristicDesc || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{r.line?.actualValue || '-'}</td>
                      <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${(r.line?.result || r.overallStatus) === 'Pass' || r.overallStatus === 'Approved' ? 'bg-success/10 text-success' : (r.line?.result || r.overallStatus) === 'Fail' || r.overallStatus === 'Rejected' ? 'bg-error/10 text-error' : 'bg-warning/10 text-warning'}`}>{r.line?.result || r.overallStatus}</span></td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openView(r)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                          <button onClick={() => openEdit(r)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                          <button onClick={() => setDeleteId(r.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} /></>
          )}
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit FAI Report' : 'Add FAI Report'}
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="space-y-5">
          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Header</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Input id="faiFaiNo" label="FAI No *" placeholder="e.g. FAI-001" value={form.faiNo} onChange={(e) => setVal('faiNo', e.target.value)} error={errors.faiNo} />
              <Input id="faiDate" label="Date *" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} error={errors.date} />
              {partOpts.length > 0 ? (
                <Select id="faiPart" label="Part Number *" options={partOpts} placeholder="Select part..." value={form.partNumber} onChange={(e) => setVal('partNumber', e.target.value)} error={errors.partNumber} />
              ) : (
                <Input id="faiPart" label="Part Number *" placeholder="No parts yet" disabled value={form.partNumber} />
              )}
              <Input id="faiRevision" label="Revision" placeholder="e.g. Rev A" value={form.revision} onChange={(e) => setVal('revision', e.target.value)} />
              {woOpts.length > 0 ? (
                <Select id="faiWo" label="Work Order / Batch Number" options={woOpts} placeholder="Select work order..." value={form.workOrderBatchNumber} onChange={(e) => setVal('workOrderBatchNumber', e.target.value)} />
              ) : (
                <Input id="faiWo" label="Work Order / Batch Number" placeholder="No work orders yet" disabled value={form.workOrderBatchNumber} />
              )}
              <Input id="faiPrepared" label="Prepared By" placeholder="e.g. John Doe" value={form.preparedBy} onChange={(e) => setVal('preparedBy', e.target.value)} />
              <Select id="faiStatus" label="Overall Status" options={statusOpts} value={form.overallStatus} onChange={(e) => setVal('overallStatus', e.target.value)} />
              <Input id="faiRemarks" label="Remarks" placeholder="Additional notes..." value={form.remarks} onChange={(e) => setVal('remarks', e.target.value)} />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-text-primary">Characteristic Lines</h3>
              <Button variant="secondary" size="sm" onClick={addLine}><Plus className="w-3.5 h-3.5 mr-1" />Add Characteristic</Button>
            </div>
            {errors.lines && <p className="text-sm text-error mb-2">{errors.lines}</p>}
            <div className="space-y-3">
              {form.lines.map((line, idx) => (
                <div key={line.key} className="p-3 rounded-lg border border-border bg-background/50 relative">
                  {form.lines.length > 1 && (
                    <button onClick={() => removeLine(line.key)} className="absolute top-2 right-2 p-1 text-text-muted hover:text-error rounded"><X className="w-3.5 h-3.5" /></button>
                  )}
                  <div className="text-xs text-text-muted mb-2 font-medium">Characteristic #{idx + 1}</div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <Input id={`fai-charno-${line.key}`} label="Characteristic No" placeholder="e.g. C-001" value={line.characteristicNo} onChange={(e) => updateLine(line.key, 'characteristicNo', e.target.value)} />
                    <Input id={`fai-chardesc-${line.key}`} label="Characteristic Description *" placeholder="e.g. Outer Diameter" value={line.characteristicDesc} onChange={(e) => updateLine(line.key, 'characteristicDesc', e.target.value)} />
                    <Input id={`fai-spec-${line.key}`} label="Specification" placeholder="e.g. 50.00 mm" value={line.specification} onChange={(e) => updateLine(line.key, 'specification', e.target.value)} />
                    <Input id={`fai-tol-${line.key}`} label="Tolerance" placeholder="e.g. +/- 0.05" value={line.tolerance} onChange={(e) => updateLine(line.key, 'tolerance', e.target.value)} />
                    <Input id={`fai-actual-${line.key}`} label="Actual Measured Value" placeholder="e.g. 50.02" value={line.actualValue} onChange={(e) => updateLine(line.key, 'actualValue', e.target.value)} />
                    {instOpts.length > 0 ? (
                      <Select id={`fai-inst-${line.key}`} label="Instrument Used" options={instOpts} placeholder="Select instrument..." value={line.instrumentUsed} onChange={(e) => updateLine(line.key, 'instrumentUsed', e.target.value)} />
                    ) : (
                      <Input id={`fai-inst-${line.key}`} label="Instrument Used" placeholder="No instruments" disabled value={line.instrumentUsed} />
                    )}
                    <Select id={`fai-result-${line.key}`} label="Result" options={lineResultOpts} value={line.result} onChange={(e) => updateLine(line.key, 'result', e.target.value)} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete FAI Report" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this FAI report? All characteristic lines will also be deleted.</p>
      </Modal>
    </div>
  )
}
