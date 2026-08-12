'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useQualityStore } from '@/store/qualityStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { Eye, Plus, Pencil, Trash2 } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'

interface FormData {
  instrumentId: string; instrumentName: string; type: string; range: string
  leastCount: string; makeModel: string; location: string; calibrationStatus: string; remarks: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  instrumentId: '', instrumentName: '', type: '', range: '',
  leastCount: '', makeModel: '', location: '', calibrationStatus: 'Calibrated', remarks: '',
}

const typeOpts = [
  { value: 'Vernier Caliper', label: 'Vernier Caliper' },
  { value: 'Micrometer', label: 'Micrometer' },
  { value: 'Height Gauge', label: 'Height Gauge' },
  { value: 'CMM', label: 'CMM' },
  { value: 'Gauge Block', label: 'Gauge Block' },
  { value: 'Other', label: 'Other' },
]

const calStatusOpts = [
  { value: 'Calibrated', label: 'Calibrated' },
  { value: 'Due', label: 'Due' },
  { value: 'Out of Service', label: 'Out of Service' },
]

export default function InstrumentPage() {
  const { instruments, addInstrument, updateInstrument, deleteInstrument, fetchInstruments } = useQualityStore()
  useEffect(() => { fetchInstruments() }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [calStatus, setCalStatus] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return instruments.filter(
      (i) =>
        inDateRange(i.createdAt, dateFrom || fyStart, dateTo || fyEnd) &&
        (!calStatus || i.calibrationStatus === calStatus) &&
        (!q ||
          i.instrumentId.toLowerCase().includes(q) ||
          i.instrumentName.toLowerCase().includes(q) ||
          (i.type || '').toLowerCase().includes(q))
    )
  }, [instruments, search, dateFrom, dateTo, fyStart, fyEnd, calStatus])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.instrumentId.trim()) e.instrumentId = 'Instrument ID is required'
    if (!form.instrumentName.trim()) e.instrumentName = 'Instrument Name is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: typeof instruments[0]) {
    setForm({
      instrumentId: item.instrumentId, instrumentName: item.instrumentName,
      type: item.type, range: item.range || '', leastCount: item.leastCount || '',
      makeModel: item.makeModel || '', location: item.location || '',
      calibrationStatus: item.calibrationStatus, remarks: item.remarks || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: typeof instruments[0]) {
    setForm({
      instrumentId: item.instrumentId, instrumentName: item.instrumentName,
      type: item.type, range: item.range || '', leastCount: item.leastCount || '',
      makeModel: item.makeModel || '', location: item.location || '',
      calibrationStatus: item.calibrationStatus, remarks: item.remarks || '',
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
      updateInstrument(editId, form)
    } else {
      addInstrument(form)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteInstrument(deleteId)
    setDeleteId(null)
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Quality</span><span>/</span><span className="text-text-primary font-medium">Instrument</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Instrument</h1><p className="text-sm text-text-muted mt-0.5">Measuring instruments and gauges master</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search instruments..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setCalStatus('') }}
            count={filtered.length}
          >
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Calibration Status</label>
              <Select className="w-44" options={[{ value: '', label: 'All Status' }, ...calStatusOpts]} value={calStatus} onChange={(e) => setCalStatus(e.target.value)} />
            </div>
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching instruments found' : 'No records yet. Click "Create New" to add an instrument.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Instrument ID</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Instrument Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Type</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Range</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Least Count</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Location</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Calibration Status</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.instrumentId}</td>
                      <td className="px-3 py-2 text-text-primary">{item.instrumentName}</td>
                      <td className="px-3 py-2 text-text-muted">{item.type || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.range || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.leastCount || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.location || '-'}</td>
                      <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${item.calibrationStatus === 'Calibrated' ? 'bg-success/10 text-success' : item.calibrationStatus === 'Due' ? 'bg-warning/10 text-warning' : 'bg-error/10 text-error'}`}>{item.calibrationStatus}</span></td>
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
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} /></>
          )}
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Instrument' : 'Add Instrument'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="instId" label="Instrument ID *" placeholder="e.g. INST-001" value={form.instrumentId} onChange={(e) => setVal('instrumentId', e.target.value)} error={errors.instrumentId} />
          <Input id="instName" label="Instrument Name *" placeholder="e.g. Digital Vernier Caliper" value={form.instrumentName} onChange={(e) => setVal('instrumentName', e.target.value)} error={errors.instrumentName} />
          <Select id="instType" label="Type" options={typeOpts} placeholder="Select type..." value={form.type} onChange={(e) => setVal('type', e.target.value)} />
          <Input id="instRange" label="Range" placeholder="e.g. 0-150 mm" value={form.range} onChange={(e) => setVal('range', e.target.value)} />
          <Input id="instLc" label="Least Count / Accuracy" placeholder="e.g. 0.01 mm" value={form.leastCount} onChange={(e) => setVal('leastCount', e.target.value)} />
          <Input id="instModel" label="Make / Model" placeholder="e.g. Mitutoyo 500-197" value={form.makeModel} onChange={(e) => setVal('makeModel', e.target.value)} />
          <Input id="instLocation" label="Location" placeholder="e.g. QCI Rack B2" value={form.location} onChange={(e) => setVal('location', e.target.value)} />
          <Select id="instCalStatus" label="Calibration Status" options={calStatusOpts} value={form.calibrationStatus} onChange={(e) => setVal('calibrationStatus', e.target.value)} />
          <Input id="instRemarks" label="Remarks" placeholder="Additional notes..." value={form.remarks} onChange={(e) => setVal('remarks', e.target.value)} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Instrument" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this instrument? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
