'use client'

import { useState, useMemo, useEffect, Fragment } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useAuthStore } from '@/store/authStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { Eye, Plus, Pencil, Trash2, X, ChevronDown, Printer } from 'lucide-react'
import { toast } from '@/components/ui/Toast'
import { inDateRange, resolveFileUrl } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { getCompany } from '@/lib/api'
import type { BOM } from '@/types'

interface BomLine {
  id?: string
  key: string
  componentPartId: string
  componentPartNo: string
  componentPartName: string
  revision: string
  quantityRequired: number | null
  unit: string
  make: string
  manufacturingNo: string
}

interface FormData {
  productPartId: string
  productPartNo: string
  productPartType: string
  revision: string
  lines: BomLine[]
}

type Errors = Record<string, string>

const genKey = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

const toQty = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : parseFloat(String(v))
  return Number.isFinite(n) ? n : null
}

const fmtList = (v: unknown): string =>
  Array.isArray(v) ? v.filter(Boolean).join(', ') : typeof v === 'string' ? v : ''

const emptyLine = (): BomLine => ({
  key: genKey(),
  componentPartId: '', componentPartNo: '', componentPartName: '',
  revision: '', quantityRequired: null, unit: '', make: '', manufacturingNo: '',
})

const emptyForm = (): FormData => ({
  productPartId: '', productPartNo: '', productPartType: 'product', revision: '', lines: [emptyLine()],
})

const units = [
  { value: 'pcs', label: 'pcs' },
  { value: 'kg', label: 'kg' },
  { value: 'g', label: 'g' },
  { value: 'm', label: 'm' },
  { value: 'mm', label: 'mm' },
  { value: 'l', label: 'l' },
  { value: 'set', label: 'set' },
]

