'use client'

import { docNoFooterHtml } from '@/lib/documentSeries'

import { useEffect, useState, useMemo, useCallback } from 'react'
import { useQualityStore } from '@/store/qualityStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useAuthStore } from '@/store/authStore'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Card, CardContent } from '@/components/ui/Card'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { Plus, Pencil, Trash2, Eye, FileSpreadsheet, FileType } from 'lucide-react'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { toast } from '@/components/ui/Toast'
import { confirmDialog } from '@/components/ui/ConfirmDialog'
import { getEightDReport, getUserOptions, exportEightDReportExcel, getCompany } from '@/lib/api'
import { resolveFileUrl } from '@/lib/utils'
import type { EightDReport, EightDTeamMember, EightDIcaAction, EightDWhyRow, EightDCorrectiveAction, EightDSimilarProcess, User, Company } from '@/types'

const DEFECT_CAT_OPTS = [
  { value: '', label: 'All Categories' },
  { value: 'dimensional', label: 'Dimensional' },
  { value: 'visual', label: 'Visual' },
  { value: 'functional', label: 'Functional' },
]
const STATUS_LIST_OPTS = [
  { value: '', label: 'All Status' },
  { value: 'draft', label: 'Draft' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'pending_verification', label: 'Pending Verification' },
  { value: 'closed', label: 'Closed' },
]
const STATUS_FORM_OPTS = [
  { value: 'draft', label: 'Draft' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'pending_verification', label: 'Pending Verification' },
  { value: 'closed', label: 'Closed' },
]
const DEFECT_CAT_FORM = [
  { value: 'dimensional', label: 'Dimensional' },
  { value: 'visual', label: 'Visual' },
  { value: 'functional', label: 'Functional' },
]
const DOC_OPTIONS = ['Work Instructions', 'SOP', 'Training records']

const emptyReport = (): Partial<EightDReport> => ({
  productId: null, productNumber: null, productName: null, customerName: null, customerPoNumber: null,
  dateOfComplaint: new Date().toISOString().slice(0, 10), targetClosureDate: null,
  quantityAffected: null, defectDescription: null, defectCategory: null,
  problemWhere: null, problemWhen: null,
  icaVerifiedBy: null, icaVerifiedDate: null, icaEffective: false,
  occurrenceRootCause: null, escapeRootCause: null,
  actionImplemented: false, actionImplementedDate: null,
  effectivenessVerified: false, effectivenessVerifiedDate: null,
  controlPlanUpdated: false, controlPlanRevNo: null,
  pfmeaUpdated: false, pfmeaRevNo: null,
  verifiedBySqe: null, sqeVerifiedDate: null, documentsUpdated: [],
  allSectionsCompleted: false, approvedBy: null, dateOfClosure: null, status: 'draft',
  teamMembers: [], icaActions: [], whyRows: [], correctiveActions: [], similarProcesses: [],
})

