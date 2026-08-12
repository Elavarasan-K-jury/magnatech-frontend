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
import { Eye, Plus, Pencil, Trash2 } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'

interface FormData {
  calibrationId: string; instrumentId: string; instrumentName: string; agency: string
  frequency: string; lastCalibrationDate: string; nextDueDate: string; certNo: string; status: string; remarks: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  calibrationId: '', instrumentId: '', instrumentName: '', agency: '',
  frequency: '', lastCalibrationDate: '', nextDueDate: '', certNo: '', status: 'Calibrated', remarks: '',
}

const freqOpts = [
  { value: 'Monthly', label: 'Monthly' },
  { value: 'Quarterly', label: 'Quarterly' },
  { value: 'Half-Yearly', label: 'Half-Yearly' },
  { value: 'Yearly', label: 'Yearly' },
]

const statusOpts = [
  { value: 'Calibrated', label: 'Calibrated' },
  { value: 'Due', label: 'Due' },
  { value: 'Overdue', label: 'Overdue' },
]

function calcNextDue(lastDate: string, frequency: string): string {
  if (!lastDate) return ''
  const date = new Date(lastDate)
  if (isNaN(date.getTime())) return ''
  switch (frequency) {
    case 'Monthly': date.setMonth(date.getMonth() + 1); break
    case 'Quarterly': date.setMonth(date.getMonth() + 3); break
    case 'Half-Yearly': date.setMonth(date.getMonth() + 6); break
    case 'Yearly': date.setFullYear(date.getFullYear() + 1); break
    default: break
  }
  return date.toISOString().slice(0, 10)
}

