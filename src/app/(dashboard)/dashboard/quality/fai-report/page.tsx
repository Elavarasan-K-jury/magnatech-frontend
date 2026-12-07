'use client'

import { docNoFooterHtml } from '@/lib/documentSeries'

import { useState, useMemo, useEffect, Fragment } from 'react'
import { Card, CardContent } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useQualityStore } from '@/store/qualityStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useSalesStore } from '@/store/salesStore'
import { useProductionStore } from '@/store/productionStore'
import { useAuthStore } from '@/store/authStore'
import { Eye, Plus, Pencil, Trash2, X, ChevronRight, Check, FileSpreadsheet, FileType, Send, CheckCircle } from 'lucide-react'
import { exportFaiReportExcel, getFaiTestedSerials, getFaiReport, getCompany, type FaiTestedSerial } from '@/lib/api'
import { resolveFileUrl } from '@/lib/utils'
import { toast } from '@/components/ui/Toast'
import { confirmDialog } from '@/components/ui/ConfirmDialog'
import type { FAIReport, FAIIndexPart, FAIMaterialProcess, FAILine, Company } from '@/types'

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: '__none', label: 'No Status' },
  { value: 'draft', label: 'Draft' },
  { value: 'step1_complete', label: 'Step 1 Complete' },
  { value: 'step2_complete', label: 'Step 2 Complete' },
  { value: 'step3_complete', label: 'Step 3 Complete' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'approved', label: 'Approved' },
]

const FORM_STATUS_OPTIONS = [
  { value: '', label: '— No status —' },
  ...STATUS_OPTIONS.filter((o) => o.value && !o.value.startsWith('__')),
]

const DETAIL_ASSY_OPTIONS = [
  { value: 'detail', label: 'Detail' },
  { value: 'assy', label: 'Assembly' },
]

const RESULT_OPTIONS = [
  { value: '', label: 'Select' },
  { value: 'pass', label: 'Pass' },
  { value: 'fail', label: 'Fail' },
  { value: 'na', label: 'N/A' },
]

function makeIndexPart(idx: number): FAIIndexPart {
  return { indexNo: idx, partNumber: null, partName: null, serialNumber: null, fairIdentifier: null, comments: null }
}

function makeMaterialProcess(lineNo: number): FAIMaterialProcess {
  return { lineNo, materialProcessName: null, specRevNumber: null, supplierName: null, supplierCode: null, certOfConformanceNo: null, functionalTestReq: false }
}

function makeCharacteristic(charNo: string | number, serialNumber: string | null = null): FAILine {
  return { charNo, serialNumber, referenceLocation: null, characteristicDesignator: null, engineeringRequirement: null, upperTol: null, lowerTol: null, actualData: null, result: null, inspectionMethod: null }
}

function balloonRank(value: string | null | undefined): number {
  const match = String(value ?? '').match(/-?\d+(\.\d+)?/)
  return match ? parseFloat(match[0]) : Number.MAX_SAFE_INTEGER
}

function characteristicGroupKey(row: FAILine): string {
  const balloon = (row.referenceLocation || '').trim()
  return balloon ? `balloon:${balloon.toLowerCase()}` : `char:${row.charNo ?? ''}`
}

type CharacteristicField = 'referenceLocation' | 'characteristicDesignator' | 'engineeringRequirement' | 'lowerTol' | 'upperTol' | 'inspectionMethod'

interface CharacteristicGroup {
  key: string
  charNo: number
  referenceLocation: string | null
  characteristicDesignator: string | null
  engineeringRequirement: string | null
  lowerTol: string | null
  upperTol: string | null
  inspectionMethod: string | null
  rows: FAILine[]
}

const STEPS = ['Form 1 — Part Number Accountability', 'Form 2 — Product Accountability', 'Form 3 — Characteristic Accountability']

function SectionBox({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-4 border border-border rounded-lg overflow-hidden bg-surface">
      <div className="px-4 py-2 bg-secondary/15 text-secondary border-b border-border">
        <span className="text-xs font-semibold tracking-wide uppercase">{title}</span>
      </div>
      <div className="p-4">{children}</div>
    </div>
  )
}

function statusBadge(status: string | null) {
  const map: Record<string, string> = {
    '': 'bg-surface-muted text-text-muted border border-border',
    draft: 'bg-surface-muted text-text-muted border border-border',
    step1_complete: 'bg-secondary/20 text-secondary',
    step2_complete: 'bg-secondary/20 text-secondary',
    step3_complete: 'bg-secondary/20 text-secondary',
    submitted: 'bg-warning/20 text-warning',
    approved: 'bg-success/20 text-success',
  }
  return map[status || ''] || 'bg-surface-muted text-text-muted'
}

