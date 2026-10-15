'use client'

import { useState, useMemo, useEffect } from 'react'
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
import { useSalesStore } from '@/store/salesStore'
import { useProductionStore } from '@/store/productionStore'
import { useAuthStore } from '@/store/authStore'
import { Eye, Plus, Pencil, Trash2, AlertTriangle, FileText, CheckCircle } from 'lucide-react'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'
import { getNonConformanceReport, getCustomerComplaint, getUserOptions } from '@/lib/api'
import type { User, NonConformanceReport, CustomerComplaint } from '@/types'
import { toast } from '@/components/ui/Toast'
import { confirmDialog } from '@/components/ui/ConfirmDialog'

const STATUS_OPTS = [
  { value: '', label: 'All Status' },
  { value: 'open', label: 'Open' },
  { value: 'under_investigation', label: 'Under Investigation' },
  { value: 'ncr_raised', label: 'NCR Raised' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
]

const SEVERITY_OPTS = [
  { value: '', label: 'All Severity' },
  { value: 'minor', label: 'Minor' },
  { value: 'major', label: 'Major' },
  { value: 'critical', label: 'Critical' },
]

const MODE_OPTS = [
  { value: '', label: 'All Modes' },
  { value: 'email', label: 'Email' },
  { value: 'call', label: 'Call' },
  { value: 'portal', label: 'Portal' },
  { value: 'other', label: 'Other' },
]

export default function CustomerComplaintPage() {
  const can = useAuthStore((s) => s.can)
  const { 
    customerComplaints, 
    fetchCustomerComplaints, 
    addCustomerComplaint, 
    updateCustomerComplaint, 
    deleteCustomerComplaint,
    escalateComplaintToNCR,
    addComplaintPreventiveAction,
    updateComplaintPreventiveAction,
    deleteComplaintPreventiveAction,
  } = useQualityStore()
  const { customers } = useSalesStore()
  const { workOrders, fetchWorkOrders } = useSalesStore()
  const { products, fetchProducts } = useEngineeringStore()
  const { batches, fetchBatches } = useProductionStore()
  const { updateNonConformanceReport } = useQualityStore()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const productOpts = useMemo(() => products.map((p) => ({ value: p.productNo, label: `${p.productNo} — ${p.sourceCustomer || p.name || ''}` })), [products])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [severity, setSeverity] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [showForm, setShowForm] = useState(false)
  const [mode, setMode] = useState<'create' | 'edit' | 'view'>('create')
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState({
    complaintNumber: '', customerId: '', customerName: '', saleInvoiceId: '',
    workOrderId: '', batchNumber: '', partNumber: '', partName: '', complaintDate: new Date().toISOString().slice(0, 10),
    complaintMode: 'email' as 'email' | 'call' | 'portal' | 'other', description: '', severity: 'major' as 'minor' | 'major' | 'critical',
    rmaRequired: false, rmaNumber: '', status: 'open' as 'open' | 'under_investigation' | 'ncr_raised' | 'resolved' | 'closed', approvedBy: '', approvedDate: '', approvedRemarks: '', ncrId: '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const { getName } = useFeatureNames()
  const del = useDeleteConfirmation({ service: 'quality', model: 'customercomplaint', recordName: '', recordType: 'Customer Complaint' })
  const [showEscalateConfirm, setShowEscalateConfirm] = useState<string | null>(null)
  const [approveId, setApproveId] = useState<string | null>(null)
  const [approveRemarks, setApproveRemarks] = useState('')
  const [paForm, setPaForm] = useState({ teamMember: '', whatToChange: '', targetDate: '' })
  const [paEditId, setPaEditId] = useState<string | null>(null)
  const [paRemarks, setPaRemarks] = useState('')
  const [paDeleteId, setPaDeleteId] = useState<string | null>(null)
  const [pendingPAs, setPendingPAs] = useState<{ teamMember: string; whatToChange: string; targetDate: string }[]>([])
  const [currentItem, setCurrentItem] = useState<typeof customerComplaints[0] | null>(null)
  const [users, setUsers] = useState<User[]>([])
  const [saving, setSaving] = useState(false)

  const [ncrViewOpen, setNcrViewOpen] = useState(false)
  const [ncrViewItem, setNcrViewItem] = useState<NonConformanceReport | null>(null)
  const [ncrApproveId, setNcrApproveId] = useState<string | null>(null)
  const [ncrApproveRemarks, setNcrApproveRemarks] = useState('')
  const authUser = useAuthStore((s) => s.user)
  const authName = authUser ? `${authUser.firstName || ''} ${authUser.lastName || ''}`.trim() : ''
  const hasPendingPA = useMemo(() => {
    return currentItem?.preventiveActions?.some((pa) => pa.status === 'pending') ?? false
  }, [currentItem])

  const filteredBatchOpts = useMemo(() => {
    if (!form.partNumber) return []
    return batches.filter((b) => b.productNo === form.partNumber).map((b) => ({ value: b.batchNumber, label: b.batchNumber }))
  }, [batches, form.partNumber])
  const employeeOpts = useMemo(() =>
    users.map((u) => ({
      value: `${u.firstName} ${u.lastName}`,
      label: `${u.firstName} ${u.lastName}${u.department?.name ? ` (${u.department.name})` : ''}`,
    })), [users])

  useEffect(() => {
    fetchCustomerComplaints({ search, status, severity, page: String(page), limit: String(pageSize), dateFrom, dateTo })
  }, [search, status, severity, page, pageSize, dateFrom, dateTo])

  useEffect(() => {
    fetchBatches()
    fetchProducts()
    fetchWorkOrders()
    getUserOptions().then((u) => setUsers(u as unknown as User[])).catch(() => setUsers([]))
  }, [])

  const filtered = useMemo(() => customerComplaints, [customerComplaints])
  const totalCount = filtered.length
  const paged = filtered

  const customerOpts = useMemo(() => customers
    .filter((c) => c.isCustomerActive)
    .map((c) => ({ value: c.id, label: `${c.customerName} (${c.customerId})` }))
  , [customers])

  function validate() {
    const e: Record<string, string> = {}
    if (!form.customerId) e.customerId = 'Customer is required'
    if (!form.partNumber?.trim()) e.partNumber = 'Part Number is required'
    if (!form.description?.trim()) e.description = 'Description is required'
    if (!form.severity) e.severity = 'Severity is required'
    if (!form.complaintDate) e.complaintDate = 'Complaint Date is required'
    return e
  }

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      if (editId && mode === 'edit') {
        await updateCustomerComplaint(editId, form)
        fetchCustomerComplaints({ search, status, severity, page: String(page), limit: String(pageSize), dateFrom, dateTo })
        setShowForm(false)
      } else {
        const payload: Partial<CustomerComplaint> = { ...form }
        if (pendingPAs.length > 0) (payload as any).preventiveActions = pendingPAs
        const created = await addCustomerComplaint(payload as any)
        if (created?.id) {
          try {
            const fresh = await getCustomerComplaint(created.id)
            setCurrentItem(fresh || created)
          } catch {}
          setEditId(created.id)
          setMode('edit')
          setPendingPAs([])
          fetchCustomerComplaints({ search, status, severity, page: String(page), limit: String(pageSize), dateFrom, dateTo })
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
      complaintNumber: '', customerId: '', customerName: '', saleInvoiceId: '',
      workOrderId: '', batchNumber: '', partNumber: '', partName: '', complaintDate: new Date().toISOString().slice(0, 10),
      complaintMode: 'email' as 'email' | 'call' | 'portal' | 'other', description: '', severity: 'major' as 'minor' | 'major' | 'critical',
      rmaRequired: false, rmaNumber: '', status: 'open' as 'open' | 'under_investigation' | 'ncr_raised' | 'resolved' | 'closed', approvedBy: '', approvedDate: '', approvedRemarks: '', ncrId: '',
    })
    setErrors({})
    setEditId(null)
    setMode('create')
    setPendingPAs([])
    setShowForm(true)
  }

  async function openEdit(item: typeof customerComplaints[0]) {
    let data = item
    try {
      const fresh = await getCustomerComplaint(item.id)
      if (fresh) data = fresh
    } catch {}
    setCurrentItem(data)
    setForm({
      complaintNumber: data.complaintNumber, customerId: data.customerId, customerName: data.customerName || '',
      saleInvoiceId: data.saleInvoiceId || '', workOrderId: data.workOrderId || '',
      batchNumber: (data as any).batchNumber || '', partNumber: data.partNumber, partName: data.partName || '', complaintDate: data.complaintDate,
      complaintMode: data.complaintMode, description: data.description,
      severity: data.severity, rmaRequired: data.rmaRequired, rmaNumber: data.rmaNumber || '',
      status: data.status, approvedBy: data.approvedBy || '', approvedDate: data.approvedDate || '', approvedRemarks: data.approvedRemarks || '', ncrId: data.ncrId || '',
    })
    setErrors({})
    setEditId(data.id)
    setMode('edit')
    setShowForm(true)
  }

  async function openView(item: typeof customerComplaints[0]) {
    let data = item
    try {
      const fresh = await getCustomerComplaint(item.id)
      if (fresh) data = fresh
    } catch {}
    setCurrentItem(data)
    setForm({
      complaintNumber: data.complaintNumber, customerId: data.customerId, customerName: data.customerName || '',
      saleInvoiceId: data.saleInvoiceId || '', workOrderId: data.workOrderId || '',
      batchNumber: (data as any).batchNumber || '', partNumber: data.partNumber, partName: data.partName || '', complaintDate: data.complaintDate,
      complaintMode: data.complaintMode, description: data.description,
      severity: data.severity, rmaRequired: data.rmaRequired, rmaNumber: data.rmaNumber || '',
      status: data.status, approvedBy: data.approvedBy || '', approvedDate: data.approvedDate || '', approvedRemarks: data.approvedRemarks || '', ncrId: data.ncrId || '',
    })
    setErrors({})
    setEditId(data.id)
    setMode('view')
    setShowForm(true)
  }

  async function handleDelete() {
    await del.confirmDelete(async (id) => {
      await deleteCustomerComplaint(id)
    })
  }

  async function handleApprove() {
    if (!approveId || !approveRemarks.trim()) return
    if (currentItem?.preventiveActions && currentItem.preventiveActions.some((pa) => pa.status === 'pending')) {
      toast.error('All preventive actions must be completed before approval.')
      return
    }
    await updateCustomerComplaint(approveId, {
      status: 'closed',
      approvedRemarks: approveRemarks.trim(),
      approvedBy: authName,
      approvedDate: new Date().toISOString().slice(0, 10),
    })
    setApproveId(null)
    setApproveRemarks('')
    fetchCustomerComplaints({ search, status, severity, page: String(page), limit: String(pageSize), dateFrom, dateTo })
  }

  async function handleAddPA() {
    if (!editId || !paForm.teamMember.trim() || !paForm.whatToChange.trim()) return
    await addComplaintPreventiveAction(editId, paForm)
    setPaForm({ teamMember: '', whatToChange: '', targetDate: '' })
    try {
      const fresh = await getCustomerComplaint(editId)
      if (fresh) setCurrentItem(fresh)
    } catch {}
  }

  async function handleUpdatePA(actionId: string) {
    if (!editId || !paRemarks.trim()) return
    await updateComplaintPreventiveAction(editId, actionId, { remarks: paRemarks.trim() })
    setPaEditId(null)
    setPaRemarks('')
    try {
      const fresh = await getCustomerComplaint(editId)
      if (fresh) setCurrentItem(fresh)
    } catch {}
  }

  async function handleDeletePA(actionId: string) {
    if (!editId) return
    await deleteComplaintPreventiveAction(editId, actionId)
    setPaDeleteId(null)
    try {
      const fresh = await getCustomerComplaint(editId)
      if (fresh) setCurrentItem(fresh)
    } catch {}
  }

  function confirmEscalate(id: string) {
    setShowEscalateConfirm(id)
  }

  async function handleEscalate() {
    if (!showEscalateConfirm) return
    try {
      await escalateComplaintToNCR(showEscalateConfirm)
      setShowEscalateConfirm(null)
    } catch (err: any) {
      toast.error(err?.message || 'Failed to escalate')
    }
  }

  async function viewNcr(ncrId: string) {
    try {
      const ncr = await getNonConformanceReport(ncrId)
      setNcrViewItem(ncr)
      setNcrViewOpen(true)
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load NCR')
    }
  }

  async function handleNcrApprove() {
    if (!ncrApproveId || !ncrApproveRemarks.trim()) return
    await updateNonConformanceReport(ncrApproveId, {
      status: 'closed',
      dispositionRemarks: ncrApproveRemarks.trim(),
      dispositionApprovedBy: authName,
      dispositionDate: new Date().toISOString().slice(0, 10),
    })
    setNcrApproveId(null)
    setNcrApproveRemarks('')
    const updated = await getNonConformanceReport(ncrApproveId)
    setNcrViewItem(updated)
  }

  const getSeverityColor = (s: string) => s === 'critical' ? 'bg-red-100 text-red-700' : s === 'major' ? 'bg-orange-100 text-orange-700' : 'bg-amber-100 text-amber-700'
  const getStatusColor = (s: string) => {
    switch (s) {
      case 'closed': return 'bg-green-100 text-green-700'
      case 'resolved': return 'bg-emerald-100 text-emerald-700'
      case 'ncr_raised': return 'bg-purple-100 text-purple-700'
      case 'under_investigation': return 'bg-blue-100 text-blue-700'
      default: return 'bg-yellow-100 text-yellow-700'
    }
  }
  const getModeLabel = (s: string) => ({ email: 'Email', call: 'Call', portal: 'Portal', other: 'Other' })[s] || s

  return (
    <div className="flex flex-col h-full p-4 gap-4">
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-text-primary">{getName('customer_complaint')}</h1>
            <p className="text-sm text-text-muted mt-0.5">Manage customer complaints and escalate to NCR</p>
          </div>
          {can('QUALITY_CUSTOMER_COMPLAINT_CREATE') && (
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          )}
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search complaint number, part, customer, description..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setStatus(''); setSeverity('') }}
            count={filtered.length}
          >
            <Select options={STATUS_OPTS} value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Filter by status" className="w-44" />
            <Select options={SEVERITY_OPTS} value={severity} onChange={(e) => setSeverity(e.target.value)} placeholder="Filter by severity" className="w-40" />
          </FilterBar>

          {paged.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching complaints found' : 'No records yet. Click "Create New" to add a customer complaint.'}</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-text-muted border-b border-border">
                      <th className="pb-2 pr-3">Complaint No</th>
                      <th className="pb-2 pr-3">Customer</th>
                      <th className="pb-2 pr-3">Part Number</th>
                      <th className="pb-2 pr-3">Complaint Date</th>
                      <th className="pb-2 pr-3">Severity</th>
                      <th className="pb-2 pr-3">Status</th>
                      <th className="pb-2 pr-3">RMA No</th>
                      <th className="pb-2 pr-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paged.map((item) => (
                      <tr key={item.id} className="border-b border-border/50 hover:bg-sidebar-hover/50">
                        <td className="py-2 pr-3 font-mono text-text-primary">{item.complaintNumber}</td>
                        <td className="py-2 pr-3 text-text-primary">{item.customerName || item.customerId}</td>
                        <td className="py-2 pr-3 text-text-primary">{item.partNumber}</td>
                        <td className="py-2 pr-3 text-text-muted">{item.complaintDate?.slice(0, 10) || '-'}</td>
                        <td className="py-2 pr-3"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${getSeverityColor(item.severity)}`}>{item.severity}</span></td>
                        <td className="py-2 pr-3"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${getStatusColor(item.status)}`}>{item.status.replace('_', ' ')}</span></td>
                        <td className="py-2 pr-3 text-text-muted">{item.rmaNumber || '-'}</td>
                        <td className="py-2 pr-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button variant="ghost" size="sm" onClick={() => openView(item)} title="View"><Eye className="w-3.5 h-3.5" /></Button>
                            {item.status !== 'ncr_raised' && item.status !== 'closed' && (
                              <Button variant="ghost" size="sm" onClick={() => confirmEscalate(item.id)} title="Escalate to NCR"><AlertTriangle className="w-3.5 h-3.5 text-warning" /></Button>
                            )}
                            {can('QUALITY_CUSTOMER_COMPLAINT_EDIT') && item.status !== 'closed' && <Button variant="ghost" size="sm" onClick={() => openEdit(item)} title="Edit"><Pencil className="w-3.5 h-3.5" /></Button>}
                            {item.status !== 'closed' && <Button variant="ghost" size="sm" onClick={() => { setApproveId(item.id); setApproveRemarks('') }} title="Approve"><CheckCircle className="w-3.5 h-3.5 text-green-600" /></Button>}
                            {can('QUALITY_CUSTOMER_COMPLAINT_DELETE') && (
                            <Button variant="ghost" size="sm" onClick={() => del.openDeleteModal(item.id, item.complaintNumber)} title="Delete"><Trash2 className="w-3.5 h-3.5 text-error" /></Button>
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

      <Modal open={!!showEscalateConfirm} onClose={() => setShowEscalateConfirm(null)} title="Escalate to NCR" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setShowEscalateConfirm(null)}>Cancel</Button><Button variant="danger" onClick={handleEscalate}>Escalate</Button></div>}>
        <p className="text-xs text-text-muted">This will create a Non-Conformance Report linked to this complaint. The complaint status will be updated to "NCR Raised". Continue?</p>
      </Modal>

      <Modal open={!!approveId} onClose={() => setApproveId(null)} title="Approve Customer Complaint" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setApproveId(null)}>Cancel</Button><Button onClick={handleApprove} disabled={!approveRemarks.trim() || hasPendingPA}>Approve & Close</Button></div>}>
        <div className="space-y-3">
          <p className="text-xs text-text-muted">This will close the complaint. Enter approval remarks:</p>
          <textarea className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary" rows={3} placeholder="Enter approval remarks..." value={approveRemarks} onChange={(e) => setApproveRemarks(e.target.value)} />
          <p className="text-[10px] text-text-muted">Approved by: {authName} | Date: {new Date().toISOString().slice(0, 10)}</p>
          {hasPendingPA && <p className="text-xs text-amber-600 bg-amber-50 rounded-lg p-2">Complete all preventive actions before approving.</p>}
        </div>
      </Modal>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Customer Complaint' : 'Add Customer Complaint'}
        width="2xl"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="ccCompNo" label="Complaint Number" placeholder="Auto-generated" value={form.complaintNumber} onChange={(e) => setForm((p) => ({ ...p, complaintNumber: e.target.value }))} disabled />
          <SearchableSelect
            id="ccProduct"
            label="Product Number *"
            entity="part"
            options={productOpts}
            placeholder="Search product..."
            value={form.partNumber}
            onChange={(v) => {
              const prod = products.find((p) => p.productNo === v)
              setForm((p) => ({ ...p, partNumber: v, customerId: '', customerName: '', batchNumber: '', workOrderId: '' }))
              if (prod?.sourceCustomer) {
                const cust = customers.find((c) => c.customerName === prod.sourceCustomer)
                if (cust) setForm((p) => ({ ...p, customerId: cust.id, customerName: cust.customerName }))
              }
            }}
            error={errors.partNumber}
            disabled={mode === 'view'}
          />
          <Input id="ccPartName" label="Part Name" placeholder="Optional" value={form.partName} onChange={(e) => setForm((p) => ({ ...p, partName: e.target.value }))} disabled />
          <Input id="ccDate" label="Complaint Date *" type="date" value={form.complaintDate} onChange={(e) => setForm((p) => ({ ...p, complaintDate: e.target.value }))} error={errors.complaintDate} />
          <SearchableSelect
            id="ccCustomer"
            label="Customer *"
            entity="customer"
            options={customerOpts}
            placeholder="Search customer..."
            value={form.customerId}
            onChange={(v) => {
              const cust = customers.find(c => c.id === v)
              setForm((p) => ({ ...p, customerId: v, customerName: cust?.customerName || '' }))
            }}
            error={errors.customerId}
            disabled={mode === 'view'}
          />
          <Select
            id="ccBatch"
            label="Batch Number"
            options={[{ value: '', label: 'Select batch...' }, ...filteredBatchOpts]}
            value={form.batchNumber}
            onChange={(e) => {
              const batchNo = e.target.value
              const batch = batches.find((b) => b.batchNumber === batchNo)
              setForm((p) => ({ ...p, batchNumber: batchNo, workOrderId: batch?.workOrderId || '' }))
            }}
            disabled={mode === 'view'}
          />
          <Input id="ccSaleInv" label="Sale Invoice ID" placeholder="Optional UUID" value={form.saleInvoiceId} onChange={(e) => setForm((p) => ({ ...p, saleInvoiceId: e.target.value }))} disabled={mode === 'view'} />
          <Input id="ccWO" label="Work Order" placeholder="Auto-filled from batch" disabled value={workOrders.find((w) => w.id === form.workOrderId)?.workOrderBatchNumber || form.workOrderId} />
          <Select id="ccMode" label="Complaint Mode" options={MODE_OPTS.filter(o => o.value)} value={form.complaintMode} onChange={(e) => setForm((p) => ({ ...p, complaintMode: e.target.value as 'email' | 'call' | 'portal' | 'other' }))} disabled={mode === 'view'} />
          <Select id="ccSeverity" label="Severity *" options={SEVERITY_OPTS.filter(o => o.value)} value={form.severity} onChange={(e) => setForm((p) => ({ ...p, severity: e.target.value as 'minor' | 'major' | 'critical' }))} error={errors.severity} disabled={mode === 'view'} />
          <div className="col-span-2">
            <label className="block text-[11px] font-medium text-text-muted mb-1.5">Description *</label>
            <textarea className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary" rows={3} placeholder="Describe the complaint..." value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} disabled={mode === 'view'} />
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
                  <div className="text-[10px] font-medium text-primary uppercase tracking-wide">Pending (will be saved with this complaint)</div>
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
          <div className="flex items-center gap-2">
            <input type="checkbox" id="ccRMA" checked={form.rmaRequired} onChange={(e) => setForm((p) => ({ ...p, rmaRequired: e.target.checked }))} className="w-4 h-4 rounded border-border text-primary focus:ring-primary" disabled={mode === 'view'} />
            <label htmlFor="ccRMA" className="text-xs text-text-primary cursor-pointer">RMA Required</label>
          </div>
          <Input id="ccRMANum" label="RMA Number" placeholder="Optional" value={form.rmaNumber} onChange={(e) => setForm((p) => ({ ...p, rmaNumber: e.target.value }))} disabled={mode === 'view'} />
          <Select id="ccStatus" label="Status" options={STATUS_OPTS.filter(o => o.value)} value={form.status} onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as 'open' | 'under_investigation' | 'ncr_raised' | 'resolved' | 'closed' }))} disabled={mode === 'view'} />
          <Input id="ccNCR" label="Linked NCR ID" placeholder="Auto-populated on escalation" value={form.ncrId} onChange={(e) => setForm((p) => ({ ...p, ncrId: e.target.value }))} disabled />
        </div>
        {mode === 'view' && form.status === 'closed' && (
          <div className="bg-surface rounded-lg border border-border p-3 mt-4">
            <div className="text-[11px] font-medium text-text-muted mb-2">Closure Details</div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div><span className="text-text-muted">Closed By: </span><span className="text-text-primary font-medium">{form.approvedBy || '-'}</span></div>
              <div><span className="text-text-muted">Closed On: </span><span className="text-text-primary">{form.approvedDate || '-'}</span></div>
              <div className="col-span-2"><span className="text-text-muted">Remarks: </span><span className="text-text-primary">{form.approvedRemarks || '-'}</span></div>
            </div>
          </div>
        )}
      </SlidePanel>

      <SlidePanel
        open={ncrViewOpen}
        onClose={() => { setNcrViewOpen(false); setNcrViewItem(null); setNcrApproveId(null); setNcrApproveRemarks('') }}
        title={ncrViewItem ? `NCR ${ncrViewItem.ncNumber}` : 'Linked NCR'}
        width="2xl"
        footer={
          ncrViewItem?.status === 'open' ? (
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setNcrViewOpen(false)}>Close</Button>
              <Button onClick={() => { setNcrApproveId(ncrViewItem.id); setNcrApproveRemarks('') }}>Approve & Close</Button>
            </div>
          ) : (
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setNcrViewOpen(false)}>Close</Button>
            </div>
          )
        }
      >
        {ncrViewItem && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div><span className="text-text-muted">NCR Number:</span> <span className="text-text-primary font-medium">{ncrViewItem.ncNumber}</span></div>
              <div><span className="text-text-muted">Status:</span> <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${ncrViewItem.status === 'closed' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>{ncrViewItem.status}</span></div>
              <div><span className="text-text-muted">Source:</span> <span className="text-text-primary">{ncrViewItem.source?.replace('_', ' ')}</span></div>
              <div><span className="text-text-muted">Severity:</span> <span className="text-text-primary">{ncrViewItem.severity}</span></div>
              <div><span className="text-text-muted">Part Number:</span> <span className="text-text-primary">{ncrViewItem.partNumber || '-'}</span></div>
              <div><span className="text-text-muted">Batch Number:</span> <span className="text-text-primary">{ncrViewItem.batchNumber || '-'}</span></div>
              <div><span className="text-text-muted">Raised By:</span> <span className="text-text-primary">{ncrViewItem.raisedBy || '-'}</span></div>
              <div><span className="text-text-muted">Raised Date:</span> <span className="text-text-primary">{ncrViewItem.raisedDate?.slice(0, 10) || '-'}</span></div>
            </div>
            <div>
              <span className="text-text-muted block mb-1">Description:</span>
              <p className="text-text-primary bg-surface rounded-lg border border-border px-3 py-2">{ncrViewItem.description || '-'}</p>
            </div>
            {ncrViewItem.disposition && ncrViewItem.disposition !== 'pending' && (
              <div className="grid grid-cols-2 gap-3 bg-surface rounded-lg border border-border p-3">
                <div className="col-span-2 font-medium text-text-primary">Disposition</div>
                <div><span className="text-text-muted">Type:</span> <span className="text-text-primary">{ncrViewItem.disposition}</span></div>
                <div><span className="text-text-muted">Approved By:</span> <span className="text-text-primary">{ncrViewItem.dispositionApprovedBy || '-'}</span></div>
                <div><span className="text-text-muted">Date:</span> <span className="text-text-primary">{ncrViewItem.dispositionDate?.slice(0, 10) || '-'}</span></div>
                <div className="col-span-2"><span className="text-text-muted">Remarks:</span> <span className="text-text-primary">{ncrViewItem.dispositionRemarks || '-'}</span></div>
              </div>
            )}
            {ncrViewItem.rootCause && (
              <div>
                <span className="text-text-muted block mb-1">Root Cause:</span>
                <p className="text-text-primary bg-surface rounded-lg border border-border px-3 py-2">{ncrViewItem.rootCause}</p>
              </div>
            )}
          </div>
        )}
      </SlidePanel>

      <Modal open={!!ncrApproveId} onClose={() => setNcrApproveId(null)} title="Approve & Close NCR" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setNcrApproveId(null)}>Cancel</Button><Button onClick={handleNcrApprove} disabled={!ncrApproveRemarks.trim()}>Approve & Close</Button></div>}>
        <div className="space-y-3">
          <p className="text-xs text-text-muted">This will close the NCR. Enter approval remarks:</p>
          <textarea className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary" rows={3} placeholder="Enter approval remarks..." value={ncrApproveRemarks} onChange={(e) => setNcrApproveRemarks(e.target.value)} />
          <p className="text-[10px] text-text-muted">Approved by: {authName} | Date: {new Date().toISOString().slice(0, 10)}</p>
        </div>
      </Modal>
    </div>
  )
}