export default function CalibrationPlanPage() {
  const { instruments, calibrationPlans, addCalibrationPlan, updateCalibrationPlan, deleteCalibrationPlan, fetchInstruments, fetchCalibrationPlans } = useQualityStore()
  useEffect(() => { fetchInstruments(); fetchCalibrationPlans() }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [status, setStatus] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})

  const instOpts = instruments.map((i) => ({ value: i.id, label: `${i.instrumentId} - ${i.instrumentName}` }))

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return calibrationPlans.filter(
      (c) =>
        inDateRange(c.nextDueDate || '', dateFrom || fyStart, dateTo || fyEnd) &&
        (!status || c.status === status) &&
        (!q ||
          c.calibrationId.toLowerCase().includes(q) ||
          c.instrumentName.toLowerCase().includes(q))
    )
  }, [calibrationPlans, search, dateFrom, dateTo, fyStart, fyEnd, status])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.calibrationId.trim()) e.calibrationId = 'Calibration ID is required'
    if (!form.instrumentId) e.instrumentId = 'Instrument Name is required'
    if (!form.nextDueDate.trim()) e.nextDueDate = 'Next Due Date is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: typeof calibrationPlans[0]) {
    setForm({
      calibrationId: item.calibrationId, instrumentId: item.instrumentId,
      instrumentName: item.instrumentName, agency: item.agency || '',
      frequency: item.frequency, lastCalibrationDate: item.lastCalibrationDate || '',
      nextDueDate: item.nextDueDate || '', certNo: item.certNo || '',
      status: item.status, remarks: item.remarks || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: typeof calibrationPlans[0]) {
    setForm({
      calibrationId: item.calibrationId, instrumentId: item.instrumentId,
      instrumentName: item.instrumentName, agency: item.agency || '',
      frequency: item.frequency, lastCalibrationDate: item.lastCalibrationDate || '',
      nextDueDate: item.nextDueDate || '', certNo: item.certNo || '',
      status: item.status, remarks: item.remarks || '',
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
    const payload = {
      calibrationId: form.calibrationId, instrumentId: form.instrumentId,
      instrumentName: form.instrumentName, agency: form.agency || null,
      frequency: form.frequency, lastCalibrationDate: form.lastCalibrationDate || null,
      nextDueDate: form.nextDueDate || null, certNo: form.certNo || null,
      status: form.status, remarks: form.remarks || null,
    }
    if (editId) {
      updateCalibrationPlan(editId, payload)
    } else {
      addCalibrationPlan(payload)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteCalibrationPlan(deleteId)
    setDeleteId(null)
  }

  function handleInstrumentChange(id: string) {
    const inst = instruments.find((x) => x.id === id)
    setForm((prev) => ({
      ...prev, instrumentId: id,
      instrumentName: inst ? `${inst.instrumentId} - ${inst.instrumentName}` : '',
    }))
    if (errors.instrumentId) setErrors((prev) => { const n = { ...prev }; delete n.instrumentId; return n })
  }

  useEffect(() => {
    if (form.lastCalibrationDate && form.frequency) {
      const next = calcNextDue(form.lastCalibrationDate, form.frequency)
      if (next) setForm((prev) => ({ ...prev, nextDueDate: next }))
    }
  }, [form.lastCalibrationDate, form.frequency])

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Quality</span><span>/</span><span className="text-text-primary font-medium">Calibration Plan</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Calibration Plan</h1><p className="text-sm text-text-muted mt-0.5">Instrument calibration schedule</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search calibration plans..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setStatus('') }}
            count={filtered.length}
          >
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Status</label>
              <Select className="w-44" options={[{ value: '', label: 'All Status' }, ...statusOpts]} value={status} onChange={(e) => setStatus(e.target.value)} />
            </div>
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching records found' : 'No records yet. Click "Create New" to add a calibration plan.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Calibration ID</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Instrument Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Frequency</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Last Calibration</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Next Due Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.calibrationId}</td>
                      <td className="px-3 py-2 text-text-primary">{item.instrumentName}</td>
                      <td className="px-3 py-2 text-text-muted">{item.frequency}</td>
                      <td className="px-3 py-2 text-text-muted">{item.lastCalibrationDate || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.nextDueDate || '-'}</td>
                      <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${item.status === 'Calibrated' ? 'bg-success/10 text-success' : item.status === 'Due' ? 'bg-warning/10 text-warning' : 'bg-error/10 text-error'}`}>{item.status}</span></td>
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
        title={editId ? 'Edit Calibration Plan' : 'Add Calibration Plan'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="cpCalibId" label="Calibration ID *" placeholder="e.g. CAL-001" value={form.calibrationId} onChange={(e) => setVal('calibrationId', e.target.value)} error={errors.calibrationId} />
          {instOpts.length > 0 ? (
            <Select id="cpInst" label="Instrument Name *" options={instOpts} placeholder="Select instrument..." value={form.instrumentId} onChange={(e) => handleInstrumentChange(e.target.value)} error={errors.instrumentId} />
          ) : (
            <Input id="cpInst" label="Instrument Name *" placeholder="No instruments yet" disabled value={form.instrumentName} />
          )}
          <Input id="cpAgency" label="Calibration Agency / Lab" placeholder="e.g. NABL Lab" value={form.agency} onChange={(e) => setVal('agency', e.target.value)} />
          <Select id="cpFreq" label="Frequency" options={freqOpts} placeholder="Select frequency..." value={form.frequency} onChange={(e) => setVal('frequency', e.target.value)} />
          <Input id="cpLastDate" label="Last Calibration Date" type="date" value={form.lastCalibrationDate} onChange={(e) => setVal('lastCalibrationDate', e.target.value)} />
          <Input id="cpNextDue" label="Next Due Date *" type="date" value={form.nextDueDate} onChange={(e) => setVal('nextDueDate', e.target.value)} error={errors.nextDueDate} />
          <Input id="cpCertNo" label="Certificate Number" placeholder="e.g. CERT-001" value={form.certNo} onChange={(e) => setVal('certNo', e.target.value)} />
          <Select id="cpStatus" label="Status" options={statusOpts} value={form.status} onChange={(e) => setVal('status', e.target.value)} />
          <Input id="cpRemarks" label="Remarks" placeholder="Additional notes..." value={form.remarks} onChange={(e) => setVal('remarks', e.target.value)} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Calibration Plan" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this calibration plan? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
