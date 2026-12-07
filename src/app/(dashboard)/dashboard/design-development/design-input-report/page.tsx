'use client'

import { useEffect, useMemo, useState } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Table } from '@/components/ui/Table'
import { Pagination } from '@/components/ui/Pagination'
import { FilterBar } from '@/components/ui/FilterBar'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { toast } from '@/components/ui/Toast'
import { useAuthStore } from '@/store/authStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { useDocumentSeries } from '@/lib/documentSeries'
import { buildDesignInputReportHtml } from '@/lib/designInputReportExport'
import {
  DESIGN_INPUT_SECTIONS,
  emptySectionRow,
  emptySectionRows,
  rowsToSections,
  sectionSlNo,
  sectionsToRows,
  type DesignInputSectionRows,
} from '@/lib/designInputReportSections'
import {
  approveDesignInputReport,
  createDesignInputReport,
  deleteDesignInputReport,
  getDesignInputReport,
  getDesignInputReports,
  getProjects,
  getSalesCustomer,
  getSalesCustomerOptions,
  reopenDesignInputReport,
  reviewDesignInputReport,
  submitDesignInputReport,
  updateDesignInputReport,
  uploadFile,
} from '@/lib/api'
import { resolveFileUrl } from '@/lib/utils'
import type {
  DesignInputReport,
  DesignInputReportInput,
  DesignInputReportSection,
  Project,
} from '@/types'
import { CheckCircle2, FileDown, Eye, Pencil, Plus, RotateCcw, Send, ShieldCheck, Trash2, Upload, X } from 'lucide-react'

type PanelMode = 'create' | 'edit' | 'view'
type WorkflowType = 'submit' | 'review' | 'approve' | 'reopen'

interface ReportFormState {
  reportNo: string
  reportDate: string
  projectId: string
  projectName: string
  productId: string
  productNo: string
  productName: string
  customerId: string
  customerName: string
  customerPn: string
  mtPn: string
  revision: string
  revisionDate: string
  standard: string
  logoUrl: string
  summary: string
  status: string
  preparedBy: string
  preparedByUserId: string
  preparedByDesignation: string
  reviewedBy: string
  reviewedByUserId: string
  reviewedByDesignation: string
  approvedBy: string
  approvedByUserId: string
  approvedByDesignation: string
  reviewDate: string
  approvedDate: string
  sections: DesignInputSectionRows
}

interface CustomerOption {
  id: string
  customerId: string
  customerName: string
}

function localToday() {
  const date = new Date()
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10)
}

function formatDate(value: string | null | undefined) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

