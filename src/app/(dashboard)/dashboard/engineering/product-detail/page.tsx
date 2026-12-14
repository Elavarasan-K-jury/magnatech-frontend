'use client'

import { docNoFooterHtml } from '@/lib/documentSeries'

import { useState, useMemo, useEffect, Fragment } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { UnitSelect } from '@/components/ui/UnitSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useSalesStore } from '@/store/salesStore'
import { useAuthStore } from '@/store/authStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { uploadFile } from '@/lib/api'
import { Eye, Plus, Pencil, Trash2, CheckCircle2, ChevronDown, Upload, X, FileText, Printer, RotateCcw } from 'lucide-react'
import { toast } from '@/components/ui/Toast'
import { inDateRange, resolveFileUrl } from '@/lib/utils'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { getCompany } from '@/lib/api'
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal'
import { confirmDialog } from '@/components/ui/ConfirmDialog'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'
import type { Company, ProductDetail } from '@/types'

interface FormData {
  productNo: string; internalPn: string; name: string; unit: string; revision: string; drawingNo: string
  drawingRevision: string; processSheet: string; processSheetRevision: string
  approvalStatus: string; sourceOrderNumber: string; sourceCustomer: string
  drawingFileUrl: string; drawingFileName: string; processSheetFileUrl: string; processSheetFileName: string
  rmWeight: string; finishedGoodsWeight: string; scrapWeight: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  productNo: '', internalPn: '', name: '', unit: 'pcs', revision: '', drawingNo: '',
  drawingRevision: '', processSheet: '', processSheetRevision: '',
  approvalStatus: 'Pending', sourceOrderNumber: '', sourceCustomer: '',
  drawingFileUrl: '', drawingFileName: '', processSheetFileUrl: '', processSheetFileName: '',
  rmWeight: '', finishedGoodsWeight: '', scrapWeight: '',
}

const approvalStatusOpts = [
  { value: 'Pending', label: 'Pending' },
  { value: 'Approved', label: 'Approved' },
]

function errorMessage(err: unknown, fallback: string) {
  const error = err as { response?: { data?: { message?: string } }; message?: string }
  return error?.response?.data?.message || error?.message || fallback
}

