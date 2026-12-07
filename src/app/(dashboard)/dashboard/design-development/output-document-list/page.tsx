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
import { DocumentSeriesFooter, getCachedDocumentSeries, loadDocumentSeries } from '@/lib/documentSeries'
import { buildDesignOutputDocumentHtml } from '@/lib/designOutputDocumentExport'
import {
  approveDesignOutputDocument,
  createDesignOutputDocument,
  deleteDesignOutputDocument,
  getDesignOutputDocument,
  getDesignOutputDocuments,
  getDocumentSeries,
  getProjects,
  getSalesCustomer,
  getSalesCustomerOptions,
  reopenDesignOutputDocument,
  reviewDesignOutputDocument,
  submitDesignOutputDocument,
  updateDesignOutputDocument,
  uploadFile,
} from '@/lib/api'
import { resolveFileUrl } from '@/lib/utils'
import type {
  DesignOutputDocument,
  DesignOutputDocumentInput,
  DocumentSeries,
  Project,
} from '@/types'
import { CheckCircle2, FileDown, Eye, Pencil, Plus, RotateCcw, Send, ShieldCheck, Trash2, Upload, X } from 'lucide-react'

type PanelMode = 'create' | 'edit' | 'view'
type WorkflowType = 'submit' | 'review' | 'approve' | 'reopen'

interface OutputRowData {
  moduleKey: string
  documentTitle: string
  documentNo: string
  revision: string
  documentDate: string
  remarks: string
}

interface OutputFormState {
  documentNo: string
  documentTitle: string
  issueDate: string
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
  standard: string
  logoUrl: string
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
  rows: OutputRowData[]
}

interface CustomerOption {
  id: string
  customerId: string
  customerName: string
}

const OUTPUT_TITLE = 'Design & Development Output Document List'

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

function formatDateTime(value: string | null | undefined) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function fullName(user: { firstName?: string; lastName?: string; email?: string } | null | undefined) {
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim()
  return name || user?.email || ''
}

function documentStatus(document: DesignOutputDocument) {
  return document.status || 'Draft'
}

