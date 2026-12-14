'use client'

import { docNoFooterHtml } from '@/lib/documentSeries'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { UnitSelect } from '@/components/ui/UnitSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { toast } from '@/components/ui/Toast'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useAuthStore } from '@/store/authStore'
import { Eye, Plus, Pencil, Trash2, X, Printer } from 'lucide-react'
import { inDateRange, resolveFileUrl } from '@/lib/utils'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { getCompany } from '@/lib/api'
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'
import type { Company, PartDetail } from '@/types'

interface MakeMfgRow {
  key: string
  make: string
  manufacturingNo: string
}

interface FormData {
  partNo: string; name: string; revision: string; drawingNo: string; drawingRevision: string; unit: string
  rows: MakeMfgRow[]
}
type Errors = Partial<Record<keyof FormData, string>>

const genKey = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

const emptyForm: FormData = {
  partNo: '', name: '', revision: '', drawingNo: '', drawingRevision: '', unit: 'pcs',
  rows: [{ key: genKey(), make: '', manufacturingNo: '' }],
}

function errorMessage(err: unknown, fallback: string) {
  const error = err as { response?: { data?: { message?: string } }; message?: string }
  return error?.response?.data?.message || error?.message || fallback
}

export default function PartDetailPage() {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const { parts, addPart, updatePart, deletePart, fetchParts } = useEngineeringStore()
  const [companyData, setCompanyData] = useState<Company | null>(null)
  useEffect(() => {
    fetchParts({ limit: '200' })
    getCompany().then((c) => setCompanyData(c)).catch(() => {})
  }, [fetchParts])
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const del = useDeleteConfirmation({ service: 'engineering', model: 'part', recordName: '', recordType: 'Part' })
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return parts.filter(
      (p) =>
        inDateRange(p.createdAt, dateFrom, dateTo) &&
        (!q ||
          p.partNo.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          (p.drawingNo || '').toLowerCase().includes(q) ||
          (p.unit || '').toLowerCase().includes(q) ||
          (Array.isArray(p.make) ? p.make.some((m) => m.toLowerCase().includes(q)) : (p.make || '').toLowerCase().includes(q)) ||
          (Array.isArray(p.manufacturingNo) ? p.manufacturingNo.some((m) => m.toLowerCase().includes(q)) : (p.manufacturingNo || '').toLowerCase().includes(q)))
    )
  }, [parts, search, dateFrom, dateTo])


  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function validate(): Errors {
    const e: Errors = {}
    if (!form.partNo.trim()) e.partNo = 'Part No is required'
    if (!form.name.trim()) e.name = 'Name is required'
    if (!form.unit.trim()) e.unit = 'Unit is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm, rows: [{ key: genKey(), make: '', manufacturingNo: '' }] })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: PartDetail) {
    const makes = Array.isArray(item.make) ? item.make : item.make ? [item.make] : []
    const mfgs = Array.isArray(item.manufacturingNo) ? item.manufacturingNo : item.manufacturingNo ? [item.manufacturingNo] : []
    const maxLen = Math.max(makes.length, mfgs.length, 1)
    const rows: MakeMfgRow[] = []
    for (let i = 0; i < maxLen; i++) {
      rows.push({ key: genKey(), make: makes[i] || '', manufacturingNo: mfgs[i] || '' })
    }
    setForm({
      partNo: item.partNo, name: item.name, revision: item.revision || '',
      drawingNo: item.drawingNo || '', drawingRevision: item.drawingRevision || '',
      unit: item.unit || 'pcs',
      rows,
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: PartDetail) {
    const makes = Array.isArray(item.make) ? item.make : item.make ? [item.make] : []
    const mfgs = Array.isArray(item.manufacturingNo) ? item.manufacturingNo : item.manufacturingNo ? [item.manufacturingNo] : []
    const maxLen = Math.max(makes.length, mfgs.length, 1)
    const rows: MakeMfgRow[] = []
    for (let i = 0; i < maxLen; i++) {
      rows.push({ key: genKey(), make: makes[i] || '', manufacturingNo: mfgs[i] || '' })
    }
    setForm({
      partNo: item.partNo, name: item.name, revision: item.revision || '',
      drawingNo: item.drawingNo || '', drawingRevision: item.drawingRevision || '',
      unit: item.unit || 'pcs',
      rows,
    })
    setErrors({})
    setEditId(item.id)
    setMode('view')
    setShowForm(true)
  }

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      const pairs = form.rows
        .map((r) => ({ make: r.make.trim(), mfg: r.manufacturingNo.trim() }))
        .filter((r) => r.make || r.mfg)
      const makes = pairs.map((r) => r.make).filter(Boolean)
      const mfgs = pairs.map((r) => r.mfg).filter(Boolean)
      const payload = {
        partNo: form.partNo, name: form.name, revision: form.revision || null,
        drawingNo: form.drawingNo || null, drawingRevision: form.drawingRevision || null,
        unit: form.unit,
        make: makes.length > 0 ? makes : null,
        manufacturingNo: mfgs.length > 0 ? mfgs : null,
      }
      if (editId) {
        await updatePart(editId, payload)
      } else {
        await addPart(payload)
      }
      toast.success(editId ? 'Part updated successfully' : 'Part created successfully')
      setShowForm(false)
    } catch (err: unknown) {
      const msg = errorMessage(err, 'Failed to save part. Please check all fields.')
      toast.error(typeof msg === 'string' ? msg : 'Failed to save part. Please check all fields.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!del.deleteTarget) return
    try {
      await del.confirmDelete(async (id) => { await deletePart(id) })
      toast.success('Part deleted successfully')
    } catch (err: unknown) {
      const msg = errorMessage(err, 'Failed to delete part')
      toast.error(typeof msg === 'string' ? msg : 'Failed to delete part')
    }
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  function addRow() {
    setForm((prev) => ({
      ...prev,
      rows: [...prev.rows, { key: genKey(), make: '', manufacturingNo: '' }],
    }))
  }

  function removeRow(key: string) {
    setForm((prev) => ({
      ...prev,
      rows: prev.rows.filter((r) => r.key !== key),
    }))
  }

  function updateRow(key: string, field: 'make' | 'manufacturingNo', value: string) {
    setForm((prev) => ({
      ...prev,
      rows: prev.rows.map((r) => r.key === key ? { ...r, [field]: value } : r),
    }))
  }

  function renderPairTags(items: string[] | null) {
    if (!items || items.length === 0) return '-'
    return (
      <div className="flex flex-wrap gap-1">
        {items.map((v, i) => (
          <span key={i} className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium">{v}</span>
        ))}
      </div>
    )
  }

  function handlePrint() {
    const c = companyData
    const logoTag = c?.logoUrl ? `<img src="${resolveFileUrl(c.logoUrl)}" alt="Logo" style="height:48px;object-fit:contain;margin-right:12px" />` : ''

    const rows = filtered.map((item) => {
      const makes = Array.isArray(item.make) ? item.make : item.make ? [item.make] : []
      const mfgs = Array.isArray(item.manufacturingNo) ? item.manufacturingNo : item.manufacturingNo ? [item.manufacturingNo] : []
      const makeStr = makes.length > 0 ? makes.join(', ') : '-'
      const mfgStr = mfgs.length > 0 ? mfgs.join(', ') : '-'
      return `
        <tr class="border-b border-gray-200">
          <td class="px-3 py-2 font-medium text-gray-900">${item.partNo}</td>
          <td class="px-3 py-2 text-gray-700">${item.name}</td>
          <td class="px-3 py-2 text-gray-700">${item.revision || '-'}</td>
          <td class="px-3 py-2 text-gray-700">${item.drawingNo || '-'}</td>
          <td class="px-3 py-2 text-gray-700">${item.drawingRevision || '-'}</td>
          <td class="px-3 py-2 text-gray-700">${item.unit || '-'}</td>
          <td class="px-3 py-2 text-gray-700">${makeStr}</td>
          <td class="px-3 py-2 text-gray-700">${mfgStr}</td>
        </tr>
      `
    }).join('')

    const printHtml = `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<title>Raw Material Details Report</title>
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
      <h1>Raw Material Details Report</h1>
      <p>Generated: ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
      <p>Total: ${filtered.length} raw material${filtered.length !== 1 ? 's' : ''}</p>
    </div>
  </div>
  <table>
    <thead><tr>
      <th>Part No</th><th>Name</th><th>Revision</th><th>Drawing No</th><th>Drawing Rev</th><th>Unit</th><th>Make</th><th>Manufacturing No</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="footer">
    <span>Raw Material Details Report — ${c?.name || 'ERP'}</span>
    <span>Page 1 of 1</span>
  </div>
${docNoFooterHtml('engineering.part_detail')}</body></html>`

    const w = window.open('', '_blank')
    if (w) { w.document.write(printHtml); w.document.close() }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Engineering / Planning</span><span>/</span><span className="text-text-primary font-medium">{getName('raw_material')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('raw_material')}</h1><p className="text-sm text-text-muted mt-0.5">Raw material master data</p></div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={handlePrint}><Printer className="w-4 h-4 mr-1" />Export PDF</Button>
              {can('ENGINEERING_PART_CREATE') && (
                <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search parts..."
            searchValue={search}
            onSearchChange={(value) => { setSearch(value); setPage(1) }}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={(value) => { setDateFrom(value); setPage(1) }}
            onDateToChange={(value) => { setDateTo(value); setPage(1) }}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setPage(1) }}
            count={filtered.length}
          />

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching parts found' : 'No records yet. Click "Create New" to add a part.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                   <th className="px-3 py-2 text-left font-medium text-text-muted">Part No</th>
                   <th className="px-3 py-2 text-left font-medium text-text-muted">Name</th>
                   <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                   <th className="px-3 py-2 text-left font-medium text-text-muted">Drawing No</th>
                   <th className="px-3 py-2 text-left font-medium text-text-muted">Drawing Rev</th>
                   <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                   <th className="px-3 py-2 text-left font-medium text-text-muted">Make</th>
                   <th className="px-3 py-2 text-left font-medium text-text-muted">Manufacturing No</th>
                   <th className="px-3 py-2 text-left font-medium text-text-muted">Created</th>
                   <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                 </tr></thead>
                 <tbody className="divide-y divide-border">
                   {paged.map((item) => (
                     <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                       <td className="px-3 py-2 text-text-primary font-medium">{item.partNo}</td>
                       <td className="px-3 py-2 text-text-primary">{item.name}</td>
                       <td className="px-3 py-2 text-text-muted">{item.revision || '-'}</td>
                       <td className="px-3 py-2 text-text-muted">{item.drawingNo || '-'}</td>
                       <td className="px-3 py-2 text-text-muted">{item.drawingRevision || '-'}</td>
                       <td className="px-3 py-2 text-text-muted">{item.unit || '-'}</td>
                       <td className="px-3 py-2">{renderPairTags(item.make)}</td>
                      <td className="px-3 py-2">{renderPairTags(item.manufacturingNo)}</td>
                      <td className="px-3 py-2 text-text-muted whitespace-nowrap">{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}</td>
                      <td className="px-3 py-2 text-right">
                         <div className="flex items-center justify-end gap-1">
                           <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                            {can('ENGINEERING_PART_EDIT') && (
                              <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                            )}
                             {can('ENGINEERING_PART_DELETE') && (
                               <button onClick={() => del.openDeleteModal(item.id, item.partNo)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                             )}
                         </div>
                       </td>
                     </tr>
                   ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination
            total={filtered.length}
            page={safePage}
            pageSize={pageSize}
            pageSizeOptions={[20, 40, 60, 100]}
            alwaysShow
            onPageChange={setPage}
            onPageSizeChange={(size) => { setPageSize(size); setPage(1) }}
          />
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Part' : 'Add Part'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            <Input id="partNo" label="Part No *" placeholder="e.g. PRT-001" value={form.partNo} onChange={(e) => setVal('partNo', e.target.value)} error={errors.partNo} />
            <Input id="name" label="Name *" placeholder="e.g. Bolt M10" value={form.name} onChange={(e) => setVal('name', e.target.value)} error={errors.name} />
            <Input id="revision" label="Revision" placeholder="e.g. Rev A" value={form.revision} onChange={(e) => setVal('revision', e.target.value)} />
            <Input id="drawingNo" label="Drawing No" placeholder="e.g. DWG-001" value={form.drawingNo} onChange={(e) => setVal('drawingNo', e.target.value)} />
            <Input id="drawingRevision" label="Drawing Revision" placeholder="e.g. Rev A" value={form.drawingRevision} onChange={(e) => setVal('drawingRevision', e.target.value)} />
            <UnitSelect id="unit" label="Unit *" value={form.unit} onChange={(value) => setVal('unit', value)} error={errors.unit} />
          </div>

          <div className="border border-border rounded-lg p-3">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-semibold text-text-primary">Make & Manufacturing No</h4>
              {mode !== 'view' && (
                <Button variant="secondary" size="sm" onClick={addRow}><Plus className="w-3.5 h-3.5 mr-1" />Add Make/Manufacturing No</Button>
              )}
            </div>
            <div className="space-y-2">
              {form.rows.map((row, idx) => (
                <div key={row.key} className="flex items-center gap-2">
                  <span className="text-[10px] text-text-muted w-5 text-center shrink-0">{idx + 1}</span>
                  <Input className="flex-1" placeholder="Make" value={row.make} onChange={(e) => updateRow(row.key, 'make', e.target.value)} disabled={mode === 'view'} />
                  <Input className="flex-1" placeholder="Manufacturing No" value={row.manufacturingNo} onChange={(e) => updateRow(row.key, 'manufacturingNo', e.target.value)} disabled={mode === 'view'} />
                  {mode !== 'view' && form.rows.length > 1 && (
                    <button type="button" onClick={() => removeRow(row.key)} className="shrink-0 p-1 text-text-muted hover:text-error rounded" title="Remove row"><X className="w-3.5 h-3.5" /></button>
                  )}
                  {mode !== 'view' && form.rows.length <= 1 && <span className="w-[22px]" />}
                </div>
              ))}
            </div>
          </div>
        </div>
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
