'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { FilterBar } from '@/components/ui/FilterBar'
import { useEngineeringStore } from '@/store/engineeringStore'
import { Eye, Plus, Pencil, Trash2 } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import type { PartDetail } from '@/types'

interface FormData {
  partNo: string; name: string; revision: string; drawingNo: string; drawingRevision: string
  make: string; manufacturing: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  partNo: '', name: '', revision: '', drawingNo: '', drawingRevision: '',
  make: '', manufacturing: '',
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
          (p.make || '').toLowerCase().includes(q) ||
          (p.manufacturing || '').toLowerCase().includes(q))
    )
  }, [parts, search, dateFrom, dateTo, fyStart, fyEnd])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.partNo.trim()) e.partNo = 'Part No is required'
    if (!form.name.trim()) e.name = 'Name is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: PartDetail) {
    setForm({
      partNo: item.partNo, name: item.name, revision: item.revision || '',
      drawingNo: item.drawingNo || '', drawingRevision: item.drawingRevision || '',
      make: item.make || '', manufacturing: item.manufacturing || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: PartDetail) {
    setForm({
      partNo: item.partNo, name: item.name, revision: item.revision || '',
      drawingNo: item.drawingNo || '', drawingRevision: item.drawingRevision || '',
      make: item.make || '', manufacturing: item.manufacturing || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('view')
    setShowForm(true)

  }
  function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    if (editId) {
      updatePart(editId, form)
    } else {
      addPart(form)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deletePart(deleteId)
    setDeleteId(null)
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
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
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Drawing Revision</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Make</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Manufacturing</th>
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
                      <td className="px-3 py-2">
                        {item.make ? <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${item.make === 'Make' ? 'bg-primary/10 text-primary' : 'bg-warning/10 text-warning'}`}>{item.make}</span> : '-'}
                      </td>
                      <td className="px-3 py-2 text-text-muted">{item.manufacturing || '-'}</td>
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
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="partNo" label="Part No *" placeholder="e.g. PRT-001" value={form.partNo} onChange={(e) => setVal('partNo', e.target.value)} error={errors.partNo} />
          <Input id="name" label="Name *" placeholder="e.g. Bolt M10" value={form.name} onChange={(e) => setVal('name', e.target.value)} error={errors.name} />
          <Input id="revision" label="Revision" placeholder="e.g. Rev A" value={form.revision} onChange={(e) => setVal('revision', e.target.value)} />
          <Input id="drawingNo" label="Drawing No" placeholder="e.g. DWG-001" value={form.drawingNo} onChange={(e) => setVal('drawingNo', e.target.value)} />
          <Input id="drawingRevision" label="Drawing Revision" placeholder="e.g. Rev A" value={form.drawingRevision} onChange={(e) => setVal('drawingRevision', e.target.value)} />
          <Input id="make" label="Make" placeholder="e.g. Make / Buy" value={form.make} onChange={(e) => setVal('make', e.target.value)} />
          <Input id="manufacturing" label="Manufacturing" placeholder="e.g. CNC Machining" value={form.manufacturing} onChange={(e) => setVal('manufacturing', e.target.value)} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Part" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this part? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
