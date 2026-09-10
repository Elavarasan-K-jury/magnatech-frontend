'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { FilterBar } from '@/components/ui/FilterBar'
import { toast } from '@/components/ui/Toast'
import { useEngineeringStore } from '@/store/engineeringStore'
import { Eye, Plus, Pencil, Trash2, X } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import type { PartDetail } from '@/types'

interface MakeMfgRow {
  key: string
  make: string
  manufacturingNo: string
}

interface FormData {
  partNo: string; name: string; revision: string; drawingNo: string; drawingRevision: string
  rows: MakeMfgRow[]
  rmWeight: string; finishedGoodsWeight: string; scrapWeight: string
}
type Errors = Partial<Record<keyof FormData, string>>

const genKey = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

const emptyForm: FormData = {
  partNo: '', name: '', revision: '', drawingNo: '', drawingRevision: '',
  rows: [{ key: genKey(), make: '', manufacturingNo: '' }],
  rmWeight: '', finishedGoodsWeight: '', scrapWeight: '',
}

export default function PartDetailPage() {
  const { getName } = useFeatureNames()
  const { parts, addPart, updatePart, deletePart, fetchParts } = useEngineeringStore()
  useEffect(() => { fetchParts() }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return parts.filter(
      (p) =>
        inDateRange(p.createdAt, dateFrom || fyStart, dateTo || fyEnd) &&
        (!q ||
          p.partNo.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          (p.drawingNo || '').toLowerCase().includes(q) ||
          (Array.isArray(p.make) ? p.make.some((m) => m.toLowerCase().includes(q)) : (p.make || '').toLowerCase().includes(q)) ||
          (Array.isArray(p.manufacturingNo) ? p.manufacturingNo.some((m) => m.toLowerCase().includes(q)) : (p.manufacturingNo || '').toLowerCase().includes(q)))
    )
  }, [parts, search, dateFrom, dateTo, fyStart, fyEnd])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.partNo.trim()) e.partNo = 'Part No is required'
    if (!form.name.trim()) e.name = 'Name is required'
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
      rows,
      rmWeight: item.rmWeight != null ? String(item.rmWeight) : '',
      finishedGoodsWeight: item.finishedGoodsWeight != null ? String(item.finishedGoodsWeight) : '',
      scrapWeight: item.scrapWeight != null ? String(item.scrapWeight) : '',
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
      rows,
      rmWeight: item.rmWeight != null ? String(item.rmWeight) : '',
      finishedGoodsWeight: item.finishedGoodsWeight != null ? String(item.finishedGoodsWeight) : '',
      scrapWeight: item.scrapWeight != null ? String(item.scrapWeight) : '',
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
    const makes = form.rows.map((r) => r.make.trim()).filter(Boolean)
    const mfgs = form.rows.map((r) => r.manufacturingNo.trim()).filter(Boolean)
    const payload = {
      partNo: form.partNo, name: form.name, revision: form.revision || null,
      drawingNo: form.drawingNo || null, drawingRevision: form.drawingRevision || null,
      make: makes.length > 0 ? makes : null,
      manufacturingNo: mfgs.length > 0 ? mfgs : null,
      rmWeight: form.rmWeight ? parseFloat(form.rmWeight) : null,
      finishedGoodsWeight: form.finishedGoodsWeight ? parseFloat(form.finishedGoodsWeight) : null,
      scrapWeight: form.scrapWeight ? parseFloat(form.scrapWeight) : null,
    }
    try {
      if (editId) {
        await updatePart(editId, payload)
      } else {
        await addPart(payload)
      }
      toast.success(editId ? 'Part updated successfully' : 'Part created successfully')
      setShowForm(false)
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to save part'
      toast.error(typeof msg === 'string' ? msg : 'Failed to save part. Please check all fields.')
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deletePart(deleteId)
      toast.success('Part deleted successfully')
      setDeleteId(null)
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to delete part'
      toast.error(typeof msg === 'string' ? msg : 'Failed to delete part')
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

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Engineering / Planning</span><span>/</span><span className="text-text-primary font-medium">{getName('raw_material')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('raw_material')}</h1><p className="text-sm text-text-muted mt-0.5">Raw material master data</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search parts..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo('') }}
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
                   <th className="px-3 py-2 text-left font-medium text-text-muted">Make</th>
                   <th className="px-3 py-2 text-left font-medium text-text-muted">Manufacturing No</th>
                   <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                 </tr></thead>
                 <tbody className="divide-y divide-border">
                   {filtered.map((item) => (
                     <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                       <td className="px-3 py-2 text-text-primary font-medium">{item.partNo}</td>
                       <td className="px-3 py-2 text-text-primary">{item.name}</td>
                       <td className="px-3 py-2 text-text-muted">{item.revision || '-'}</td>
                       <td className="px-3 py-2 text-text-muted">{item.drawingNo || '-'}</td>
                       <td className="px-3 py-2 text-text-muted">{item.drawingRevision || '-'}</td>
                       <td className="px-3 py-2">{renderPairTags(item.make)}</td>
                       <td className="px-3 py-2">{renderPairTags(item.manufacturingNo)}</td>
                       <td className="px-3 py-2 text-right">
                         <div className="flex items-center justify-end gap-1">
                           <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                           <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                           <button onClick={() => setDeleteId(item.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                         </div>
                       </td>
                     </tr>
                   ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Part' : 'Add Part'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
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

          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            <Input id="rmWeight" label="RM Weight (kg)" placeholder="e.g. 10.5" type="number" value={form.rmWeight} onChange={(e) => setWeightField('rmWeight', e.target.value)} />
            <Input id="finishedGoodsWeight" label="Finished Goods Weight (kg)" placeholder="e.g. 8.2" type="number" value={form.finishedGoodsWeight} onChange={(e) => setWeightField('finishedGoodsWeight', e.target.value)} />
            <Input id="scrapWeight" label="Scrap Weight (kg) — Auto-calculated" placeholder="Auto-calculated" type="number" value={form.scrapWeight} disabled />
          </div>
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Part" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this part? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
