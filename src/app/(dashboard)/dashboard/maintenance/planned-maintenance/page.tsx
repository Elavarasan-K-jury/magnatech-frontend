'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useMaintenanceStore } from '@/store/maintenanceStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Eye, Plus, Pencil, Trash2 } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'

interface FormData {
  pmId: string; machineId: string; machineName: string; maintenanceType: string
  frequency: string; frequencyValue: string; lastDoneDate: string; nextDueDate: string
  responsiblePerson: string; status: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  pmId: '', machineId: '', machineName: '', maintenanceType: '',
  frequency: '', frequencyValue: '', lastDoneDate: '', nextDueDate: '',
  responsiblePerson: '', status: 'Due',
}

const maintTypeOpts = [
  { value: 'Lubrication', label: 'Lubrication' },
  { value: 'Calibration', label: 'Calibration' },
  { value: 'Inspection', label: 'Inspection' },
  { value: 'Overhaul', label: 'Overhaul' },
  { value: 'Other', label: 'Other' },
]

const freqOpts = [
  { value: 'Daily', label: 'Daily' },
  { value: 'Weekly', label: 'Weekly' },
  { value: 'Monthly', label: 'Monthly' },
  { value: 'Quarterly', label: 'Quarterly' },
  { value: 'Yearly', label: 'Yearly' },
  { value: 'Hours-based', label: 'Hours-based' },
]

const statusOpts = [
  { value: 'Due', label: 'Due' },
  { value: 'Upcoming', label: 'Upcoming' },
  { value: 'Completed', label: 'Completed' },
  { value: 'Overdue', label: 'Overdue' },
]

function calcNextDue(lastDone: string, frequency: string, freqValue: number): string {
  if (!lastDone) return ''
  const date = new Date(lastDone)
  if (isNaN(date.getTime())) return ''
  switch (frequency) {
    case 'Daily': date.setDate(date.getDate() + (freqValue || 1)); break
    case 'Weekly': date.setDate(date.getDate() + 7 * (freqValue || 1)); break
    case 'Monthly': date.setMonth(date.getMonth() + (freqValue || 1)); break
    case 'Quarterly': date.setMonth(date.getMonth() + 3 * (freqValue || 1)); break
    case 'Yearly': date.setFullYear(date.getFullYear() + (freqValue || 1)); break
    case 'Hours-based': break
    default: break
  }
  return date.toISOString().slice(0, 10)
}

