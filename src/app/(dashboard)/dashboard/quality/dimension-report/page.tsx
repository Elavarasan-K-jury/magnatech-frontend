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
import { Eye, Plus, Pencil, Trash2, X } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import type { DimensionReport } from '@/types'

interface LineForm {
  key: string; featureName: string; nominalValue: string; tolerance: string
  actualValue: string; instrumentUsed: string; result: string
}

interface FormData {
  reportNo: string; date: string; partNumber: string; linkedInspectionType: string
  linkedInspectionNo: string; measuredBy: string; overallResult: string; remarks: string; lines: LineForm[]
}

type Errors = Record<string, string>

const emptyLine = (): LineForm => ({
  key: crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  featureName: '', nominalValue: '', tolerance: '',
  actualValue: '', instrumentUsed: '', result: 'Pass',
})

const emptyForm: FormData = {
  reportNo: '', date: '', partNumber: '', linkedInspectionType: '',
  linkedInspectionNo: '', measuredBy: '', overallResult: 'Pass', remarks: '', lines: [emptyLine()],
}

const inspTypeOpts = [
  { value: 'Incoming', label: 'Incoming' },
  { value: 'In-process', label: 'In-process' },
  { value: 'Final', label: 'Final' },
  { value: 'FAI', label: 'FAI' },
]

const resultOpts = [
  { value: 'Pass', label: 'Pass' },
  { value: 'Fail', label: 'Fail' },
]

const lineResultOpts = [
  { value: 'Pass', label: 'Pass' },
  { value: 'Fail', label: 'Fail' },
]