function statusVariant(status: string): 'success' | 'warning' | 'info' | 'danger' | 'default' {
  if (status === 'Approved' || status === 'Released') return 'success'
  if (status === 'Pending Approval') return 'info'
  if (status === 'Under Review' || status === 'Pending') return 'warning'
  if (status === 'Obsolete' || status === 'Rejected') return 'danger'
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

export default function DesignOutputDocumentListPage() {
  const can = useAuthStore((s) => s.can)
  const user = useAuthStore((s) => s.user)
  const { getName } = useFeatureNames()

  const [items, setItems] = useState<DesignOutputDocument[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [customers, setCustomers] = useState<CustomerOption[]>([])
  const [seriesOptions, setSeriesOptions] = useState<DocumentSeries[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [panelOpen, setPanelOpen] = useState(false)
  const [mode, setMode] = useState<PanelMode>('create')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [activeDocument, setActiveDocument] = useState<DesignOutputDocument | null>(null)
  const [form, setForm] = useState<OutputFormState>(() => emptyForm('MT/DD/QF-04'))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [loadingRecord, setLoadingRecord] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<DesignOutputDocument | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [workflowTarget, setWorkflowTarget] = useState<{ type: WorkflowType; document: DesignOutputDocument } | null>(null)
  const [workflowComments, setWorkflowComments] = useState('')
  const [workflowSaving, setWorkflowSaving] = useState(false)

  const canCreate = can('DESIGN_OUTPUT_DOCUMENT_CREATE')
  const canEdit = can('DESIGN_OUTPUT_DOCUMENT_EDIT')
  const canDelete = can('DESIGN_OUTPUT_DOCUMENT_DELETE')
  const canReview = can('DESIGN_OUTPUT_DOCUMENT_REVIEW')
  const canApprove = can('DESIGN_OUTPUT_DOCUMENT_APPROVE')
  const isSystemAdmin = can('SYSTEM_ADMIN') || can('ALL_ACCESS')

  function canEditDocument(document: DesignOutputDocument | null) {
    if (!document || !canEdit || !user?.id) return false
    return document.preparedByUserId === user.id && ['Draft', 'Under Review'].includes(document.status)
  }

  function canSubmitDocument(document: DesignOutputDocument | null) {
    return canEditDocument(document)
  }

  function canReviewDocument(document: DesignOutputDocument | null) {
    if (!document || !canReview || !user?.id) return false
    return document.status === 'Under Review' && (isSystemAdmin || document.preparedByUserId !== user.id)
  }

  function canApproveDocument(document: DesignOutputDocument | null) {
    if (!document || !canApprove || !user?.id) return false
    return document.status === 'Pending Approval'
      && (isSystemAdmin || document.preparedByUserId !== user.id)
      && (isSystemAdmin || document.reviewedByUserId !== user.id)
  }

  function canReopenDocument(document: DesignOutputDocument | null) {
    return !!document && isSystemAdmin && ['Pending Approval', 'Approved'].includes(document.status)
  }

  function emptyRow(): OutputRowData {
    return {
      moduleKey: '',
      documentTitle: '',
      documentNo: '',
      revision: 'Rev 00',
      documentDate: localToday(),
      remarks: '',
    }
  }

  function emptyForm(documentNo: string): OutputFormState {
    const today = localToday()
    return {
      documentNo,
      documentTitle: OUTPUT_TITLE,
      issueDate: today,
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
      standard: 'AS9100 Rev D',
      logoUrl: '',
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
      rows: [emptyRow()],
    }
  }

  function documentToForm(document: DesignOutputDocument): OutputFormState {
    return {
      documentNo: document.documentNo || '',
      documentTitle: document.documentTitle || OUTPUT_TITLE,
      issueDate: document.issueDate || '',
      projectId: document.projectId || '',
      projectName: document.projectName || '',
      productId: document.productId || '',
      productNo: document.productNo || '',
      productName: document.productName || '',
      customerId: document.customerId || '',
      customerName: document.customerName || '',
      customerPn: document.customerPn || '',
      mtPn: document.mtPn || '',
      revision: document.revision || 'Rev 00',
      standard: document.standard || 'AS9100 Rev D',
      logoUrl: document.logoUrl || '',
      status: document.status || 'Draft',
      preparedBy: document.preparedBy || '',
      preparedByUserId: document.preparedByUserId || '',
      preparedByDesignation: document.preparedByDesignation || '',
      reviewedBy: document.reviewedBy || '',
      reviewedByUserId: document.reviewedByUserId || '',
      reviewedByDesignation: document.reviewedByDesignation || '',
      approvedBy: document.approvedBy || '',
      approvedByUserId: document.approvedByUserId || '',
      approvedByDesignation: document.approvedByDesignation || '',
      reviewDate: document.reviewDate || '',
      approvedDate: document.approvedDate || '',
      rows: (document.rows || [])
        .slice()
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
        .map((row) => ({
          moduleKey: row.moduleKey || '',
          documentTitle: row.documentTitle || '',
          documentNo: row.documentNo || '',
          revision: row.revision || 'Rev 00',
          documentDate: row.documentDate || '',
          remarks: row.remarks || '',
        })),
    }
  }

  async function refreshDocuments() {
    setLoading(true)
    try {
      const result = await getDesignOutputDocuments({ limit: '500' })
      setItems(result.data || [])
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to load design output document lists'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    ;(async () => {
      setLoading(true)
      try {
        const [documentResult, projectResult, customerResult, seriesResult] = await Promise.all([
          getDesignOutputDocuments({ limit: '500' }),
          getProjects({ limit: '500' }).catch(() => ({ data: [] as Project[] })),
          getSalesCustomerOptions().catch(() => [] as CustomerOption[]),
          getDocumentSeries().catch(() => ({ data: [] as DocumentSeries[] })),
        ])
        if (!active) return
        setItems(documentResult.data || [])
        setProjects(projectResult.data || [])
        setCustomers(customerResult || [])
        setSeriesOptions((seriesResult.data || []) as DocumentSeries[])
        await loadDocumentSeries()
      } catch (err) {
        if (active) toast.error(errorMessage(err, 'Failed to load design output document lists'))
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [])

  const ownSeries = useMemo(
    () => seriesOptions.find((item) => item.moduleKey === 'design.design_output_document')?.series
      || getCachedDocumentSeries('design.design_output_document'),
    [seriesOptions],
  )

  const selectedProject = useMemo(
    () => projects.find((project) => project.id === form.projectId) || null,
    [projects, form.projectId],
  )

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return items.filter((item) => {
      if (statusFilter && documentStatus(item) !== statusFilter) return false
      if (!query) return true
      return [
        item.documentNo,
        item.projectName,
        item.customerName,
        item.productNo,
        item.productName,
        item.mtPn,
        item.revision,
        item.preparedBy,
        item.reviewedBy,
        item.approvedBy,
        documentStatus(item),
      ].some((value) => String(value || '').toLowerCase().includes(query))
    })
  }, [items, search, statusFilter])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function openCreate() {
    const series = seriesOptions.find((item) => item.moduleKey === 'design.design_output_document')?.series
      || getCachedDocumentSeries('design.design_output_document')
      || 'MT/DD/QF-04'
    setForm({
      ...emptyForm(series),
      preparedBy: fullName(user),
      preparedByUserId: user?.id || '',
      preparedByDesignation: user?.role?.name || user?.department?.name || '',
    })
    setErrors({})
    setEditingId(null)
    setActiveDocument(null)
    setMode('create')
    setPanelOpen(true)
  }

  async function openRecord(item: DesignOutputDocument, nextMode: 'edit' | 'view') {
    setLoadingRecord(true)
    try {
      const document = await getDesignOutputDocument(item.id)
      const resolvedMode = nextMode === 'edit' && !canEditDocument(document) ? 'view' : nextMode
      setForm(documentToForm(document))
      setErrors({})
      setEditingId(item.id)
      setActiveDocument(document)
      setMode(resolvedMode)
      setPanelOpen(true)
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to load design output document list'))
    } finally {
      setLoadingRecord(false)
    }
  }

  function openWorkflow(document: DesignOutputDocument, type: WorkflowType) {
    setWorkflowTarget({ document, type })
    setWorkflowComments('')
  }

  function setValue<K extends keyof OutputFormState>(key: K, value: OutputFormState[K]) {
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

  function updateRow(index: number, key: keyof OutputRowData, value: string) {
    setForm((prev) => {
      const rows = [...prev.rows]
      rows[index] = { ...rows[index], [key]: value }
      return { ...prev, rows }
    })
  }

  function handleTitleChange(index: number, moduleKey: string) {
    const series = seriesOptions.find((item) => item.moduleKey === moduleKey)
    setForm((prev) => {
      const rows = [...prev.rows]
      rows[index] = {
        ...rows[index],
        moduleKey,
        documentTitle: series?.moduleName || '',
        documentNo: series?.series || getCachedDocumentSeries(moduleKey),
      }
      return { ...prev, rows }
    })
    if (errors.rows) {
      setErrors((prev) => {
        const next = { ...prev }
        delete next.rows
        return next
      })
    }
  }

  function addRow() {
    setForm((prev) => ({ ...prev, rows: [...prev.rows, emptyRow()] }))
  }

  function removeRow(index: number) {
    setForm((prev) => ({ ...prev, rows: prev.rows.filter((_, i) => i !== index) }))
  }

  function validate() {
    const next: Record<string, string> = {}
    if (!form.documentNo.trim()) next.documentNo = 'Doc No is required'
    if (!form.projectId) next.projectId = 'Project is required'
    if (!form.revision.trim()) next.revision = 'Revision is required'
    if (!form.rows.some((row) => row.documentTitle.trim())) next.rows = 'Add at least one document title'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function handleSave(submitAfter = false) {
    if (!validate()) return
    setSaving(true)
    try {
      const payload: DesignOutputDocumentInput = {
        documentNo: form.documentNo.trim(),
        documentTitle: form.documentTitle.trim() || OUTPUT_TITLE,
        documentType: 'List',
        issueDate: nullIfEmpty(form.issueDate),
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
        standard: nullIfEmpty(form.standard),
        logoUrl: nullIfEmpty(form.logoUrl),
        rows: form.rows
          .filter((row) => row.documentTitle.trim())
          .map((row, index) => ({
            slNo: String(index + 1),
            sortOrder: index,
            moduleKey: nullIfEmpty(row.moduleKey),
            documentTitle: row.documentTitle.trim(),
            documentNo: nullIfEmpty(row.documentNo),
            revision: nullIfEmpty(row.revision),
            documentDate: nullIfEmpty(row.documentDate),
            remarks: nullIfEmpty(row.remarks),
          })),
      }
      let saved: DesignOutputDocument
      if (mode === 'create') {
        saved = await createDesignOutputDocument(payload)
      } else if (editingId) {
        saved = await updateDesignOutputDocument(editingId, payload)
      } else {
        throw new Error('Missing document identifier')
      }
      if (submitAfter) {
        await submitDesignOutputDocument(saved.id)
        toast.success('Design output document list submitted for review')
      } else {
        toast.success(mode === 'create' ? 'Design output document list created' : 'Design output document list updated')
      }
      setPanelOpen(false)
      setActiveDocument(null)
      await refreshDocuments()
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to save design output document list'))
    } finally {
      setSaving(false)
    }
  }

  async function runWorkflowAction() {
    if (!workflowTarget) return
    setWorkflowSaving(true)
    try {
      const document = workflowTarget.document
      if (workflowTarget.type === 'submit') {
        await submitDesignOutputDocument(document.id)
        toast.success(document.status === 'Under Review' ? 'List re-submitted for review' : 'List submitted for review')
      } else if (workflowTarget.type === 'review') {
        await reviewDesignOutputDocument(document.id, { comments: nullIfEmpty(workflowComments) })
        toast.success('List reviewed and moved to approval')
      } else if (workflowTarget.type === 'approve') {
        await approveDesignOutputDocument(document.id, { comments: nullIfEmpty(workflowComments) })
        toast.success('List approved')
      } else if (workflowTarget.type === 'reopen') {
        await reopenDesignOutputDocument(document.id, { comments: nullIfEmpty(workflowComments) })
        toast.success('List reopened for correction')
      }
      setWorkflowTarget(null)
      setWorkflowComments('')
      setPanelOpen(false)
      setActiveDocument(null)
      await refreshDocuments()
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
      await deleteDesignOutputDocument(deleteTarget.id)
      toast.success('Design output document list deleted')
      setDeleteTarget(null)
      await refreshDocuments()
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to delete design output document list'))
    } finally {
      setDeleting(false)
    }
  }

  async function exportDocumentById(id: string) {
    const win = window.open('', '_blank')
    if (!win) {
      toast.error('Popup blocked. Please allow popups to export.')
      return
    }
    win.document.write('<p style="font-family: Arial, sans-serif; font-size: 13px; padding: 24px;">Preparing export...</p>')
    win.document.close()
    try {
      const document = await getDesignOutputDocument(id)
      win.document.open()
      win.document.write(buildDesignOutputDocumentHtml(document))
      win.document.close()
    } catch (err) {
      win.close()
      toast.error(errorMessage(err, 'Failed to export design output document list'))
    }
  }

  async function handleExport(item: DesignOutputDocument) {
    await exportDocumentById(item.id)
  }

  const projectOptions = projects.map((project) => ({
    value: project.id,
    label: `${project.name}${project.customerName ? ` — ${project.customerName}` : ''}`,
  }))
  const productOptions = (selectedProject?.products || []).map((product) => ({
    value: product.id,
    label: `${product.productNo}${product.name ? ` — ${product.name}` : ''}`,
  }))
  const seriesSelectOptions = seriesOptions.map((item) => ({
    value: item.moduleKey,
    label: `${item.moduleName} — ${item.section}`,
  }))

  const columns = [
    { key: 'documentNo', header: 'Doc No', render: (item: DesignOutputDocument) => <span className="font-medium">{item.documentNo}</span> },
    { key: 'issueDate', header: 'Date', render: (item: DesignOutputDocument) => formatDate(item.issueDate) },
    { key: 'projectName', header: 'Project', render: (item: DesignOutputDocument) => item.projectName || '—' },
    { key: 'customerName', header: 'Customer', render: (item: DesignOutputDocument) => item.customerName || '—' },
    { key: 'productNo', header: 'Product', render: (item: DesignOutputDocument) => item.productNo || '—' },
    { key: 'revision', header: 'Revision', render: (item: DesignOutputDocument) => item.revision || '—' },
    { key: 'status', header: 'Status', render: (item: DesignOutputDocument) => <Badge variant={statusVariant(documentStatus(item))}>{documentStatus(item)}</Badge> },
    { key: 'preparedBy', header: 'Prepared By', render: (item: DesignOutputDocument) => item.preparedBy || '—' },
    { key: 'reviewedBy', header: 'Reviewed By', render: (item: DesignOutputDocument) => item.reviewedBy || 'Pending' },
    { key: 'approvedBy', header: 'Approved By', render: (item: DesignOutputDocument) => item.approvedBy || 'Pending' },
    {
      key: 'actions',
      header: 'Actions',
      render: (item: DesignOutputDocument) => (
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <button onClick={() => openRecord(item, 'view')} className="p-1 rounded hover:bg-sidebar-hover text-text-muted hover:text-primary" title="View">
            <Eye className="w-3.5 h-3.5" />
          </button>
          {canEditDocument(item) && (
            <button onClick={() => openRecord(item, 'edit')} className="p-1 rounded hover:bg-sidebar-hover text-text-muted hover:text-primary" title="Edit">
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}
          {canSubmitDocument(item) && (
            <button onClick={() => openWorkflow(item, 'submit')} className="p-1 rounded hover:bg-sidebar-hover text-text-muted hover:text-primary" title={item.status === 'Under Review' ? 'Re-submit for review' : 'Submit for review'}>
              <Send className="w-3.5 h-3.5" />
            </button>
          )}
          {canReviewDocument(item) && (
            <button onClick={() => openWorkflow(item, 'review')} className="p-1 rounded hover:bg-sidebar-hover text-text-muted hover:text-success" title="Review and accept">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </button>
          )}
          {canApproveDocument(item) && (
            <button onClick={() => openWorkflow(item, 'approve')} className="p-1 rounded hover:bg-sidebar-hover text-text-muted hover:text-success" title="Approve">
              <ShieldCheck className="w-3.5 h-3.5" />
            </button>
          )}
          {canReopenDocument(item) && (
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
        <span className="text-text-primary font-medium">{getName('design_output_document')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold text-text-primary">{getName('design_output_document')}</h1>
              <p className="text-sm text-text-muted mt-0.5">AS9100 Rev D - Clause 8.3.5 design output records</p>
            </div>
            {canCreate && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="w-4 h-4 mr-1" /> New Output Document List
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
            countLabel="list"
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
          {loading && <p className="text-xs text-text-muted mt-3">Loading design output document lists...</p>}
        </CardContent>
      </Card>

      <SlidePanel
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        title={mode === 'create' ? 'New Design Output Document List' : mode === 'edit' ? 'Edit Design Output Document List' : 'Design Output Document List'}
        mode={mode}
        width="full"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setPanelOpen(false)}>Close</Button>
            {mode !== 'create' && editingId && (
              <Button variant="secondary" onClick={() => exportDocumentById(editingId)}>
                <FileDown className="w-4 h-4 mr-1" /> Export
              </Button>
            )}
            {mode !== 'view' && (mode === 'create' || canEditDocument(activeDocument)) && (
              <>
                <Button variant="secondary" onClick={() => handleSave(false)} loading={saving}>Save Draft</Button>
                <Button onClick={() => handleSave(true)} loading={saving}>
                  <Send className="w-4 h-4 mr-1" /> {activeDocument?.status === 'Under Review' ? 'Re-submit for Review' : 'Save & Submit for Review'}
                </Button>
              </>
            )}
            {mode !== 'create' && canReviewDocument(activeDocument) && (
              <Button onClick={() => activeDocument && openWorkflow(activeDocument, 'review')}>
                <CheckCircle2 className="w-4 h-4 mr-1" /> Review &amp; Accept
              </Button>
            )}
            {mode !== 'create' && canApproveDocument(activeDocument) && (
              <Button onClick={() => activeDocument && openWorkflow(activeDocument, 'approve')}>
                <ShieldCheck className="w-4 h-4 mr-1" /> Approve
              </Button>
            )}
            {mode !== 'create' && canReopenDocument(activeDocument) && (
              <Button variant="secondary" onClick={() => activeDocument && openWorkflow(activeDocument, 'reopen')}>
                <RotateCcw className="w-4 h-4 mr-1" /> Reopen for Correction
              </Button>
            )}
          </div>
        }
      >
        {loadingRecord ? (
          <p className="text-sm text-text-muted">Loading output document list...</p>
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
                <Input label="Doc No *" value={form.documentNo || ownSeries} readOnly error={errors.documentNo} />
                <Input label="Date" type="date" value={form.issueDate} onChange={(e) => setValue('issueDate', e.target.value)} />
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
                <Input label="Standard" value={form.standard} onChange={(e) => setValue('standard', e.target.value)} />
              </div>
            </div>

            <div className="rounded-lg border border-border overflow-hidden">
              <div className="flex items-center justify-between gap-3 bg-surface-muted px-3 py-2 border-b border-border">
                <div>
                  <h2 className="text-sm font-semibold text-text-primary">Design &amp; Development Output Documents</h2>
                  <p className="text-[11px] text-text-muted">Document titles and numbers are driven by Documented Series.</p>
                </div>
                {mode !== 'view' && (
                  <Button size="sm" variant="secondary" onClick={addRow}>
                    <Plus className="w-3.5 h-3.5 mr-1" /> Add row
                  </Button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border bg-surface">
                      <th className="px-2 py-2 text-left font-medium text-text-muted whitespace-nowrap w-14">Sl.</th>
                      <th className="px-2 py-2 text-left font-medium text-text-muted whitespace-nowrap">Document Title</th>
                      <th className="px-2 py-2 text-left font-medium text-text-muted whitespace-nowrap">Document No.</th>
                      <th className="px-2 py-2 text-left font-medium text-text-muted whitespace-nowrap">Rev</th>
                      <th className="px-2 py-2 text-left font-medium text-text-muted whitespace-nowrap">Date</th>
                      <th className="px-2 py-2 text-left font-medium text-text-muted whitespace-nowrap">AS9100 Clause / Remarks</th>
                      {mode !== 'view' && <th className="px-2 py-2 w-10" />}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {form.rows.length === 0 ? (
                      <tr>
                        <td colSpan={mode === 'view' ? 6 : 7} className="px-3 py-4 text-center text-text-muted">
                          {errors.rows || `No rows. ${mode !== 'view' ? 'Use Add row to start.' : ''}`}
                        </td>
                      </tr>
                    ) : form.rows.map((row, index) => (
                      <tr key={`output-row-${index}`}>
                        <td className="px-2 py-1.5 text-text-muted font-medium whitespace-nowrap">{index + 1}</td>
                        <td className="px-1.5 py-1.5 min-w-[260px]">
                          <Select
                            options={seriesSelectOptions}
                            value={row.moduleKey}
                            onChange={(e) => handleTitleChange(index, e.target.value)}
                            placeholder="Select document title"
                            disabled={mode === 'view'}
                          />
                        </td>
                        <td className="px-1.5 py-1.5 min-w-[160px]">
                          <input className={cellInputCls} value={row.documentNo} readOnly placeholder="Auto-filled" />
                        </td>
                        <td className="px-1.5 py-1.5 min-w-[100px]">
                          <input className={cellInputCls} value={row.revision} onChange={(e) => updateRow(index, 'revision', e.target.value)} placeholder="Rev 00" />
                        </td>
                        <td className="px-1.5 py-1.5 min-w-[145px]">
                          <input className={cellInputCls} type="date" value={row.documentDate} onChange={(e) => updateRow(index, 'documentDate', e.target.value)} />
                        </td>
                        <td className="px-1.5 py-1.5 min-w-[280px]">
                          <input className={cellInputCls} value={row.remarks} onChange={(e) => updateRow(index, 'remarks', e.target.value)} placeholder="AS9100 clause / remarks" />
                        </td>
                        {mode !== 'view' && (
                          <td className="px-1.5 py-1.5">
                            <button onClick={() => removeRow(index)} className="p-1 rounded text-text-muted hover:text-error hover:bg-sidebar-hover" title="Remove row">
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

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              <div className="rounded-lg border border-border p-3 space-y-2">
                <p className="text-xs font-semibold text-text-primary uppercase tracking-wide">Prepared By</p>
                <Input value={form.preparedBy} readOnly placeholder="Logged-in user" />
                <Input value={form.preparedByDesignation} readOnly placeholder="Designation" />
                <Input type="date" value={form.issueDate} onChange={(e) => setValue('issueDate', e.target.value)} />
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
                <Input type="date" value={form.issueDate} onChange={(e) => setValue('issueDate', e.target.value)} />
              </div>
            </div>

            <DocumentSeriesFooter moduleKey="design.design_output_document" />

            {activeDocument?.reviewComments && (
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs font-semibold text-text-primary uppercase tracking-wide mb-1">Review Comments</p>
                <p className="text-sm text-text-primary whitespace-pre-wrap">{activeDocument.reviewComments}</p>
              </div>
            )}
            {activeDocument?.approvalComments && (
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs font-semibold text-text-primary uppercase tracking-wide mb-1">Approval Comments</p>
                <p className="text-sm text-text-primary whitespace-pre-wrap">{activeDocument.approvalComments}</p>
              </div>
            )}

            {activeDocument?.actions?.length ? (
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs font-semibold text-text-primary uppercase tracking-wide mb-2">Workflow History</p>
                <div className="space-y-2">
                  {activeDocument.actions.map((entry) => (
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
        title={workflowTarget?.type === 'submit' ? 'Submit for Review' : workflowTarget?.type === 'review' ? 'Review & Accept' : workflowTarget?.type === 'approve' ? 'Approve List' : 'Reopen for Correction'}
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
                <>Submit <span className="font-semibold">{workflowTarget.document.documentNo}</span> for review? The assigned review role will be able to review it.</>
              )}
              {workflowTarget.type === 'review' && (
                <>Accept review of <span className="font-semibold">{workflowTarget.document.documentNo}</span>? You will be recorded as Reviewed By, and the list will move to Pending Approval.</>
              )}
              {workflowTarget.type === 'approve' && (
                <>Approve <span className="font-semibold">{workflowTarget.document.documentNo}</span>? You will be recorded as Approved By.</>
              )}
              {workflowTarget.type === 'reopen' && (
                <>Reopen <span className="font-semibold">{workflowTarget.document.documentNo}</span> for correction? This clears the current review and approval and returns it to Draft for the preparer.</>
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
        title="Delete Design Output Document List"
        width="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="danger" onClick={handleDelete} loading={deleting}>Delete</Button>
          </div>
        }
      >
        <p className="text-sm text-text-primary">
          Delete <span className="font-semibold">{deleteTarget?.documentNo}</span>? This action cannot be undone.
        </p>
      </SlidePanel>
    </div>
  )
}