export default function BOMPage() {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const { products, parts, boms, addBOM, updateBOM, deleteBOM, fetchProducts, fetchParts, fetchBoms } = useEngineeringStore()
  const [companyData, setCompanyData] = useState<any>(null)
  useEffect(() => {
    fetchProducts({ limit: '200' }); fetchParts({ limit: '200' }); fetchBoms()
    getCompany().then((c) => setCompanyData(c)).catch(() => {})
  }, [])

  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())
  const [groupEditIds, setGroupEditIds] = useState<string[]>([])
  const [form, setForm] = useState<FormData>(emptyForm())
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const productOpts = useMemo(() => {
    const opts = products.filter((p) => p.status !== 'Inactive').map((p) => ({ value: p.id, label: `${p.productNo} - ${p.name}` }))
    if (form.productPartId && !opts.some((o) => o.value === form.productPartId)) {
      const p = products.find((x) => x.id === form.productPartId)
      opts.push({ value: form.productPartId, label: p ? `${p.productNo} - ${p.name}` : (form.productPartNo || form.productPartId) })
    }
    return opts
  }, [products, form.productPartId, form.productPartNo])

  const partOpts = useMemo(() => {
    const opts = parts.map((p) => ({ value: p.id, label: `${p.partNo} - ${p.name}` }))
    for (const line of form.lines) {
      if (line.componentPartId && !opts.some((o) => o.value === line.componentPartId)) {
        const p = parts.find((x) => x.id === line.componentPartId)
        const label = p
          ? `${p.partNo} - ${p.name}`
          : `${line.componentPartNo || ''}${line.componentPartName ? ` - ${line.componentPartName}` : ''}`.trim() || line.componentPartId
        opts.push({ value: line.componentPartId, label })
      }
    }
    return opts
  }, [parts, form.lines])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return boms.filter(
      (b) =>
        inDateRange(b.createdAt, dateFrom || fyStart, dateTo || fyEnd) &&
        (!q ||
          (b.productPartNo || '').toLowerCase().includes(q) ||
          (b.componentPartNo || '').toLowerCase().includes(q) ||
          (b.componentPartName || '').toLowerCase().includes(q))
    )
  }, [boms, search, dateFrom, dateTo, fyStart, fyEnd])

  const groups = useMemo(() => {
    const map = new Map<string, BOM[]>()
    for (const b of filtered) {
      const key = `${b.productPartNo || 'unknown'}||${b.revision || ''}`
      map.set(key, [...(map.get(key) || []), b])
    }
    return [...map.entries()].map(([key, items]) => ({
      key,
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
    const lineErrors: string[] = []
    form.lines.forEach((line, i) => {
      if (!line.componentPartId) lineErrors.push(`Material ${i + 1}: select a raw material`)
      if (line.quantityRequired == null) lineErrors.push(`Material ${i + 1}: Quantity for Assembly is required`)
    })
    if (!form.productPartId) e.productPartId = 'Product is required'
    if (lineErrors.length > 0) e.lines = lineErrors.join('; ')
    return e
  }

  function openCreate() {
    setForm(emptyForm())
    setErrors({})
    setEditId(null)
    setGroupEditIds([])
    setMode('create')
    setShowForm(true)
  }

  function fillForm(item: BOM) {
    const part = parts.find((x) => x.id === item.componentPartId)
    setForm({
      productPartId: item.productPartId, productPartNo: item.productPartNo || '',
      productPartType: item.productPartType || 'product',
      revision: item.revision || '',
      lines: [{
        id: item.id, key: item.id,
        componentPartId: item.componentPartId,
        componentPartNo: item.componentPartNo || '',
        componentPartName: item.componentPartName || '',
        revision: item.componentRevision || '',
        quantityRequired: toQty(item.quantityRequired),
        unit: item.unit || '',
        make: fmtList(part?.make),
        manufacturingNo: fmtList(part?.manufacturingNo),
      }],
    })
    setErrors({})
    setEditId(item.id)
  }

  function openEdit(item: BOM) {
    fillForm(item)
    setGroupEditIds([item.id])
    setMode('edit')
    setShowForm(true)
  }

  function openEditGroup(items: BOM[]) {
    const first = items[0]
    setForm({
      productPartId: first.productPartId, productPartNo: first.productPartNo || '',
      productPartType: first.productPartType || 'product',
      revision: first.revision || '',
      lines: items.map((b) => {
        const part = parts.find((x) => x.id === b.componentPartId)
        return {
          id: b.id, key: b.id,
          componentPartId: b.componentPartId,
          componentPartNo: b.componentPartNo || '',
          componentPartName: b.componentPartName || '',
          revision: b.componentRevision || '',
          quantityRequired: toQty(b.quantityRequired),
          unit: b.unit || '',
          make: fmtList(part?.make),
          manufacturingNo: fmtList(part?.manufacturingNo),
        }
      }),
    })
    setGroupEditIds(items.map((b) => b.id))
    setErrors({})
    setEditId(first.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: BOM) {
    fillForm(item)
    setGroupEditIds([])
    setMode('view')
    setShowForm(true)
  }

  function handlePrint() {
    const c = companyData
    const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'
    const logoTag = c?.logoUrl ? `<img src="${resolveFileUrl(c.logoUrl)}" alt="Logo" style="height:48px;object-fit:contain;margin-right:12px" />` : ''

    const rows = groups.flatMap((g) =>
      g.items.map((item) => {
        return `
          <tr class="border-b border-gray-200">
            <td class="px-3 py-2 font-medium text-gray-900">${item.productPartNo || '-'}</td>
            <td class="px-3 py-2 text-gray-700">${item.revision || '-'}</td>
            <td class="px-3 py-2 font-medium text-gray-900">${item.componentPartNo || '-'}</td>
            <td class="px-3 py-2 text-gray-700">${item.componentPartName || ''}</td>
            <td class="px-3 py-2 text-gray-700">${item.componentRevision || '-'}</td>
            <td class="px-3 py-2 text-gray-700">${item.quantityRequired === null || item.quantityRequired === undefined ? '-' : Number(item.quantityRequired)}</td>
            <td class="px-3 py-2 text-gray-700">${item.unit || '-'}</td>
            <td class="px-3 py-2 text-gray-500 whitespace-nowrap">${fmtDate(item.createdAt)}</td>
          </tr>
        `
      }).join('')
    ).join('')

    const printHtml = `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<title>Bill of Materials Report</title>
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
        <div class="company">${c?.name || 'Aerospace ERP'}</div>
        <div class="company-sub">${c?.address || ''}${c?.pincode ? ' - ' + c.pincode : ''}</div>
        <div class="company-sub">${c?.state || ''}${c?.country ? ', ' + c.country : ''}</div>
        <div class="company-sub">GSTIN: ${c?.gstNumber || '-'} | Phone: ${c?.phone || '-'}</div>
      </div>
    </div>
    <div class="report-title">
      <h1>Bill of Materials Report</h1>
      <p>Generated: ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
      <p>Total: ${filtered.length} BOM line${filtered.length !== 1 ? 's' : ''} across ${groups.length} product${groups.length !== 1 ? 's' : ''}</p>
    </div>
  </div>
  <table>
    <thead><tr>
      <th>Product No</th><th>Revision</th><th>Component Part No</th><th>Component Name</th><th>Component Rev</th><th>Qty for Assembly</th><th>Unit</th><th>Created</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="footer">
    <span>Bill of Materials Report — ${c?.name || 'Aerospace ERP'}</span>
    <span>Page 1 of 1</span>
  </div>
</body></html>`

    const w = window.open('', '_blank')
    if (w) { w.document.write(printHtml); w.document.close() }
  }

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      const presentIds: string[] = []
      for (const line of form.lines) {
        if (!line.componentPartId || line.quantityRequired == null) continue
        const payload = {
          productPartId: form.productPartId,
          productPartNo: form.productPartNo,
          productPartType: form.productPartType,
          componentPartId: line.componentPartId,
          componentPartNo: line.componentPartNo,
          componentPartName: line.componentPartName,
          quantityRequired: Number(line.quantityRequired),
          unit: line.unit || null,
          revision: form.revision || null,
          componentRevision: line.revision || null,
        }
        if (line.id) {
          presentIds.push(line.id)
          await updateBOM(line.id, payload)
        } else {
          await addBOM(payload)
        }
      }
      for (const id of groupEditIds) {
        if (!presentIds.includes(id)) await deleteBOM(id)
      }
      toast.success(editId ? 'BOM updated' : 'BOM created')
      setShowForm(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save BOM')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deleteBOM(deleteId)
      setDeleteId(null)
      toast.success('BOM deleted')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete BOM')
    }
  }

  function handleProductChange(id: string) {
    const p = products.find((x) => x.id === id)
    setForm((prev) => ({
      ...prev,
      productPartId: id,
      productPartNo: p ? `${p.productNo} - ${p.name}` : '',
      productPartType: 'product',
      revision: p && p.revision ? p.revision : '',
    }))
    if (errors.productPartId) setErrors((prev) => { const n = { ...prev }; delete n.productPartId; return n })
  }

  function updateLine(key: string, field: keyof BomLine, value: unknown) {
    setForm((prev) => ({
      ...prev,
      lines: prev.lines.map((l) => (l.key === key ? { ...l, [field]: value } : l)),
    }))
  }

  function addLine() {
    setForm((prev) => ({ ...prev, lines: [...prev.lines, emptyLine()] }))
  }

  function removeLine(key: string) {
    setForm((prev) => ({ ...prev, lines: prev.lines.filter((l) => l.key !== key) }))
  }

  function handlePartChange(key: string, id: string) {
    const p = parts.find((x) => x.id === id)
    setForm((prev) => ({
      ...prev,
      lines: prev.lines.map((l) =>
        l.key === key
          ? {
              ...l, componentPartId: id,
              componentPartNo: p ? p.partNo : '',
              componentPartName: p ? p.name : '',
              revision: p && p.revision ? p.revision : '',
              make: fmtList(p?.make),
              manufacturingNo: fmtList(p?.manufacturingNo),
            }
          : l
      ),
    }))
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Engineering / Planning</span><span>/</span><span className="text-text-primary font-medium">{getName('bom')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('bom')}</h1><p className="text-sm text-text-muted mt-0.5">Raw materials required per product</p></div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={handlePrint}><Printer className="w-4 h-4 mr-1" />Export PDF</Button>
              {can('ENGINEERING_BOM_CREATE') && (
                <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search BOM..."
            searchValue={search}
            onSearchChange={(v) => { setSearch(v); setPage(1) }}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setPage(1) }}
            count={filtered.length}
          />

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching BOM records found' : 'No records yet. Click "Create New" to add a BOM entry.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 w-8"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Raw Materials Needed</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {pagedGroups.map((group) => {
                    const open = expandedKeys.has(group.key)
                    return (
                      <Fragment key={group.key}>
                        <tr className={`transition-colors cursor-pointer ${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`} onClick={() => toggleGroup(group.key)}>
                          <td className="px-3 py-2">
                            <button onClick={(e) => { e.stopPropagation(); toggleGroup(group.key) }} className="p-1 text-text-muted hover:text-primary rounded"><ChevronDown className={`w-4 h-4 transition-transform ${open ? '' : '-rotate-90'}`} /></button>
                          </td>
                          <td className="px-3 py-2 text-text-primary font-medium">{group.items[0].productPartNo || '-'}</td>
                          <td className="px-3 py-2 text-text-primary">{group.items[0].revision || '-'}</td>
                          <td className="px-3 py-2">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium">{group.items.length} raw material{group.items.length > 1 ? 's' : ''}</span>
                          </td>
                          <td className="px-3 py-2 text-right">
                            {can('ENGINEERING_BOM_EDIT') && (
                              <button onClick={(e) => { e.stopPropagation(); openEditGroup(group.items) }} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Edit all raw materials for this product"><Pencil className="w-3.5 h-3.5" /></button>
                            )}
                          </td>
                        </tr>
                        {open && (
                          <tr>
                            <td colSpan={5} className="px-6 py-3 bg-surface-muted">
                              <table className="w-full text-xs border border-border rounded-lg overflow-hidden">
                                <thead><tr className="border-b border-border bg-surface">
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Raw Material</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Material Revision</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Qty for Assembly</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Created On</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Updated On</th>
                                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                                </tr></thead>
                                <tbody className="divide-y divide-border">
                                  {group.items.map((item) => (
                                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                                      <td className="px-3 py-2 text-text-primary font-medium">{item.componentPartNo || '-'}<span className="block text-[10px] text-text-muted">{item.componentPartName || ''}</span></td>
                                      <td className="px-3 py-2 text-text-muted">{item.componentRevision || '-'}</td>
                                       <td className="px-3 py-2 text-text-muted">{toQty(item.quantityRequired) ?? '-'}</td>
                                       <td className="px-3 py-2 text-text-muted">{item.unit || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted whitespace-nowrap">{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}</td>
                                      <td className="px-3 py-2 text-text-muted whitespace-nowrap">{item.updatedAt ? new Date(item.updatedAt).toLocaleDateString() : '-'}</td>
                                      <td className="px-3 py-2 text-right">
                                        <div className="flex items-center justify-end gap-1">
                                          <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                                          {can('ENGINEERING_BOM_EDIT') && (
                                            <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                                          )}
                                          {can('ENGINEERING_BOM_DELETE') && (
                                            <button onClick={() => setDeleteId(item.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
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
        title={editId ? 'Edit BOM' : 'Add BOM'}
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="space-y-5">
          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Product</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <div className="col-span-2">
                <SearchableSelect
                  id="bomProduct"
                  label="Product *"
                  placeholder={productOpts.length > 0 ? 'Search & select product...' : 'No products yet'}
                  options={productOpts}
                  value={form.productPartId}
                  onChange={handleProductChange}
                  error={errors.productPartId}
                  maxResults={20}
                />
              </div>
              <Input id="bomRevision" label="Revision" placeholder="Auto-fetched from product" value={form.revision} disabled />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-text-primary">Raw Materials Required</h3>
              {mode !== 'view' && (
                <Button variant="secondary" size="sm" onClick={addLine}><Plus className="w-3.5 h-3.5 mr-1" />Add Raw Material</Button>
              )}
            </div>
            {errors.lines && <p className="text-sm text-error mb-2">{errors.lines}</p>}
            <div className="space-y-3">
              {form.lines.map((line, idx) => (
                <div key={line.key} className="p-3 rounded-lg border border-border bg-background/50 relative">
                  {form.lines.length > 1 && mode !== 'view' && (
                    <button onClick={() => removeLine(line.key)} className="absolute top-2 right-2 p-1 text-text-muted hover:text-error rounded"><X className="w-3.5 h-3.5" /></button>
                  )}
                  <div className="text-xs text-text-muted mb-2 font-medium">Raw Material #{idx + 1}</div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <div className="col-span-2">
                      <SearchableSelect
                        id={`line-part-${line.key}`}
                        label="Raw Material *"
                        placeholder={partOpts.length > 0 ? 'Search & select raw material...' : 'No raw materials yet'}
                        options={partOpts}
                        value={line.componentPartId}
                        onChange={(v) => handlePartChange(line.key, v)}
                        maxResults={20}
                      />
                    </div>
                    <Input id={`line-desc-${line.key}`} label="Description" placeholder="Auto-fetched from raw material" value={line.componentPartName} disabled />
                    <Input id={`line-rev-${line.key}`} label="Revision" placeholder="Auto-fetched from raw material" value={line.revision} disabled />
                    <Input id={`line-make-${line.key}`} label="Make" placeholder="Auto-fetched from raw material" value={line.make} disabled />
                    <Input id={`line-mfgno-${line.key}`} label="Manufacturing No" placeholder="Auto-fetched from raw material" value={line.manufacturingNo} disabled />
                    <Input id={`line-qty-${line.key}`} label="Quantity for Assembly *" type="number" placeholder="e.g. 4" value={line.quantityRequired ?? ''} onChange={(e) => updateLine(line.key, 'quantityRequired', e.target.value ? parseFloat(e.target.value) : null)} />
                    <Select id={`line-unit-${line.key}`} label="Unit" options={units} placeholder="Select unit..." value={line.unit} onChange={(e) => updateLine(line.key, 'unit', e.target.value)} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete BOM Entry" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this BOM entry? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}