export default function DimensionReportPage() {
  const { dimensionReports, dimensionLines, instruments, incomingInspections, inprocessInspections, finalInspections, faiReports, addDimensionReport, updateDimensionReport, deleteDimensionReport, fetchDimensionReports, fetchInstruments, fetchIncomingInspections, fetchInprocessInspections, fetchFinalInspections, fetchFaiReports } = useQualityStore()
  const { parts, fetchParts } = useEngineeringStore()
  useEffect(() => { fetchParts(); fetchDimensionReports(); fetchInstruments(); fetchIncomingInspections(); fetchInprocessInspections(); fetchFinalInspections(); fetchFaiReports() }, [])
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

  const partOpts = parts.map((p) => ({ value: p.partNo, label: `${p.partNo} - ${p.name}` }))
  const instOpts = instruments.map((i) => ({ value: i.instrumentId, label: `${i.instrumentId} - ${i.instrumentName}` }))

  const linkedInspOpts = useMemo(() => {
    const opts: { value: string; label: string }[] = []
    incomingInspections.forEach((i) => opts.push({ value: i.inspectionNo, label: `[Incoming] ${i.inspectionNo} - ${i.partNumber}` }))
    inprocessInspections.forEach((i) => opts.push({ value: i.inspectionNo, label: `[In-process] ${i.inspectionNo} - ${i.partNumber}` }))
    finalInspections.forEach((i) => opts.push({ value: i.inspectionNo, label: `[Final] ${i.inspectionNo} - ${i.workOrderBatchNumber}` }))
    faiReports.forEach((i) => opts.push({ value: i.faiNo, label: `[FAI] ${i.faiNo} - ${i.partNumber}` }))
    return opts
  }, [incomingInspections, inprocessInspections, finalInspections, faiReports])

  const tableRows = useMemo(() => {
    if (!dimensionReports.length || !dimensionLines.length) return []
    const rows: (DimensionReport & { line: typeof dimensionLines[0] | null })[] = []
    dimensionReports.forEach((r) => {
      const lines = dimensionLines.filter((l) => l.dimensionReportId === r.id)
      if (lines.length > 0) {
        lines.forEach((l) => rows.push({ ...r, line: l }))
      } else {
        rows.push({ ...r, line: null })
      }
    })
    return rows
  }, [dimensionReports, dimensionLines])

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    return tableRows.filter(
      (r) =>
        inDateRange(r.date, dateFrom || fyStart, dateTo || fyEnd) &&
        (!q ||
          r.reportNo.toLowerCase().includes(q) ||
          r.partNumber.toLowerCase().includes(q) ||
          (r.line?.featureName || '').toLowerCase().includes(q))
    )
  }, [tableRows, search, dateFrom, dateTo, fyStart, fyEnd])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.reportNo.trim()) e.reportNo = 'Report No is required'
    if (!form.date.trim()) e.date = 'Date is required'
    if (!form.partNumber.trim()) e.partNumber = 'Part Number is required'
    const lineErrors: string[] = []
    form.lines.forEach((line, i) => {
      if (!line.featureName.trim()) lineErrors.push(`Line ${i + 1}: Dimension / Feature Name is required`)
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

  function openEdit(item: DimensionReport & { line?: typeof dimensionLines[0] | null }) {
    setMode('edit')
    const lines = dimensionLines.filter((l) => l.dimensionReportId === item.id)
    setForm({
      reportNo: item.reportNo, date: item.date || '', partNumber: item.partNumber,
      linkedInspectionType: item.linkedInspectionType,
      linkedInspectionNo: item.linkedInspectionNo || '',
      measuredBy: item.measuredBy || '', overallResult: item.overallResult,
      remarks: item.remarks || '',
      lines: lines.length > 0
        ? lines.map((l) => ({
            key: l.id, featureName: l.featureName, nominalValue: l.nominalValue || '',
            tolerance: l.tolerance || '', actualValue: l.actualValue || '',
            instrumentUsed: l.instrumentUsed || '', result: l.result,
          }))
        : [emptyLine()],
    })
    setErrors({})
    setEditId(item.id)
    setShowForm(true)
  }

  function openView(item: DimensionReport & { line?: typeof dimensionLines[0] | null }) {
    setMode('view')
    const lines = dimensionLines.filter((l) => l.dimensionReportId === item.id)
    setForm({
      reportNo: item.reportNo, date: item.date || '', partNumber: item.partNumber,
      linkedInspectionType: item.linkedInspectionType,
      linkedInspectionNo: item.linkedInspectionNo || '',
      measuredBy: item.measuredBy || '', overallResult: item.overallResult,
      remarks: item.remarks || '',
      lines: lines.length > 0
        ? lines.map((l) => ({
            key: l.id, featureName: l.featureName, nominalValue: l.nominalValue || '',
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
      reportNo: form.reportNo, date: form.date || null, partNumber: form.partNumber,
      linkedInspectionType: form.linkedInspectionType,
      linkedInspectionNo: form.linkedInspectionNo || null,
      measuredBy: form.measuredBy || null, overallResult: form.overallResult,
      remarks: form.remarks || null,
    }
    const lines = form.lines.map((l) => ({
      featureName: l.featureName, nominalValue: l.nominalValue || null,
      tolerance: l.tolerance || null, actualValue: l.actualValue || null,
      instrumentUsed: l.instrumentUsed || null, result: l.result,
    }))
    if (editId) {
      updateDimensionReport(editId, { header, lines })
    } else {
      addDimensionReport({ header, lines })
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteDimensionReport(deleteId)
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
        <span>Dashboard</span><span>/</span><span>Quality</span><span>/</span><span className="text-text-primary font-medium">Dimension Report</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Dimension Report</h1><p className="text-sm text-text-muted mt-0.5">Detailed dimensional measurement record</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search dimension reports..."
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
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching reports found' : 'No records yet. Click "Create New" to add a dimension report.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Report No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Linked Inspection</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Feature</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Actual Value</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Result</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((r) => (
                    <tr key={`${r.id}-${r.line?.id || 'header'}`} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{r.reportNo}</td>
                      <td className="px-3 py-2 text-text-muted">{r.date || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{r.partNumber}</td>
                      <td className="px-3 py-2 text-text-muted">{r.linkedInspectionType}{r.linkedInspectionNo ? `: ${r.linkedInspectionNo}` : ''}</td>
                      <td className="px-3 py-2 text-text-muted">{r.line?.featureName || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{r.line?.actualValue || '-'}</td>
                      <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${(r.line?.result || r.overallResult) === 'Pass' ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>{r.line?.result || r.overallResult}</span></td>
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
        title={editId ? 'Edit Dimension Report' : 'Add Dimension Report'}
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
              <Input id="drReportNo" label="Report No *" placeholder="e.g. DR-001" value={form.reportNo} onChange={(e) => setVal('reportNo', e.target.value)} error={errors.reportNo} />
              <Input id="drDate" label="Date *" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} error={errors.date} />
              {partOpts.length > 0 ? (
                <Select id="drPart" label="Part Number *" options={partOpts} placeholder="Select part..." value={form.partNumber} onChange={(e) => setVal('partNumber', e.target.value)} error={errors.partNumber} />
              ) : (
                <Input id="drPart" label="Part Number *" placeholder="No parts yet" disabled value={form.partNumber} />
              )}
              <Select id="drInspType" label="Linked Inspection Type" options={inspTypeOpts} placeholder="Select type..." value={form.linkedInspectionType} onChange={(e) => setVal('linkedInspectionType', e.target.value)} />
              {linkedInspOpts.length > 0 ? (
                <Select id="drInspNo" label="Linked Inspection No" options={linkedInspOpts} placeholder="Select inspection..." value={form.linkedInspectionNo} onChange={(e) => setVal('linkedInspectionNo', e.target.value)} />
              ) : (
                <Input id="drInspNo" label="Linked Inspection No" placeholder="No inspections yet" disabled value={form.linkedInspectionNo} />
              )}
              <Input id="drMeasuredBy" label="Measured By" placeholder="e.g. John Doe" value={form.measuredBy} onChange={(e) => setVal('measuredBy', e.target.value)} />
              <Select id="drOverallResult" label="Overall Result" options={resultOpts} value={form.overallResult} onChange={(e) => setVal('overallResult', e.target.value)} />
              <Input id="drRemarks" label="Remarks" placeholder="Additional notes..." value={form.remarks} onChange={(e) => setVal('remarks', e.target.value)} />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-text-primary">Dimension Lines</h3>
              <Button variant="secondary" size="sm" onClick={addLine}><Plus className="w-3.5 h-3.5 mr-1" />Add Dimension</Button>
            </div>
            {errors.lines && <p className="text-sm text-error mb-2">{errors.lines}</p>}
            <div className="space-y-3">
              {form.lines.map((line, idx) => (
                <div key={line.key} className="p-3 rounded-lg border border-border bg-background/50 relative">
                  {form.lines.length > 1 && (
                    <button onClick={() => removeLine(line.key)} className="absolute top-2 right-2 p-1 text-text-muted hover:text-error rounded"><X className="w-3.5 h-3.5" /></button>
                  )}
                  <div className="text-xs text-text-muted mb-2 font-medium">Dimension #{idx + 1}</div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <Input id={`dr-feat-${line.key}`} label="Dimension / Feature Name *" placeholder="e.g. Outer Diameter" value={line.featureName} onChange={(e) => updateLine(line.key, 'featureName', e.target.value)} />
                    <Input id={`dr-nom-${line.key}`} label="Nominal Value" placeholder="e.g. 50.00" value={line.nominalValue} onChange={(e) => updateLine(line.key, 'nominalValue', e.target.value)} />
                    <Input id={`dr-tol-${line.key}`} label="Tolerance" placeholder="e.g. +/- 0.05" value={line.tolerance} onChange={(e) => updateLine(line.key, 'tolerance', e.target.value)} />
                    <Input id={`dr-actual-${line.key}`} label="Actual Value" placeholder="e.g. 50.02" value={line.actualValue} onChange={(e) => updateLine(line.key, 'actualValue', e.target.value)} />
                    {instOpts.length > 0 ? (
                      <Select id={`dr-inst-${line.key}`} label="Instrument Used" options={instOpts} placeholder="Select instrument..." value={line.instrumentUsed} onChange={(e) => updateLine(line.key, 'instrumentUsed', e.target.value)} />
                    ) : (
                      <Input id={`dr-inst-${line.key}`} label="Instrument Used" placeholder="No instruments" disabled value={line.instrumentUsed} />
                    )}
                    <Select id={`dr-result-${line.key}`} label="Result" options={lineResultOpts} value={line.result} onChange={(e) => updateLine(line.key, 'result', e.target.value)} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Dimension Report" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this dimension report? All dimension lines will also be deleted.</p>
      </Modal>
    </div>
  )
}
