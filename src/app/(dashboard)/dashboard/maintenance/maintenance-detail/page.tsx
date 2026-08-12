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
  maintenanceNo: string; date: string; machineId: string; machineName: string
  relatedPmId: string; maintenanceType: string; problemDescription: string
  actionTaken: string; sparesUsed: string; downtimeStart: string; downtimeEnd: string
  downtimeDuration: string; technicianName: string; status: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  maintenanceNo: '', date: '', machineId: '', machineName: '', relatedPmId: '',
  maintenanceType: 'Breakdown', problemDescription: '', actionTaken: '', sparesUsed: '',
  downtimeStart: '', downtimeEnd: '', downtimeDuration: '', technicianName: '', status: 'Open',
}

const maintTypeOpts = [
  { value: 'Planned', label: 'Planned' },
  { value: 'Breakdown', label: 'Breakdown' },
]

const statusOpts = [
  { value: 'Open', label: 'Open' },
  { value: 'In Progress', label: 'In Progress' },
  { value: 'Completed', label: 'Completed' },
]

function calcDuration(start: string, end: string): string {
  if (!start || !end) return ''
  const s = new Date(`2000-01-01T${start}`)
  const e = new Date(`2000-01-01T${end}`)
  if (isNaN(s.getTime()) || isNaN(e.getTime())) return ''
  const diff = (e.getTime() - s.getTime()) / (1000 * 60 * 60)
  if (diff < 0) return ''
  return diff.toFixed(1)
}

