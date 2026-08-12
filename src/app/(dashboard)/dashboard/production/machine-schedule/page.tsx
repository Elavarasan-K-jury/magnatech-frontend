'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { FilterBar } from '@/components/ui/FilterBar'
import { useProductionStore } from '@/store/productionStore'
import { Eye, Plus, Pencil, Trash2 } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import type { MachineSchedule } from '@/types'

interface FormData {
  machineName: string; workOrderBatchNumber: string; operationDetail: string
  scheduledDate: string; shift: string; setupTime: string; machineTime: string; status: string; scheduleId: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  machineName: '', workOrderBatchNumber: '', operationDetail: '',
  scheduledDate: '', shift: '', setupTime: '', machineTime: '', status: 'Scheduled', scheduleId: '',
}

const shiftOpts = [
  { value: 'Day', label: 'Day' },
  { value: 'Night', label: 'Night' },
  { value: 'General', label: 'General' },
]

const statusOpts = [
  { value: 'Scheduled', label: 'Scheduled' },
  { value: 'In Progress', label: 'In Progress' },
  { value: 'Completed', label: 'Completed' },
  { value: 'Cancelled', label: 'Cancelled' },
]

export default function MachineSchedulePage() {
  const { machineSchedules, addMachineSchedule, updateMachineSchedule, deleteMachineSchedule, fetchMachineSchedules } = useProductionStore()
  useEffect(() => { fetchMachineSchedules() }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return machineSchedules.filter(
      (m) =>
        inDateRange(m.scheduledDate, dateFrom || fyStart, dateTo || fyEnd) &&
        (!statusFilter || m.status === statusFilter) &&
        (!q ||
          m.machineName.toLowerCase().includes(q) ||
          (m.workOrderBatchNumber || '').toLowerCase().includes(q) ||
          (m.operationDetail || '').toLowerCase().includes(q))
    )
  }, [machineSchedules, search, dateFrom, dateTo, fyStart, fyEnd, statusFilter])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.machineName.trim()) e.machineName = 'Machine Name is required'
    if (!form.status.trim()) e.status = 'Status is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: MachineSchedule) {
    setForm({
      machineName: item.machineName, workOrderBatchNumber: item.workOrderBatchNumber || '',
      operationDetail: item.operationDetail || '', scheduledDate: item.scheduledDate || '',
      shift: item.shift || '', setupTime: item.setupTime || '', machineTime: item.machineTime || '',
      status: item.status, scheduleId: item.scheduleId || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: MachineSchedule) {
    setForm({
      machineName: item.machineName, workOrderBatchNumber: item.workOrderBatchNumber || '',
      operationDetail: item.operationDetail || '', scheduledDate: item.scheduledDate || '',
      shift: item.shift || '', setupTime: item.setupTime || '', machineTime: item.machineTime || '',
      status: item.status, scheduleId: item.scheduleId || '',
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
      updateMachineSchedule(editId, form)
    } else {
      addMachineSchedule(form)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteMachineSchedule(deleteId)
    setDeleteId(null)
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Production</span><span>/</span><span className="text-text-primary font-medium">Machine Schedule</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Machine Schedule</h1><p className="text-sm text-text-muted mt-0.5">Machine scheduling and allocation</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search schedules..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setStatusFilter('') }}
            count={filtered.length}
          >
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Status</label>
              <Select className="w-44" options={[{ value: '', label: 'All Statuses' }, ...statusOpts]} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} />
            </div>
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching schedules found' : 'No records yet. Click "Create New" to add a schedule.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Machine Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Work Order Batch</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Operation</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Scheduled Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Shift</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Setup Time</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Machine Time</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.machineName}</td>
                      <td className="px-3 py-2 text-text-muted">{item.workOrderBatchNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.operationDetail || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.scheduledDate || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.shift || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.setupTime || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.machineTime || '-'}</td>
                      <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${item.status === 'Completed' ? 'bg-success/10 text-success' : item.status === 'In Progress' ? 'bg-warning/10 text-warning' : item.status === 'Cancelled' ? 'bg-error/10 text-error' : 'bg-text-muted/10 text-text-muted'}`}>{item.status}</span></td>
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
        title={editId ? 'Edit Machine Schedule' : 'Add Machine Schedule'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="msMachine" label="Machine Name *" placeholder="e.g. CNC-01" value={form.machineName} onChange={(e) => setVal('machineName', e.target.value)} error={errors.machineName} />
          <Input id="msSchId" label="Schedule ID" placeholder="e.g. SCH-001" value={form.scheduleId} onChange={(e) => setVal('scheduleId', e.target.value)} />
          <Input id="msBatch" label="Work Order Batch Number" placeholder="e.g. BATCH-001" value={form.workOrderBatchNumber} onChange={(e) => setVal('workOrderBatchNumber', e.target.value)} />
          <Input id="msOp" label="Operation Detail" placeholder="e.g. CNC Turning" value={form.operationDetail} onChange={(e) => setVal('operationDetail', e.target.value)} />
          <Input id="msDate" label="Scheduled Date" type="date" value={form.scheduledDate} onChange={(e) => setVal('scheduledDate', e.target.value)} />
          <Select id="msShift" label="Shift" options={shiftOpts} placeholder="Select shift..." value={form.shift} onChange={(e) => setVal('shift', e.target.value)} />
          <Input id="msSetup" label="Setup Time" placeholder="e.g. 30 min" value={form.setupTime} onChange={(e) => setVal('setupTime', e.target.value)} />
          <Input id="msMachTime" label="Machine Time" placeholder="e.g. 15 min" value={form.machineTime} onChange={(e) => setVal('machineTime', e.target.value)} />
          <Select id="msStatus" label="Status *" options={statusOpts} value={form.status} onChange={(e) => setVal('status', e.target.value)} error={errors.status} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Machine Schedule" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this machine schedule? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