export default function PlannedMaintenancePage() {
  const { machines, plannedMaintenances, addPlannedMaintenance, updatePlannedMaintenance, deletePlannedMaintenance, fetchMachines, fetchPlannedMaintenances } = useMaintenanceStore()
  useEffect(() => { fetchMachines(); fetchPlannedMaintenances() }, [])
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

  const machineOpts = machines.map((m) => ({ value: m.id, label: m.machineName }))

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return plannedMaintenances.filter(
      (p) =>
        inDateRange(p.nextDueDate || '', dateFrom || fyStart, dateTo || fyEnd) &&
        (!status || p.status === status) &&
        (!q ||
          p.pmId.toLowerCase().includes(q) ||
          p.machineName.toLowerCase().includes(q) ||
          p.maintenanceType.toLowerCase().includes(q))
    )
  }, [plannedMaintenances, search, dateFrom, dateTo, fyStart, fyEnd, status])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.pmId.trim()) e.pmId = 'PM ID is required'
    if (!form.machineId) e.machineId = 'Machine Name is required'
    if (!form.nextDueDate.trim()) e.nextDueDate = 'Next Due Date is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: typeof plannedMaintenances[0]) {
    setForm({
      pmId: item.pmId, machineId: item.machineId, machineName: item.machineName,
      maintenanceType: item.maintenanceType, frequency: item.frequency,
      frequencyValue: item.frequencyValue?.toString() || '',
      lastDoneDate: item.lastDoneDate || '', nextDueDate: item.nextDueDate || '',
      responsiblePerson: item.responsiblePerson || '', status: item.status,
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: typeof plannedMaintenances[0]) {
    setForm({
      pmId: item.pmId, machineId: item.machineId, machineName: item.machineName,
      maintenanceType: item.maintenanceType, frequency: item.frequency,
      frequencyValue: item.frequencyValue?.toString() || '',
      lastDoneDate: item.lastDoneDate || '', nextDueDate: item.nextDueDate || '',
      responsiblePerson: item.responsiblePerson || '', status: item.status,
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
      pmId: form.pmId, machineId: form.machineId, machineName: form.machineName,
      maintenanceType: form.maintenanceType, frequency: form.frequency,
      frequencyValue: form.frequencyValue ? parseInt(form.frequencyValue) : null,
      lastDoneDate: form.lastDoneDate || null,
      nextDueDate: form.nextDueDate || null,
      responsiblePerson: form.responsiblePerson || null, status: form.status,
    }
    if (editId) {
      updatePlannedMaintenance(editId, payload)
    } else {
      addPlannedMaintenance(payload)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deletePlannedMaintenance(deleteId)
    setDeleteId(null)
  }

  function handleMachineChange(id: string) {
    const m = machines.find((x) => x.id === id)
    setForm((prev) => ({
      ...prev, machineId: id,
      machineName: m ? m.machineName : '',
    }))
    if (errors.machineId) setErrors((prev) => { const n = { ...prev }; delete n.machineId; return n })
  }

  useEffect(() => {
    if (form.lastDoneDate && form.frequency && form.frequencyValue) {
      const val = parseInt(form.frequencyValue)
      if (!isNaN(val) && val > 0) {
        const next = calcNextDue(form.lastDoneDate, form.frequency, val)
        if (next) setForm((prev) => ({ ...prev, nextDueDate: next }))
      }
    }
  }, [form.lastDoneDate, form.frequency, form.frequencyValue])

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  function autoCalcStatus(nextDue: string): string {
    if (!nextDue) return 'Due'
    const d = new Date(nextDue)
    const now = new Date()
    if (isNaN(d.getTime())) return 'Due'
    const diff = d.getTime() - now.getTime()
    if (diff < 0) return 'Overdue'
    if (diff < 7 * 24 * 60 * 60 * 1000) return 'Due'
    return 'Upcoming'
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Maintenance</span><span>/</span><span className="text-text-primary font-medium">Planned Maintenance</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Planned Maintenance</h1><p className="text-sm text-text-muted mt-0.5">Preventive maintenance schedule</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search planned maintenance..."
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
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching records found' : 'No records yet. Click "Create New" to add planned maintenance.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">PM ID</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Machine Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Maintenance Type</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Frequency</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Last Done Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Next Due Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => {
                    const st = item.status || autoCalcStatus(item.nextDueDate || '')
                    return (
                      <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                        <td className="px-3 py-2 text-text-primary font-medium">{item.pmId}</td>
                        <td className="px-3 py-2 text-text-primary">{item.machineName}</td>
                        <td className="px-3 py-2 text-text-muted">{item.maintenanceType}</td>
                        <td className="px-3 py-2 text-text-muted">{item.frequency}{item.frequencyValue ? ` (${item.frequencyValue})` : ''}</td>
                        <td className="px-3 py-2 text-text-muted">{item.lastDoneDate || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{item.nextDueDate || '-'}</td>
                        <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${st === 'Overdue' ? 'bg-error/10 text-error' : st === 'Due' ? 'bg-warning/10 text-warning' : st === 'Completed' ? 'bg-success/10 text-success' : 'bg-text-muted/10 text-text-muted'}`}>{st}</span></td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                            <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                            <button onClick={() => setDeleteId(item.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Planned Maintenance' : 'Add Planned Maintenance'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="pmPmId" label="PM ID *" placeholder="e.g. PM-001" value={form.pmId} onChange={(e) => setVal('pmId', e.target.value)} error={errors.pmId} />
          {machineOpts.length > 0 ? (
            <Select id="pmMachine" label="Machine Name *" options={machineOpts} placeholder="Select machine..." value={form.machineId} onChange={(e) => handleMachineChange(e.target.value)} error={errors.machineId} />
          ) : (
            <Input id="pmMachine" label="Machine Name *" placeholder="No machines yet" disabled value={form.machineName} />
          )}
          <Select id="pmType" label="Maintenance Type" options={maintTypeOpts} placeholder="Select type..." value={form.maintenanceType} onChange={(e) => setVal('maintenanceType', e.target.value)} />
          <Select id="pmFreq" label="Frequency" options={freqOpts} placeholder="Select frequency..." value={form.frequency} onChange={(e) => setVal('frequency', e.target.value)} />
          <Input id="pmFreqVal" label="Frequency Value" type="number" placeholder="e.g. 30 (days/hours)" value={form.frequencyValue} onChange={(e) => setVal('frequencyValue', e.target.value)} />
          <Input id="pmLastDone" label="Last Done Date" type="date" value={form.lastDoneDate} onChange={(e) => setVal('lastDoneDate', e.target.value)} />
          <Input id="pmNextDue" label="Next Due Date *" type="date" value={form.nextDueDate} onChange={(e) => setVal('nextDueDate', e.target.value)} error={errors.nextDueDate} />
          <Input id="pmPerson" label="Responsible Person" placeholder="e.g. John Doe" value={form.responsiblePerson} onChange={(e) => setVal('responsiblePerson', e.target.value)} />
          <Select id="pmStatus" label="Status" options={statusOpts} value={form.status} onChange={(e) => setVal('status', e.target.value)} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Planned Maintenance" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this planned maintenance record? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
