'use client'

import { useState, useMemo, useEffect, useCallback } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useQualityStore } from '@/store/qualityStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { Eye, Plus, Pencil, Trash2, Upload, FileText, X } from 'lucide-react'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { getIncomingInspection, uploadFile } from '@/lib/api'

const STATUS_OPTS = [
  { value: '', label: 'All Status' },
  { value: 'open', label: 'Open' },
  { value: 'disposition_pending', label: 'Disposition Pending' },
  { value: 'capa_pending', label: 'CAPA Pending' },
  { value: 'closed', label: 'Closed' },
  { value: 'cancelled', label: 'Cancelled' },
]

const SOURCE_OPTS = [
  { value: '', label: 'All Sources' },
  { value: 'incoming_inspection', label: 'Incoming Inspection' },
  { value: 'inprocess_inspection', label: 'In-process Inspection' },
  { value: 'final_inspection', label: 'Final Inspection' },
  { value: 'customer_complaint', label: 'Customer Complaint' },
]

const SEVERITY_OPTS = [
  { value: '', label: 'All Severity' },
  { value: 'minor', label: 'Minor' },
  { value: 'major', label: 'Major' },
  { value: 'critical', label: 'Critical' },
]

const DISPOSITION_OPTS = [
  { value: '', label: 'All Dispositions' },
  { value: 'pending', label: 'Pending' },
  { value: 'use_as_is', label: 'Use As Is' },
  { value: 'rework', label: 'Rework' },
  { value: 'scrap', label: 'Scrap' },
  { value: 'return_to_vendor', label: 'Return to Vendor' },
]

