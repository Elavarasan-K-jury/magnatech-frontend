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
import { useProductionStore } from '@/store/productionStore'
import { useSalesStore } from '@/store/salesStore'
import { useAuthStore } from '@/store/authStore'
import { Eye, Plus, Pencil, Trash2, Upload, FileText, X, CheckCircle } from 'lucide-react'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'
import { getIncomingInspection, getNonConformanceReport, getUserOptions, uploadFile } from '@/lib/api'
import type { User, NonConformanceReport } from '@/types'
import { toast } from '@/components/ui/Toast'
import { confirmDialog } from '@/components/ui/ConfirmDialog'
import { resolveFileUrl } from '@/lib/utils'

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
  const can = useAuthStore((s) => s.can)
  const { nonConformanceReports, fetchNonConformanceReports, addNonConformanceReport, updateNonConformanceReport, deleteNonConformanceReport, incomingInspections, fetchIncomingInspections, inprocessInspections, fetchInprocessInspections, finalInspections, fetchFinalInspections, addNcrPreventiveAction, updateNcrPreventiveAction, deleteNcrPreventiveAction } = useQualityStore()
  const { parts, products } = useEngineeringStore()
  const { batches, fetchBatches } = useProductionStore()
  const { workOrders, fetchWorkOrders } = useSalesStore()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const partOpts = useMemo(() => parts.map((p) => ({ value: p.partNo, label: `${p.partNo} - ${p.name}` })), [parts])
  const productOpts = useMemo(() => products.filter((p) => p.status !== 'Inactive').map((p) => ({ value: p.productNo, label: `${p.productNo} - ${p.name}` })), [products])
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
    partNumber: '', partName: '', batchNumber: '', workOrderId: '', operationDetail: '',
    description: '', severity: 'major' as 'minor' | 'major' | 'critical', disposition: 'pending' as 'pending' | 'use_as_is' | 'rework' | 'scrap' | 'return_to_vendor',
    dispositionApprovedBy: '', dispositionDate: '', dispositionRemarks: '',
    rootCause: '', rootCausePdf: '', rootCausePdfName: '',
    status: 'open' as 'open' | 'disposition_pending' | 'capa_pending' | 'closed' | 'cancelled', raisedBy: '', raisedDate: new Date().toISOString().slice(0, 10),
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const { getName } = useFeatureNames()
  const authUser = useAuthStore((s) => s.user)
  const authName = authUser ? `${authUser.firstName || ''} ${authUser.lastName || ''}`.trim() : ''
  const del = useDeleteConfirmation({ service: 'quality', model: 'nonconformancereport', recordName: '', recordType: 'Non-Conformance Report' })
  const [viewId, setViewId] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [approveId, setApproveId] = useState<string | null>(null)
  const [approveRemarks, setApproveRemarks] = useState('')
  const [paForm, setPaForm] = useState({ teamMember: '', whatToChange: '', targetDate: '' })
  const [paEditId, setPaEditId] = useState<string | null>(null)
  const [paRemarks, setPaRemarks] = useState('')
  const [pendingPAs, setPendingPAs] = useState<{ teamMember: string; whatToChange: string; targetDate: string }[]>([])
  const [paDeleteId, setPaDeleteId] = useState<string | null>(null)
  const [currentItem, setCurrentItem] = useState<typeof nonConformanceReports[0] | null>(null)
  const [users, setUsers] = useState<User[]>([])
  const [saving, setSaving] = useState(false)

  const isIncomingSource = form.source === 'incoming_inspection'
  const isInprocessOrFinal = form.source === 'inprocess_inspection' || form.source === 'final_inspection'
  const hasPendingPA = useMemo(() => {
    return currentItem?.preventiveActions?.some((pa) => pa.status === 'pending') ?? false
  }, [currentItem])
  const ncrBatchOpts = useMemo(() => {
    if (!isInprocessOrFinal || !form.partNumber) return []
    return batches.filter((b) => b.productNo === form.partNumber).map((b) => ({ value: b.batchNumber, label: `${b.batchNumber}${b.processName ? ` — ${b.processName}` : ''}` }))
  }, [batches, isInprocessOrFinal, form.partNumber])
  const employeeOpts = useMemo(() =>
    users.map((u) => ({
      value: `${u.firstName} ${u.lastName}`,
      label: `${u.firstName} ${u.lastName}${u.department?.name ? ` (${u.department.name})` : ''}`,
    })), [users])

  useEffect(() => {
    fetchNonConformanceReports({ search, status, source, severity, page: String(page), limit: String(pageSize), dateFrom, dateTo })
    useEngineeringStore.getState().fetchParts()
    useEngineeringStore.getState().fetchProducts()
    fetchBatches()
    fetchInprocessInspections()
    fetchFinalInspections()
    fetchIncomingInspections()
    getUserOptions().then((u) => setUsers(u as unknown as User[])).catch(() => setUsers([]))
    fetchWorkOrders()
  }, [search, status, source, severity, page, pageSize, dateFrom, dateTo])

  const filtered = useMemo(() => nonConformanceReports, [nonConformanceReports])
  const totalCount = filtered.length
  const paged = filtered

  const handleIncomingInspectionSelect = useCallback(async (inspectionId: string) => {
    if (!inspectionId) {
      setForm((p) => ({ ...p, sourceReferenceId: '', sourceReferenceNo: '', partNumber: '', partName: '', batchNumber: '', description: '', raisedBy: '' }))
      return
    }
    try {
      const insp = await getIncomingInspection(inspectionId)
      if (insp) {
        const inspData = insp as unknown as { supplierName?: string; orderNumber?: string; quantityRejected?: number; rejectionReason?: string; inspectedBy?: string }
        setForm((p) => ({
          ...p,
          sourceReferenceId: insp.id,
          sourceReferenceNo: inspData.orderNumber || insp.inspectionNo || '',
          partNumber: insp.partNumber || '',
          partName: [inspData.supplierName, inspData.orderNumber ? `Order: ${inspData.orderNumber}` : ''].filter(Boolean).join(' — ') || '',
          batchNumber: inspData.quantityRejected != null ? String(inspData.quantityRejected) : '',
          description: inspData.rejectionReason || '',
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
    setSaving(true)
    try {
      if (editId && mode === 'edit') {
        const payload = { ...form, workOrderId: form.workOrderId || null, sourceReferenceId: form.sourceReferenceId || null }
        await updateNonConformanceReport(editId, payload)
        fetchNonConformanceReports({ search, status, source, severity, page: String(page), limit: String(pageSize), dateFrom, dateTo })
        setShowForm(false)
      } else {
        const payload: Partial<NonConformanceReport> = { ...form, workOrderId: form.workOrderId || null, sourceReferenceId: form.sourceReferenceId || null }
        if (pendingPAs.length > 0) (payload as any).preventiveActions = pendingPAs
        const created = await addNonConformanceReport(payload as any)
        if (created?.id) {
          try {
            const fresh = await getNonConformanceReport(created.id)
            setCurrentItem(fresh || created)
          } catch {}
          setEditId(created.id)
          setMode('edit')
          setPendingPAs([])
          fetchNonConformanceReports({ search, status, source, severity, page: String(page), limit: String(pageSize), dateFrom, dateTo })
        } else {
          setShowForm(false)
        }
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  function handleStagePA() {
    if (!paForm.teamMember.trim() || !paForm.whatToChange.trim()) return
    setPendingPAs((p) => [...p, { teamMember: paForm.teamMember, whatToChange: paForm.whatToChange, targetDate: paForm.targetDate || null as unknown as string }])
    setPaForm({ teamMember: '', whatToChange: '', targetDate: '' })
  }

  function removePendingPA(index: number) {
    setPendingPAs((p) => p.filter((_, i) => i !== index))
  }

  function openCreate() {
    setForm({
      ncNumber: '', source: 'incoming_inspection' as 'incoming_inspection' | 'inprocess_inspection' | 'final_inspection' | 'customer_complaint', sourceReferenceId: '', sourceReferenceNo: '',
      partNumber: '', partName: '', batchNumber: '', workOrderId: '', operationDetail: '',
      description: '', severity: 'major' as 'minor' | 'major' | 'critical', disposition: 'pending' as 'pending' | 'use_as_is' | 'rework' | 'scrap' | 'return_to_vendor',
      dispositionApprovedBy: '', dispositionDate: '', dispositionRemarks: '',
      rootCause: '', rootCausePdf: '', rootCausePdfName: '',
      status: 'open' as 'open' | 'disposition_pending' | 'capa_pending' | 'closed' | 'cancelled', raisedBy: '', raisedDate: new Date().toISOString().slice(0, 10),
    })
    setErrors({})
    setEditId(null)
    setMode('create')
    setPendingPAs([])
    setShowForm(true)
    fetchIncomingInspections({ limit: '200' })
  }

  async function openEdit(item: typeof nonConformanceReports[0]) {
    let data = item
    try {
      const fresh = await getNonConformanceReport(item.id)
      if (fresh) data = fresh
    } catch {}
    setCurrentItem(data)
    setForm({
      ncNumber: data.ncNumber, source: data.source, sourceReferenceId: data.sourceReferenceId || '',
      sourceReferenceNo: data.sourceReferenceNo || '', partNumber: data.partNumber || '',
      partName: data.partName || '', batchNumber: data.batchNumber || '',
      workOrderId: data.workOrderId || '', operationDetail: (data as any).operationDetail || '', description: data.description,
      severity: data.severity, disposition: data.disposition || 'pending',
      dispositionApprovedBy: data.dispositionApprovedBy || '', dispositionDate: data.dispositionDate?.slice(0, 10) || '',
      dispositionRemarks: data.dispositionRemarks || '', rootCause: data.rootCause || '',
      rootCausePdf: data.rootCausePdf || '',
      rootCausePdfName: data.rootCausePdfName || '',
      status: data.status, raisedBy: data.raisedBy || '', raisedDate: data.raisedDate || new Date().toISOString().slice(0, 10),
    })
    setErrors({})
    setEditId(data.id)
    setMode('edit')
    setShowForm(true)
  }

  async function openView(item: typeof nonConformanceReports[0]) {
    let data = item
    try {
      const fresh = await getNonConformanceReport(item.id)
      if (fresh) data = fresh
    } catch {}
    setCurrentItem(data)
    setForm({
      ncNumber: data.ncNumber, source: data.source, sourceReferenceId: data.sourceReferenceId || '',
      sourceReferenceNo: data.sourceReferenceNo || '', partNumber: data.partNumber || '',
      partName: data.partName || '', batchNumber: data.batchNumber || '',
      workOrderId: data.workOrderId || '', operationDetail: (data as any).operationDetail || '', description: data.description,
      severity: data.severity, disposition: data.disposition || 'pending',
      dispositionApprovedBy: data.dispositionApprovedBy || '', dispositionDate: data.dispositionDate?.slice(0, 10) || '',
      dispositionRemarks: data.dispositionRemarks || '', rootCause: data.rootCause || '',
      rootCausePdf: data.rootCausePdf || '',
      rootCausePdfName: data.rootCausePdfName || '',
      status: data.status, raisedBy: data.raisedBy || '', raisedDate: data.raisedDate || new Date().toISOString().slice(0, 10),
    })
    setErrors({})
    setEditId(data.id)
    setMode('view')
    setShowForm(true)
  }

  async function handleDelete() {
    await del.confirmDelete(async (id) => {
      await deleteNonConformanceReport(id)
    })
  }

  async function handleApprove() {
    if (!approveId || !approveRemarks.trim()) return
    if (currentItem?.preventiveActions && currentItem.preventiveActions.some((pa) => pa.status === 'pending')) {
      toast.error('All preventive actions must be completed before approval.')
      return
    }
    try {
      await updateNonConformanceReport(approveId, {
        status: 'closed',
        dispositionRemarks: approveRemarks.trim(),
        dispositionApprovedBy: authName,
        dispositionDate: new Date().toISOString().slice(0, 10),
      })
      setApproveId(null)
      setApproveRemarks('')
      fetchNonConformanceReports({ search, status, source, severity, page: String(page), limit: String(pageSize), dateFrom, dateTo })
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to approve')
    }
  }

  async function handleAddPA() {
    if (!editId || !paForm.teamMember.trim() || !paForm.whatToChange.trim()) return
    try {
      await addNcrPreventiveAction(editId, paForm)
      setPaForm({ teamMember: '', whatToChange: '', targetDate: '' })
      const fresh = await getNonConformanceReport(editId)
      if (fresh) setCurrentItem(fresh)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to add preventive action')
    }
  }

  async function handleUpdatePA(actionId: string) {
    if (!editId || !paRemarks.trim()) return
    try {
      await updateNcrPreventiveAction(editId, actionId, { remarks: paRemarks.trim() })
      setPaEditId(null)
      setPaRemarks('')
      const fresh = await getNonConformanceReport(editId)
      if (fresh) setCurrentItem(fresh)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to update preventive action')
    }
  }

  async function handleDeletePA(actionId: string) {
    if (!editId) return
    try {
      await deleteNcrPreventiveAction(editId, actionId)
      setPaDeleteId(null)
      const fresh = await getNonConformanceReport(editId)
      if (fresh) setCurrentItem(fresh)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete preventive action')
    }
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
          {can('QUALITY_NCR_CREATE') && (
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          )}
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
                            {can('QUALITY_NCR_EDIT') && item.status !== 'closed' && <Button variant="ghost" size="sm" onClick={() => openEdit(item)} title="Edit"><Pencil className="w-3.5 h-3.5" /></Button>}
                            {item.status === 'open' && <Button variant="ghost" size="sm" onClick={() => { setApproveId(item.id); setApproveRemarks('') }} title="Approve"><CheckCircle className="w-3.5 h-3.5 text-green-600" /></Button>}
                            {can('QUALITY_NCR_DELETE') && (
                            <Button variant="ghost" size="sm" onClick={() => del.openDeleteModal(item.id, item.ncNumber)} title="Delete"><Trash2 className="w-3.5 h-3.5 text-error" /></Button>
                            )}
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

      <DeleteConfirmModal open={del.showDeleteModal} onClose={del.closeDeleteModal} onConfirm={handleDelete} recordName={del.recordName} recordType={del.recordType} dependencies={del.dependencies} loading={del.loadingDeps || del.deleting} />

      <Modal open={!!approveId} onClose={() => setApproveId(null)} title="Approve Non-Conformance" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setApproveId(null)}>Cancel</Button><Button onClick={handleApprove} disabled={!approveRemarks.trim() || hasPendingPA}>Approve & Close</Button></div>}>
        <div className="space-y-3">
          <p className="text-xs text-text-muted">This will close the NCR. Enter approval remarks:</p>
          <textarea className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary" rows={3} placeholder="Enter approval remarks..." value={approveRemarks} onChange={(e) => setApproveRemarks(e.target.value)} />
          <p className="text-[10px] text-text-muted">Approved by: {authName} | Date: {new Date().toISOString().slice(0, 10)}</p>
          {hasPendingPA && <p className="text-xs text-amber-600 bg-amber-50 rounded-lg p-2">Complete all preventive actions before approving.</p>}
        </div>
      </Modal>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Non-Conformance' : 'Add Non-Conformance'}
        width="2xl"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="ncrNcNo" label="NC Number" placeholder="Auto-generated" value={form.ncNumber} onChange={(e) => setForm((p) => ({ ...p, ncNumber: e.target.value }))} disabled />
          <Select id="ncrSource" label="Source" options={SOURCE_OPTS.filter(o => o.value)} value={form.source} onChange={(e) => setForm((p) => ({ ...p, source: e.target.value as 'incoming_inspection' | 'inprocess_inspection' | 'final_inspection' | 'customer_complaint', partNumber: '', partName: '', batchNumber: '', workOrderId: '', operationDetail: '', sourceReferenceId: '', sourceReferenceNo: '' }))} error={errors.source} />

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

          {isIncomingSource ? (
            <Input id="ncrPartNo" label="Part Number" placeholder="Auto-filled from inspection" value={form.partNumber} disabled />
          ) : (
            <SearchableSelect
              id="ncrPartNo"
              label="Product Number"
              entity="part"
              options={[...partOpts, ...productOpts]}
              placeholder="Search product or part..."
              value={form.partNumber}
              onChange={(v) => {
                const prod = products.find((p) => p.productNo === v)
                setForm((p) => ({ ...p, partNumber: v, batchNumber: '', workOrderId: '', operationDetail: '', sourceReferenceId: '', sourceReferenceNo: '', partName: (prod as any)?.sourceCustomer || '' }))
              }}
              disabled={mode === 'view'}
            />
          )}

          {isInprocessOrFinal && form.partNumber && (
            ncrBatchOpts.length > 0 ? (
              <Select id="ncrBatch" label="Batch Number *" options={ncrBatchOpts} placeholder="Select batch..." value={form.batchNumber} onChange={(e) => {
                const b = batches.find((x) => x.batchNumber === e.target.value && x.productNo === form.partNumber)
                let linkedInspId = '', linkedInspNo = ''
                if (form.source === 'inprocess_inspection') {
                  const insp = inprocessInspections.find((i) => i.batchNumber === e.target.value && i.partNumber === form.partNumber)
                  if (insp) { linkedInspId = insp.id; linkedInspNo = insp.inspectionNo }
                } else {
                  const insp = finalInspections.find((i) => i.workOrderBatchNumber === e.target.value && i.partNumber === form.partNumber)
                  if (insp) { linkedInspId = insp.id; linkedInspNo = insp.inspectionNo }
                }
                setForm((p) => ({ ...p, batchNumber: e.target.value, workOrderId: b?.workOrderId || '', operationDetail: b?.processName || '', sourceReferenceId: linkedInspId, sourceReferenceNo: linkedInspNo }))
              }} />
            ) : (
              <Input id="ncrBatch" label="Batch Number" placeholder="No batches for this product" disabled value={form.batchNumber} />
            )
          )}
          {!isIncomingSource && !isInprocessOrFinal && (
            <Input id="ncrBatch" label="Batch Number" placeholder="Optional" value={form.batchNumber} onChange={(e) => setForm((p) => ({ ...p, batchNumber: e.target.value }))} />
          )}

          {isIncomingSource && (
            <Input id="ncrQtyRejected" label="Rejected Quantity" placeholder="Auto-filled from inspection" value={form.batchNumber} disabled />
          )}
          {isInprocessOrFinal && (
            <Input id="ncrPartName" label="Customer" placeholder="Auto-filled from product" value={form.partName} disabled />
          )}
          {isIncomingSource && (
            <Input id="ncrPartName" label="Supplier & Order Number" placeholder="Auto-filled from inspection" value={form.partName} disabled />
          )}
          {!isIncomingSource && !isInprocessOrFinal && (
            <Input id="ncrPartName" label="Supplier & Order Number" placeholder="Optional" value={form.partName} onChange={(e) => setForm((p) => ({ ...p, partName: e.target.value }))} disabled={mode === 'view'} />
          )}

          {isInprocessOrFinal && (
            <Input id="ncrWO" label="Work Order" placeholder="Auto-filled from batch" value={workOrders.find((w) => w.id === form.workOrderId)?.workOrderBatchNumber || form.workOrderId} disabled />
          )}
          {isInprocessOrFinal && (
            <Input id="ncrProcess" label="Process" placeholder="Auto-filled from batch" value={form.operationDetail} disabled />
          )}
          {!isIncomingSource && !isInprocessOrFinal && (
            <Input id="ncrWO" label="Work Order ID" placeholder="Optional UUID" value={form.workOrderId} onChange={(e) => setForm((p) => ({ ...p, workOrderId: e.target.value }))} />
          )}

          {isInprocessOrFinal && form.sourceReferenceNo && (
            <>
              <Input id="ncrSrcRefNo" label="Linked Inspection No" placeholder="Auto-filled" value={form.sourceReferenceNo} disabled />
            </>
          )}
          {!isIncomingSource && !isInprocessOrFinal && (
            <>
              <Input id="ncrSrcRefId" label="Source Reference ID" placeholder="Optional UUID" value={form.sourceReferenceId} onChange={(e) => setForm((p) => ({ ...p, sourceReferenceId: e.target.value }))} />
              <Input id="ncrSrcRefNo" label="Source Reference No" placeholder="e.g. II-001" value={form.sourceReferenceNo} onChange={(e) => setForm((p) => ({ ...p, sourceReferenceNo: e.target.value }))} />
            </>
          )}

          <div className="col-span-2">
            <label className="block text-[11px] font-medium text-text-muted mb-1.5">Description *</label>
            <textarea className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary" rows={3} placeholder={isIncomingSource ? 'Auto-filled from inspection...' : 'Describe the non-conformance...'} value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} disabled={mode === 'view' || isIncomingSource} />
            {errors.description && <p className="mt-1 text-xs text-error">{errors.description}</p>}
          </div>
          {(mode === 'view' || mode === 'edit' || mode === 'create') && (
            <div className="col-span-2 border border-border rounded-lg p-3">
              <div className="text-[11px] font-medium text-text-muted mb-2">Preventive Actions</div>
              {currentItem?.preventiveActions && currentItem.preventiveActions.length > 0 ? (
                <div className="space-y-2">
                  {currentItem.preventiveActions.map((pa) => (
                    <div key={pa.id} className="bg-surface rounded-lg border border-border p-3 text-xs">
                      <div className="grid grid-cols-3 gap-2 mb-2">
                        <div><span className="text-text-muted">Team Member: </span><span className="text-text-primary font-medium">{pa.teamMember || '-'}</span></div>
                        <div><span className="text-text-muted">Target Date: </span><span className="text-text-primary">{pa.targetDate || '-'}</span></div>
                        <div><span className="text-text-muted">Status: </span><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${pa.status === 'done' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>{pa.status}</span></div>
                      </div>
                      <div className="mb-2"><span className="text-text-muted">What to Change: </span><span className="text-text-primary">{pa.whatToChange || '-'}</span></div>
                      {pa.status === 'done' && pa.remarks ? (
                        <div className="mb-2"><span className="text-text-muted">Remarks: </span><span className="text-text-primary">{pa.remarks}</span></div>
                      ) : pa.status === 'pending' ? (
                        <div className="flex items-center gap-2 mt-2">
                          {paEditId === pa.id ? (
                            <>
                              <input className="flex-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary" placeholder="Enter remarks..." value={paRemarks} onChange={(e) => setPaRemarks(e.target.value)} />
                              <Button size="sm" onClick={() => handleUpdatePA(pa.id)} disabled={!paRemarks.trim()}>Submit</Button>
                              <Button size="sm" variant="secondary" onClick={() => { setPaEditId(null); setPaRemarks('') }}>Cancel</Button>
                            </>
                          ) : (
                            <Button size="sm" variant="ghost" onClick={() => { setPaEditId(pa.id); setPaRemarks('') }}>Enter Remarks</Button>
                          )}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : null}
              {pendingPAs.length > 0 && (
                <div className="space-y-2 mt-2">
                  <div className="text-[10px] font-medium text-primary uppercase tracking-wide">Pending (will be saved with this report)</div>
                  {pendingPAs.map((pa, i) => (
                    <div key={i} className="bg-primary/5 rounded-lg border border-primary/30 p-3 text-xs">
                      <div className="grid grid-cols-3 gap-2 mb-2">
                        <div><span className="text-text-muted">Team Member: </span><span className="text-text-primary font-medium">{pa.teamMember}</span></div>
                        <div><span className="text-text-muted">Target Date: </span><span className="text-text-primary">{pa.targetDate || '-'}</span></div>
                        <div><span className="text-text-muted">Status: </span><span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-700">pending</span></div>
                      </div>
                      <div className="mb-2"><span className="text-text-muted">What to Change: </span><span className="text-text-primary">{pa.whatToChange}</span></div>
                      {!editId && (
                        <button onClick={() => removePendingPA(i)} className="text-xs text-red-500 hover:text-red-700">Remove</button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {!currentItem?.preventiveActions?.length && pendingPAs.length === 0 && mode !== 'view' && (
                <p className="text-xs text-text-muted">No preventive actions added yet.</p>
              )}
              {mode !== 'view' && (
                <div className="mt-3 grid grid-cols-4 gap-3 items-end">
                  <SearchableSelect id="paTeamMember" label="Team Member" entity="employee" options={employeeOpts} placeholder="Search employee..." value={paForm.teamMember} onChange={(v) => setPaForm((p) => ({ ...p, teamMember: v }))} />
                  <Input id="paWhatToChange" label="What to Change *" placeholder="What to change" value={paForm.whatToChange} onChange={(e) => setPaForm((p) => ({ ...p, whatToChange: e.target.value }))} />
                  <Input id="paTargetDate" label="Target Date" type="date" value={paForm.targetDate} onChange={(e) => setPaForm((p) => ({ ...p, targetDate: e.target.value }))} />
                  {editId ? (
                    <Button size="sm" onClick={handleAddPA} disabled={!paForm.teamMember.trim() || !paForm.whatToChange.trim()}>Add</Button>
                  ) : (
                    <Button size="sm" onClick={handleStagePA} disabled={!paForm.teamMember.trim() || !paForm.whatToChange.trim()}>Stage</Button>
                  )}
                </div>
              )}
            </div>
          )}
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
                  <a href={resolveFileUrl(form.rootCausePdf)} target="_blank" rel="noopener noreferrer" className="text-xs text-primary underline truncate max-w-[200px]">{form.rootCausePdfName || 'View PDF'}</a>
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
          <Input id="ncrRaisedBy" label="Raised By" placeholder={isIncomingSource ? 'Auto-filled from inspection' : 'Optional'} value={form.raisedBy} onChange={(e) => setForm((p) => ({ ...p, raisedBy: e.target.value }))} disabled={mode === 'view' || isIncomingSource} />
          <Input id="ncrRaisedDate" label="Raised Date" type="date" value={form.raisedDate} onChange={(e) => setForm((p) => ({ ...p, raisedDate: e.target.value }))} />
          {mode === 'view' && form.status === 'closed' && form.dispositionApprovedBy && (
            <div className="col-span-2 bg-surface rounded-lg border border-border p-3 mt-2">
              <div className="text-[11px] font-medium text-text-muted mb-2">Approval Details</div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div><span className="text-text-muted">Approved By: </span><span className="text-text-primary font-medium">{form.dispositionApprovedBy}</span></div>
                <div><span className="text-text-muted">Approved Date: </span><span className="text-text-primary">{form.dispositionDate}</span></div>
                {form.dispositionRemarks && (
                  <div className="col-span-2"><span className="text-text-muted">Remarks: </span><span className="text-text-primary">{form.dispositionRemarks}</span></div>
                )}
              </div>
            </div>
          )}
        </div>
      </SlidePanel>
    </div>
  )
}