export default function MaintenanceDetailPage() {
  const { machines, plannedMaintenances, spares, maintenanceDetails, addMaintenanceDetail, updateMaintenanceDetail, deleteMaintenanceDetail, fetchMachines, fetchPlannedMaintenances, fetchSpares, fetchMaintenanceDetails } = useMaintenanceStore()
  useEffect(() => { fetchMachines(); fetchPlannedMaintenances(); fetchSpares(); fetchMaintenanceDetails() }, [])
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
  const pmOpts = plannedMaintenances.map((p) => ({ value: p.id, label: `${p.pmId} - ${p.machineName}` }))
  const spareOpts = spares.map((s) => ({ value: `${s.sparePartId} - ${s.sparePartName}`, label: `${s.sparePartId} - ${s.sparePartName}` }))

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return maintenanceDetails.filter(
      (m) =>
        inDateRange(m.date, dateFrom || fyStart, dateTo || fyEnd) &&
        (!status || m.status === status) &&
        (!q ||
          m.maintenanceNo.toLowerCase().includes(q) ||
          m.machineName.toLowerCase().includes(q) ||
          (m.technicianName || '').toLowerCase().includes(q) ||
          m.status.toLowerCase().includes(q))
    )
  }, [maintenanceDetails, search, dateFrom, dateTo, fyStart, fyEnd, status])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.maintenanceNo.trim()) e.maintenanceNo = 'Maintenance No is required'
    if (!form.date.trim()) e.date = 'Date is required'
    if (!form.machineId) e.machineId = 'Machine Name is required'
    if (!form.problemDescription.trim()) e.problemDescription = 'Problem / Work Description is required'
    if (!form.technicianName.trim()) e.technicianName = 'Technician Name is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: typeof maintenanceDetails[0]) {
    setForm({
      maintenanceNo: item.maintenanceNo, date: item.date || '',
      machineId: item.machineId, machineName: item.machineName,
      relatedPmId: item.relatedPmId || '', maintenanceType: item.maintenanceType,
      problemDescription: item.problemDescription, actionTaken: item.actionTaken || '',
      sparesUsed: item.sparesUsed || '', downtimeStart: item.downtimeStart || '',
      downtimeEnd: item.downtimeEnd || '', downtimeDuration: item.downtimeDuration || '',
      technicianName: item.technicianName || '', status: item.status,
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: typeof maintenanceDetails[0]) {
    setForm({
      maintenanceNo: item.maintenanceNo, date: item.date || '',
      machineId: item.machineId, machineName: item.machineName,
      relatedPmId: item.relatedPmId || '', maintenanceType: item.maintenanceType,
      problemDescription: item.problemDescription, actionTaken: item.actionTaken || '',
      sparesUsed: item.sparesUsed || '', downtimeStart: item.downtimeStart || '',
      downtimeEnd: item.downtimeEnd || '', downtimeDuration: item.downtimeDuration || '',
      technicianName: item.technicianName || '', status: item.status,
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
      maintenanceNo: form.maintenanceNo, date: form.date || null,
      machineId: form.machineId, machineName: form.machineName,
      relatedPmId: form.relatedPmId || null, maintenanceType: form.maintenanceType,
      problemDescription: form.problemDescription, actionTaken: form.actionTaken || null,
      sparesUsed: form.sparesUsed || null, downtimeStart: form.downtimeStart || null,
      downtimeEnd: form.downtimeEnd || null, downtimeDuration: form.downtimeDuration || null,
      technicianName: form.technicianName, status: form.status,
    }
    if (editId) {
      updateMaintenanceDetail(editId, payload)
    } else {
      addMaintenanceDetail(payload)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteMaintenanceDetail(deleteId)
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
    const dur = calcDuration(form.downtimeStart, form.downtimeEnd)
    if (dur) setForm((prev) => ({ ...prev, downtimeDuration: dur }))
  }, [form.downtimeStart, form.downtimeEnd])

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Maintenance</span><span>/</span><span className="text-text-primary font-medium">Maintenance Detail</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Maintenance Detail</h1><p className="text-sm text-text-muted mt-0.5">Maintenance work log — planned & breakdown</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search maintenance records..."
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
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching records found' : 'No records yet. Click "Create New" to add maintenance detail.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Maintenance No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Machine Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Type</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Downtime (hrs)</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Technician</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.maintenanceNo}</td>
                      <td className="px-3 py-2 text-text-muted">{item.date || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{item.machineName}</td>
                      <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${item.maintenanceType === 'Planned' ? 'bg-primary/10 text-primary' : 'bg-error/10 text-error'}`}>{item.maintenanceType}</span></td>
                      <td className="px-3 py-2 text-text-muted">{item.downtimeDuration || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.technicianName || '-'}</td>
                      <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${item.status === 'Completed' ? 'bg-success/10 text-success' : item.status === 'In Progress' ? 'bg-warning/10 text-warning' : 'bg-text-muted/10 text-text-muted'}`}>{item.status}</span></td>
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
        title={editId ? 'Edit Maintenance Detail' : 'Add Maintenance Detail'}
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            <Input id="mtMaintNo" label="Maintenance No *" placeholder="e.g. MT-001" value={form.maintenanceNo} onChange={(e) => setVal('maintenanceNo', e.target.value)} error={errors.maintenanceNo} />
            <Input id="mtDate" label="Date *" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} error={errors.date} />
            {machineOpts.length > 0 ? (
              <Select id="mtMachine" label="Machine Name *" options={machineOpts} placeholder="Select machine..." value={form.machineId} onChange={(e) => handleMachineChange(e.target.value)} error={errors.machineId} />
            ) : (
              <Input id="mtMachine" label="Machine Name *" placeholder="No machines yet" disabled value={form.machineName} />
            )}
            {pmOpts.length > 0 ? (
              <Select id="mtRelatedPm" label="Related PM ID (optional)" options={pmOpts} placeholder="Select planned maintenance..." value={form.relatedPmId} onChange={(e) => setVal('relatedPmId', e.target.value)} />
            ) : (
              <Input id="mtRelatedPm" label="Related PM ID" placeholder="No PM records yet" disabled value={form.relatedPmId} />
            )}
            <Select id="mtType" label="Maintenance Type" options={maintTypeOpts} value={form.maintenanceType} onChange={(e) => setVal('maintenanceType', e.target.value)} />
            <Input id="mtStatus" label="Status" disabled value={form.status} />
          </div>
          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Work Details</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <div className="col-span-2">
                <label htmlFor="mtProblem" className="block text-xs font-medium text-text-primary mb-1">Problem / Work Description *</label>
                <textarea
                  id="mtProblem"
                  className="block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm shadow-sm transition-colors text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary resize-y min-h-[60px]"
                  placeholder="Describe the problem or work performed..."
                  value={form.problemDescription}
                  onChange={(e) => setVal('problemDescription', e.target.value)}
                />
                {errors.problemDescription && <p className="text-xs text-error mt-1">{errors.problemDescription}</p>}
              </div>
              <div className="col-span-2">
                <label htmlFor="mtAction" className="block text-xs font-medium text-text-primary mb-1">Action Taken</label>
                <textarea
                  id="mtAction"
                  className="block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm shadow-sm transition-colors text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary resize-y min-h-[60px]"
                  placeholder="Describe actions taken..."
                  value={form.actionTaken}
                  onChange={(e) => setVal('actionTaken', e.target.value)}
                />
              </div>
              {spareOpts.length > 0 ? (
                <Select id="mtSpares" label="Spares Used" options={spareOpts} placeholder="Select spare..." value={form.sparesUsed} onChange={(e) => setVal('sparesUsed', e.target.value)} />
              ) : (
                <Input id="mtSpares" label="Spares Used" placeholder="No spare parts yet" disabled value={form.sparesUsed} />
              )}
            </div>
          </div>
          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Downtime</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Input id="mtDowntimeStart" label="Downtime Start" type="time" value={form.downtimeStart} onChange={(e) => setVal('downtimeStart', e.target.value)} />
              <Input id="mtDowntimeEnd" label="Downtime End" type="time" value={form.downtimeEnd} onChange={(e) => setVal('downtimeEnd', e.target.value)} />
              <Input id="mtDowntimeDur" label="Downtime Duration (hrs)" placeholder="Auto-calculated" disabled value={form.downtimeDuration} />
              <Input id="mtTechnician" label="Technician Name *" placeholder="e.g. John Doe" value={form.technicianName} onChange={(e) => setVal('technicianName', e.target.value)} error={errors.technicianName} />
            </div>
          </div>
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Maintenance Detail" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this maintenance record? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
