'use client'

import { useState, useMemo, useEffect } from 'react'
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
import { exportFaiReportExcel, exportFaiReportPdf, getFaiTestedSerials, type FaiTestedSerial } from '@/lib/api'
import { toast } from '@/components/ui/Toast'
import { confirmDialog } from '@/components/ui/ConfirmDialog'
import type { FAIReport, FAIIndexPart, FAIMaterialProcess, FAILine } from '@/types'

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

function makeCharacteristic(charNo: string | number): FAILine {
  return { charNo, referenceLocation: null, characteristicDesignator: null, engineeringRequirement: null, upperTol: null, lowerTol: null, actualData: null, result: null, inspectionMethod: null }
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

  // Load tested serials (Final + In-process) for the selected product
  useEffect(() => {
    if (!openPanel || !form.productNumber || !form.batchNumber) { setTestedSerials([]); return }
    let cancelled = false
    getFaiTestedSerials(form.productNumber, form.batchNumber)
      .then((s) => { if (!cancelled) setTestedSerials(s) })
      .catch(() => { if (!cancelled) setTestedSerials([]) })
    return () => { cancelled = true }
  }, [form.productNumber, form.batchNumber, openPanel])

  const serialOptions = testedSerials.map((s) => ({ value: s.serialNumber, label: `${s.serialNumber} (${s.sources.join(', ')})` }))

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
    const rows: FAILine[] = entry.readings.map((r) => ({
      charNo: serial,
      referenceLocation: r.balloonNo,
      characteristicDesignator: r.zone,
      engineeringRequirement: r.characteristic,
      upperTol: r.tolUpper,
      lowerTol: r.tolLower,
      actualData: r.actualValue,
      result: r.result ? r.result.toLowerCase() : null,
      inspectionMethod: r.instrumentRequired,
    }))
    setCharacteristics((prev) => {
      const existing = new Set(prev.map((c) => `${c.charNo}|${c.referenceLocation}|${c.characteristicDesignator}`))
      const fresh = rows.filter((r) => !existing.has(`${r.charNo}|${r.referenceLocation}|${r.characteristicDesignator}`))
      return [...prev, ...fresh]
    })
    setForm((f) => ({ ...f, serialNumber: serial }))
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
      const blob = type === 'excel' ? await exportFaiReportExcel(id) : await exportFaiReportPdf(id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url; a.download = `FAI-Report.${type === 'excel' ? 'xlsx' : 'pdf'}`; a.click()
      URL.revokeObjectURL(url)
      toast.success(`Exported as ${type.toUpperCase()}`)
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
              <div className="space-y-2">
                <div className="grid grid-cols-[repeat(12,minmax(0,1fr))_28px] gap-1 text-[10px] font-semibold uppercase text-text-muted">
                  <div className="col-span-1">Char</div>
                  <div className="col-span-2">Reference / Location</div>
                  <div className="col-span-1">Designator</div>
                  <div className="col-span-2">Engineering Req</div>
                  <div className="col-span-1">Upper Tol</div>
                  <div className="col-span-1">Lower Tol</div>
                  <div className="col-span-2">Actual Data</div>
                  <div className="col-span-1">Result</div>
                  <div className="col-span-1">Method</div>
                  <div aria-hidden="true" />
                </div>
                {characteristics.map((c, i) => (
                  <div key={i} className="grid grid-cols-[repeat(12,minmax(0,1fr))_28px] gap-1 items-center">
                    <div className="col-span-1 text-xs text-text-muted">{c.charNo}</div>
                    <div className="col-span-2"><Input value={c.referenceLocation || ''} onChange={(e) => { const copy = [...characteristics]; copy[i] = { ...copy[i], referenceLocation: e.target.value }; setCharacteristics(copy) }} disabled={isView} /></div>
                    <div className="col-span-1"><Input value={c.characteristicDesignator || ''} onChange={(e) => { const copy = [...characteristics]; copy[i] = { ...copy[i], characteristicDesignator: e.target.value }; setCharacteristics(copy) }} disabled={isView} /></div>
                    <div className="col-span-2"><Input value={c.engineeringRequirement || ''} onChange={(e) => { const copy = [...characteristics]; copy[i] = { ...copy[i], engineeringRequirement: e.target.value }; setCharacteristics(copy) }} disabled={isView} /></div>
                    <div className="col-span-1"><Input value={c.upperTol || ''} onChange={(e) => { const copy = [...characteristics]; copy[i] = { ...copy[i], upperTol: e.target.value }; setCharacteristics(copy) }} disabled={isView} /></div>
                    <div className="col-span-1"><Input value={c.lowerTol || ''} onChange={(e) => { const copy = [...characteristics]; copy[i] = { ...copy[i], lowerTol: e.target.value }; setCharacteristics(copy) }} disabled={isView} /></div>
                    <div className="col-span-2"><Input value={c.actualData || ''} onChange={(e) => { const copy = [...characteristics]; copy[i] = { ...copy[i], actualData: e.target.value }; setCharacteristics(copy) }} disabled={isView} /></div>
                    <div className="col-span-1">
                      <Select options={RESULT_OPTIONS} value={c.result || ''} onChange={(e) => { const copy = [...characteristics]; copy[i] = { ...copy[i], result: e.target.value }; setCharacteristics(copy) }} disabled={isView} />
                    </div>
                    <div className="col-span-1"><Input value={c.inspectionMethod || ''} onChange={(e) => { const copy = [...characteristics]; copy[i] = { ...copy[i], inspectionMethod: e.target.value }; setCharacteristics(copy) }} disabled={isView} /></div>
                    <div className="flex justify-center">
                      {!isView && (
                        <button
                          type="button"
                          onClick={() => setCharacteristics(characteristics.filter((_, idx) => idx !== i))}
                          className="p-1 text-red-500 hover:text-red-700"
                          title="Delete row"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {!isView && (
                  <div className="mt-2 flex items-center gap-3">
                    {serialOptions.length > 0 ? (
                      <div className="w-80">
                        <SearchableSelect options={serialOptions} value="" onChange={handleSerialSelect} placeholder="Select tested serial to fetch characteristics..." entity="serial" />
                      </div>
                    ) : (
                      <span className="text-xs text-text-muted">{!form.productNumber ? 'Select a product in Form 1 to load tested serials' : !form.batchNumber ? 'Select a batch in Form 1 to load tested serials' : 'No tested serials found for this batch'}</span>
                    )}
                    <Button variant="secondary" onClick={() => setCharacteristics([...characteristics, makeCharacteristic(characteristics.length + 1)])} className="text-xs">
                      + Add Row
                    </Button>
                  </div>
                )}
              </div>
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
