'use client'

import { useState, useMemo, useEffect } from 'react'
import { useRouter } from 'next/navigation'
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
import { Eye, Plus, Pencil, Trash2, AlertTriangle, FileText } from 'lucide-react'
import { useFeatureNames } from '@/hooks/useFeatureNames'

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
  const { 
    customerComplaints, 
    fetchCustomerComplaints, 
    addCustomerComplaint, 
    updateCustomerComplaint, 
    deleteCustomerComplaint,
    escalateComplaintToNCR 
  } = useQualityStore()
  const { customers } = useSalesStore()
  const { parts } = useEngineeringStore()
  const router = useRouter()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const partOpts = useMemo(() => parts.map((p) => ({ value: p.partNo, label: `${p.partNo} - ${p.name}` })), [parts])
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
    workOrderId: '', partNumber: '', partName: '', complaintDate: new Date().toISOString().slice(0, 10),
    complaintMode: 'email' as 'email' | 'call' | 'portal' | 'other', description: '', severity: 'major' as 'minor' | 'major' | 'critical',
    rmaRequired: false, rmaNumber: '', status: 'open' as 'open' | 'under_investigation' | 'ncr_raised' | 'resolved' | 'closed', ncrId: '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const { getName } = useFeatureNames()
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [showEscalateConfirm, setShowEscalateConfirm] = useState<string | null>(null)

  useEffect(() => {
    fetchCustomerComplaints({ search, status, severity, page: String(page), limit: String(pageSize), dateFrom, dateTo })
  }, [search, status, severity, page, pageSize, dateFrom, dateTo])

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
    try {
      if (editId && mode === 'edit') {
        await updateCustomerComplaint(editId, form)
      } else {
        await addCustomerComplaint(form)
      }
      setShowForm(false)
    } catch (err: any) {
      setErrors({ submit: err?.message || 'Failed to save' })
    }
  }

  function openCreate() {
    setForm({
      complaintNumber: '', customerId: '', customerName: '', saleInvoiceId: '',
      workOrderId: '', partNumber: '', partName: '', complaintDate: new Date().toISOString().slice(0, 10),
      complaintMode: 'email' as 'email' | 'call' | 'portal' | 'other', description: '', severity: 'major' as 'minor' | 'major' | 'critical',
      rmaRequired: false, rmaNumber: '', status: 'open' as 'open' | 'under_investigation' | 'ncr_raised' | 'resolved' | 'closed', ncrId: '',
    })
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(item: typeof customerComplaints[0]) {
    setForm({
      complaintNumber: item.complaintNumber, customerId: item.customerId, customerName: item.customerName || '',
      saleInvoiceId: item.saleInvoiceId || '', workOrderId: item.workOrderId || '',
      partNumber: item.partNumber, partName: item.partName || '', complaintDate: item.complaintDate,
      complaintMode: item.complaintMode, description: item.description,
      severity: item.severity, rmaRequired: item.rmaRequired, rmaNumber: item.rmaNumber || '',
      status: item.status, ncrId: item.ncrId || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: typeof customerComplaints[0]) {
    setForm({
      complaintNumber: item.complaintNumber, customerId: item.customerId, customerName: item.customerName || '',
      saleInvoiceId: item.saleInvoiceId || '', workOrderId: item.workOrderId || '',
      partNumber: item.partNumber, partName: item.partName || '', complaintDate: item.complaintDate,
      complaintMode: item.complaintMode, description: item.description,
      severity: item.severity, rmaRequired: item.rmaRequired, rmaNumber: item.rmaNumber || '',
      status: item.status, ncrId: item.ncrId || '',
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
    await deleteCustomerComplaint(deleteId)
    setDeleteId(null)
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
      alert(err?.message || 'Failed to escalate')
    }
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
          <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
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
                            {item.status !== 'closed' && item.status !== 'ncr_raised' && <Button variant="ghost" size="sm" onClick={() => openEdit(item)} title="Edit"><Pencil className="w-3.5 h-3.5" /></Button>}
                            {item.status !== 'ncr_raised' && item.status !== 'closed' && (
                              <Button variant="ghost" size="sm" onClick={() => confirmEscalate(item.id)} title="Escalate to NCR"><AlertTriangle className="w-3.5 h-3.5 text-warning" /></Button>
                            )}
                            {item.ncrId && (
                              <Button variant="ghost" size="sm" onClick={() => router.push('/dashboard/quality/non-conformance')} title="View Linked NCR"><FileText className="w-3.5 h-3.5 text-primary" /></Button>
                            )}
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

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Customer Complaint" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this customer complaint? This action cannot be undone.</p>
      </Modal>

      <Modal open={!!showEscalateConfirm} onClose={() => setShowEscalateConfirm(null)} title="Escalate to NCR" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setShowEscalateConfirm(null)}>Cancel</Button><Button variant="danger" onClick={handleEscalate}>Escalate</Button></div>}>
        <p className="text-xs text-text-muted">This will create a Non-Conformance Report linked to this complaint. The complaint status will be updated to "NCR Raised". Continue?</p>
      </Modal>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Customer Complaint' : 'Add Customer Complaint'}
        width="2xl"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="ccCompNo" label="Complaint Number" placeholder="Auto-generated" value={form.complaintNumber} onChange={(e) => setForm((p) => ({ ...p, complaintNumber: e.target.value }))} disabled />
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
          <Input id="ccSaleInv" label="Sale Invoice ID" placeholder="Optional UUID" value={form.saleInvoiceId} onChange={(e) => setForm((p) => ({ ...p, saleInvoiceId: e.target.value }))} />
          <Input id="ccWO" label="Work Order ID" placeholder="Optional UUID" value={form.workOrderId} onChange={(e) => setForm((p) => ({ ...p, workOrderId: e.target.value }))} />
          <SearchableSelect
            id="ccPartNo"
            label="Part Number *"
            entity="part"
            options={partOpts}
            placeholder="Search part or product..."
            value={form.partNumber}
            onChange={(v) => setForm((p) => ({ ...p, partNumber: v }))}
            error={errors.partNumber}
            disabled={mode === 'view'}
          />
          <Input id="ccPartName" label="Part Name" placeholder="Optional" value={form.partName} onChange={(e) => setForm((p) => ({ ...p, partName: e.target.value }))} />
          <Input id="ccDate" label="Complaint Date *" type="date" value={form.complaintDate} onChange={(e) => setForm((p) => ({ ...p, complaintDate: e.target.value }))} error={errors.complaintDate} />
          <Select id="ccMode" label="Complaint Mode" options={MODE_OPTS.filter(o => o.value)} value={form.complaintMode} onChange={(e) => setForm((p) => ({ ...p, complaintMode: e.target.value as 'email' | 'call' | 'portal' | 'other' }))} />
          <Select id="ccSeverity" label="Severity *" options={SEVERITY_OPTS.filter(o => o.value)} value={form.severity} onChange={(e) => setForm((p) => ({ ...p, severity: e.target.value as 'minor' | 'major' | 'critical' }))} error={errors.severity} />
          <div className="col-span-2">
            <label className="block text-[11px] font-medium text-text-muted mb-1.5">Description *</label>
            <textarea className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary" rows={3} placeholder="Describe the complaint..." value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
            {errors.description && <p className="mt-1 text-xs text-error">{errors.description}</p>}
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="ccRMA" checked={form.rmaRequired} onChange={(e) => setForm((p) => ({ ...p, rmaRequired: e.target.checked }))} className="w-4 h-4 rounded border-border text-primary focus:ring-primary" />
            <label htmlFor="ccRMA" className="text-xs text-text-primary cursor-pointer">RMA Required</label>
          </div>
          <Input id="ccRMANum" label="RMA Number" placeholder="Optional" value={form.rmaNumber} onChange={(e) => setForm((p) => ({ ...p, rmaNumber: e.target.value }))} />
          <Select id="ccStatus" label="Status" options={STATUS_OPTS.filter(o => o.value)} value={form.status} onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as 'open' | 'under_investigation' | 'ncr_raised' | 'resolved' | 'closed' }))} />
          <Input id="ccNCR" label="Linked NCR ID" placeholder="Auto-populated on escalation" value={form.ncrId} onChange={(e) => setForm((p) => ({ ...p, ncrId: e.target.value }))} disabled />
        </div>
      </SlidePanel>
    </div>
  )
}