const escHtml = (v: unknown): string =>
  v === null || v === undefined || v === '' ? '—' : String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const fmtViewDate = (v?: string | null): string => {
  if (!v) return '—'
  const dt = new Date(v)
  return Number.isNaN(dt.getTime()) ? '—' : dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

const EXPORT_API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1'

function buildFaiPdfHtml(r: FAIReport, c: Company | null): string {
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

  const charGroupMap = new Map<string, { key: string; referenceLocation: string | null; characteristicDesignator: string | null; engineeringRequirement: string | null; lowerTol: string | null; upperTol: string | null; inspectionMethod: string | null; rows: FAILine[] }>()
  for (const ch of r.characteristics || []) {
    const key = characteristicGroupKey(ch)
    let group = charGroupMap.get(key)
    if (!group) {
      group = {
        key,
        referenceLocation: ch.referenceLocation,
        characteristicDesignator: ch.characteristicDesignator,
        engineeringRequirement: ch.engineeringRequirement,
        lowerTol: ch.lowerTol,
        upperTol: ch.upperTol,
        inspectionMethod: ch.inspectionMethod,
        rows: [],
      }
      charGroupMap.set(key, group)
    }
    group.rows.push(ch)
  }
  const charGroups = [...charGroupMap.values()]
    .sort((a, b) => balloonRank(a.referenceLocation) - balloonRank(b.referenceLocation) || String(a.referenceLocation || '').localeCompare(String(b.referenceLocation || '')))
  const pdfSerialSet = new Set<string>()
  let pdfHasUnassigned = false
  for (const ch of r.characteristics || []) {
    if (ch.serialNumber) pdfSerialSet.add(ch.serialNumber)
    else pdfHasUnassigned = true
  }
  const pdfSerials = [...pdfSerialSet].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  if (pdfHasUnassigned) pdfSerials.push('')
  const pdfColumns = pdfSerials.length ? pdfSerials : ['']
  const form3Head = `<thead><tr><th rowspan="2">Char No</th><th rowspan="2">Reference / Location</th><th rowspan="2">Designator</th><th rowspan="2">Engineering Req</th><th rowspan="2">Lower Tol</th><th rowspan="2">Upper Tol</th>${pdfColumns.map((serial) => `<th colspan="2">${e(serial || '—')}</th>`).join('')}<th rowspan="2">Method</th></tr><tr>${pdfColumns.map(() => '<th>Actual Data</th><th>Result</th>').join('')}</tr></thead>`
  const form3Body = charGroups.map((group, index) => {
    const cells: (string | null)[] = [
      String(index + 1),
      group.referenceLocation,
      group.characteristicDesignator,
      group.engineeringRequirement,
      group.lowerTol,
      group.upperTol,
    ]
    for (const serial of pdfColumns) {
      const row = group.rows.find((item) => (item.serialNumber || '') === serial)
      cells.push(row?.actualData ?? null, row?.result ?? null)
    }
    cells.push(group.inspectionMethod)
    return `<tr>${cells.map((cell) => `<td>${e(cell)}</td>`).join('')}</tr>`
  }).join('')
  const form3Table = charGroups.length
    ? `<table class="grid">${form3Head}<tbody>${form3Body}</tbody></table>`
    : `<table class="grid"><tbody><tr class="empty"><td colspan="${6 + pdfColumns.length * 2 + 1}">No characteristics recorded</td></tr></tbody></table>`

  const sections = [
    sec(
      'HEADER — Part Information',
      kvRow([
        { l: 'Product Number', v: r.productNumber },
        { l: 'Product Name', v: r.productName },
        { l: 'Serial Number', v: r.serialNumber },
      ]) +
        kvRow([
          { l: 'Drawing Number', v: r.drawingNumber },
          { l: 'Drawing Rev', v: r.drawingRev },
          { l: 'Product Revision', v: r.productRevision },
        ]) +
        kvRow([
          { l: 'FAIR Identifier', v: r.fairIdentifier },
          { l: 'PO Number', v: r.poNumber },
          { l: 'Material Type', v: r.materialType },
        ]) +
        kvRow([
          { l: 'Manufacturing Org', v: r.manufacturingOrg },
          { l: 'Cross Ref ECO', v: r.crossRefEco },
          { l: 'Detail/Assy FAI', v: r.detailAssyFai },
        ]) +
        field('Reason for FAI', r.reasonForFai) +
        field('Program / Project', r.programProject) +
        kvRow([
          { l: 'Prepared By', v: r.preparedByName },
          { l: 'Prepared Date', v: fmtViewDate(r.preparedByDate) },
        ]) +
        kvRow([
          { l: 'Reviewed By', v: r.reviewedByName },
          { l: 'Reviewed Date', v: fmtViewDate(r.reviewedByDate) },
        ]) +
        kvRow([
          { l: 'Customer Approved By', v: r.customerApprovedName },
          { l: 'Customer Approved Date', v: fmtViewDate(r.customerApprovedDate) },
        ]),
    ),
    sec(
      'INDEX OF PART NUMBERS',
      tbl(
        ['#', 'Part Number', 'Part Name', 'Serial No', 'FAIR ID', 'Comments'],
        (r.indexParts || []).map((ip) => [
          String(ip.indexNo ?? '—'),
          ip.partNumber,
          ip.partName,
          ip.serialNumber,
          ip.fairIdentifier,
          ip.comments ? String(ip.comments).substring(0, 60) : ip.comments,
        ]),
        'No index parts recorded',
      ),
    ),
    sec(
      'FORM 2 — Material & Process Accountability',
      tbl(
        ['Line', 'Material/Process', 'Spec Rev', 'Supplier', 'Code', 'CoC No', 'Func Test'],
        (r.materialProcesses || []).map((mp) => [
          String(mp.lineNo ?? '—'),
          mp.materialProcessName,
          mp.specRevNumber,
          mp.supplierName,
          mp.supplierCode,
          mp.certOfConformanceNo,
          yn(mp.functionalTestReq),
        ]),
        'No material/process records',
      ),
    ),
    sec(
      'FORM 3 — Characteristic Accountability',
      form3Table,
    ),
  ].join('')

  const meta = `<div class="meta">
    <div class="cell"><span class="lbl">Status</span><span class="val">${e(status)}</span></div>
    <div class="cell"><span class="lbl">Product Number</span><span class="val">${e(r.productNumber)}</span></div>
    <div class="cell"><span class="lbl">Product Name</span><span class="val">${e(r.productName)}</span></div>
    <div class="cell"><span class="lbl">Customer</span><span class="val">${e(r.customerName)}</span></div>
    <div class="cell"><span class="lbl">Batch Number</span><span class="val">${e(r.batchNumber)}</span></div>
    <div class="cell"><span class="lbl">Serial Number</span><span class="val">${e(r.serialNumber)}</span></div>
    <div class="cell"><span class="lbl">Drawing Number</span><span class="val">${e(r.drawingNumber)}</span></div>
    <div class="cell"><span class="lbl">Drawing Rev</span><span class="val">${e(r.drawingRev)}</span></div>
  </div>`

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<title>FAI Report — ${e(r.faiNo)}</title>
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
      <h1>First Article Inspection Report</h1>
    </div>
    <div class="t-meta">
      <div>FAI No: <b>${e(r.faiNo)}</b></div>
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
    <div>Reviewed By</div>
    <div>Approved By</div>
  </div>
  <div class="footer">
    <span>First Article Inspection Report — ${e(c?.name) || 'ERP'}</span>
    <span>${e(r.faiNo)}</span>
  </div>
  <script>
    function dl() {
      fetch("${EXPORT_API_BASE}/quality/fai-reports/${r.id}/export/pdf", { headers: { Authorization: "Bearer " + (localStorage.getItem("accessToken") || "") } })
        .then(function (res) { if (!res.ok) throw new Error("HTTP " + res.status); return res.blob() })
        .then(function (blob) {
          var a = document.createElement("a")
          a.href = URL.createObjectURL(blob)
          a.download = "FAI-Report-${r.faiNo}.pdf"
          document.body.appendChild(a)
          a.click()
          a.remove()
          setTimeout(function () { URL.revokeObjectURL(a.href) }, 5000)
        })
        .catch(function (err) { alert("Download failed: " + err.message) })
    }
  </script>
${docNoFooterHtml('quality.fai_report')}</body></html>`
}

export default function FAIReportPage() {
  const can = useAuthStore((s) => s.can)
  const { faiReports, fetchFaiReports, addFAIReport, updateFAIReport, deleteFAIReport } = useQualityStore()
  const { products, fetchProducts, boms, fetchBoms } = useEngineeringStore()
  const { customers, fetchCustomers } = useSalesStore()
  const { batches, fetchBatches } = useProductionStore()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [openPanel, setOpenPanel] = useState<'create' | 'edit' | 'view' | null>(null)
  const [editingReport, setEditingReport] = useState<FAIReport | null>(null)
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)

  const [form, setForm] = useState({
    status: '',
    productNumber: '', productName: '', batchNumber: '', serialNumber: '', fairIdentifier: '',
    productRevision: '', drawingNumber: '', drawingRev: '', crossRefEco: '',
    manufacturingOrg: '', poNumber: '', detailAssyFai: '', materialType: '',
    customerName: '', reasonForFai: '', programProject: '',
    preparedByName: '', preparedByDate: '', reviewedByName: '', reviewedByDate: '',
    customerApprovedName: '', customerApprovedDate: '',
  })
  const [indexParts, setIndexParts] = useState<FAIIndexPart[]>([])
  const [materialProcesses, setMaterialProcesses] = useState<FAIMaterialProcess[]>([])
  const [characteristics, setCharacteristics] = useState<FAILine[]>([])
  const [testedSerials, setTestedSerials] = useState<FaiTestedSerial[]>([])

  useEffect(() => { fetchFaiReports(); fetchProducts(); fetchCustomers(); fetchBatches({ limit: '500' }) }, [])

  // Auto-populate index parts from BOM when boms change and we're in create mode
  useEffect(() => {
    if (openPanel === 'create' && boms.length > 0 && form.productNumber) {
      const parts = boms.map((b, i) => ({
        indexNo: i + 1,
        partNumber: b.componentPartNo || '',
        partName: b.componentPartName || '',
        serialNumber: '',
        fairIdentifier: '',
        comments: '',
      }))
      setIndexParts(parts)
    }
  }, [boms])

  const productMap = useMemo(() => {
    const m: Record<string, { productName: string; customerName: string; revision: string; drawingNo: string; drawingRevision: string }> = {}
    const active = products.filter((p) => p.status !== 'Inactive')
    const source = active.length ? active : products
    source.forEach((p: any) => {
      const key = p.productNo || p.partNumber || p.id
      if (m[key]) return
      m[key] = { productName: p.productName || p.name || '', customerName: p.sourceCustomer || p.customerName || '', revision: p.revision || '', drawingNo: p.drawingNo || '', drawingRevision: p.drawingRevision || '' }
    })
    return m
  }, [products])

  const filtered = useMemo(() => {
    let list = faiReports
    if (search) {
      const q = search.toLowerCase()
      list = list.filter((r) => r.faiNo?.toLowerCase().includes(q) || r.productNumber?.toLowerCase().includes(q) || r.serialNumber?.toLowerCase().includes(q) || r.batchNumber?.toLowerCase().includes(q))
    }
    if (statusFilter === '__none') list = list.filter((r) => !r.status)
    else if (statusFilter) list = list.filter((r) => r.status === statusFilter)
    return list
  }, [faiReports, search, statusFilter])

  const paged = useMemo(() => {
    const start = (page - 1) * 20
    return filtered.slice(start, start + 20)
  }, [filtered, page])

  function handleProductSelect(productNumber: string) {
    const p = productMap[productNumber]
    setForm((f) => ({
      ...f,
      productNumber,
      productName: p?.productName || '',
      batchNumber: '',
      serialNumber: '',
      customerName: p?.customerName || f.customerName,
      productRevision: p?.revision || '',
      drawingNumber: p?.drawingNo || '',
      drawingRev: p?.drawingRevision || '',
    }))
    // Fetch BOM for this product and populate index parts
    const productId = products.find((pr: any) => (pr.productNo || pr.partNumber || pr.id) === productNumber)?.id
    if (productId) {
      fetchBoms({ productPartId: productId })
    }
  }

  // Load final-inspection tested serials for the selected product/batch
  useEffect(() => {
    if (!openPanel || !form.productNumber || !form.batchNumber) { setTestedSerials([]); return }
    let cancelled = false
    getFaiTestedSerials(form.productNumber, form.batchNumber)
      .then((s) => { if (!cancelled) setTestedSerials(s) })
      .catch(() => { if (!cancelled) setTestedSerials([]) })
    return () => { cancelled = true }
  }, [form.productNumber, form.batchNumber, openPanel])

  const serialOptions = testedSerials.map((s) => ({ value: s.serialNumber, label: `${s.serialNumber} (${s.sources.join(', ')})` }))

  const characteristicGroups = useMemo<CharacteristicGroup[]>(() => {
    const map = new Map<string, CharacteristicGroup>()
    for (const row of characteristics) {
      const key = characteristicGroupKey(row)
      let group = map.get(key)
      if (!group) {
        group = {
          key,
          charNo: 0,
          referenceLocation: row.referenceLocation,
          characteristicDesignator: row.characteristicDesignator,
          engineeringRequirement: row.engineeringRequirement,
          lowerTol: row.lowerTol,
          upperTol: row.upperTol,
          inspectionMethod: row.inspectionMethod,
          rows: [],
        }
        map.set(key, group)
      }
      group.rows.push(row)
    }
    return [...map.values()]
      .sort((a, b) => balloonRank(a.referenceLocation) - balloonRank(b.referenceLocation) || String(a.referenceLocation || '').localeCompare(String(b.referenceLocation || '')))
      .map((group, index) => ({ ...group, charNo: index + 1 }))
  }, [characteristics])

  const serialColumns = useMemo<{ key: string; label: string }[]>(() => {
    const serials = new Set<string>()
    let hasUnassigned = false
    for (const row of characteristics) {
      if (row.serialNumber) serials.add(row.serialNumber)
      else hasUnassigned = true
    }
    const columns = [...serials]
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .map((serial) => ({ key: serial, label: serial }))
    if (hasUnassigned) columns.push({ key: '', label: '—' })
    return columns.length ? columns : [{ key: '', label: '—' }]
  }, [characteristics])

  const batchOptions = batches
    .filter((b) => b.productNo === form.productNumber || b.productId === form.productNumber)
    .map((b) => ({ value: b.batchNumber, label: `${b.batchNumber}${b.batchQuantity ? ` — Qty ${b.batchQuantity}` : ''}` }))

  function handleBatchSelect(batchNumber: string) {
    setForm((f) => ({ ...f, batchNumber, serialNumber: '' }))
    setTestedSerials([])
  }

  function handleSerialSelect(serial: string) {
    const entry = testedSerials.find((s) => s.serialNumber === serial)
    if (!entry) return
    const rows: FAILine[] = entry.readings.map((r, index) => ({
      charNo: index + 1,
      serialNumber: serial,
      referenceLocation: r.balloonNo,
      characteristicDesignator: r.dimnDesc,
      engineeringRequirement: r.basicDimn,
      lowerTol: r.tolLower,
      upperTol: r.tolUpper,
      actualData: r.actualValue,
      result: r.result ? r.result.toLowerCase() : null,
      inspectionMethod: r.instrumentRequired,
    }))
    setCharacteristics((prev) => {
      const existing = new Set(prev.map((c) => `${c.serialNumber || ''}|${characteristicGroupKey(c)}`))
      const fresh = rows.filter((r) => !existing.has(`${r.serialNumber || ''}|${characteristicGroupKey(r)}`))
      return [...prev, ...fresh]
    })
    setForm((f) => ({ ...f, serialNumber: serial }))
  }

  function updateCharacteristicField(key: string, field: CharacteristicField, value: string) {
    setCharacteristics((prev) => prev.map((row) => (characteristicGroupKey(row) === key ? { ...row, [field]: value || null } : row)))
  }

  function updateCharacteristicCell(key: string, serial: string, field: 'actualData' | 'result', value: string) {
    setCharacteristics((prev) => {
      let updated = false
      const next = prev.map((row) => {
        if (characteristicGroupKey(row) !== key || (row.serialNumber || '') !== serial) return row
        updated = true
        return { ...row, [field]: value || null }
      })
      if (updated) return next
      const template = prev.find((row) => characteristicGroupKey(row) === key)
      if (!template) return prev
      return [...prev, { ...template, id: undefined, serialNumber: serial || null, [field]: value || null }]
    })
  }

  function removeCharacteristicGroup(key: string) {
    setCharacteristics((prev) => prev.filter((row) => characteristicGroupKey(row) !== key))
  }

  function addCharacteristicRow() {
    setCharacteristics((prev) => {
      const maxCharNo = prev.reduce((max, row) => Math.max(max, Number(row.charNo) || 0), 0)
      return [...prev, makeCharacteristic(maxCharNo + 1)]
    })
  }

  function openCreate() {
    setForm({ status: '', productNumber: '', productName: '', batchNumber: '', serialNumber: '', fairIdentifier: '', productRevision: '', drawingNumber: '', drawingRev: '', crossRefEco: '', manufacturingOrg: '', poNumber: '', detailAssyFai: '', materialType: '', customerName: '', reasonForFai: '', programProject: '', preparedByName: '', preparedByDate: '', reviewedByName: '', reviewedByDate: '', customerApprovedName: '', customerApprovedDate: '' })
    setIndexParts([])
    setMaterialProcesses([])
    setCharacteristics([])
    setTestedSerials([])
    setStep(0)
    setEditingReport(null)
    setOpenPanel('create')
  }

  function openEdit(r: FAIReport) {
    setForm({
      status: r.status || '',
      productNumber: r.productNumber || '', productName: r.productName || '', batchNumber: r.batchNumber || '', serialNumber: r.serialNumber || '', fairIdentifier: r.fairIdentifier || '', productRevision: r.productRevision || '', drawingNumber: r.drawingNumber || '', drawingRev: r.drawingRev || '', crossRefEco: r.crossRefEco || '', manufacturingOrg: r.manufacturingOrg || '', poNumber: r.poNumber || '', detailAssyFai: r.detailAssyFai || '', materialType: r.materialType || '', customerName: r.customerName || '', reasonForFai: r.reasonForFai || '', programProject: r.programProject || '', preparedByName: r.preparedByName || '', preparedByDate: r.preparedByDate || '', reviewedByName: r.reviewedByName || '', reviewedByDate: r.reviewedByDate || '', customerApprovedName: r.customerApprovedName || '', customerApprovedDate: r.customerApprovedDate || '',
    })
    setIndexParts(r.indexParts || [])
    setMaterialProcesses(r.materialProcesses || [])
    setCharacteristics(r.characteristics || [])
    setTestedSerials([])
    setStep(0)
    setEditingReport(r)
    setOpenPanel('edit')
  }

  function openView(r: FAIReport) {
    setForm({
      status: r.status || '',
      productNumber: r.productNumber || '', productName: r.productName || '', batchNumber: r.batchNumber || '', serialNumber: r.serialNumber || '', fairIdentifier: r.fairIdentifier || '', productRevision: r.productRevision || '', drawingNumber: r.drawingNumber || '', drawingRev: r.drawingRev || '', crossRefEco: r.crossRefEco || '', manufacturingOrg: r.manufacturingOrg || '', poNumber: r.poNumber || '', detailAssyFai: r.detailAssyFai || '', materialType: r.materialType || '', customerName: r.customerName || '', reasonForFai: r.reasonForFai || '', programProject: r.programProject || '', preparedByName: r.preparedByName || '', preparedByDate: r.preparedByDate || '', reviewedByName: r.reviewedByName || '', reviewedByDate: r.reviewedByDate || '', customerApprovedName: r.customerApprovedName || '', customerApprovedDate: r.customerApprovedDate || '',
    })
    setIndexParts(r.indexParts || [])
    setMaterialProcesses(r.materialProcesses || [])
    setCharacteristics(r.characteristics || [])
    setTestedSerials([])
    setStep(0)
    setEditingReport(r)
    setOpenPanel('view')
  }

  async function saveReport(forceStatus?: string) {
    setSaving(true)
    try {
      const payload = { ...form, status: forceStatus ?? (form.status || null), detailAssyFai: form.detailAssyFai || null, indexParts, materialProcesses, characteristics }
      if (openPanel === 'create') await addFAIReport(payload)
      else if (openPanel === 'edit' && editingReport) await updateFAIReport(editingReport.id, payload)
      setOpenPanel(null)
      const msg = forceStatus === 'draft' ? 'Saved as draft' : openPanel === 'create' ? 'FAI report created' : 'FAI report updated'
      toast.success(msg)
    } catch (e: any) { toast.error(e?.response?.data?.message || 'Error saving FAI report') }
    finally { setSaving(false) }
  }

  function handleSave() { return saveReport() }

  function handleSaveDraft() { return saveReport('draft') }

  async function handleDelete(id: string) {
    const ok = await confirmDialog.ask({
      title: 'Delete FAI Report',
      message: 'Are you sure you want to delete this FAI report? This action cannot be undone.',
      confirmLabel: 'Delete',
      variant: 'danger',
    })
    if (!ok) return
    try { await deleteFAIReport(id); toast.success('Deleted') } catch { toast.error('Error deleting') }
  }

  async function handleQuickStatus(r: FAIReport, status: string) {
    const label = status === 'submitted' ? 'Submit' : 'Approve'
    const ok = await confirmDialog.ask({
      title: `${label} FAI Report`,
      message: `Mark ${r.faiNo} as ${status.replace('_', ' ')}?`,
      confirmLabel: label,
    })
    if (!ok) return
    try {
      await updateFAIReport(r.id, { status })
      toast.success(`${r.faiNo} marked as ${status}`)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to update status')
    }
  }

  async function handleExport(id: string, type: 'excel' | 'pdf') {
    try {
      if (type === 'excel') {
        const blob = await exportFaiReportExcel(id)
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a'); a.href = url; a.download = 'FAI-Report.xlsx'; a.click()
        URL.revokeObjectURL(url)
        toast.success('Exported as EXCEL')
        return
      }
      const [r, c] = await Promise.all([getFaiReport(id), getCompany().catch(() => null)])
      const w = window.open('', '_blank')
      if (!w) {
        toast.error('Popup blocked. Please allow popups to export PDF.')
        return
      }
      w.document.write(buildFaiPdfHtml(r, c))
      w.document.close()
    } catch { toast.error('Export failed') }
  }

  const productOptions = products.filter((p) => p.status !== 'Inactive').map((p: any) => ({ value: p.productNo || p.partNumber || p.id, label: `${p.productNo || p.partNumber || p.id} — ${p.productName || p.name}` }))
  const customerOptions = customers.map((c: any) => ({ value: c.customerName, label: c.customerName }))
  if (form.customerName && !customerOptions.some((o) => o.value === form.customerName)) {
    customerOptions.push({ value: form.customerName, label: form.customerName })
  }
  const isView = openPanel === 'view'
  const canSaveDraft = !isView && (!editingReport || !editingReport.status || editingReport.status === 'draft')

  const panelFooter = (
    <div className="flex justify-end gap-3">
      <Button variant="secondary" onClick={() => setOpenPanel(null)}>Cancel</Button>
      {canSaveDraft && (
        <Button variant="secondary" onClick={handleSaveDraft} disabled={saving}>Save as Draft</Button>
      )}
      {!isView && (
        <Button onClick={step < 2 ? () => setStep(step + 1) : handleSave} disabled={saving}>
          {saving ? 'Saving...' : step < 2 ? 'Next Step' : editingReport ? 'Update' : 'Create'}
        </Button>
      )}
    </div>
  )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-text-primary">FAI Report</h1>
        {can('QUALITY_FAI_REPORT_CREATE') && (
          <Button onClick={openCreate} variant="primary"><Plus size={14} className="mr-1 inline" /> New FAI Report</Button>
        )}
      </div>

      <FilterBar
        searchValue={search}
        onSearchChange={(v) => { setSearch(v); setPage(1) }}
        searchPlaceholder="Search FAI reports..."
        count={filtered.length}
        countLabel="report"
        onReset={() => { setSearch(''); setStatusFilter(''); setPage(1) }}
      >
        <Select options={STATUS_OPTIONS} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }} className="w-48" />
      </FilterBar>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-text-muted border-b border-border">
                  <th className="pb-2 pr-3 pl-4 font-medium">FAI No</th>
                  <th className="pb-2 pr-3 font-medium">Product</th>
                  <th className="pb-2 pr-3 font-medium">Batch</th>
                  <th className="pb-2 pr-3 font-medium">Customer</th>
                  <th className="pb-2 pr-3 font-medium">Status</th>
                  <th className="pb-2 pr-3 font-medium">Created</th>
                  <th className="pb-2 pr-3 pl-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {paged.map((r) => (
                  <tr key={r.id} className="border-b border-border/50 hover:bg-sidebar-hover/50">
                    <td className="py-2 pr-3 pl-4 font-mono text-text-primary">{r.faiNo}</td>
                    <td className="py-2 pr-3 text-text-primary">{r.productNumber}{r.productName ? ` — ${r.productName}` : ''}</td>
                    <td className="py-2 pr-3 font-mono text-text-muted">{r.batchNumber || '—'}</td>
                    <td className="py-2 pr-3 text-text-muted">{r.customerName || '—'}</td>
                    <td className="py-2 pr-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${statusBadge(r.status)}`}>
                        {r.status ? r.status.replace(/_/g, ' ') : '—'}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-text-muted">{r.createdAt ? new Date(r.createdAt).toLocaleDateString() : '—'}</td>
                    <td className="py-2 pr-3 pl-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => openView(r)} className="p-1.5 rounded hover:bg-sidebar-hover text-text-muted hover:text-text-primary transition-colors" title="View"><Eye size={14} /></button>
                        {can('QUALITY_FAI_REPORT_EDIT') && (!r.status || r.status === 'draft' || r.status?.startsWith('step')) && (
                        <button onClick={() => handleQuickStatus(r, 'submitted')} className="p-1.5 rounded hover:bg-sidebar-hover text-text-muted hover:text-primary transition-colors" title="Submit for approval"><Send size={14} /></button>
                        )}
                        {can('QUALITY_FAI_REPORT_EDIT') && r.status === 'submitted' && (
                        <button onClick={() => handleQuickStatus(r, 'approved')} className="p-1.5 rounded hover:bg-sidebar-hover text-text-muted hover:text-success transition-colors" title="Approve"><CheckCircle size={14} /></button>
                        )}
                        {can('QUALITY_FAI_REPORT_EDIT') && (
                        <button onClick={() => openEdit(r)} className="p-1.5 rounded hover:bg-sidebar-hover text-text-muted hover:text-text-primary transition-colors" title="Edit"><Pencil size={14} /></button>
                        )}
                        <button onClick={() => handleExport(r.id, 'excel')} className="p-1.5 rounded hover:bg-sidebar-hover text-text-muted hover:text-text-primary transition-colors" title="Excel"><FileSpreadsheet size={14} /></button>
                        <button onClick={() => handleExport(r.id, 'pdf')} className="p-1.5 rounded hover:bg-sidebar-hover text-text-muted hover:text-text-primary transition-colors" title="PDF"><FileType size={14} /></button>
                        {can('QUALITY_FAI_REPORT_DELETE') && (
                        <button onClick={() => handleDelete(r.id)} className="p-1.5 rounded hover:bg-sidebar-hover text-red-500 hover:text-red-700 transition-colors" title="Delete"><Trash2 size={14} /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {paged.length === 0 && (
                  <tr><td colSpan={7} className="text-center py-8 text-text-muted">No FAI reports found</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Pagination page={page} total={filtered.length} pageSize={20} onPageChange={setPage} onPageSizeChange={() => {}} />

      <SlidePanel
        open={!!openPanel}
        onClose={() => setOpenPanel(null)}
        title={openPanel === 'create' ? 'New FAI Report' : openPanel === 'edit' ? `Edit ${editingReport?.faiNo}` : `View ${editingReport?.faiNo}`}
        mode={openPanel === 'view' ? undefined : openPanel === 'edit' ? 'edit' : 'create'}
        width="full"
        footer={panelFooter}
      >
        {/* Stepper — NOT inside fieldset, always clickable */}
        <div className="flex items-center mb-6 gap-0 flex-wrap">
          {STEPS.map((label, i) => {
            const isCurrent = step === i
            const isDone = step > i
            const stateCls = isCurrent
              ? 'bg-secondary text-white border-secondary'
              : isDone
                ? 'bg-primary/15 text-primary border-primary/40'
                : 'bg-surface-muted text-text-muted border-border'
            return (
              <div key={i} className="flex items-center">
                <button
                  type="button"
                  onClick={() => setStep(i)}
                  className={`flex items-center gap-2 px-3 py-2 rounded text-xs font-medium transition-colors cursor-pointer border ${stateCls}`}
                >
                  {isDone ? <Check size={14} /> : <span className="w-5 h-5 rounded-full border border-current flex items-center justify-center text-[10px]">{i + 1}</span>}
                  <span className="hidden lg:inline">{label}</span>
                </button>
                {i < STEPS.length - 1 && <ChevronRight size={14} className="mx-1 text-text-muted" />}
              </div>
            )
          })}
        </div>

        {/* Step 0: Form 1 */}
        {step === 0 && (
          <div className="space-y-4">
            <SectionBox title="Part Information">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Product Number *</label>
                  <SearchableSelect options={productOptions} value={form.productNumber} onChange={handleProductSelect} placeholder="Search product..." disabled={isView} entity="product" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Product Name</label>
                  <Input value={form.productName} onChange={(e) => setForm((f) => ({ ...f, productName: e.target.value }))} disabled={isView} placeholder="Auto-filled from product" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Batch</label>
                  {batchOptions.length > 0 ? (
                    <SearchableSelect options={batchOptions} value={form.batchNumber || ''} onChange={handleBatchSelect} placeholder={form.productNumber ? 'Search batch...' : 'Select product first'} disabled={isView} entity="batch" />
                  ) : (
                    <Input value={form.batchNumber} onChange={(e) => setForm((f) => ({ ...f, batchNumber: e.target.value }))} disabled={isView} placeholder={form.productNumber ? 'No batches for this product' : 'Select product first'} />
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Serial Number</label>
                  <Input value={form.serialNumber} onChange={(e) => setForm((f) => ({ ...f, serialNumber: e.target.value }))} disabled={isView} placeholder={!form.productNumber ? 'Select product first' : !form.batchNumber ? 'Select batch first' : 'Enter serial number'} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">FAI Identifier</label>
                  <Input value={form.fairIdentifier} onChange={(e) => setForm((f) => ({ ...f, fairIdentifier: e.target.value }))} disabled={isView} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Product Revision</label>
                  <Input value={form.productRevision} disabled placeholder="Auto-filled from product" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Drawing Number</label>
                  <Input value={form.drawingNumber} disabled placeholder="Auto-filled from product" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Drawing Rev</label>
                  <Input value={form.drawingRev} disabled placeholder="Auto-filled from product" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Cross Ref ECO</label>
                  <Input value={form.crossRefEco} onChange={(e) => setForm((f) => ({ ...f, crossRefEco: e.target.value }))} disabled={isView} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Manufacturing Org</label>
                  <Input value={form.manufacturingOrg} onChange={(e) => setForm((f) => ({ ...f, manufacturingOrg: e.target.value }))} disabled={isView} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">PO Number</label>
                  <Input value={form.poNumber} onChange={(e) => setForm((f) => ({ ...f, poNumber: e.target.value }))} disabled={isView} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Detail / Assembly</label>
                  <Select options={[{ value: '', label: 'Select...' }, ...DETAIL_ASSY_OPTIONS]} value={form.detailAssyFai} onChange={(e) => setForm((f) => ({ ...f, detailAssyFai: e.target.value }))} disabled={isView} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Status</label>
                  <Select options={FORM_STATUS_OPTIONS} value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))} disabled={isView} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Material Type</label>
                  <Input value={form.materialType} onChange={(e) => setForm((f) => ({ ...f, materialType: e.target.value }))} disabled={isView} />
                </div>
              </div>
            </SectionBox>

            <SectionBox title="Customer & Program">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Customer Name</label>
                  <Select options={[{ value: '', label: 'Select customer...' }, ...customerOptions]} value={form.customerName} onChange={(e) => setForm((f) => ({ ...f, customerName: e.target.value }))} disabled={isView} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Reason for FAI</label>
                  <Input value={form.reasonForFai} onChange={(e) => setForm((f) => ({ ...f, reasonForFai: e.target.value }))} disabled={isView} />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-text-secondary mb-1">Program / Project</label>
                  <Input value={form.programProject} onChange={(e) => setForm((f) => ({ ...f, programProject: e.target.value }))} disabled={isView} />
                </div>
              </div>
            </SectionBox>

            <SectionBox title="Index of Part Numbers (Form 1 — Section 2)">
              <p className="text-xs text-text-muted mb-2">Auto-populated from product BOM. Part Number &amp; Part Name are read-only.</p>
              <div className="space-y-2">
                <div className="grid grid-cols-12 gap-2 text-[10px] font-semibold uppercase text-text-muted">
                  <div className="col-span-1">Idx</div>
                  <div className="col-span-2">Part Number</div>
                  <div className="col-span-2">Part Name</div>
                  <div className="col-span-2">Serial No</div>
                  <div className="col-span-2">FAI ID</div>
                  <div className="col-span-2">Comments</div>
                  <div className="col-span-1"></div>
                </div>
                {indexParts.map((p, i) => (
                  <div key={i} className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-1 text-xs text-text-muted">{p.indexNo}</div>
                    <div className="col-span-2"><Input value={p.partNumber || ''} disabled placeholder="From BOM" /></div>
                    <div className="col-span-2"><Input value={p.partName || ''} disabled placeholder="From BOM" /></div>
                    <div className="col-span-2"><Input value={p.serialNumber || ''} onChange={(e) => { const copy = [...indexParts]; copy[i] = { ...copy[i], serialNumber: e.target.value }; setIndexParts(copy) }} disabled={isView} /></div>
                    <div className="col-span-2"><Input value={p.fairIdentifier || ''} onChange={(e) => { const copy = [...indexParts]; copy[i] = { ...copy[i], fairIdentifier: e.target.value }; setIndexParts(copy) }} disabled={isView} /></div>
                    <div className="col-span-2"><Input value={p.comments || ''} onChange={(e) => { const copy = [...indexParts]; copy[i] = { ...copy[i], comments: e.target.value }; setIndexParts(copy) }} disabled={isView} /></div>
                    <div className="col-span-1"></div>
                  </div>
                ))}
                {indexParts.length === 0 && <p className="text-xs text-text-muted text-center py-4">No parts loaded. Select a product above to auto-populate from BOM.</p>}
              </div>
            </SectionBox>

            <SectionBox title="Signatures">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Prepared By</label>
                  <Input value={form.preparedByName} onChange={(e) => setForm((f) => ({ ...f, preparedByName: e.target.value }))} disabled={isView} />
                  <label className="block text-xs font-medium text-text-secondary mb-1 mt-2">Date</label>
                  <Input type="date" value={form.preparedByDate} onChange={(e) => setForm((f) => ({ ...f, preparedByDate: e.target.value }))} disabled={isView} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Reviewed By</label>
                  <Input value={form.reviewedByName} onChange={(e) => setForm((f) => ({ ...f, reviewedByName: e.target.value }))} disabled={isView} />
                  <label className="block text-xs font-medium text-text-secondary mb-1 mt-2">Date</label>
                  <Input type="date" value={form.reviewedByDate} onChange={(e) => setForm((f) => ({ ...f, reviewedByDate: e.target.value }))} disabled={isView} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Customer Approved</label>
                  <Input value={form.customerApprovedName} onChange={(e) => setForm((f) => ({ ...f, customerApprovedName: e.target.value }))} disabled={isView} />
                  <label className="block text-xs font-medium text-text-secondary mb-1 mt-2">Date</label>
                  <Input type="date" value={form.customerApprovedDate} onChange={(e) => setForm((f) => ({ ...f, customerApprovedDate: e.target.value }))} disabled={isView} />
                </div>
              </div>
            </SectionBox>
          </div>
        )}

        {/* Step 1: Form 2 */}
        {step === 1 && (
          <div className="space-y-4">
            <SectionBox title="Material & Process Accountability (Form 2)">
              <div className="space-y-2">
                <div className="grid grid-cols-12 gap-2 text-[10px] font-semibold uppercase text-text-muted">
                  <div className="col-span-1">#</div>
                  <div className="col-span-3">Material / Process</div>
                  <div className="col-span-2">Spec Rev</div>
                  <div className="col-span-2">Supplier</div>
                  <div className="col-span-1">Code</div>
                  <div className="col-span-2">Cert of Conformance</div>
                  <div className="col-span-1">Test Req</div>
                </div>
                {materialProcesses.map((m, i) => (
                  <div key={i} className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-1 text-xs text-text-muted">{m.lineNo}</div>
                    <div className="col-span-3"><Input value={m.materialProcessName || ''} onChange={(e) => { const copy = [...materialProcesses]; copy[i] = { ...copy[i], materialProcessName: e.target.value }; setMaterialProcesses(copy) }} disabled={isView} /></div>
                    <div className="col-span-2"><Input value={m.specRevNumber || ''} onChange={(e) => { const copy = [...materialProcesses]; copy[i] = { ...copy[i], specRevNumber: e.target.value }; setMaterialProcesses(copy) }} disabled={isView} /></div>
                    <div className="col-span-2"><Input value={m.supplierName || ''} onChange={(e) => { const copy = [...materialProcesses]; copy[i] = { ...copy[i], supplierName: e.target.value }; setMaterialProcesses(copy) }} disabled={isView} /></div>
                    <div className="col-span-1"><Input value={m.supplierCode || ''} onChange={(e) => { const copy = [...materialProcesses]; copy[i] = { ...copy[i], supplierCode: e.target.value }; setMaterialProcesses(copy) }} disabled={isView} /></div>
                    <div className="col-span-2"><Input value={m.certOfConformanceNo || ''} onChange={(e) => { const copy = [...materialProcesses]; copy[i] = { ...copy[i], certOfConformanceNo: e.target.value }; setMaterialProcesses(copy) }} disabled={isView} /></div>
                    <div className="col-span-1 flex items-center justify-center">
                      <input type="checkbox" checked={!!m.functionalTestReq} onChange={(e) => { const copy = [...materialProcesses]; copy[i] = { ...copy[i], functionalTestReq: e.target.checked }; setMaterialProcesses(copy) }} disabled={isView} className="rounded" />
                    </div>
                    <div className="col-span-1">
                      {!isView && <button onClick={() => setMaterialProcesses(materialProcesses.filter((_, j) => j !== i))} className="p-1 text-red-500 hover:text-red-700"><X size={14} /></button>}
                    </div>
                  </div>
                ))}
                {!isView && (
                  <Button variant="secondary" onClick={() => setMaterialProcesses([...materialProcesses, makeMaterialProcess(materialProcesses.length + 1)])} className="mt-2 text-xs">
                    + Add Row
                  </Button>
                )}
              </div>
            </SectionBox>
          </div>
        )}

        {/* Step 2: Form 3 */}
        {step === 2 && (
          <div className="space-y-4">
            <SectionBox title="Characteristic Accountability (Form 3)">
              {characteristicGroups.length === 0 && isView ? (
                <p className="text-xs text-text-muted py-6 text-center">No characteristics recorded.</p>
              ) : (
                <div className="overflow-x-auto border border-border rounded-lg">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-surface-muted border-b border-border">
                        <th rowSpan={2} className="px-2 py-2 text-left font-medium text-text-muted">Char No</th>
                        <th rowSpan={2} className="px-2 py-2 text-left font-medium text-text-muted">Reference / Location</th>
                        <th rowSpan={2} className="px-2 py-2 text-left font-medium text-text-muted">Designator</th>
                        <th rowSpan={2} className="px-2 py-2 text-left font-medium text-text-muted">Engineering Req</th>
                        <th rowSpan={2} className="px-2 py-2 text-left font-medium text-text-muted">Lower Tol</th>
                        <th rowSpan={2} className="px-2 py-2 text-left font-medium text-text-muted">Upper Tol</th>
                        {serialColumns.map((column) => (
                          <th key={`serial-${column.key}`} colSpan={2} className="px-2 py-2 text-center font-medium text-text-muted border-l border-border whitespace-nowrap">{column.label}</th>
                        ))}
                        <th rowSpan={2} className="px-2 py-2 text-left font-medium text-text-muted">Method</th>
                        {!isView && <th rowSpan={2} aria-hidden="true" />}
                      </tr>
                      <tr className="bg-surface-muted border-b border-border">
                        {serialColumns.flatMap((column) => [
                          <th key={`actual-${column.key}`} className="px-2 py-2 text-left font-medium text-text-muted border-l border-border whitespace-nowrap">Actual Data</th>,
                          <th key={`result-${column.key}`} className="px-2 py-2 text-left font-medium text-text-muted whitespace-nowrap">Result</th>,
                        ])}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {characteristicGroups.map((group) => (
                        <tr key={group.key} className="hover:bg-sidebar-hover transition-colors">
                          <td className="px-2 py-2 text-text-muted">{group.charNo}</td>
                          <td className="px-1 py-1.5 min-w-[140px]"><Input className="h-8 text-xs" value={group.referenceLocation || ''} onChange={(e) => updateCharacteristicField(group.key, 'referenceLocation', e.target.value)} disabled={isView} /></td>
                          <td className="px-1 py-1.5 min-w-[150px]"><Input className="h-8 text-xs" value={group.characteristicDesignator || ''} onChange={(e) => updateCharacteristicField(group.key, 'characteristicDesignator', e.target.value)} disabled={isView} /></td>
                          <td className="px-1 py-1.5 min-w-[130px]"><Input className="h-8 text-xs" value={group.engineeringRequirement || ''} onChange={(e) => updateCharacteristicField(group.key, 'engineeringRequirement', e.target.value)} disabled={isView} /></td>
                          <td className="px-1 py-1.5 min-w-[90px]"><Input className="h-8 text-xs" value={group.lowerTol || ''} onChange={(e) => updateCharacteristicField(group.key, 'lowerTol', e.target.value)} disabled={isView} /></td>
                          <td className="px-1 py-1.5 min-w-[90px]"><Input className="h-8 text-xs" value={group.upperTol || ''} onChange={(e) => updateCharacteristicField(group.key, 'upperTol', e.target.value)} disabled={isView} /></td>
                          {serialColumns.map((column) => {
                            const row = group.rows.find((r) => (r.serialNumber || '') === column.key)
                            return (
                              <Fragment key={`serial-cell-${column.key}`}>
                                <td className="px-1 py-1.5 min-w-[120px] border-l border-border">
                                  <Input className="h-8 text-xs" value={row?.actualData || ''} onChange={(e) => updateCharacteristicCell(group.key, column.key, 'actualData', e.target.value)} disabled={isView} />
                                </td>
                                <td className="px-1 py-1.5 min-w-[100px]">
                                  <Select className="h-8 text-xs" options={RESULT_OPTIONS} value={row?.result || ''} onChange={(e) => updateCharacteristicCell(group.key, column.key, 'result', e.target.value)} disabled={isView} />
                                </td>
                              </Fragment>
                            )
                          })}
                          <td className="px-1 py-1.5 min-w-[130px]"><Input className="h-8 text-xs" value={group.inspectionMethod || ''} onChange={(e) => updateCharacteristicField(group.key, 'inspectionMethod', e.target.value)} disabled={isView} /></td>
                          {!isView && (
                            <td className="px-1 py-1.5 text-center">
                              <button type="button" onClick={() => removeCharacteristicGroup(group.key)} className="p-1 text-red-500 hover:text-red-700" title="Delete row">
                                <X size={14} />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                      {characteristicGroups.length === 0 && (
                        <tr>
                          <td colSpan={7 + serialColumns.length * 2 + (isView ? 0 : 1)} className="text-center py-6 text-text-muted">No characteristics added</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
              {!isView && (
                <div className="mt-3 flex items-center gap-3">
                  {serialOptions.length > 0 ? (
                    <div className="w-80">
                      <SearchableSelect options={serialOptions} value="" onChange={handleSerialSelect} placeholder="Select final tested serial to fetch characteristics..." entity="serial" />
                    </div>
                  ) : (
                    <span className="text-xs text-text-muted">{!form.productNumber ? 'Select a product in Form 1 to load tested serials' : !form.batchNumber ? 'Select a batch in Form 1 to load tested serials' : 'No tested serials found for this batch'}</span>
                  )}
                  <Button variant="secondary" onClick={addCharacteristicRow} className="text-xs">
                    + Add Row
                  </Button>
                </div>
              )}
            </SectionBox>
          </div>
        )}

        {/* Previous / Next navigation inside panel body */}
        <div className="flex items-center justify-between mt-6 pt-4 border-t border-border">
          <div>
            {step > 0 && !isView && (
              <Button variant="secondary" onClick={() => setStep(step - 1)}>&larr; Previous</Button>
            )}
          </div>
          <div>
            {step < 2 && !isView && (
              <Button variant="primary" onClick={() => setStep(step + 1)}>Next Step &rarr;</Button>
            )}
          </div>
        </div>
      </SlidePanel>
    </div>
  )
}