function fullName(user: { firstName?: string; lastName?: string; email?: string } | null | undefined) {
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim()
  return name || user?.email || ''
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function reportStatus(report: DesignInputReport) {
  return report.status || 'Draft'
}

function statusVariant(status: string): 'success' | 'warning' | 'info' | 'danger' | 'default' {
  if (status === 'Approved' || status === 'Completed') return 'success'
  if (status === 'Pending Approval') return 'info'
  if (status === 'Under Review' || status === 'Pending') return 'warning'
  if (status === 'Rejected') return 'danger'
  return 'default'
}

function actionLabel(action: string) {
  if (action === 'submitted') return 'Submitted for review'
  if (action === 'resubmitted') return 'Re-submitted for review'
  if (action === 'reviewed') return 'Reviewed and accepted'
  if (action === 'approved') return 'Approved'
  if (action === 'reopened') return 'Reopened for correction'
  return action
}

function errorMessage(err: unknown, fallback: string) {
  const error = err as { response?: { data?: { message?: string } }; message?: string }
  return error?.response?.data?.message || error?.message || fallback
}

function nullIfEmpty(value: string) {
  return value.trim() ? value.trim() : null
}

const cellInputCls =
  'w-full rounded border border-border bg-surface px-2 py-1.5 text-xs text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary disabled:border-transparent disabled:bg-transparent disabled:text-text-primary'

export default function DesignInputReportPage() {
  const can = useAuthStore((s) => s.can)
  const user = useAuthStore((s) => s.user)
  const { getName } = useFeatureNames()
  const docSeries = useDocumentSeries('design.design_input_report')

  const [items, setItems] = useState<DesignInputReport[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [customers, setCustomers] = useState<CustomerOption[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [panelOpen, setPanelOpen] = useState(false)
  const [mode, setMode] = useState<PanelMode>('create')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [activeReport, setActiveReport] = useState<DesignInputReport | null>(null)
  const [form, setForm] = useState<ReportFormState>(() => emptyForm('DIR-001'))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [loadingRecord, setLoadingRecord] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<DesignInputReport | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [workflowTarget, setWorkflowTarget] = useState<{ type: WorkflowType; report: DesignInputReport } | null>(null)
  const [workflowComments, setWorkflowComments] = useState('')
  const [workflowSaving, setWorkflowSaving] = useState(false)

  const canCreate = can('DESIGN_INPUT_REPORT_CREATE')
  const canEdit = can('DESIGN_INPUT_REPORT_EDIT')
  const canDelete = can('DESIGN_INPUT_REPORT_DELETE')
  const canReview = can('DESIGN_INPUT_REPORT_REVIEW')
  const canApprove = can('DESIGN_INPUT_REPORT_APPROVE')
  const isSystemAdmin = can('SYSTEM_ADMIN') || can('ALL_ACCESS')

  function canEditReport(report: DesignInputReport | null) {
    if (!report || !canEdit || !user?.id) return false
    return report.preparedByUserId === user.id && ['Draft', 'Under Review'].includes(report.status)
  }

  function canSubmitReport(report: DesignInputReport | null) {
    return canEditReport(report)
  }

  function canReviewReport(report: DesignInputReport | null) {
    if (!report || !canReview || !user?.id) return false
    return report.status === 'Under Review' && (isSystemAdmin || report.preparedByUserId !== user.id)
  }

  function canApproveReport(report: DesignInputReport | null) {
    if (!report || !canApprove || !user?.id) return false
    return report.status === 'Pending Approval'
      && (isSystemAdmin || report.preparedByUserId !== user.id)
      && (isSystemAdmin || report.reviewedByUserId !== user.id)
  }

  function canReopenReport(report: DesignInputReport | null) {
    if (!report || !isSystemAdmin) return false
    return ['Pending Approval', 'Approved'].includes(report.status)
  }

  function emptyForm(reportNo: string): ReportFormState {
    const today = localToday()
    return {
      reportNo,
      reportDate: today,
      projectId: '',
      projectName: '',
      productId: '',
      productNo: '',
      productName: '',
      customerId: '',
      customerName: '',
      customerPn: '',
      mtPn: '',
      revision: 'Rev 00',
      revisionDate: today,
      standard: 'AS9100 Rev D',
      logoUrl: '',
      summary: '',
      status: 'Draft',
      preparedBy: '',
      preparedByUserId: '',
      preparedByDesignation: '',
      reviewedBy: '',
      reviewedByUserId: '',
      reviewedByDesignation: '',
      approvedBy: '',
      approvedByUserId: '',
      approvedByDesignation: '',
      reviewDate: '',
      approvedDate: '',
      sections: emptySectionRows(),
    }
  }

  function reportToForm(report: DesignInputReport): ReportFormState {
    return {
      reportNo: report.reportNo || '',
      reportDate: report.reportDate || '',
      projectId: report.projectId || '',
      projectName: report.projectName || '',
      productId: report.productId || '',
      productNo: report.productNo || '',
      productName: report.productName || '',
      customerId: report.customerId || '',
      customerName: report.customerName || '',
      customerPn: report.customerPn || '',
      mtPn: report.mtPn || '',
      revision: report.revision || 'Rev 00',
      revisionDate: report.revisionDate || '',
      standard: report.standard || 'AS9100 Rev D',
      logoUrl: report.logoUrl || '',
      summary: report.summary || '',
      status: report.status || 'Draft',
      preparedBy: report.preparedBy || '',
      preparedByUserId: report.preparedByUserId || '',
      preparedByDesignation: report.preparedByDesignation || '',
      reviewedBy: report.reviewedBy || '',
      reviewedByUserId: report.reviewedByUserId || '',
      reviewedByDesignation: report.reviewedByDesignation || '',
      approvedBy: report.approvedBy || '',
      approvedByUserId: report.approvedByUserId || '',
      approvedByDesignation: report.approvedByDesignation || '',
      reviewDate: report.reviewDate || '',
      approvedDate: report.approvedDate || '',
      sections: rowsToSections(report.rows),
    }
  }

  async function refreshReports() {
    setLoading(true)
    try {
      const result = await getDesignInputReports({ limit: '500' })
      setItems(result.data || [])
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to load design input reports'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    ;(async () => {
      setLoading(true)
      try {
        const [reportResult, projectResult, customerResult] = await Promise.all([
          getDesignInputReports({ limit: '500' }),
          getProjects({ limit: '500' }).catch(() => ({ data: [] as Project[] })),
          getSalesCustomerOptions().catch(() => [] as CustomerOption[]),
        ])
        if (!active) return
        setItems(reportResult.data || [])
        setProjects(projectResult.data || [])
        setCustomers(customerResult || [])
      } catch (err) {
        if (active) toast.error(errorMessage(err, 'Failed to load design input reports'))
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [])

  const selectedProject = useMemo(
    () => projects.find((project) => project.id === form.projectId) || null,
    [projects, form.projectId],
  )

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return items.filter((item) => {
      if (statusFilter && reportStatus(item) !== statusFilter) return false
      if (!query) return true
      return [
        item.reportNo,
        item.projectName,
        item.customerName,
        item.productNo,
        item.productName,
        item.mtPn,
        item.revision,
        item.preparedBy,
        item.reviewedBy,
        item.approvedBy,
        reportStatus(item),
      ].some((value) => String(value || '').toLowerCase().includes(query))
    })
  }, [items, search, statusFilter])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function openCreate() {
    setForm({
      ...emptyForm(docSeries || 'DIR-001'),
      preparedBy: fullName(user),
      preparedByUserId: user?.id || '',
      preparedByDesignation: user?.role?.name || user?.department?.name || '',
    })
    setErrors({})
    setEditingId(null)
    setActiveReport(null)
    setMode('create')
    setPanelOpen(true)
  }

  async function openRecord(item: DesignInputReport, nextMode: 'edit' | 'view') {
    setLoadingRecord(true)
    try {
      const report = await getDesignInputReport(item.id)
      const resolvedMode = nextMode === 'edit' && !canEditReport(report) ? 'view' : nextMode
      setForm(reportToForm(report))
      setErrors({})
      setEditingId(item.id)
      setActiveReport(report)
      setMode(resolvedMode)
      setPanelOpen(true)
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to load design input report'))
    } finally {
      setLoadingRecord(false)
    }
  }

  function openWorkflow(report: DesignInputReport, type: WorkflowType) {
    setWorkflowTarget({ report, type })
    setWorkflowComments('')
  }

  function setValue<K extends keyof ReportFormState>(key: K, value: ReportFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
    if (errors[key as string]) {
      setErrors((prev) => {
        const next = { ...prev }
        delete next[key as string]
        return next
      })
    }
  }

  async function handleProjectChange(projectId: string) {
    const project = projects.find((item) => item.id === projectId)
    const option = project ? customers.find((item) => item.id === project.customerId) : undefined
    setForm((prev) => ({
      ...prev,
      projectId,
      projectName: project?.name || '',
      productId: '',
      productNo: '',
      productName: '',
      mtPn: '',
      customerPn: '',
      customerId: option?.customerId || '',
      customerName: project?.customerName || option?.customerName || '',
    }))
    if (!project) return
    try {
      const customer = await getSalesCustomer(project.customerId)
      setForm((prev) => ({
        ...prev,
        customerId: customer.customerId || option?.customerId || '',
        customerName: customer.customerName || project.customerName || option?.customerName || '',
      }))
    } catch {
      // Customer options are permission-free; keep the fallback values.
    }
  }

  function handleProductChange(productId: string) {
    const product = selectedProject?.products.find((item) => item.id === productId)
    setForm((prev) => ({
      ...prev,
      productId,
      productNo: product?.productNo || '',
      productName: product?.name || '',
      mtPn: product?.internalPn || '',
      customerPn: product
        ? `${product.productNo}${product.revision ? ` Rev ${product.revision}` : ''}`
        : prev.customerPn,
    }))
  }

  async function handleLogoUpload(file: File | null) {
    if (!file) return
    try {
      const uploaded = await uploadFile(file)
      setValue('logoUrl', uploaded.url)
      toast.success('Logo uploaded')
    } catch {
      toast.error('Failed to upload logo')
    }
  }

  function updateRow(section: DesignInputReportSection, index: number, key: string, value: string) {
    setForm((prev) => {
      const rows = [...(prev.sections[section] || [])]
      rows[index] = { ...rows[index], [key]: value }
      return { ...prev, sections: { ...prev.sections, [section]: rows } }
    })
  }

  function addRow(section: DesignInputReportSection) {
    const config = DESIGN_INPUT_SECTIONS.find((item) => item.key === section)
    if (!config) return
    setForm((prev) => ({
      ...prev,
      sections: { ...prev.sections, [section]: [...(prev.sections[section] || []), emptySectionRow(config)] },
    }))
  }

  function removeRow(section: DesignInputReportSection, index: number) {
    setForm((prev) => ({
      ...prev,
      sections: { ...prev.sections, [section]: (prev.sections[section] || []).filter((_, i) => i !== index) },
    }))
  }

  function validate() {
    const next: Record<string, string> = {}
    if (!form.reportNo.trim()) next.reportNo = 'Doc No is required'
    if (!form.projectId) next.projectId = 'Project is required'
    if (!form.revision.trim()) next.revision = 'Revision is required'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function handleSave(submitAfter = false) {
    if (!validate()) return
    setSaving(true)
    try {
      const payload: DesignInputReportInput = {
        reportNo: form.reportNo.trim(),
        reportDate: nullIfEmpty(form.reportDate),
        projectId: nullIfEmpty(form.projectId),
        projectName: nullIfEmpty(form.projectName),
        productId: nullIfEmpty(form.productId),
        productNo: nullIfEmpty(form.productNo),
        productName: nullIfEmpty(form.productName),
        customerId: nullIfEmpty(form.customerId),
        customerName: nullIfEmpty(form.customerName),
        customerPn: nullIfEmpty(form.customerPn),
        mtPn: nullIfEmpty(form.mtPn),
        revision: nullIfEmpty(form.revision),
        revisionDate: nullIfEmpty(form.revisionDate),
        standard: nullIfEmpty(form.standard),
        logoUrl: nullIfEmpty(form.logoUrl),
        summary: nullIfEmpty(form.summary),
        rows: sectionsToRows(form.sections),
      }
      let saved: DesignInputReport
      if (mode === 'create') {
        saved = await createDesignInputReport(payload)
      } else if (editingId) {
        saved = await updateDesignInputReport(editingId, payload)
      } else {
        throw new Error('Missing report identifier')
      }
      if (submitAfter) {
        await submitDesignInputReport(saved.id)
        toast.success('Design input report submitted for review')
      } else {
        toast.success(mode === 'create' ? 'Design input report created' : 'Design input report updated')
      }
      setPanelOpen(false)
      setActiveReport(null)
      await refreshReports()
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to save design input report'))
    } finally {
      setSaving(false)
    }
  }

  async function runWorkflowAction() {
    if (!workflowTarget) return
    setWorkflowSaving(true)
    try {
      const report = workflowTarget.report
      if (workflowTarget.type === 'submit') {
        await submitDesignInputReport(report.id)
        toast.success(report.status === 'Under Review' ? 'Report re-submitted for review' : 'Report submitted for review')
      } else if (workflowTarget.type === 'review') {
        await reviewDesignInputReport(report.id, { comments: nullIfEmpty(workflowComments) })
        toast.success('Report reviewed and moved to approval')
      } else if (workflowTarget.type === 'approve') {
        await approveDesignInputReport(report.id, { comments: nullIfEmpty(workflowComments) })
        toast.success('Report approved')
      } else if (workflowTarget.type === 'reopen') {
        await reopenDesignInputReport(report.id, { comments: nullIfEmpty(workflowComments) })
        toast.success('Report reopened for correction')
      }
      setWorkflowTarget(null)
      setWorkflowComments('')
      setPanelOpen(false)
      setActiveReport(null)
      await refreshReports()
    } catch (err) {
      toast.error(errorMessage(err, 'Workflow action failed'))
    } finally {
      setWorkflowSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteDesignInputReport(deleteTarget.id)
      toast.success('Design input report deleted')
      setDeleteTarget(null)
      await refreshReports()
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to delete design input report'))
    } finally {
      setDeleting(false)
    }
  }

  async function handleExport(item: DesignInputReport) {
    try {
      const report = await getDesignInputReport(item.id)
      const win = window.open('', '_blank')
      if (!win) {
        toast.error('Popup blocked. Please allow popups to export.')
        return
      }
      win.document.write(buildDesignInputReportHtml(report))
      win.document.close()
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to export design input report'))
    }
  }

  const projectOptions = projects.map((project) => ({
    value: project.id,
    label: `${project.name}${project.customerName ? ` — ${project.customerName}` : ''}`,
  }))
  const productOptions = (selectedProject?.products || []).map((product) => ({
    value: product.id,
    label: `${product.productNo}${product.name ? ` — ${product.name}` : ''}`,
  }))

  const columns = [
    { key: 'reportNo', header: 'Doc No', render: (item: DesignInputReport) => <span className="font-medium">{item.reportNo}</span> },
    { key: 'reportDate', header: 'Date', render: (item: DesignInputReport) => formatDate(item.reportDate) },
    { key: 'projectName', header: 'Project', render: (item: DesignInputReport) => item.projectName || '—' },
    { key: 'customerName', header: 'Customer', render: (item: DesignInputReport) => item.customerName || '—' },
    { key: 'productNo', header: 'Product', render: (item: DesignInputReport) => item.productNo || '—' },
    { key: 'revision', header: 'Revision', render: (item: DesignInputReport) => item.revision || '—' },
    { key: 'status', header: 'Status', render: (item: DesignInputReport) => <Badge variant={statusVariant(reportStatus(item))}>{reportStatus(item)}</Badge> },
    { key: 'preparedBy', header: 'Prepared By', render: (item: DesignInputReport) => item.preparedBy || '—' },
    { key: 'reviewedBy', header: 'Reviewed By', render: (item: DesignInputReport) => item.reviewedBy || 'Pending' },
    { key: 'approvedBy', header: 'Approved By', render: (item: DesignInputReport) => item.approvedBy || 'Pending' },
    {
      key: 'actions',
      header: 'Actions',
      render: (item: DesignInputReport) => (
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <button onClick={() => openRecord(item, 'view')} className="p-1 rounded hover:bg-sidebar-hover text-text-muted hover:text-primary" title="View">
            <Eye className="w-3.5 h-3.5" />
          </button>
          {canEditReport(item) && (
            <button onClick={() => openRecord(item, 'edit')} className="p-1 rounded hover:bg-sidebar-hover text-text-muted hover:text-primary" title="Edit">
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}
          {canSubmitReport(item) && (
            <button onClick={() => openWorkflow(item, 'submit')} className="p-1 rounded hover:bg-sidebar-hover text-text-muted hover:text-primary" title={item.status === 'Under Review' ? 'Re-submit for review' : 'Submit for review'}>
              <Send className="w-3.5 h-3.5" />
            </button>
          )}
          {canReviewReport(item) && (
            <button onClick={() => openWorkflow(item, 'review')} className="p-1 rounded hover:bg-sidebar-hover text-text-muted hover:text-success" title="Review and accept">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </button>
          )}
          {canApproveReport(item) && (
            <button onClick={() => openWorkflow(item, 'approve')} className="p-1 rounded hover:bg-sidebar-hover text-text-muted hover:text-success" title="Approve">
              <ShieldCheck className="w-3.5 h-3.5" />
            </button>
          )}
          {canReopenReport(item) && (
            <button onClick={() => openWorkflow(item, 'reopen')} className="p-1 rounded hover:bg-sidebar-hover text-text-muted hover:text-warning" title="Reopen for correction">
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          <button onClick={() => handleExport(item)} className="p-1 rounded hover:bg-sidebar-hover text-text-muted hover:text-primary" title="Export">
            <FileDown className="w-3.5 h-3.5" />
          </button>
          {canDelete && (
            <button onClick={() => setDeleteTarget(item)} className="p-1 rounded hover:bg-sidebar-hover text-text-muted hover:text-error" title="Delete">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ]
  const statusOptions = [
    { value: '', label: 'All statuses' },
    { value: 'Draft', label: 'Draft' },
    { value: 'Under Review', label: 'Under Review' },
    { value: 'Pending Approval', label: 'Pending Approval' },
    { value: 'Approved', label: 'Approved' },
  ]

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Design &amp; Development</span><span>/</span>
        <span className="text-text-primary font-medium">{getName('design_input_report')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold text-text-primary">{getName('design_input_report')}</h1>
              <p className="text-sm text-text-muted mt-0.5">AS9100 Rev D - Clause 8.3.3 design input records</p>
            </div>
            {canCreate && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="w-4 h-4 mr-1" /> New Report
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search by Doc No, project, customer, product, reviewer..."
            searchValue={search}
            onSearchChange={(value) => { setSearch(value); setPage(1) }}
            onReset={() => { setSearch(''); setStatusFilter(''); setPage(1) }}
            count={filtered.length}
            countLabel="report"
          />
          <div className="mb-3 max-w-xs">
            <Select
              options={statusOptions}
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
            />
          </div>
          <div className="rounded-lg border border-border overflow-hidden">
            <Table columns={columns} data={paged} />
          </div>
          <Pagination
            total={filtered.length}
            page={safePage}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(size) => { setPageSize(size); setPage(1) }}
          />
          {loading && <p className="text-xs text-text-muted mt-3">Loading design input reports...</p>}
        </CardContent>
      </Card>

      <SlidePanel
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        title={mode === 'create' ? 'New Design Input Report' : mode === 'edit' ? 'Edit Design Input Report' : 'Design Input Report'}
        mode={mode}
        width="full"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setPanelOpen(false)}>Close</Button>
            {mode !== 'create' && editingId && (
              <Button variant="secondary" onClick={async () => {
                try {
                  const report = await getDesignInputReport(editingId)
                  const win = window.open('', '_blank')
                  if (!win) { toast.error('Popup blocked. Please allow popups to export.'); return }
                  win.document.write(buildDesignInputReportHtml(report))
                  win.document.close()
                } catch (err) {
                  toast.error(errorMessage(err, 'Failed to export design input report'))
                }
              }}>
                <FileDown className="w-4 h-4 mr-1" /> Export
              </Button>
            )}
            {mode !== 'view' && (mode === 'create' || canEditReport(activeReport)) && (
              <>
                <Button variant="secondary" onClick={() => handleSave(false)} loading={saving}>Save Draft</Button>
                <Button onClick={() => handleSave(true)} loading={saving}>
                  <Send className="w-4 h-4 mr-1" /> {activeReport?.status === 'Under Review' ? 'Re-submit for Review' : 'Save & Submit for Review'}
                </Button>
              </>
            )}
            {mode !== 'create' && canReviewReport(activeReport) && (
              <Button onClick={() => activeReport && openWorkflow(activeReport, 'review')}>
                <CheckCircle2 className="w-4 h-4 mr-1" /> Review &amp; Accept
              </Button>
            )}
            {mode !== 'create' && canApproveReport(activeReport) && (
              <Button onClick={() => activeReport && openWorkflow(activeReport, 'approve')}>
                <ShieldCheck className="w-4 h-4 mr-1" /> Approve
              </Button>
            )}
            {mode !== 'create' && canReopenReport(activeReport) && (
              <Button variant="secondary" onClick={() => activeReport && openWorkflow(activeReport, 'reopen')}>
                <RotateCcw className="w-4 h-4 mr-1" /> Reopen for Correction
              </Button>
            )}
          </div>
        }
      >
        {loadingRecord ? (
          <p className="text-sm text-text-muted">Loading report...</p>
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-5">
              <div>
                <label className="block text-sm font-medium text-text-primary mb-2">Report Logo</label>
                {form.logoUrl ? (
                  <div className="relative w-40 h-24 rounded-xl bg-surface-muted border border-border flex items-center justify-center overflow-hidden p-2">
                    <img src={resolveFileUrl(form.logoUrl)} alt="Report logo" className="max-w-full max-h-full object-contain" />
                    {mode !== 'view' && (
                      <button onClick={() => setValue('logoUrl', '')} className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-error flex items-center justify-center" title="Remove logo">
                        <X className="w-3.5 h-3.5 text-white" />
                      </button>
                    )}
                  </div>
                ) : mode !== 'view' ? (
                  <label className="w-40 h-24 rounded-xl border-2 border-dashed border-border flex flex-col items-center justify-center cursor-pointer hover:border-primary/50 transition-colors">
                    <Upload className="w-5 h-5 text-text-muted mb-1" />
                    <span className="text-[10px] text-text-muted">Upload logo</span>
                    <input
                      type="file"
                      className="hidden"
                      accept=".png,.jpg,.jpeg,.svg,.webp"
                      onChange={(e) => {
                        handleLogoUpload(e.target.files?.[0] || null)
                        e.target.value = ''
                      }}
                    />
                  </label>
                ) : (
                  <p className="text-xs text-text-muted">No logo uploaded</p>
                )}
                <p className="text-[11px] text-text-muted mt-2">Replaces MAGNATECH in the export.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                <SearchableSelect
                  label="Project *"
                  options={projectOptions}
                  value={form.projectId}
                  onChange={handleProjectChange}
                  placeholder="Search project..."
                  disabled={mode === 'view'}
                  error={errors.projectId}
                  entity="project"
                />
                <Input label="Doc No *" value={form.reportNo} readOnly error={errors.reportNo} />
                <Input label="Report Date" type="date" value={form.reportDate} onChange={(e) => setValue('reportDate', e.target.value)} />
                <Input label="Customer ID" value={form.customerId} readOnly placeholder="Auto-filled from project" />
                <Input label="Customer" value={form.customerName} readOnly placeholder="Auto-filled from project" />
                <Select
                  label="Product"
                  options={productOptions}
                  value={form.productId}
                  onChange={(e) => handleProductChange(e.target.value)}
                  placeholder={selectedProject ? 'Select product' : 'Select a project first'}
                  disabled={mode === 'view' || !selectedProject}
                />
                <Input label="Customer P/N" value={form.customerPn} onChange={(e) => setValue('customerPn', e.target.value)} placeholder="Auto-filled from product" />
                <Input label="MT P/N" value={form.mtPn} readOnly placeholder="Auto-filled from product internal P/N" />
                <Input label="Revision *" value={form.revision} onChange={(e) => setValue('revision', e.target.value)} error={errors.revision} />
                <Input label="Revision Date" type="date" value={form.revisionDate} onChange={(e) => setValue('revisionDate', e.target.value)} />
                <Input label="Standard" value={form.standard} onChange={(e) => setValue('standard', e.target.value)} />
              </div>
            </div>

            {DESIGN_INPUT_SECTIONS.map((config) => {
              const rows = form.sections[config.key] || []
              return (
                <div key={config.key} className="rounded-lg border border-border overflow-hidden">
                  <div className="flex items-center justify-between gap-3 bg-surface-muted px-3 py-2 border-b border-border">
                    <h2 className="text-sm font-semibold text-text-primary">{config.title}</h2>
                    {mode !== 'view' && (
                      <Button size="sm" variant="secondary" onClick={() => addRow(config.key)}>
                        <Plus className="w-3.5 h-3.5 mr-1" /> Add row
                      </Button>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-border bg-surface">
                          <th className="px-2 py-2 text-left font-medium text-text-muted whitespace-nowrap w-16">Sl.</th>
                          {config.columns.map((column) => (
                            <th key={column.key} className="px-2 py-2 text-left font-medium text-text-muted whitespace-nowrap">{column.label}</th>
                          ))}
                          {mode !== 'view' && <th className="px-2 py-2 w-10" />}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {rows.length === 0 ? (
                          <tr>
                            <td colSpan={config.columns.length + (mode === 'view' ? 1 : 2)} className="px-3 py-4 text-center text-text-muted">
                              No rows. {mode !== 'view' ? 'Use Add row to start.' : ''}
                            </td>
                          </tr>
                        ) : rows.map((row, index) => (
                          <tr key={`${config.key}-${index}`}>
                            <td className="px-2 py-1.5 text-text-muted font-medium whitespace-nowrap">{sectionSlNo(config, index)}</td>
                            {config.columns.map((column) => (
                              <td key={column.key} className="px-1.5 py-1.5 min-w-[130px]">
                                {column.options ? (
                                  <Select
                                    options={column.options.map((option) => ({ value: option, label: option }))}
                                    value={row[column.key] || ''}
                                    onChange={(e) => updateRow(config.key, index, column.key, e.target.value)}
                                    disabled={mode === 'view'}
                                  />
                                ) : (
                                  <input
                                    className={cellInputCls}
                                    value={row[column.key] || ''}
                                    placeholder={column.placeholder}
                                    onChange={(e) => updateRow(config.key, index, column.key, e.target.value)}
                                  />
                                )}
                              </td>
                            ))}
                            {mode !== 'view' && (
                              <td className="px-1.5 py-1.5">
                                <button onClick={() => removeRow(config.key, index)} className="p-1 rounded text-text-muted hover:text-error hover:bg-sidebar-hover" title="Remove row">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )
            })}

            <div>
              <Textarea
                label="6. Summary of Clarifications & Design Input Adequacy Comments"
                rows={7}
                value={form.summary}
                onChange={(e) => setValue('summary', e.target.value)}
                placeholder="Enter design input completeness, clarifications and adequacy conclusion..."
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              <div className="rounded-lg border border-border p-3 space-y-2">
                <p className="text-xs font-semibold text-text-primary uppercase tracking-wide">Prepared By</p>
                <Input value={form.preparedBy} readOnly placeholder="Logged-in user" />
                <Input value={form.preparedByDesignation} readOnly placeholder="Designation" />
                <Input type="date" value={form.reportDate} onChange={(e) => setValue('reportDate', e.target.value)} />
              </div>
              <div className="rounded-lg border border-border p-3 space-y-2">
                <p className="text-xs font-semibold text-text-primary uppercase tracking-wide">Reviewed By</p>
                <Input value={form.reviewedBy || 'Pending'} readOnly placeholder="Pending" />
                <Input value={form.reviewedByDesignation} readOnly placeholder="Pending" />
                <Input value={form.reviewDate} readOnly placeholder="Pending" />
              </div>
              <div className="rounded-lg border border-border p-3 space-y-2">
                <p className="text-xs font-semibold text-text-primary uppercase tracking-wide">Approved By</p>
                <Input value={form.approvedBy || 'Pending'} readOnly placeholder="Pending" />
                <Input value={form.approvedByDesignation} readOnly placeholder="Pending" />
                <Input value={form.approvedDate} readOnly placeholder="Pending" />
              </div>
              <div className="rounded-lg border border-border p-3 space-y-2">
                <p className="text-xs font-semibold text-text-primary uppercase tracking-wide">Revision</p>
                <Input value={form.revision} onChange={(e) => setValue('revision', e.target.value)} />
                <Input value={form.standard} onChange={(e) => setValue('standard', e.target.value)} />
                <Input type="date" value={form.revisionDate} onChange={(e) => setValue('revisionDate', e.target.value)} />
              </div>
            </div>

            {activeReport?.reviewComments && (
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs font-semibold text-text-primary uppercase tracking-wide mb-1">Review Comments</p>
                <p className="text-sm text-text-primary whitespace-pre-wrap">{activeReport.reviewComments}</p>
              </div>
            )}
            {activeReport?.approvalComments && (
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs font-semibold text-text-primary uppercase tracking-wide mb-1">Approval Comments</p>
                <p className="text-sm text-text-primary whitespace-pre-wrap">{activeReport.approvalComments}</p>
              </div>
            )}

            {activeReport?.actions?.length ? (
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs font-semibold text-text-primary uppercase tracking-wide mb-2">Workflow History</p>
                <div className="space-y-2">
                  {activeReport.actions.map((entry) => (
                    <div key={entry.id} className="flex flex-wrap items-start justify-between gap-2 border-b border-border/60 pb-2 last:border-0 last:pb-0">
                      <div>
                        <p className="text-xs font-semibold text-text-primary">{actionLabel(entry.action)}</p>
                        <p className="text-[11px] text-text-muted">
                          {entry.userName || 'System'}{entry.userRole ? ` · ${entry.userRole}` : ''}
                          {entry.comments ? ` · ${entry.comments}` : ''}
                        </p>
                      </div>
                      <span className="text-[11px] text-text-muted whitespace-nowrap">{formatDateTime(entry.createdAt)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </SlidePanel>

      <Modal
        open={!!workflowTarget}
        onClose={() => { setWorkflowTarget(null); setWorkflowComments('') }}
        title={workflowTarget?.type === 'submit' ? 'Submit for Review' : workflowTarget?.type === 'review' ? 'Review & Accept' : workflowTarget?.type === 'approve' ? 'Approve Report' : 'Reopen for Correction'}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => { setWorkflowTarget(null); setWorkflowComments('') }}>Cancel</Button>
            <Button
              variant={workflowTarget?.type === 'reopen' ? 'secondary' : 'primary'}
              onClick={runWorkflowAction}
              loading={workflowSaving}
            >
              {workflowTarget?.type === 'submit' ? 'Submit' : workflowTarget?.type === 'review' ? 'Accept Review' : workflowTarget?.type === 'approve' ? 'Approve' : 'Reopen'}
            </Button>
          </div>
        }
      >
        {workflowTarget && (
          <div className="space-y-3">
            <p className="text-sm text-text-primary">
              {workflowTarget.type === 'submit' && (
                <>Submit <span className="font-semibold">{workflowTarget.report.reportNo}</span> for review? The assigned review role will be able to review it.</>
              )}
              {workflowTarget.type === 'review' && (
                <>Accept review of <span className="font-semibold">{workflowTarget.report.reportNo}</span>? You will be recorded as Reviewed By, and the report will move to Pending Approval.</>
              )}
              {workflowTarget.type === 'approve' && (
                <>Approve <span className="font-semibold">{workflowTarget.report.reportNo}</span>? You will be recorded as Approved By.</>
              )}
              {workflowTarget.type === 'reopen' && (
                <>Reopen <span className="font-semibold">{workflowTarget.report.reportNo}</span> for correction? This clears the current review and approval and returns it to Draft for the preparer.</>
              )}
            </p>
            {workflowTarget.type !== 'submit' && (
              <Textarea
                label={workflowTarget.type === 'reopen' ? 'Reason for reopening' : 'Comments'}
                rows={4}
                value={workflowComments}
                onChange={(e) => setWorkflowComments(e.target.value)}
                placeholder="Optional comments..."
              />
            )}
          </div>
        )}
      </Modal>

      <SlidePanel
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete Design Input Report"
        width="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="danger" onClick={handleDelete} loading={deleting}>Delete</Button>
          </div>
        }
      >
        <p className="text-sm text-text-primary">
          Delete <span className="font-semibold">{deleteTarget?.reportNo}</span>? This action cannot be undone.
        </p>
      </SlidePanel>
    </div>
  )
}