const escHtml = (v: unknown): string =>
  v === null || v === undefined || v === '' ? '—' : String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const fmtViewDate = (v?: string | null): string => {
  if (!v) return '—'
  const dt = new Date(v)
  return Number.isNaN(dt.getTime()) ? '—' : dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

const EXPORT_API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1'

function buildEightDPdfHtml(r: EightDReport, c: Company | null): string {
  const e = escHtml
  const yn = (v: boolean | null | undefined) => (v == null ? '—' : v ? 'Yes' : 'No')
  const status = (r.status || '').replace(/_/g, ' ').toUpperCase() || '—'
  const logo = c?.logoUrl ? `<img src="${e(resolveFileUrl(c.logoUrl))}" alt="" style="height:44px;object-fit:contain;margin-right:12px">` : ''
  const kvRow = (cells: { l: string; v: unknown }[]) =>
    `<div class="kv" style="grid-template-columns:repeat(${cells.length},1fr)">${cells
      .map((x) => `<div class="cell"><span class="lbl">${e(x.l)}</span><span class="val">${e(x.v)}</span></div>`)
      .join('')}</div>`
  const tbl = (headers: string[], rows: (string | null)[][], empty: string) =>
    rows.length > 0
      ? `<table class="grid"><thead><tr>${headers.map((h) => `<th>${e(h)}</th>`).join('')}</tr></thead><tbody>${rows
          .map((row) => `<tr>${row.map((cl) => `<td>${e(cl)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table>`
      : `<table class="grid"><tbody><tr class="empty"><td colspan="${headers.length}">${e(empty)}</td></tr></tbody></table>`
  const field = (l: string, v: unknown) => `<div class="field"><div class="fl">${e(l)}</div><div class="fv">${e(v)}</div></div>`
  const sec = (t: string, body: string) => `<section class="sec"><div class="sec-head">${e(t)}</div>${body}</section>`

  const sections = [
    sec(
      'HEADER — Report Information',
      kvRow([
        { l: 'Product No', v: r.productNumber },
        { l: 'Product Name', v: r.productName },
        { l: 'Customer', v: r.customerName },
      ]) +
        kvRow([
          { l: 'Defect Category', v: r.defectCategory },
          { l: 'Qty Affected', v: r.quantityAffected },
          { l: 'Report No', v: r.reportNo },
        ]) +
        field('Defect Description', r.defectDescription),
    ),
    sec(
      'D1 — Team Formation',
      tbl(
        ['#', 'Employee', 'Department', 'Role'],
        (r.teamMembers || []).map((m, i) => [String(i + 1), m.employeeName, m.department, m.role]),
        'No team members recorded',
      ),
    ),
    sec('D2 — Problem Description', field('Defect Description', r.defectDescription)),
    sec(
      'D3 — Interim Containment Action (ICA)',
      tbl(['#', 'Action'], (r.icaActions || []).map((a, i) => [String(i + 1), a.actionText]), 'No ICA actions recorded') +
        kvRow([
          { l: 'Verified By', v: r.icaVerifiedBy },
          { l: 'Verified Date', v: fmtViewDate(r.icaVerifiedDate) },
          { l: 'Effective', v: yn(r.icaEffective) },
        ]),
    ),
    sec(
      'D4 — Root Cause Analysis (5-Why)',
      tbl(
        ['#', 'Why', 'Root Cause'],
        (r.whyRows || []).map((w, i) => [String(i + 1), w.whyText, w.rootCause]),
        'No why rows recorded',
      ) +
        field('Occurrence Root Cause', r.occurrenceRootCause) +
        field('Escape Root Cause', r.escapeRootCause),
    ),
    sec(
      'D5 — Corrective Action Plan',
      tbl(
        ['#', 'Responsible', 'Action', 'Target Date', 'Remarks'],
        (r.correctiveActions || []).map((a, i) => [String(i + 1), a.responsible, a.action, fmtViewDate(a.targetDate), a.remarks]),
        'No corrective actions recorded',
      ),
    ),
    sec(
      'D6 — Implementation & Verification',
      kvRow([
        { l: 'Action Implemented', v: yn(r.actionImplemented) },
        { l: 'Effectiveness Verified', v: yn(r.effectivenessVerified) },
      ]) +
        kvRow([
          { l: 'Control Plan Updated', v: r.controlPlanUpdated == null ? '—' : r.controlPlanUpdated ? `Yes (Rev ${r.controlPlanRevNo || ''})` : 'No' },
          { l: 'PFMEA Updated', v: r.pfmeaUpdated == null ? '—' : r.pfmeaUpdated ? `Yes (Rev ${r.pfmeaRevNo || ''})` : 'No' },
        ]) +
        kvRow([
          { l: 'Verified By SQE', v: r.verifiedBySqe },
          { l: 'SQE Verified Date', v: fmtViewDate(r.sqeVerifiedDate) },
        ]),
    ),
    sec(
      'D7 — Prevent Recurrence (Horizontal Deployment)',
      tbl(
        ['#', 'Product', 'Process Name'],
        (r.similarProcesses || []).map((s, i) => [String(i + 1), s.productNumber, s.processName]),
        'No similar processes recorded',
      ) + field('Documents Updated', (r.documentsUpdated || []).join(', ')),
    ),
    sec(
      'D8 — Closure & Team Recognition',
      kvRow([
        { l: 'All Sections Completed', v: yn(r.allSectionsCompleted) },
        { l: 'Approved By', v: r.approvedBy },
        { l: 'Date of Closure', v: fmtViewDate(r.dateOfClosure) },
      ]),
    ),
  ].join('')

  const meta = `<div class="meta">
    <div class="cell"><span class="lbl">Status</span><span class="val">${e(status)}</span></div>
    <div class="cell"><span class="lbl">Date of Complaint</span><span class="val">${e(fmtViewDate(r.dateOfComplaint))}</span></div>
    <div class="cell"><span class="lbl">Target Closure</span><span class="val">${e(fmtViewDate(r.targetClosureDate))}</span></div>
    <div class="cell"><span class="lbl">Qty Affected</span><span class="val">${e(r.quantityAffected ?? '—')}</span></div>
  </div>`

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<title>8D Report — ${e(r.reportNo)}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  html, body { background: #ffffff !important; }
  body { font-family: 'Segoe UI', system-ui, sans-serif; font-size: 11px; color: #333333; padding: 24px; }
  @page { size: A4 portrait; margin: 12mm; }
  .title-bar { background: #1B2A4A; color: #ffffff; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
  .title-bar h1 { font-size: 14px; font-weight: 700; letter-spacing: 0.3px; text-transform: uppercase; }
  .title-bar .t-meta { font-size: 10px; text-align: right; line-height: 1.5; }
  .gold-rule { height: 2px; background: #D4AF37; margin-bottom: 12px; }
  .header { margin-bottom: 14px; }
  .company { font-size: 18px; font-weight: 700; color: #1B2A4A; }
  .company-sub { font-size: 10px; color: #666666; margin-top: 2px; }
  .meta { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px 16px; background: #F5F5F5; border: 1px solid #e5e5e5; padding: 10px 12px; margin-bottom: 16px; }
  .meta .cell { display: flex; flex-direction: column; gap: 2px; }
  .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: 0.4px; color: #666666; font-weight: 600; }
  .val { font-size: 11px; color: #222222; font-weight: 600; word-break: break-word; }
  .sec { border: 1px solid #B0B0B0; margin-bottom: 12px; break-inside: avoid; page-break-inside: avoid; }
  .sec > *:last-child { border-bottom: 1px solid #B0B0B0; }
  .sec-head { background: #1B2A4A; color: #ffffff; padding: 7px 12px; font-size: 12px; font-weight: 700; margin-bottom: 3px; }
  .kv { display: grid; border-top: 1px solid #B0B0B0; border-left: 1px solid #B0B0B0; }
  .kv .cell { border-right: 1px solid #B0B0B0; border-bottom: 1px solid #B0B0B0; display: flex; flex-direction: column; }
  .kv .lbl { background: #F7F7F7; padding: 4px 8px; border-bottom: 1px solid #B0B0B0; }
  .kv .val { padding: 6px 8px; }
  .field { display: grid; grid-template-columns: 170px 1fr; border-top: 1px solid #B0B0B0; }
  .field .fl { background: #F7F7F7; padding: 6px 10px; font-size: 10px; font-weight: 600; color: #555555; border-right: 1px solid #B0B0B0; }
  .field .fv { padding: 6px 10px; color: #222222; }
  table.grid { width: 100%; border-collapse: collapse; }
  table.grid th, table.grid td { border: 1px solid #B0B0B0; padding: 5px 8px; font-size: 10px; text-align: left; vertical-align: top; }
  table.grid th { background: #F5F5F5; color: #555555; font-size: 9px; text-transform: uppercase; letter-spacing: 0.3px; font-weight: 700; }
  table.grid td { color: #333333; }
  tr.empty td { color: #94a3b8; text-align: center; background: #fafafa; font-style: italic; }
  .sign { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 36px; }
  .sign div { border-top: 1px solid #999; padding-top: 6px; font-size: 10px; color: #666666; text-align: center; }
  .footer { margin-top: 18px; padding-top: 8px; border-top: 1.5px solid #D4AF37; display: flex; justify-content: space-between; font-size: 9px; color: #666666; }
  @media print { body { padding: 0; background: #fff !important; } .no-print { display: none !important; } }
</style>
</head><body>
  <div class="no-print" style="text-align:right;margin-bottom:12px">
    <button onclick="dl()" style="background:#1B2A4A;color:#fff;border:none;padding:8px 20px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600">Download PDF</button>
    <button onclick="window.print()" style="background:#D4AF37;color:#1B2A4A;border:none;padding:8px 20px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600;margin-left:8px">Print / Save PDF</button>
    <button onclick="window.close()" style="background:#F5F5F5;color:#1B2A4A;border:none;padding:8px 20px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600;margin-left:8px">Close</button>
  </div>
  <div class="title-bar">
    <div style="display:flex;align-items:center;gap:12px">
      ${logo}
      <h1>8D Corrective Action Report</h1>
    </div>
    <div class="t-meta">
      <div>Report No: <b>${e(r.reportNo)}</b></div>
      <div>Generated: ${e(fmtViewDate(new Date().toISOString()))}</div>
    </div>
  </div>
  <div class="gold-rule"></div>
  <div class="header">
    <div>
      <div class="company">${e(c?.name) || 'ERP'}</div>
      <div class="company-sub">${e(c?.address)}${c?.pincode ? ' - ' + e(c.pincode) : ''}</div>
      <div class="company-sub">${e(c?.state)}${c?.country ? ', ' + e(c.country) : ''}</div>
      <div class="company-sub">GSTIN: ${e(c?.gstNumber)} | Phone: ${e(c?.phone)}</div>
    </div>
  </div>
  ${meta}
  ${sections}
  <div class="sign">
    <div>Prepared By</div>
    <div>Quality / Verified By</div>
    <div>Approved By</div>
  </div>
  <div class="footer">
    <span>8D Corrective Action Report — ${e(c?.name) || 'ERP'}</span>
    <span>${e(r.reportNo)}</span>
  </div>
  <script>
    function dl() {
      fetch("${EXPORT_API_BASE}/quality/8d-reports/${r.id}/export/pdf", { headers: { Authorization: "Bearer " + (localStorage.getItem("accessToken") || "") } })
        .then(function (res) { if (!res.ok) throw new Error("HTTP " + res.status); return res.blob() })
        .then(function (blob) {
          var a = document.createElement("a")
          a.href = URL.createObjectURL(blob)
          a.download = "8D-Report-${r.reportNo}.pdf"
          document.body.appendChild(a)
          a.click()
          a.remove()
          setTimeout(function () { URL.revokeObjectURL(a.href) }, 5000)
        })
        .catch(function (err) { alert("Download failed: " + err.message) })
    }
  </script>
${docNoFooterHtml('quality.eight_d_report')}</body></html>`
}

export default function EightDReportPage() {
  const can = useAuthStore((s) => s.can)
  const { eightDReports, fetchEightDReports, addEightDReport, updateEightDReport, deleteEightDReport, loading } = useQualityStore()
  const { products, fetchProducts, fetchProcessDetails } = useEngineeringStore()

  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [page, setPage] = useState(1)
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'create' | 'edit' | 'view'>('create')
  const [form, setForm] = useState<Partial<EightDReport>>(emptyReport())
  const [employeeOpts, setEmployeeOpts] = useState<{ value: string; label: string }[]>([])
  const [employeeMap, setEmployeeMap] = useState<Map<string, { name: string; department: string; role: string }>>(new Map())
  const [productOpts, setProductOpts] = useState<{ value: string; label: string }[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetchEightDReports()
    fetchProducts()
    fetchProcessDetails()
    loadEmployees()
  }, [])

  const loadEmployees = async () => {
    try {
      const list = (await getUserOptions()) as unknown as User[]
      const map = new Map<string, { name: string; department: string; role: string }>()
      list.forEach((u) => {
        const fullName = [u.firstName, u.lastName].filter(Boolean).join(' ')
        map.set(fullName, { name: fullName, department: u.department?.name || '', role: u.role?.name || '' })
      })
      setEmployeeMap(map)
      setEmployeeOpts(list.map((u) => ({
        value: [u.firstName, u.lastName].filter(Boolean).join(' '),
        label: `${[u.firstName, u.lastName].filter(Boolean).join(' ')} (${u.department?.name || ''})`,
      })))
    } catch {}
  }

  useEffect(() => {
    setProductOpts(products.filter((p) => p.status !== 'Inactive').map((p: any) => ({ value: p.productNo || p.partNumber || p.id, label: `${p.productNo || p.partNumber || p.id} — ${p.name || p.productName}` })))
  }, [products])

  const productMap = useMemo(() => {
    const m: Record<string, { productName: string; customerName: string; productId: string | null; revision: string; drawingNo: string; drawingRevision: string; sourceOrderNumber: string }> = {}
    const active = products.filter((p) => p.status !== 'Inactive')
    const source = active.length ? active : products
    source.forEach((p: any) => {
      const key = p.productNo || p.partNumber || p.id
      if (m[key]) return
      m[key] = {
        productName: p.name || p.productName || '',
        customerName: p.sourceCustomer || p.customerName || '',
        productId: p.id || null,
        revision: p.revision || '',
        drawingNo: p.drawingNo || '',
        drawingRevision: p.drawingRevision || '',
        sourceOrderNumber: p.sourceOrderNumber || '',
      }
    })
    return m
  }, [products])

  const handleProductSelect = useCallback((productNumber: string) => {
    const p = productMap[productNumber]
    setForm((f) => ({
      ...f,
      productId: p?.productId ?? null,
      productNumber,
      productName: p?.productName || '',
      customerName: p?.customerName || f.customerName,
      productRevision: p?.revision || '',
      drawingNumber: p?.drawingNo || '',
      drawingRev: p?.drawingRevision || '',
      customerPoNumber: p?.sourceOrderNumber || '',
    }))
  }, [productMap])

  const filteredReports = useMemo(() => {
    let result = eightDReports
    if (searchTerm) {
      const q = searchTerm.toLowerCase()
      result = result.filter((r) =>
        r.reportNo.toLowerCase().includes(q) ||
        (r.productNumber || '').toLowerCase().includes(q) ||
        (r.customerName || '').toLowerCase().includes(q) ||
        (r.defectDescription || '').toLowerCase().includes(q)
      )
    }
    if (statusFilter) result = result.filter((r) => r.status === statusFilter)
    if (categoryFilter) result = result.filter((r) => r.defectCategory === categoryFilter)
    return result
  }, [eightDReports, searchTerm, statusFilter, categoryFilter])

  const paged = useMemo(() => {
    const start = (page - 1) * 20
    return filteredReports.slice(start, start + 20)
  }, [filteredReports, page])

  const getStatusColor = (s: string) => {
    if (s === 'closed') return 'bg-success/15 text-success'
    if (s === 'draft') return 'bg-surface-muted text-text-muted border border-border'
    if (s === 'in_progress') return 'bg-secondary/20 text-secondary'
    if (s === 'pending_verification') return 'bg-warning/20 text-warning'
    return 'bg-primary/20 text-primary'
  }
  const getCategoryColor = (c: string | null) => {
    if (c === 'dimensional') return 'bg-secondary/20 text-secondary'
    if (c === 'visual') return 'bg-warning/20 text-warning'
    if (c === 'functional') return 'bg-error/15 text-error'
    return 'bg-surface-muted text-text-muted border border-border'
  }

  const setField = useCallback((key: string, value: any) => setForm((p) => ({ ...p, [key]: value })), [])
  const setChild = useCallback((key: 'teamMembers' | 'icaActions' | 'whyRows' | 'correctiveActions' | 'similarProcesses', updater: (prev: any[]) => any[]) => {
    setForm((p) => ({ ...p, [key]: updater((p[key] as any[]) || []) }))
  }, [])

  const openCreate = () => { setEditId(null); setMode('create'); setForm(emptyReport()); setShowForm(true) }
  const openView = async (id: string) => { try { const r = await getEightDReport(id); setForm(r); setEditId(id); setMode('view'); setShowForm(true) } catch { toast.error('Failed to load') } }
  const openEdit = async (id: string) => { try { const r = await getEightDReport(id); setForm(r); setEditId(id); setMode('edit'); setShowForm(true) } catch { toast.error('Failed to load') } }

  const handleSave = async () => {
    if (!form.productNumber) { toast.error('Product is required'); return }
    if (!form.defectDescription) { toast.error('Defect description is required'); return }
    const whys = form.whyRows || []
    for (let i = 0; i < whys.length; i++) {
      const whyText = whys[i]?.whyText
      if (!whyText || !whyText.trim()) {
        toast.error(`Why ${i + 1} is required`)
        return
      }
    }
    const actions = form.correctiveActions || []
    for (let i = 0; i < actions.length; i++) {
      const a = actions[i]
      if (!a?.action || !a.action.trim() || !a.targetDate) {
        toast.error(`Corrective Action ${i + 1}: Action text and Target Date are required`)
        return
      }
    }
    setSaving(true)
    try {
      if (editId) { await updateEightDReport(editId, form); toast.success('Updated') }
      else { const r = await addEightDReport(form); setEditId(r.id); setMode('edit'); setForm(r); toast.success('Created') }
    } catch (e: any) { toast.error(e?.message || 'Failed to save') }
    finally { setSaving(false) }
  }

  const handleDelete = async (id: string) => {
    const ok = await confirmDialog.ask({
      title: 'Delete 8D Report',
      message: 'Are you sure you want to delete this report? This action cannot be undone.',
      confirmLabel: 'Delete',
      variant: 'danger',
    })
    if (!ok) return
    try { await deleteEightDReport(id); toast.success('Deleted'); if (editId === id) setShowForm(false) } catch { toast.error('Failed to delete') }
  }

  const handleExport = async (id: string, type: 'excel' | 'pdf') => {
    try {
      if (type === 'excel') {
        const blob = await exportEightDReportExcel(id)
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a'); a.href = url; a.download = '8D-Report.xlsx'; a.click()
        URL.revokeObjectURL(url)
        toast.success('Exported as EXCEL')
        return
      }
      const [r, c] = await Promise.all([getEightDReport(id), getCompany().catch(() => null)])
      const w = window.open('', '_blank')
      if (!w) {
        toast.error('Popup blocked. Please allow popups to export PDF.')
        return
      }
      w.document.write(buildEightDPdfHtml(r, c))
      w.document.close()
    } catch { toast.error('Export failed') }
  }

  const ro = mode === 'view'

  const panelFooter = (
    <div className="flex justify-end gap-3">
      <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
      {!ro && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
    </div>
  )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-text-primary">8D Corrective Action Report</h1>
        {can('QUALITY_NCR_CREATE') && (
          <Button onClick={openCreate} variant="primary"><Plus size={14} className="mr-1 inline" /> New 8D Report</Button>
        )}
      </div>

      <FilterBar
        searchValue={searchTerm}
        onSearchChange={(v) => { setSearchTerm(v); setPage(1) }}
        searchPlaceholder="Search 8D reports..."
        count={filteredReports.length}
        countLabel="report"
        onReset={() => { setSearchTerm(''); setStatusFilter(''); setCategoryFilter(''); setPage(1) }}
      >
        <Select options={STATUS_LIST_OPTS} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }} className="w-48" />
        <Select options={DEFECT_CAT_OPTS} value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); setPage(1) }} className="w-40" />
      </FilterBar>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-text-muted border-b border-border">
                  <th className="pb-2 pr-3 pl-4 font-medium">Report No</th>
                  <th className="pb-2 pr-3 font-medium">Product</th>
                  <th className="pb-2 pr-3 font-medium">Customer</th>
                  <th className="pb-2 pr-3 font-medium">Category</th>
                  <th className="pb-2 pr-3 font-medium">Status</th>
                  <th className="pb-2 pr-3 font-medium">Date</th>
                  <th className="pb-2 pr-3 pl-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {paged.map((r) => (
                  <tr key={r.id} className="border-b border-border/50 hover:bg-sidebar-hover/50">
                    <td className="py-2 pr-3 pl-4 font-mono text-text-primary">{r.reportNo}</td>
                    <td className="py-2 pr-3 text-text-primary">{r.productNumber || '—'}</td>
                    <td className="py-2 pr-3 text-text-muted">{r.customerName || '—'}</td>
                    <td className="py-2 pr-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getCategoryColor(r.defectCategory)}`}>
                        {r.defectCategory || '—'}
                      </span>
                    </td>
                    <td className="py-2 pr-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getStatusColor(r.status)}`}>
                        {r.status?.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-text-muted">{r.dateOfComplaint || '—'}</td>
                    <td className="py-2 pr-3 pl-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => openView(r.id)} className="p-1.5 rounded hover:bg-sidebar-hover text-text-muted hover:text-text-primary transition-colors" title="View"><Eye size={14} /></button>
                        {can('QUALITY_NCR_EDIT') && r.status !== 'closed' && <button onClick={() => openEdit(r.id)} className="p-1.5 rounded hover:bg-sidebar-hover text-text-muted hover:text-text-primary transition-colors" title="Edit"><Pencil size={14} /></button>}
                        <button onClick={() => handleExport(r.id, 'excel')} className="p-1.5 rounded hover:bg-sidebar-hover text-text-muted hover:text-text-primary transition-colors" title="Excel"><FileSpreadsheet size={14} /></button>
                        <button onClick={() => handleExport(r.id, 'pdf')} className="p-1.5 rounded hover:bg-sidebar-hover text-text-muted hover:text-text-primary transition-colors" title="PDF"><FileType size={14} /></button>
                        {can('QUALITY_NCR_DELETE') && (
                        <button onClick={() => handleDelete(r.id)} className="p-1.5 rounded hover:bg-sidebar-hover text-red-500 hover:text-red-700 transition-colors" title="Delete"><Trash2 size={14} /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {paged.length === 0 && (
                  <tr><td colSpan={7} className="text-center py-8 text-text-muted">No 8D reports found</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Pagination page={page} total={filteredReports.length} pageSize={20} onPageChange={setPage} onPageSizeChange={() => {}} />

      <SlidePanel
        open={showForm}
        onClose={() => setShowForm(false)}
        title={mode === 'view' ? `View ${form.reportNo || '8D Report'}` : editId ? `Edit ${form.reportNo || '8D Report'}` : 'New 8D Report'}
        mode={mode === 'view' ? undefined : mode === 'edit' ? 'edit' : 'create'}
        width="full"
        footer={panelFooter}
      >
        <div className="space-y-4">

          {/* ═══ HEADER ═══ */}
          <SectionBox title="Header" subtitle="Report identification and product details" tone="primary">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              <Input label="Report No" value={form.reportNo || ''} disabled className="text-xs" />
              <SearchableSelect label="Product *" options={productOpts} value={form.productNumber || ''} onChange={handleProductSelect} disabled={ro} placeholder="Search product by code or name..." entity="product" />
              <AutoField label="Product Name" value={form.productName || ''} className="text-xs" />
              <AutoField label="Customer" value={form.customerName || ''} className="text-xs" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
              <AutoField label="Product Revision" value={form.productRevision || ''} className="text-xs" />
              <AutoField label="Drawing Number" value={form.drawingNumber || ''} className="text-xs" />
              <AutoField label="Drawing Rev" value={form.drawingRev || ''} className="text-xs" />
              <AutoField label="Customer PO" value={form.customerPoNumber || ''} className="text-xs" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
              <Input label="Date of Complaint" type="date" value={form.dateOfComplaint || ''} onChange={(e) => setField('dateOfComplaint', e.target.value)} disabled={ro} className="text-xs" />
              <Input label="Target Closure Date" type="date" value={form.targetClosureDate || ''} onChange={(e) => setField('targetClosureDate', e.target.value)} disabled={ro} className="text-xs" />
              <Select label="Defect Category" options={DEFECT_CAT_FORM} value={form.defectCategory || ''} onChange={(e) => setField('defectCategory', e.target.value || null)} disabled={ro} />
            </div>
            <div className="mt-3">
              <label className="block text-[11px] font-medium text-text-muted mb-1">Defect Description *</label>
              <textarea className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary" rows={3} value={form.defectDescription || ''} onChange={(e) => setField('defectDescription', e.target.value)} disabled={ro} />
            </div>
          </SectionBox>

          {/* ═══ D1 — TEAM FORMATION ═══ */}
          <SectionBox title="D1 — Team Formation" subtitle="List all team members responsible for 8D resolution" tone="secondary">
            <RepeatableRows items={form.teamMembers || []} onAdd={() => setChild('teamMembers', (p) => [...p, { employeeId: null, employeeName: null, role: null, department: null }])} onRemove={(i) => setChild('teamMembers', (p) => p.filter((_, idx) => idx !== i))} disabled={ro}
              columns={[
                { key: 'employeeName', label: 'Employee', type: 'searchable', options: employeeOpts, entity: 'employee' },
                { key: 'department', label: 'Department', type: 'text' },
                { key: 'role', label: 'Role', type: 'text' },
              ]}
              onChange={(i, k, v) => setChild('teamMembers', (p) => p.map((item, idx) => {
                if (idx !== i) return item
                if (k === 'employeeName') {
                  const emp = employeeMap.get(v)
                  return { ...item, employeeName: v, department: emp?.department || item.department, role: emp?.role || item.role }
                }
                return { ...item, [k]: v }
              }))}
            />
          </SectionBox>

          {/* ═══ D2 — PROBLEM DESCRIPTION ═══ */}
          <SectionBox title="D2 — Problem Description" subtitle="What happened, where, when, and how many units were affected" tone="secondary">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="md:col-span-2 lg:col-span-1">
                <label className="block text-[11px] font-medium text-text-muted mb-1">What — Defect Description</label>
                <textarea className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary" rows={3} value={form.defectDescription || ''} onChange={(e) => setField('defectDescription', e.target.value)} disabled={ro} placeholder="Describe what the defect is..." />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-text-muted mb-1">Where — Location</label>
                <textarea className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary" rows={3} value={form.problemWhere || ''} onChange={(e) => setField('problemWhere', e.target.value)} disabled={ro} placeholder="Where did the defect occur? (line, station, supplier...)" />
              </div>
              <div className="space-y-2">
                <Input label="When — Date Observed" type="date" value={form.problemWhen || ''} onChange={(e) => setField('problemWhen', e.target.value)} disabled={ro} className="text-xs" />
                <Input label="How Many — Quantity Affected" type="number" value={form.quantityAffected?.toString() || ''} onChange={(e) => setField('quantityAffected', e.target.value ? parseInt(e.target.value) : null)} disabled={ro} className="text-xs" />
              </div>
            </div>
            <div className="mt-3">
              <AutoField label="Product Number (from Header)" value={form.productNumber || ''} className="text-xs" />
            </div>
          </SectionBox>

          {/* ═══ D3 — INTERIM CONTAINMENT ═══ */}
          <SectionBox title="D3 — Interim Containment Action (ICA)" subtitle="Immediate actions to contain the problem before root cause is addressed" tone="info">
            <RepeatableRows items={form.icaActions || []} onAdd={() => setChild('icaActions', (p) => [...p, { actionText: null }])} onRemove={(i) => setChild('icaActions', (p) => p.filter((_, idx) => idx !== i))} disabled={ro}
              columns={[{ key: 'actionText', label: 'ICA Action', type: 'textarea' }]}
              onChange={(i, k, v) => setChild('icaActions', (p) => p.map((item, idx) => idx === i ? { ...item, [k]: v } : item))}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mt-3 pt-3 border-t border-border">
              <SearchableSelect label="Verified By" options={employeeOpts} value={form.icaVerifiedBy || ''} onChange={(v) => setField('icaVerifiedBy', v)} disabled={ro} placeholder="Search employee..." entity="employee" />
              <Input label="Verified Date" type="date" value={form.icaVerifiedDate || ''} onChange={(e) => setField('icaVerifiedDate', e.target.value)} disabled={ro} className="text-xs" />
              <div className="flex items-end pb-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" className="w-4 h-4 rounded border-border accent-primary" checked={form.icaEffective || false} onChange={(e) => setField('icaEffective', e.target.checked)} disabled={ro} />
                  <span className="text-xs font-medium text-text-primary">ICA Effective</span>
                </label>
              </div>
            </div>
          </SectionBox>

          {/* ═══ D4 — ROOT CAUSE (5-WHY) ═══ */}
          <SectionBox title="D4 — Root Cause Analysis (5-Why)" subtitle="Identify root causes using the 5-Why methodology" tone="info">
            <RepeatableRows items={form.whyRows || []} onAdd={() => setChild('whyRows', (p) => [...p, { whyText: null, rootCause: null }])} onRemove={(i) => setChild('whyRows', (p) => p.filter((_, idx) => idx !== i))} disabled={ro}
              columns={[
                { key: 'whyText', label: (i) => `Why ${i + 1} *`, type: 'textarea' },
                { key: 'rootCause', label: (i) => `Root Cause ${i + 1}`, type: 'textarea' },
              ]}
              onChange={(i, k, v) => setChild('whyRows', (p) => p.map((item, idx) => idx === i ? { ...item, [k]: v } : item))}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3 pt-3 border-t border-border">
              <div>
                <label className="block text-[11px] font-medium text-text-muted mb-1">Occurrence Root Cause</label>
                <textarea className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary" rows={3} value={form.occurrenceRootCause || ''} onChange={(e) => setField('occurrenceRootCause', e.target.value)} disabled={ro} />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-text-muted mb-1">Escape Root Cause</label>
                <textarea className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary" rows={3} value={form.escapeRootCause || ''} onChange={(e) => setField('escapeRootCause', e.target.value)} disabled={ro} />
              </div>
            </div>
          </SectionBox>

          {/* ═══ D5 — CORRECTIVE ACTIONS ═══ */}
          <SectionBox title="D5 — Corrective Action Plan" subtitle="Define corrective actions with responsible persons and target dates" tone="muted">
            <RepeatableRows items={form.correctiveActions || []} onAdd={() => setChild('correctiveActions', (p) => [...p, { responsible: null, action: null, targetDate: null, remarks: null }])} onRemove={(i) => setChild('correctiveActions', (p) => p.filter((_, idx) => idx !== i))} disabled={ro}
              columns={[
                { key: 'responsible', label: 'Responsible', type: 'searchable', options: employeeOpts, entity: 'employee' },
                { key: 'action', label: (i) => `Action ${i + 1} *`, type: 'textarea' },
                { key: 'targetDate', label: 'Target Date *', type: 'date' },
                { key: 'remarks', label: 'Remarks', type: 'textarea' },
              ]}
              onChange={(i, k, v) => setChild('correctiveActions', (p) => p.map((item, idx) => idx === i ? { ...item, [k]: v } : item))}
            />
          </SectionBox>

          {/* ═══ D6 — IMPLEMENTATION & VERIFICATION ═══ */}
          <SectionBox title="D6 — Implementation & Verification" subtitle="Confirm all corrective actions have been implemented and verified effective" tone="muted">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <CheckboxField label="Action Implemented" checked={form.actionImplemented || false} onChange={(v) => setField('actionImplemented', v)} disabled={ro}
                child={form.actionImplemented ? <Input type="date" value={form.actionImplementedDate || ''} onChange={(e) => setField('actionImplementedDate', e.target.value)} disabled={ro} className="text-xs mt-1" /> : null} />
              <CheckboxField label="Effectiveness Verified" checked={form.effectivenessVerified || false} onChange={(v) => setField('effectivenessVerified', v)} disabled={ro}
                child={form.effectivenessVerified ? <Input type="date" value={form.effectivenessVerifiedDate || ''} onChange={(e) => setField('effectivenessVerifiedDate', e.target.value)} disabled={ro} className="text-xs mt-1" /> : null} />
              <CheckboxField label="Control Plan Updated" checked={form.controlPlanUpdated || false} onChange={(v) => setField('controlPlanUpdated', v)} disabled={ro}
                child={form.controlPlanUpdated ? <Input value={form.controlPlanRevNo || ''} onChange={(e) => setField('controlPlanRevNo', e.target.value)} disabled={ro} placeholder="Rev No." className="text-xs mt-1" /> : null} />
              <CheckboxField label="PFMEA Updated" checked={form.pfmeaUpdated || false} onChange={(v) => setField('pfmeaUpdated', v)} disabled={ro}
                child={form.pfmeaUpdated ? <Input value={form.pfmeaRevNo || ''} onChange={(e) => setField('pfmeaRevNo', e.target.value)} disabled={ro} placeholder="Rev No." className="text-xs mt-1" /> : null} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3 pt-3 border-t border-border">
              <SearchableSelect label="Verified By SQE" options={employeeOpts} value={form.verifiedBySqe || ''} onChange={(v) => setField('verifiedBySqe', v)} disabled={ro} placeholder="Search employee..." entity="employee" />
              <Input label="SQE Verified Date" type="date" value={form.sqeVerifiedDate || ''} onChange={(e) => setField('sqeVerifiedDate', e.target.value)} disabled={ro} className="text-xs" />
            </div>
          </SectionBox>

          {/* ═══ D7 — PREVENT RECURRENCE ═══ */}
          <SectionBox title="D7 — Prevent Recurrence (Horizontal Deployment)" subtitle="Apply corrective actions to similar products and processes" tone="info">
            <div className="mb-3">
              <label className="block text-[11px] font-medium text-text-muted mb-1">Similar Products</label>
              <SearchableSelect options={productOpts} value="" onChange={(v) => {
                const p = products.find((x) => x.productNo === v)
                const existing = form.similarProcesses || []
                if (v && !existing.find((s) => s.productNumber === v)) {
                  setChild('similarProcesses', () => [...existing, { productId: p?.id || null, productNumber: v, productName: p?.name || null, processName: null }])
                }
              }} disabled={ro} placeholder="Add similar product by code or name..." entity="product" />
            </div>
            {(form.similarProcesses || []).length > 0 && (
              <div className="space-y-3">
                {form.similarProcesses!.map((sp, i) => (
                  <div key={i} className="p-3 bg-surface rounded-lg border border-border space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-secondary/15 text-secondary border border-secondary/30">
                            {sp.productNumber}
                          </span>
                          <span className="text-xs font-medium text-text-primary truncate">{sp.productName || '— no name —'}</span>
                        </div>
                      </div>
                      {!ro && (
                        <button onClick={() => setChild('similarProcesses', (p) => p.filter((_, idx) => idx !== i))} className="p-1.5 rounded hover:bg-sidebar-hover text-red-500 hover:text-red-700 transition-colors shrink-0" title="Remove">
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-text-muted mb-1">Process Description</label>
                      <textarea
                        rows={4}
                        className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary"
                        placeholder="Describe the process, actions taken, and how horizontal deployment was applied..."
                        value={sp.processName || ''}
                        onChange={(e) => setChild('similarProcesses', (p) => p.map((item, idx) => idx === i ? { ...item, processName: e.target.value } : item))}
                        disabled={ro}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-3 pt-3 border-t border-border">
              <label className="block text-[11px] font-medium text-text-muted mb-1.5">Documents Updated</label>
              <div className="flex gap-4">
                {DOC_OPTIONS.map((doc) => (
                  <label key={doc} className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" className="w-3.5 h-3.5 rounded border-border accent-primary" checked={(form.documentsUpdated || []).includes(doc)} onChange={(e) => {
                      const cur = form.documentsUpdated || []
                      setField('documentsUpdated', e.target.checked ? [...cur, doc] : cur.filter((d) => d !== doc))
                    }} disabled={ro} />
                    <span className="text-xs text-text-primary">{doc}</span>
                  </label>
                ))}
              </div>
            </div>
          </SectionBox>

          {/* ═══ D8 — CLOSURE ═══ */}
          <SectionBox title="D8 — Closure & Team Recognition" subtitle="Final approval and closure of the 8D report" tone="primary">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="flex items-center gap-2">
                <input type="checkbox" className="w-4 h-4 rounded border-border accent-primary" checked={form.allSectionsCompleted || false} onChange={(e) => setField('allSectionsCompleted', e.target.checked)} disabled={ro} />
                <span className="text-xs font-medium text-text-primary">All Sections Completed</span>
              </div>
              <SearchableSelect label="Approved By" options={employeeOpts} value={form.approvedBy || ''} onChange={(v) => setField('approvedBy', v)} disabled={ro} placeholder="Search employee..." entity="employee" />
              <Input label="Date of Closure" type="date" value={form.dateOfClosure || ''} onChange={(e) => setField('dateOfClosure', e.target.value)} disabled={ro} className="text-xs" />
            </div>
            <div className="mt-3">
              <Select label="Status" options={STATUS_FORM_OPTS} value={form.status || 'draft'} onChange={(e) => setField('status', e.target.value)} disabled={ro} />
            </div>
          </SectionBox>

        </div>
      </SlidePanel>
    </div>
  )
}

function AutoField({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        <label className="block text-sm font-medium text-text-muted">{label}</label>
        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wide bg-primary/15 text-primary border border-primary/30">
          Auto
        </span>
      </div>
      <input
        readOnly
        value={value}
        className={`block w-full rounded-lg border px-3 py-2 text-sm shadow-sm transition-colors bg-surface-muted text-text-muted border-border cursor-default ${className ?? ''}`}
      />
    </div>
  )
}

/* ═══ REUSABLE SECTION BOX ═══ */
const sectionTones = {
  primary: 'bg-primary text-background',
  secondary: 'bg-secondary/20 text-secondary',
  muted: 'bg-surface-muted text-text-primary',
  info: 'bg-secondary/15 text-secondary',
} as const

function SectionBox({ title, subtitle, tone = 'muted', children }: { title: string; subtitle: string; tone?: keyof typeof sectionTones; children: React.ReactNode }) {
  const toneCls = sectionTones[tone] || sectionTones.muted
  return (
    <div className="border border-border rounded-lg overflow-hidden bg-surface">
      <div className={`${toneCls} px-4 py-2 border-b border-border`}>
        <h3 className="text-xs font-semibold">{title}</h3>
        <p className="text-[10px] opacity-70">{subtitle}</p>
      </div>
      <div className="p-4">{children}</div>
    </div>
  )
}

/* ═══ CHECKBOX WITH CHILD ═══ */
function CheckboxField({ label, checked, onChange, disabled, child }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled: boolean; child?: React.ReactNode }) {
  return (
    <div>
      <label className="flex items-center gap-2 cursor-pointer">
        <input type="checkbox" className="w-4 h-4 rounded border-border accent-primary" checked={checked} onChange={(e) => onChange(e.target.checked)} disabled={disabled} />
        <span className="text-xs font-medium text-text-primary">{label}</span>
      </label>
      {child}
    </div>
  )
}

/* ═══ REPEATABLE ROWS ═══ */
function RepeatableRows({ items, onAdd, onRemove, disabled, columns, onChange }: {
  items: any[]; onAdd: () => void; onRemove: (i: number) => void; disabled: boolean;
  columns: { key: string; label: string | ((i: number) => string); type: string; options?: { value: string; label: string }[]; entity?: string }[];
  onChange: (i: number, key: string, value: any) => void;
}) {
  return (
    <div className="space-y-2">
      {items.length === 0 && !disabled && <p className="text-[11px] text-text-muted italic">No items added yet.</p>}
      {items.map((item, i) => (
        <div key={i} className="flex items-start gap-2 p-2.5 bg-surface rounded-lg border border-border">
          <div className="flex flex-col items-center justify-start mt-4 w-7 shrink-0">
            <span className="text-[10px] font-semibold text-text-muted">#{i + 1}</span>
          </div>
          <div className="flex-1 grid gap-2" style={{ gridTemplateColumns: `repeat(${columns.length}, 1fr)` }}>
            {columns.map((col) => (
              <div key={col.key}>
                <label className="block text-[10px] font-medium text-text-muted mb-0.5">{typeof col.label === 'function' ? col.label(i) : col.label}</label>
                {col.type === 'textarea' ? (
                  <textarea className="w-full rounded-lg border border-border bg-surface px-2 py-1.5 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-primary" rows={2} value={item[col.key] || ''} onChange={(e) => onChange(i, col.key, e.target.value)} disabled={disabled} />
                ) : col.type === 'date' ? (
                  <Input type="date" value={item[col.key] || ''} onChange={(e) => onChange(i, col.key, e.target.value)} disabled={disabled} className="text-xs" />
                ) : col.type === 'select' ? (
                  <Select options={col.options || []} value={item[col.key] || ''} onChange={(e) => onChange(i, col.key, e.target.value)} disabled={disabled} />
                ) : col.type === 'searchable' ? (
                  <SearchableSelect options={col.options || []} value={item[col.key] || ''} onChange={(v) => onChange(i, col.key, v)} disabled={disabled} placeholder={`Search ${col.entity || ''}...`} entity={col.entity || ''} />
                ) : (
                  <Input value={item[col.key] || ''} onChange={(e) => onChange(i, col.key, e.target.value)} disabled={disabled} className="text-xs" />
                )}
              </div>
            ))}
          </div>
          {!disabled && (
            <button onClick={() => onRemove(i)} className="mt-4 p-1.5 rounded hover:bg-sidebar-hover text-red-500 hover:text-red-700 transition-colors shrink-0">
              <Trash2 size={14} />
            </button>
          )}
        </div>
      ))}
      {!disabled && (
        <Button variant="secondary" size="sm" onClick={onAdd} className="flex items-center gap-1 text-[11px]">
          <Plus className="h-3 w-3" /> Add Row
        </Button>
      )}
    </div>
  )
}
