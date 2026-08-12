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
  machineId: string; machineName: string; machineType: string
  makeModel: string; location: string; installationDate: string; status: string; remarks: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  machineId: '', machineName: '', machineType: '',
  makeModel: '', location: '', installationDate: '', status: 'Running', remarks: '',
}

const typeOpts = [
  { value: 'CNC', label: 'CNC' },
  { value: 'Lathe', label: 'Lathe' },
  { value: 'Milling', label: 'Milling' },
  { value: 'Grinding', label: 'Grinding' },
  { value: 'Drilling', label: 'Drilling' },
  { value: 'Other', label: 'Other' },
]

const statusOpts = [
  { value: 'Running', label: 'Running' },
  { value: 'Idle', label: 'Idle' },
  { value: 'Under Maintenance', label: 'Under Maintenance' },
  { value: 'Breakdown', label: 'Breakdown' },
]

export default function MachineDetailPage() {
  const { machines, addMachine, updateMachine, deleteMachine, fetchMachines } = useMaintenanceStore()
  useEffect(() => { fetchMachines() }, [])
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

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return machines.filter(
      (m) =>
        inDateRange(m.installationDate || m.createdAt, dateFrom || fyStart, dateTo || fyEnd) &&
        (!status || m.status === status) &&
        (!q ||
          m.machineId.toLowerCase().includes(q) ||
          m.machineName.toLowerCase().includes(q) ||
          (m.makeModel || '').toLowerCase().includes(q) ||
          (m.location || '').toLowerCase().includes(q))
    )
  }, [machines, search, dateFrom, dateTo, fyStart, fyEnd, status])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.machineId.trim()) e.machineId = 'Machine ID is required'
    if (!form.machineName.trim()) e.machineName = 'Machine Name is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: typeof machines[0]) {
    setForm({
      machineId: item.machineId, machineName: item.machineName,
      machineType: item.machineType, makeModel: item.makeModel || '',
      location: item.location || '', installationDate: item.installationDate || '',
      status: item.status, remarks: item.remarks || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: typeof machines[0]) {
    setForm({
      machineId: item.machineId, machineName: item.machineName,
      machineType: item.machineType, makeModel: item.makeModel || '',
      location: item.location || '', installationDate: item.installationDate || '',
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
    if (editId) {
      updateMachine(editId, form)
    } else {
      addMachine(form)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteMachine(deleteId)
    setDeleteId(null)
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Maintenance</span><span>/</span><span className="text-text-primary font-medium">Machine Detail</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Machine Detail</h1><p className="text-sm text-text-muted mt-0.5">Master list of all machines on the shop floor</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search machines..."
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
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching machines found' : 'No records yet. Click "Create New" to add a machine.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Machine ID</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Machine Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Type</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Make / Model</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Location</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Installation Date</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.machineId}</td>
                      <td className="px-3 py-2 text-text-primary">{item.machineName}</td>
                      <td className="px-3 py-2 text-text-muted">{item.machineType || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.makeModel || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.location || '-'}</td>
                      <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${item.status === 'Running' ? 'bg-success/10 text-success' : item.status === 'Idle' ? 'bg-text-muted/10 text-text-muted' : item.status === 'Under Maintenance' ? 'bg-warning/10 text-warning' : 'bg-error/10 text-error'}`}>{item.status}</span></td>
                      <td className="px-3 py-2 text-text-muted">{item.installationDate || '-'}</td>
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
        title={editId ? 'Edit Machine' : 'Add Machine'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="mdMachineId" label="Machine ID *" placeholder="e.g. MCH-001" value={form.machineId} onChange={(e) => setVal('machineId', e.target.value)} error={errors.machineId} />
          <Input id="mdMachineName" label="Machine Name *" placeholder="e.g. CNC Turning Center" value={form.machineName} onChange={(e) => setVal('machineName', e.target.value)} error={errors.machineName} />
          <Select id="mdMachineType" label="Machine Type" options={typeOpts} placeholder="Select type..." value={form.machineType} onChange={(e) => setVal('machineType', e.target.value)} />
          <Input id="mdMakeModel" label="Make / Model" placeholder="e.g. Fanuc Robodrill" value={form.makeModel} onChange={(e) => setVal('makeModel', e.target.value)} />
          <Input id="mdLocation" label="Location / Shop Floor Section" placeholder="e.g. Section A" value={form.location} onChange={(e) => setVal('location', e.target.value)} />
          <Input id="mdInstallDate" label="Installation Date" type="date" value={form.installationDate} onChange={(e) => setVal('installationDate', e.target.value)} />
          <Select id="mdStatus" label="Status" options={statusOpts} value={form.status} onChange={(e) => setVal('status', e.target.value)} />
          <Input id="mdRemarks" label="Remarks" placeholder="Additional notes..." value={form.remarks} onChange={(e) => setVal('remarks', e.target.value)} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Machine" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this machine? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