export default function ProductDetailPage() {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const { products, addProduct, updateProduct, activateProduct, deleteProduct, fetchProducts } = useEngineeringStore()
  const { quotations, fetchQuotations } = useSalesStore()
  const [companyData, setCompanyData] = useState<Company | null>(null)
  useEffect(() => {
    fetchProducts()
    fetchQuotations()
    getCompany().then((c) => setCompanyData(c)).catch(() => {})
  }, [])
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [approvalFilter, setApprovalFilter] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [viewItem, setViewItem] = useState<ProductDetail | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [isAddRevision, setIsAddRevision] = useState(false)
  const del = useDeleteConfirmation({ service: 'engineering', model: 'product', recordName: '', recordType: 'Product' })
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [fileError, setFileError] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [activeTab, setActiveTab] = useState<'received' | 'not_received' | 'all'>('received')
  const [saving, setSaving] = useState(false)

  const orderReceivedProductIds = useMemo(() => {
    const receivedNos = new Set<string>()
    const receivedIds = new Set<string>()
    quotations.forEach((q) => {
      (q.lines || []).forEach((l) => {
        if (l.orderReceived === true && l.productId) {
          receivedIds.add(l.productId)
        }
      })
    })
    products.forEach((p) => {
      if (receivedIds.has(p.id)) receivedNos.add(p.productNo)
    })
    receivedNos.forEach((no) => {
      products.filter((p) => p.productNo === no).forEach((p) => receivedIds.add(p.id))
    })
    return receivedIds
  }, [quotations, products])

async function handleFile(key: 'drawing' | 'processSheet', file: File) {
    setFileError('')
    try {
      const up = await uploadFile(file)
      setVal(key === 'drawing' ? 'drawingFileUrl' : 'processSheetFileUrl', up.url)
      setVal(key === 'drawing' ? 'drawingFileName' : 'processSheetFileName', up.originalName)
    } catch {
      setFileError(`Failed to upload ${key === 'drawing' ? 'drawing' : 'process sheet'}. Please try again.`)
    }
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return products.filter(
      (p) => {
        const matchesTab = activeTab === 'all'
          ? true
          : activeTab === 'received'
            ? orderReceivedProductIds.has(p.id)
            : !orderReceivedProductIds.has(p.id)
        return matchesTab &&
          inDateRange(p.createdAt, dateFrom, dateTo) &&
          (!approvalFilter || p.approvalStatus === approvalFilter) &&
          (!q ||
            p.productNo.toLowerCase().includes(q) ||
            (p.internalPn || '').toLowerCase().includes(q) ||
            p.name.toLowerCase().includes(q) ||
            (p.drawingNo || '').toLowerCase().includes(q) ||
            (p.processSheet || '').toLowerCase().includes(q))
      }
    )
  }, [products, search, dateFrom, dateTo, approvalFilter, activeTab, orderReceivedProductIds])

  const groups = useMemo(() => {
    const map = new Map<string, ProductDetail[]>()
    for (const p of filtered) {
      map.set(p.productNo, [...(map.get(p.productNo) || []), p])
    }
    return [...map.entries()].map(([productNo, items]) => ({
      productNo,
      items: [...items].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    }))
  }, [filtered])

  const safePage = Math.min(page, Math.max(1, Math.ceil(groups.length / pageSize)))
  const pagedGroups = groups.slice((safePage - 1) * pageSize, safePage * pageSize)

  function toggleGroup(key: string) {
    setExpandedKeys((prev) => {
      const n = new Set(prev)
      if (n.has(key)) n.delete(key); else n.add(key)
      return n
    })
  }

  function validate(): Errors {
    const e: Errors = {}
    if (!form.productNo.trim()) e.productNo = 'Product No is required'
    if (!form.name.trim()) e.name = 'Name is required'
    if (!form.unit.trim()) e.unit = 'Unit is required'
    if (isAddRevision && !form.revision.trim()) e.revision = 'Revision is required for a new revision'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setViewItem(null)
    setIsAddRevision(false)
    setMode('create')
    setShowForm(true)
  }

  function nextRevision(rev: string | null | undefined): string {
    const r = (rev || '').trim()
    if (!r) return 'A'
    const letter = r.match(/^[A-Za-z]$/)
    if (letter) return r.toUpperCase() === 'Z' ? 'AA' : String.fromCharCode(r.toUpperCase().charCodeAt(0) + 1)
    const numbered = r.match(/^(.*?)(\d+)$/)
    if (numbered) return numbered[1] + String(parseInt(numbered[2], 10) + 1).padStart(numbered[2].length, '0')
    return ''
  }

  function openAddRevision(item: ProductDetail) {
    setForm({
      productNo: item.productNo, internalPn: item.internalPn || '', name: item.name, unit: item.unit || 'pcs', revision: nextRevision(item.revision),
      drawingNo: item.drawingNo || '', drawingRevision: item.drawingRevision || '',
      processSheet: item.processSheet || '', processSheetRevision: item.processSheetRevision || '',
      approvalStatus: 'Pending', sourceOrderNumber: '', sourceCustomer: '',
      drawingFileUrl: item.drawingFileUrl || '', drawingFileName: item.drawingFileName || '',
      processSheetFileUrl: item.processSheetFileUrl || '', processSheetFileName: item.processSheetFileName || '',
      rmWeight: item.rmWeight != null ? String(item.rmWeight) : '',
      finishedGoodsWeight: item.finishedGoodsWeight != null ? String(item.finishedGoodsWeight) : '',
      scrapWeight: item.scrapWeight != null ? String(item.scrapWeight) : '',
    })
    setErrors({})
    setEditId(null)
    setViewItem(null)
    setIsAddRevision(true)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(item: ProductDetail) {
    setForm({
      productNo: item.productNo, internalPn: item.internalPn || '', name: item.name, unit: item.unit || 'pcs', revision: item.revision || '',
      drawingNo: item.drawingNo || '', drawingRevision: item.drawingRevision || '',
      processSheet: item.processSheet || '', processSheetRevision: item.processSheetRevision || '',
      approvalStatus: item.approvalStatus || 'Pending', sourceOrderNumber: item.sourceOrderNumber || '', sourceCustomer: item.sourceCustomer || '',
      drawingFileUrl: item.drawingFileUrl || '', drawingFileName: item.drawingFileName || '',
      processSheetFileUrl: item.processSheetFileUrl || '', processSheetFileName: item.processSheetFileName || '',
      rmWeight: item.rmWeight != null ? String(item.rmWeight) : '',
      finishedGoodsWeight: item.finishedGoodsWeight != null ? String(item.finishedGoodsWeight) : '',
      scrapWeight: item.scrapWeight != null ? String(item.scrapWeight) : '',
    })
    setErrors({})
    setEditId(item.id)
    setViewItem(null)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: ProductDetail) {
    setForm({
      productNo: item.productNo, internalPn: item.internalPn || '', name: item.name, unit: item.unit || 'pcs', revision: item.revision || '',
      drawingNo: item.drawingNo || '', drawingRevision: item.drawingRevision || '',
      processSheet: item.processSheet || '', processSheetRevision: item.processSheetRevision || '',
      approvalStatus: item.approvalStatus || 'Pending', sourceOrderNumber: item.sourceOrderNumber || '', sourceCustomer: item.sourceCustomer || '',
      drawingFileUrl: item.drawingFileUrl || '', drawingFileName: item.drawingFileName || '',
      processSheetFileUrl: item.processSheetFileUrl || '', processSheetFileName: item.processSheetFileName || '',
      rmWeight: item.rmWeight != null ? String(item.rmWeight) : '',
      finishedGoodsWeight: item.finishedGoodsWeight != null ? String(item.finishedGoodsWeight) : '',
      scrapWeight: item.scrapWeight != null ? String(item.scrapWeight) : '',
    })
    setErrors({})
    setEditId(item.id)
    setViewItem(item)
    setMode('view')
    setShowForm(true)

  }

  async function handleApprove() {
    if (!viewItem) return
    try {
      await updateProduct(viewItem.id, { approvalStatus: 'Approved' })
      await fetchProducts()
      setForm((prev) => ({ ...prev, approvalStatus: 'Approved' }))
      setViewItem((prev) => (prev ? { ...prev, approvalStatus: 'Approved' } : prev))
      toast.success('Product approved')
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to approve product'))
    }
  }

  async function handleActivate(item: ProductDetail) {
    const ok = await confirmDialog.ask({
      title: 'Activate Revision',
      message: `Are you sure you want to activate revision ${item.revision || '-'} of ${item.productNo}? The currently active revision will be set inactive and closed. You can switch back at any time.`,
      confirmLabel: 'Activate',
      cancelLabel: 'Cancel',
    })
    if (!ok) return
    try {
      await activateProduct(item.id)
      await fetchProducts()
      toast.success(`Revision ${item.revision || '-'} activated — the previously active revision is now inactive`)
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to activate revision'))
    }
  }
  function handlePrint() {
    const c = companyData
    const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'
    const fmtWt = (v: number | null | undefined) => v != null ? `${v} kg` : '-'
    const logoTag = c?.logoUrl ? `<img src="${resolveFileUrl(c.logoUrl)}" alt="Logo" style="height:48px;object-fit:contain;margin-right:12px" />` : ''

    const rows = groups.flatMap((g) =>
      g.items.map((item) => `
        <tr class="border-b border-gray-200">
          <td class="px-3 py-2 font-medium text-gray-900">${g.productNo}</td>
          <td class="px-3 py-2 text-gray-700">${item.internalPn || '-'}</td>
          <td class="px-3 py-2 text-gray-700">${item.name}</td>
          <td class="px-3 py-2 text-gray-700">${item.unit || '-'}</td>
          <td class="px-3 py-2 text-gray-700">Rev ${item.revision || '-'}</td>
          <td class="px-3 py-2 text-gray-700">${item.drawingNo || '-'}</td>
          <td class="px-3 py-2 text-gray-700">${item.drawingRevision || '-'}</td>
          <td class="px-3 py-2 text-gray-700">${item.processSheet || '-'}</td>
          <td class="px-3 py-2 text-gray-700">${item.processSheetRevision || '-'}</td>
          <td class="px-3 py-2 text-gray-700">${fmtWt(item.rmWeight)}</td>
          <td class="px-3 py-2 text-gray-700">${fmtWt(item.finishedGoodsWeight)}</td>
          <td class="px-3 py-2 text-gray-700">${fmtWt(item.scrapWeight)}</td>
          <td class="px-3 py-2">
            <span class="inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium ${item.approvalStatus === 'Approved' ? 'bg-green-100 text-green-700' : item.approvalStatus === 'Closed' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'}">${item.approvalStatus || 'Pending'}</span>
          </td>
          <td class="px-3 py-2">
            <span class="inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium ${item.status === 'Inactive' ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}">${item.status || 'Active'}</span>
          </td>
          <td class="px-3 py-2 text-gray-500 whitespace-nowrap">${fmtDate(item.createdAt)}</td>
        </tr>
      `).join('')
    ).join('')

    const printHtml = `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<title>Product Detail Report</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Segoe UI', system-ui, sans-serif; font-size: 11px; color: #1a1a2e; background: #fff; padding: 24px; }
  @page { size: A4 landscape; margin: 12mm; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; padding-bottom: 12px; border-bottom: 2px solid #b8860b; }
  .company { font-size: 18px; font-weight: 700; color: #0f172a; }
  .company-sub { font-size: 10px; color: #64748b; margin-top: 2px; }
  .report-title { text-align: right; }
  .report-title h1 { font-size: 16px; font-weight: 700; color: #0f172a; }
  .report-title p { font-size: 10px; color: #64748b; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; }
  th { background: #0f172a; color: #fff; padding: 6px 10px; text-align: left; font-weight: 600; font-size: 10px; text-transform: uppercase; letter-spacing: 0.3px; }
  td { padding: 5px 10px; font-size: 10px; }
  tr:nth-child(even) { background: #f8fafc; }
  .footer { margin-top: 20px; padding-top: 8px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; font-size: 9px; color: #94a3b8; }
  @media print { body { padding: 0; } .no-print { display: none !important; } }
</style>
</head><body>
  <div class="no-print" style="text-align:right;margin-bottom:12px">
    <button onclick="window.print()" style="background:#0f172a;color:#fff;border:none;padding:8px 20px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600">Print / Save PDF</button>
    <button onclick="window.close()" style="background:#e2e8f0;color:#0f172a;border:none;padding:8px 20px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600;margin-left:8px">Close</button>
  </div>
    <div class="header">
    <div style="display:flex;align-items:center">
      ${logoTag}
      <div>
        <div class="company">${c?.name || 'ERP'}</div>
        <div class="company-sub">${c?.address || ''}${c?.pincode ? ' - ' + c.pincode : ''}</div>
        <div class="company-sub">${c?.state || ''}${c?.country ? ', ' + c.country : ''}</div>
        <div class="company-sub">GSTIN: ${c?.gstNumber || '-'} | Phone: ${c?.phone || '-'}</div>
      </div>
    </div>
    <div class="report-title">
      <h1>Product Detail Report</h1>
      <p>Generated: ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
      <p>Total: ${filtered.length} record${filtered.length !== 1 ? 's' : ''}</p>
    </div>
  </div>
  <table>
    <thead><tr>
      <th>Product No</th><th>Internal P/N</th><th>Product Name</th><th>Unit</th><th>Revision</th><th>Drawing No</th><th>Drawing Rev</th><th>Process Sheet</th><th>PS Rev</th><th>RM Weight</th><th>FG Weight</th><th>Scrap Weight</th><th>Approval</th><th>Status</th><th>Created</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="footer">
    <span>Product Detail Report — ${c?.name || 'ERP'}</span>
    <span>Page 1 of 1</span>
  </div>
${docNoFooterHtml('engineering.product_detail')}</body></html>`

    const w = window.open('', '_blank')
    if (w) { w.document.write(printHtml); w.document.close() }
  }

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      const payload = {
        ...form,
        rmWeight: form.rmWeight ? parseFloat(form.rmWeight) : null,
        finishedGoodsWeight: form.finishedGoodsWeight ? parseFloat(form.finishedGoodsWeight) : null,
        scrapWeight: form.scrapWeight ? parseFloat(form.scrapWeight) : null,
      }
      if (editId) {
        await updateProduct(editId, payload)
      } else {
        await addProduct({ ...payload, status: 'Active' })
      }
      await fetchProducts()
      toast.success(editId ? 'Product updated' : isAddRevision ? `Revision ${payload.revision || '-'} created — previous revision closed` : 'Product created')
      setShowForm(false)
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to save product'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!del.deleteTarget) return
    try {
      await del.confirmDelete(async (id) => { await deleteProduct(id) })
      toast.success('Product deleted')
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to delete product'))
    }
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  function setWeightField(field: 'rmWeight' | 'finishedGoodsWeight', value: string) {
    setForm((prev) => {
      const next = { ...prev, [field]: value }
      const rm = parseFloat(next.rmWeight)
      const fg = parseFloat(next.finishedGoodsWeight)
      if (!isNaN(rm) && !isNaN(fg)) {
        const diff = rm - fg
        const scrap = diff - diff * 0.1
        next.scrapWeight = scrap >= 0 ? scrap.toFixed(3) : '0'
      } else {
        next.scrapWeight = ''
      }
      return next
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Engineering / Planning</span><span>/</span><span className="text-text-primary font-medium">{getName('product_detail')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('product_detail')}</h1><p className="text-sm text-text-muted mt-0.5">Product master data</p></div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={handlePrint}><Printer className="w-4 h-4 mr-1" />Export PDF</Button>
              {can('ENGINEERING_PRODUCT_CREATE') && (
                <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
              )}
            </div>
          </div>
        </CardHeader>
        <div className="border-b border-border px-4">
          <div className="flex gap-0">
            <button
              onClick={() => { setActiveTab('received'); setPage(1) }}
              className={`px-4 py-2.5 text-xs font-medium border-b-2 transition-colors ${
                activeTab === 'received'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-text-muted hover:text-text-primary'
              }`}
            >
              Order Received
              <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-success/10 text-success text-[10px]">
                {products.filter((p) => orderReceivedProductIds.has(p.id)).length}
              </span>
            </button>
            <button
              onClick={() => { setActiveTab('not_received'); setPage(1) }}
              className={`px-4 py-2.5 text-xs font-medium border-b-2 transition-colors ${
                activeTab === 'not_received'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-text-muted hover:text-text-primary'
              }`}
            >
              Not Received
              <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-warning/10 text-warning text-[10px]">
                {products.filter((p) => !orderReceivedProductIds.has(p.id)).length}
              </span>
            </button>
            <button
              onClick={() => { setActiveTab('all'); setPage(1) }}
              className={`px-4 py-2.5 text-xs font-medium border-b-2 transition-colors ${
                activeTab === 'all'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-text-muted hover:text-text-primary'
              }`}
            >
              All
              <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-surface-muted text-text-muted text-[10px]">
                {products.length}
              </span>
            </button>
          </div>
        </div>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search products..."
            searchValue={search}
            onSearchChange={(v) => { setSearch(v); setPage(1) }}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setApprovalFilter(''); setPage(1) }}
            count={filtered.length}
          >
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Approval Status</label>
              <Select className="w-44" options={[{ value: '', label: 'All Status' }, ...approvalStatusOpts]} value={approvalFilter} onChange={(e) => { setApprovalFilter(e.target.value); setPage(1) }} />
            </div>
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching products found' : 'No records yet. Click "Create New" to add a product.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 w-8"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Internal P/N</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revisions</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted"></th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {pagedGroups.map((group) => {
                    const open = expandedKeys.has(group.productNo)
                    const hasActive = group.items.some((i) => i.status !== 'Inactive')
                    const latest = group.items[0]
                    return (
                      <Fragment key={group.productNo}>
                        <tr className={`transition-colors cursor-pointer ${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`} onClick={() => toggleGroup(group.productNo)}>
                          <td className="px-3 py-2">
                            <button onClick={(e) => { e.stopPropagation(); toggleGroup(group.productNo) }} className="p-1 text-text-muted hover:text-primary rounded"><ChevronDown className={`w-4 h-4 transition-transform ${open ? '' : '-rotate-90'}`} /></button>
                          </td>
                          <td className="px-3 py-2 text-text-primary font-medium">{group.productNo}</td>
                          <td className="px-3 py-2 text-text-primary">{latest.internalPn || '-'}</td>
                          <td className="px-3 py-2 text-text-primary font-medium">{latest.name}</td>
                          <td className="px-3 py-2">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium">{group.items.length} revision{group.items.length > 1 ? 's' : ''}</span>
                          </td>
                          <td className="px-3 py-2">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${hasActive ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>{hasActive ? 'Active' : 'Inactive'}</span>
                          </td>
                          <td className="px-3 py-2 text-right">
                            {can('ENGINEERING_PRODUCT_EDIT') && (
                              <button onClick={(e) => { e.stopPropagation(); openAddRevision(group.items[0]) }} className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-primary bg-primary/10 rounded-lg hover:bg-primary/20 transition-colors">
                                <Pencil className="w-3 h-3" />Update Revision
                              </button>
                            )}
                          </td>
                        </tr>
                        {open && (
                          <tr>
                            <td colSpan={6} className="px-6 py-3 bg-surface-muted">
                              <table className="w-full text-xs border border-border rounded-lg overflow-hidden">
                                <thead><tr className="border-b border-border bg-surface">
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Drawing No</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Drawing Rev</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Process Sheet</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Process Sheet Rev</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Drawing</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Process Sheet File</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Approval</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Created On</th>
                                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                                </tr></thead>
                                <tbody className="divide-y divide-border">
                                  {group.items.map((item) => (
                                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                                      <td className="px-3 py-2 text-text-primary font-medium">Rev {item.revision || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{item.unit || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{item.drawingNo || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{item.drawingRevision || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{item.processSheet || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{item.processSheetRevision || '-'}</td>
                                      <td className="px-3 py-2">
                                        {item.drawingFileUrl ? (
                                          <a href={resolveFileUrl(item.drawingFileUrl)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline" title={item.drawingFileName || 'Open drawing'}><FileText className="w-3.5 h-3.5" />{item.drawingFileName || 'Open'}</a>
                                        ) : <span className="text-text-muted">-</span>}
                                      </td>
                                      <td className="px-3 py-2">
                                        {item.processSheetFileUrl ? (
                                          <a href={resolveFileUrl(item.processSheetFileUrl)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline" title={item.processSheetFileName || 'Open process sheet'}><FileText className="w-3.5 h-3.5" />{item.processSheetFileName || 'Open'}</a>
                                        ) : <span className="text-text-muted">-</span>}
                                      </td>
                                      <td className="px-3 py-2">
                                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${item.approvalStatus === 'Approved' ? 'bg-success/10 text-success' : item.approvalStatus === 'Closed' ? 'bg-error/10 text-error' : 'bg-warning/10 text-warning'}`}>{item.approvalStatus || 'Pending'}</span>
                                      </td>
                                      <td className="px-3 py-2">
                                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${item.status === 'Inactive' ? 'bg-error/10 text-error' : 'bg-success/10 text-success'}`}>{item.status || 'Active'}</span>
                                      </td>
                                      <td className="px-3 py-2 text-text-muted whitespace-nowrap">{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}</td>
                                      <td className="px-3 py-2 text-right">
                                        <div className="flex items-center justify-end gap-1">
                                          <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="View"><Eye className="w-3.5 h-3.5" /></button>
                                          {can('ENGINEERING_PRODUCT_EDIT') && (
                                            <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Edit"><Pencil className="w-3.5 h-3.5" /></button>
                                          )}
                                          {item.status === 'Inactive' && (
                                            <button onClick={() => handleActivate(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Activate this revision (current active revision will be set inactive)"><RotateCcw className="w-3.5 h-3.5" /></button>
                                          )}
                                          {can('ENGINEERING_PRODUCT_DELETE') && (
                                            <button onClick={() => del.openDeleteModal(item.id, item.productNo)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover" title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
                                          )}
                                        </div>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          <Pagination total={groups.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Product' : isAddRevision ? 'Add Revision' : 'Add Product'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode === 'view' && viewItem?.approvalStatus !== 'Approved' && viewItem?.approvalStatus !== 'Closed' && <Button onClick={handleApprove}><CheckCircle2 className="w-4 h-4 mr-1" />Approve</Button>}
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="productNo" label="Product No *" placeholder="e.g. PRD-001" value={form.productNo} onChange={(e) => setVal('productNo', e.target.value)} error={errors.productNo} disabled={isAddRevision || mode === 'view'} />
          <Input id="internalPn" label="Internal P/N" placeholder="e.g. MT-PN-001" value={form.internalPn} onChange={(e) => setVal('internalPn', e.target.value)} />
          <Input id="name" label="Name *" placeholder="e.g. Brake Assembly" value={form.name} onChange={(e) => setVal('name', e.target.value)} error={errors.name} disabled={isAddRevision || mode === 'view'} />
          <UnitSelect id="productUnit" label="Unit" value={form.unit} onChange={(value) => setVal('unit', value)} disabled={mode === 'view'} />
          <Input id="revision" label={isAddRevision ? 'New Revision *' : 'Revision'} placeholder="e.g. Rev A" value={form.revision} onChange={(e) => setVal('revision', e.target.value)} error={errors.revision} />
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Input id="drawingNo" label="Drawing No" placeholder="e.g. DWG-001" value={form.drawingNo} onChange={(e) => setVal('drawingNo', e.target.value)} />
            </div>
            <div className="pb-0.5">
              {mode === 'view' ? (
                form.drawingFileUrl ? (
                  <a href={resolveFileUrl(form.drawingFileUrl)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline" title="Open drawing"><FileText className="w-3.5 h-3.5" />Open</a>
                ) : <span className="text-xs text-text-muted">No file</span>
              ) : (
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-medium text-primary border border-primary/40 rounded-md px-2.5 py-2 hover:bg-primary/10" title="Upload drawing">
                  <Upload className="w-3.5 h-3.5" />{form.drawingFileName ? 'Change' : 'Upload'}
                  <input type="file" className="hidden" accept=".pdf,.png,.jpg,.jpeg,.dwg,.dxf" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile('drawing', f); e.target.value = '' }} />
                </label>
              )}
            </div>
          </div>
          {form.drawingFileName && mode !== 'view' && (
            <div className="flex items-center gap-1.5 -mt-3">
              <span className="text-[11px] text-text-muted truncate max-w-[180px]">{form.drawingFileName}</span>
              <button type="button" onClick={() => { setVal('drawingFileUrl', ''); setVal('drawingFileName', '') }} className="text-text-muted hover:text-error"><X className="w-3 h-3" /></button>
            </div>
          )}
          <Input id="drawingRevision" label="Drawing Revision" placeholder="e.g. Rev A" value={form.drawingRevision} onChange={(e) => setVal('drawingRevision', e.target.value)} />
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Input id="processSheet" label="Process Sheet" placeholder="e.g. PS-001" value={form.processSheet} onChange={(e) => setVal('processSheet', e.target.value)} />
            </div>
            <div className="pb-0.5">
              {mode === 'view' ? (
                form.processSheetFileUrl ? (
                  <a href={resolveFileUrl(form.processSheetFileUrl)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline" title="Open process sheet"><FileText className="w-3.5 h-3.5" />Open</a>
                ) : <span className="text-xs text-text-muted">No file</span>
              ) : (
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-medium text-primary border border-primary/40 rounded-md px-2.5 py-2 hover:bg-primary/10" title="Upload process sheet">
                  <Upload className="w-3.5 h-3.5" />{form.processSheetFileName ? 'Change' : 'Upload'}
                  <input type="file" className="hidden" accept=".pdf,.png,.jpg,.jpeg" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile('processSheet', f); e.target.value = '' }} />
                </label>
              )}
            </div>
          </div>
          {form.processSheetFileName && mode !== 'view' && (
            <div className="flex items-center gap-1.5 -mt-3">
              <span className="text-[11px] text-text-muted truncate max-w-[180px]">{form.processSheetFileName}</span>
              <button type="button" onClick={() => { setVal('processSheetFileUrl', ''); setVal('processSheetFileName', '') }} className="text-text-muted hover:text-error"><X className="w-3 h-3" /></button>
            </div>
          )}
          <Input id="processSheetRevision" label="Process Sheet Revision" placeholder="e.g. Rev A" value={form.processSheetRevision} onChange={(e) => setVal('processSheetRevision', e.target.value)} />
          <Select id="approvalStatus" label="Approval Status" options={approvalStatusOpts} value={form.approvalStatus} onChange={(e) => setVal('approvalStatus', e.target.value)} />
          <Input id="sourceCustomer" label="Source Customer" disabled value={form.sourceCustomer} placeholder="Auto-filled from customer order" />
          <div className="col-span-2">
            <h4 className="text-xs font-semibold text-text-primary mb-2 mt-2">Weight Details</h4>
          </div>
          <Input id="rmWeight" label="RM Weight (kg)" placeholder="e.g. 10.5" type="number" value={form.rmWeight} onChange={(e) => setWeightField('rmWeight', e.target.value)} />
          <Input id="finishedGoodsWeight" label="Finished Goods Weight (kg)" placeholder="e.g. 8.2" type="number" value={form.finishedGoodsWeight} onChange={(e) => setWeightField('finishedGoodsWeight', e.target.value)} />
          <Input id="scrapWeight" label="Scrap Weight (kg) — Auto-calculated" placeholder="Auto-calculated" type="number" value={form.scrapWeight} disabled />
        </div>
        {fileError && <p className="mt-2 text-xs text-error">{fileError}</p>}
      </SlidePanel>

      <DeleteConfirmModal
        open={del.showDeleteModal}
        onClose={del.closeDeleteModal}
        onConfirm={handleDelete}
        recordName={del.recordName}
        recordType={del.recordType}
        dependencies={del.dependencies}
        loading={del.loadingDeps}
        deleting={del.deleting}
      />
    </div>
  )
}