export default function NonConformancePage() {
  const { nonConformanceReports, fetchNonConformanceReports, addNonConformanceReport, updateNonConformanceReport, deleteNonConformanceReport, incomingInspections, fetchIncomingInspections } = useQualityStore()
  const { parts } = useEngineeringStore()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const partOpts = useMemo(() => parts.map((p) => ({ value: p.partNo, label: `${p.partNo} - ${p.name}` })), [parts])
  const incomingInspOpts = useMemo(() => incomingInspections.map((i) => ({ value: i.id, label: `${i.inspectionNo} — ${i.partNumber} (${i.supplierName})` })), [incomingInspections])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [source, setSource] = useState('')
  const [severity, setSeverity] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [showForm, setShowForm] = useState(false)
  const [mode, setMode] = useState<'create' | 'edit' | 'view'>('create')
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState({
    ncNumber: '', source: 'incoming_inspection' as 'incoming_inspection' | 'inprocess_inspection' | 'final_inspection' | 'customer_complaint', sourceReferenceId: '', sourceReferenceNo: '',
    partNumber: '', partName: '', batchNumber: '', workOrderId: '',
    description: '', severity: 'major' as 'minor' | 'major' | 'critical', disposition: 'pending' as 'pending' | 'use_as_is' | 'rework' | 'scrap' | 'return_to_vendor',
    dispositionApprovedBy: '', dispositionDate: '', dispositionRemarks: '',
    rootCause: '', rootCausePdf: '', rootCausePdfName: '',
    status: 'open' as 'open' | 'disposition_pending' | 'capa_pending' | 'closed' | 'cancelled', raisedBy: '', raisedDate: new Date().toISOString().slice(0, 10),
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const { getName } = useFeatureNames()
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [viewId, setViewId] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)

  const isIncomingSource = form.source === 'incoming_inspection'

  useEffect(() => {
    fetchNonConformanceReports({ search, status, source, severity, page: String(page), limit: String(pageSize), dateFrom, dateTo })
  }, [search, status, source, severity, page, pageSize, dateFrom, dateTo])

  const filtered = useMemo(() => nonConformanceReports, [nonConformanceReports])
  const totalCount = filtered.length
  const paged = filtered

  const handleIncomingInspectionSelect = useCallback(async (inspectionId: string) => {
    if (!inspectionId) {
      setForm((p) => ({ ...p, sourceReferenceId: '', sourceReferenceNo: '', partNumber: '', partName: '', description: '', raisedBy: '' }))
      return
    }
    try {
      const insp = await getIncomingInspection(inspectionId)
      if (insp) {
        const inspData = insp as unknown as { supplierName?: string; orderNumber?: string; quantityRejected?: number; rejectionReason?: string; inspectedBy?: string; partNumber?: string; inspectionNo?: string }
        setForm((p) => ({
          ...p,
          sourceReferenceId: insp.id,
          sourceReferenceNo: insp.inspectionNo || '',
          partNumber: insp.partNumber || '',
          partName: inspData.supplierName || '',
          description: `Incoming inspection ${insp.inspectionNo} — Supplier: ${inspData.supplierName || 'N/A'}, Order: ${inspData.orderNumber || 'N/A'}, Qty Rejected: ${inspData.quantityRejected ?? 0}, Reason: ${inspData.rejectionReason || 'N/A'}`,
          raisedBy: inspData.inspectedBy || '',
        }))
      }
    } catch {
      // silently fail — user can fill manually
    }
  }, [])

  function validate() {
    const e: Record<string, string> = {}
    if (!form.source) e.source = 'Source is required'
    if (!form.description?.trim()) e.description = 'Description is required'
    if (!form.severity) e.severity = 'Severity is required'
    return e
  }

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    try {
      if (editId && mode === 'edit') {
        await updateNonConformanceReport(editId, form)
      } else {
        await addNonConformanceReport(form)
      }
      setShowForm(false)
    } catch (err: any) {
      setErrors({ submit: err?.message || 'Failed to save' })
    }
  }

  function openCreate() {
    setForm({
      ncNumber: '', source: 'incoming_inspection' as 'incoming_inspection' | 'inprocess_inspection' | 'final_inspection' | 'customer_complaint', sourceReferenceId: '', sourceReferenceNo: '',
      partNumber: '', partName: '', batchNumber: '', workOrderId: '',
      description: '', severity: 'major' as 'minor' | 'major' | 'critical', disposition: 'pending' as 'pending' | 'use_as_is' | 'rework' | 'scrap' | 'return_to_vendor',
      dispositionApprovedBy: '', dispositionDate: '', dispositionRemarks: '',
      rootCause: '', rootCausePdf: '', rootCausePdfName: '',
      status: 'open' as 'open' | 'disposition_pending' | 'capa_pending' | 'closed' | 'cancelled', raisedBy: '', raisedDate: new Date().toISOString().slice(0, 10),
    })
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
    fetchIncomingInspections({ limit: '200' })
  }

  function openEdit(item: typeof nonConformanceReports[0]) {
    setForm({
      ncNumber: item.ncNumber, source: item.source, sourceReferenceId: item.sourceReferenceId || '',
      sourceReferenceNo: item.sourceReferenceNo || '', partNumber: item.partNumber || '',
      partName: item.partName || '', batchNumber: item.batchNumber || '',
      workOrderId: item.workOrderId || '', description: item.description,
      severity: item.severity, disposition: item.disposition || 'pending',
      dispositionApprovedBy: item.dispositionApprovedBy || '', dispositionDate: item.dispositionDate?.slice(0, 10) || '',
      dispositionRemarks: item.dispositionRemarks || '', rootCause: item.rootCause || '',
      rootCausePdf: item.rootCausePdf || '',
      rootCausePdfName: item.rootCausePdfName || '',
      status: item.status, raisedBy: item.raisedBy || '', raisedDate: item.raisedDate || new Date().toISOString().slice(0, 10),
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: typeof nonConformanceReports[0]) {
    setForm({
      ncNumber: item.ncNumber, source: item.source, sourceReferenceId: item.sourceReferenceId || '',
      sourceReferenceNo: item.sourceReferenceNo || '', partNumber: item.partNumber || '',
      partName: item.partName || '', batchNumber: item.batchNumber || '',
      workOrderId: item.workOrderId || '', description: item.description,
      severity: item.severity, disposition: item.disposition || 'pending',
      dispositionApprovedBy: item.dispositionApprovedBy || '', dispositionDate: item.dispositionDate?.slice(0, 10) || '',
      dispositionRemarks: item.dispositionRemarks || '', rootCause: item.rootCause || '',
      rootCausePdf: item.rootCausePdf || '',
      rootCausePdfName: item.rootCausePdfName || '',
      status: item.status, raisedBy: item.raisedBy || '', raisedDate: item.raisedDate || new Date().toISOString().slice(0, 10),
    })
    setErrors({})
    setEditId(item.id)
    setMode('view')
    setShowForm(true)
  }

  function confirmDelete(id: string) {
    setDeleteId(id)
  }

  async function handleDelete() {
    if (!deleteId) return
    await deleteNonConformanceReport(deleteId)
    setDeleteId(null)
  }

  async function handleRootCausePdfUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const result = await uploadFile(file)
      const url = (result as unknown as { url?: string; data?: { url?: string } }).url || (result as unknown as { data?: { url?: string } }).data?.url || ''
      setForm((p) => ({ ...p, rootCausePdf: url, rootCausePdfName: file.name }))
    } catch {
      setErrors((p) => ({ ...p, rootCausePdf: 'Upload failed' }))
    } finally {
      setUploading(false)
    }
  }

  const getSeverityColor = (s: string) => s === 'critical' ? 'bg-red-100 text-red-700' : s === 'major' ? 'bg-orange-100 text-orange-700' : 'bg-amber-100 text-amber-700'
  const getStatusColor = (s: string) => s === 'closed' ? 'bg-green-100 text-green-700' : s === 'open' ? 'bg-blue-100 text-blue-700' : 'bg-yellow-100 text-yellow-700'
  const getSourceLabel = (s: string) => ({ incoming_inspection: 'Incoming', inprocess_inspection: 'In-process', final_inspection: 'Final', customer_complaint: 'Customer' })[s] || s
  const getDispositionLabel = (s: string) => ({ pending: 'Pending', use_as_is: 'Use As Is', rework: 'Rework', scrap: 'Scrap', return_to_vendor: 'Return to Vendor' })[s] || s

  return (
    <div className="flex flex-col h-full p-4 gap-4">
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-text-primary">{getName('non_conformance')}</h1>
            <p className="text-sm text-text-muted mt-0.5">Track and manage non-conformance reports</p>
          </div>
          <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search NC number, part, description..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setStatus(''); setSource(''); setSeverity('') }}
            count={filtered.length}
          >
            <Select options={SOURCE_OPTS} value={source} onChange={(e) => setSource(e.target.value)} placeholder="Filter by source" className="w-44" />
            <Select options={STATUS_OPTS} value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Filter by status" className="w-44" />
            <Select options={SEVERITY_OPTS} value={severity} onChange={(e) => setSeverity(e.target.value)} placeholder="Filter by severity" className="w-40" />
          </FilterBar>

          {paged.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching non-conformance reports found' : 'No records yet. Click "Create New" to add a non-conformance report.'}</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-text-muted border-b border-border">
                      <th className="pb-2 pr-3">NC Number</th>
                      <th className="pb-2 pr-3">Source</th>
                      <th className="pb-2 pr-3">Part Number</th>
                      <th className="pb-2 pr-3">Severity</th>
                      <th className="pb-2 pr-3">Disposition</th>
                      <th className="pb-2 pr-3">Status</th>
                      <th className="pb-2 pr-3">Raised Date</th>
                      <th className="pb-2 pr-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paged.map((item) => (
                      <tr key={item.id} className="border-b border-border/50 hover:bg-sidebar-hover/50">
                        <td className="py-2 pr-3 font-mono text-text-primary">{item.ncNumber}</td>
                        <td className="py-2 pr-3">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-primary/10 text-primary">{getSourceLabel(item.source)}</span>
                        </td>
                        <td className="py-2 pr-3 text-text-primary">{item.partNumber || '-'}</td>
                        <td className="py-2 pr-3"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${getSeverityColor(item.severity)}`}>{item.severity}</span></td>
                        <td className="py-2 pr-3">{getDispositionLabel(item.disposition || 'pending')}</td>
                        <td className="py-2 pr-3"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${getStatusColor(item.status)}`}>{item.status}</span></td>
                        <td className="py-2 pr-3 text-text-muted">{item.raisedDate?.slice(0, 10) || '-'}</td>
                        <td className="py-2 pr-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button variant="ghost" size="sm" onClick={() => openView(item)} title="View"><Eye className="w-3.5 h-3.5" /></Button>
                            {item.status !== 'closed' && <Button variant="ghost" size="sm" onClick={() => openEdit(item)} title="Edit"><Pencil className="w-3.5 h-3.5" /></Button>}
                            <Button variant="ghost" size="sm" onClick={() => confirmDelete(item.id)} title="Delete"><Trash2 className="w-3.5 h-3.5 text-error" /></Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination total={totalCount} page={page} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />
            </>
          )}
        </CardContent>
      </Card>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Non-Conformance" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this non-conformance report? This action cannot be undone.</p>
      </Modal>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Non-Conformance' : 'Add Non-Conformance'}
        width="2xl"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="ncrNcNo" label="NC Number" placeholder="Auto-generated" value={form.ncNumber} onChange={(e) => setForm((p) => ({ ...p, ncNumber: e.target.value }))} disabled />
          <Select id="ncrSource" label="Source" options={SOURCE_OPTS.filter(o => o.value)} value={form.source} onChange={(e) => setForm((p) => ({ ...p, source: e.target.value as 'incoming_inspection' | 'inprocess_inspection' | 'final_inspection' | 'customer_complaint' }))} error={errors.source} />

          {isIncomingSource && (
            <SearchableSelect
              id="ncrIncomingInsp"
              label="Link Incoming Inspection"
              entity="inspection"
              options={incomingInspOpts}
              placeholder="Search inspection number..."
              value={form.sourceReferenceId}
              onChange={handleIncomingInspectionSelect}
              disabled={mode === 'view'}
            />
          )}
          {!isIncomingSource && (
            <>
              <Input id="ncrSrcRefId" label="Source Reference ID" placeholder="Optional UUID" value={form.sourceReferenceId} onChange={(e) => setForm((p) => ({ ...p, sourceReferenceId: e.target.value }))} />
              <Input id="ncrSrcRefNo" label="Source Reference No" placeholder="e.g. II-001" value={form.sourceReferenceNo} onChange={(e) => setForm((p) => ({ ...p, sourceReferenceNo: e.target.value }))} />
            </>
          )}

          <SearchableSelect
            id="ncrPartNo"
            label="Part Number"
            entity="part"
            options={partOpts}
            placeholder="Search part or product..."
            value={form.partNumber}
            onChange={(v) => setForm((p) => ({ ...p, partNumber: v }))}
            disabled={mode === 'view'}
          />
          <Input id="ncrPartName" label="Part Name / Supplier" placeholder={isIncomingSource ? 'Auto-filled from inspection' : 'Optional'} value={form.partName} onChange={(e) => setForm((p) => ({ ...p, partName: e.target.value }))} disabled={isIncomingSource && mode !== 'view'} />

          {!isIncomingSource && (
            <>
              <Input id="ncrBatch" label="Batch Number" placeholder="Optional" value={form.batchNumber} onChange={(e) => setForm((p) => ({ ...p, batchNumber: e.target.value }))} />
              <Input id="ncrWO" label="Work Order ID" placeholder="Optional UUID" value={form.workOrderId} onChange={(e) => setForm((p) => ({ ...p, workOrderId: e.target.value }))} />
            </>
          )}

          <div className="col-span-2">
            <label className="block text-[11px] font-medium text-text-muted mb-1.5">Description *</label>
            <textarea className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary" rows={3} placeholder={isIncomingSource ? 'Auto-filled from inspection...' : 'Describe the non-conformance...'} value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
            {errors.description && <p className="mt-1 text-xs text-error">{errors.description}</p>}
          </div>
          <Select id="ncrSeverity" label="Severity" options={SEVERITY_OPTS.filter(o => o.value)} value={form.severity} onChange={(e) => setForm((p) => ({ ...p, severity: e.target.value as 'minor' | 'major' | 'critical' }))} error={errors.severity} />
          <Select id="ncrDisp" label="Disposition" options={DISPOSITION_OPTS.filter(o => o.value)} value={form.disposition} onChange={(e) => setForm((p) => ({ ...p, disposition: e.target.value as 'pending' | 'use_as_is' | 'rework' | 'scrap' | 'return_to_vendor' }))} />
          <Input id="ncrDispBy" label="Disposition Approved By" placeholder="Optional" value={form.dispositionApprovedBy} onChange={(e) => setForm((p) => ({ ...p, dispositionApprovedBy: e.target.value }))} />
          <Input id="ncrDispDate" label="Disposition Date" type="date" value={form.dispositionDate} onChange={(e) => setForm((p) => ({ ...p, dispositionDate: e.target.value }))} />
          <div className="col-span-2">
            <label className="block text-[11px] font-medium text-text-muted mb-1.5">Disposition Remarks</label>
            <textarea className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary" rows={2} placeholder="Optional" value={form.dispositionRemarks} onChange={(e) => setForm((p) => ({ ...p, dispositionRemarks: e.target.value }))} />
          </div>
          <div className="col-span-2">
            <label className="block text-[11px] font-medium text-text-muted mb-1.5">Root Cause Analysis</label>
            <textarea className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary" rows={3} placeholder="Optional" value={form.rootCause} onChange={(e) => setForm((p) => ({ ...p, rootCause: e.target.value }))} />
            <div className="mt-2">
              {form.rootCausePdf ? (
                <div className="flex items-center gap-2 p-2 bg-surface-secondary rounded-lg">
                  <FileText className="w-4 h-4 text-primary" />
                  <a href={form.rootCausePdf} target="_blank" rel="noopener noreferrer" className="text-xs text-primary underline truncate max-w-[200px]">{form.rootCausePdfName || 'View PDF'}</a>
                  {mode !== 'view' && (
                    <button onClick={() => setForm((p) => ({ ...p, rootCausePdf: '', rootCausePdfName: '' }))} className="ml-auto p-0.5 hover:bg-surface-tertiary rounded"><X className="w-3.5 h-3.5 text-error" /></button>
                  )}
                </div>
              ) : mode !== 'view' && (
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-text-muted bg-surface-secondary hover:bg-surface-tertiary rounded-lg cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  {uploading ? 'Uploading...' : 'Upload Root Cause PDF'}
                  <input type="file" accept=".pdf" className="hidden" onChange={handleRootCausePdfUpload} disabled={uploading} />
                </label>
              )}
            </div>
          </div>
          <Select id="ncrStatus" label="Status" options={STATUS_OPTS.filter(o => o.value)} value={form.status} onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as 'open' | 'disposition_pending' | 'capa_pending' | 'closed' | 'cancelled' }))} />
          <Input id="ncrRaisedBy" label="Raised By" placeholder={isIncomingSource ? 'Auto-filled from inspection' : 'Optional'} value={form.raisedBy} onChange={(e) => setForm((p) => ({ ...p, raisedBy: e.target.value }))} disabled={isIncomingSource && mode !== 'view'} />
          <Input id="ncrRaisedDate" label="Raised Date" type="date" value={form.raisedDate} onChange={(e) => setForm((p) => ({ ...p, raisedDate: e.target.value }))} />
        </div>
      </SlidePanel>
    </div>
  )
}
