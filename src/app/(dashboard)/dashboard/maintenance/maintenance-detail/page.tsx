'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { MultiSearchSelect } from '@/components/ui/MultiSearchSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { Pagination } from '@/components/ui/Pagination'
import { useMaintenanceStore } from '@/store/maintenanceStore'
import { useAuthStore } from '@/store/authStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Check, ClipboardCheck, Eye, Plus, Pencil, Trash2 } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import type { ChecklistItem, MaintenanceDetail } from '@/types'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { toast } from '@/components/ui/Toast'

interface FormData {
  maintenanceNo: string; date: string; machineId: string; machineName: string
  plannedMaintenanceId: string; maintenanceType: string
  checklist: ChecklistItem[]
  problemDescription: string; actionTaken: string; sparesUsed: string[]
  downtimeStart: string; downtimeEnd: string; downtimeDuration: string; technicianName: string
}
type Errors = Partial<Record<keyof FormData, string>>

const todayStr = () => new Date().toISOString().slice(0, 10)

const emptyForm: FormData = {
  maintenanceNo: '', date: todayStr(), machineId: '', machineName: '', plannedMaintenanceId: '',
  maintenanceType: 'Planned', checklist: [], problemDescription: '', actionTaken: '', sparesUsed: [],
  downtimeStart: '', downtimeEnd: '', downtimeDuration: '', technicianName: '',
}

const maintTypeOpts = [
  { value: 'Planned', label: 'Planned' },
  { value: 'Breakdown', label: 'Breakdown' },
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
  const can = useAuthStore((s) => s.can)
  const { machines, plannedMaintenances, spares, maintenanceDetails, addMaintenanceDetail, updateMaintenanceDetail, deleteMaintenanceDetail, fetchMachines, fetchPlannedMaintenances, fetchSpares, fetchMaintenanceDetails } = useMaintenanceStore()
  const { getName } = useFeatureNames()
  useEffect(() => { fetchMachines(); fetchPlannedMaintenances(); fetchSpares(); fetchMaintenanceDetails() }, [])
  const user = useAuthStore((s) => s.user)
  const userName = user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email : ''

  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [status, setStatus] = useState('')
  const [machineFilter, setMachineFilter] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})

  const fixedPrefix = useMemo(() => `MT-${todayStr().replace(/-/g, '')}-`, [])
  const nextSeq = useMemo(
    () => maintenanceDetails.filter((m) => m.maintenanceNo && m.maintenanceNo.startsWith(fixedPrefix)).length + 1,
    [maintenanceDetails, fixedPrefix],
  )
  const genMaintNo = () => `${fixedPrefix}${String(nextSeq).padStart(3, '0')}`

  const machineOpts = machines.map((m) => ({ value: m.id, label: `${m.machineName}${m.machineId ? ` (${m.machineId})` : ''}` }))
  const pmOpts = plannedMaintenances
    .filter((p) => p.machineId === form.machineId)
    .map((p) => {
      const valid = !!p.nextDueDate && p.nextDueDate <= todayStr()
      return {
        value: p.id,
        label: `${p.pmId} - ${p.frequency} (${(p.checkpoints || []).length} checks)${p.nextDueDate ? ` · Due ${p.nextDueDate}` : ''}${valid ? '' : ' (Invalid)'}`,
        disabled: !valid,
      }
    })
  const spareOpts = spares.map((s) => ({ value: `${s.sparePartId} - ${s.sparePartName}`, label: `${s.sparePartId} - ${s.sparePartName}` }))

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const machineId = params.get('machine')
    if (machineId) {
      const m = machines.find((x) => x.id === machineId)
      const validPlan = plannedMaintenances
        .filter((p) => p.machineId === machineId)
        .find((p) => !!p.nextDueDate && p.nextDueDate <= todayStr())
      setMachineFilter(machineId)
      setForm((prev) => ({
        ...prev,
        machineId,
        machineName: m ? m.machineName : '',
        maintenanceType: 'Planned',
        plannedMaintenanceId: validPlan?.id || '',
        checklist: (validPlan?.checkpoints || []).map((c) => ({ id: c.id, text: c.text, isChecked: false })),
      }))
      setMode('create')
      setShowForm(true)
    }
  }, [machines, plannedMaintenances])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return maintenanceDetails.filter(
      (m) =>
        inDateRange(m.date, dateFrom || fyStart, dateTo || fyEnd) &&
        (!status || m.status === status) &&
        (!machineFilter || m.machineId === machineFilter) &&
        (!q ||
          m.maintenanceNo.toLowerCase().includes(q) ||
          m.machineName.toLowerCase().includes(q) ||
          (m.technicianName || '').toLowerCase().includes(q) ||
          m.status.toLowerCase().includes(q))
    )
  }, [maintenanceDetails, search, dateFrom, dateTo, fyStart, fyEnd, status, machineFilter])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function validate(): Errors {
    const e: Errors = {}
    if (!form.date.trim()) e.date = 'Date is required'
    if (!form.machineId) e.machineId = 'Machine Name is required'
    if (!form.technicianName.trim()) e.technicianName = 'Technician Name is required'
    if (form.maintenanceType === 'Planned') {
      if (!form.plannedMaintenanceId) e.plannedMaintenanceId = 'Select the planned maintenance for this machine'
      else {
        const selectedPm = plannedMaintenances.find((p) => p.id === form.plannedMaintenanceId)
        if (!editId && selectedPm && (!selectedPm.nextDueDate || selectedPm.nextDueDate > todayStr())) {
          e.plannedMaintenanceId = 'This plan is not due yet (Invalid) — only due plans can be selected'
        }
      }
      if (form.checklist.length > 0 && form.checklist.some((c) => !c.isChecked)) e.checklist = 'Complete all checkpoints before saving'
    }
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm, maintenanceNo: genMaintNo(), technicianName: userName })
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function fillForm(item: typeof maintenanceDetails[0]) {
    return {
      maintenanceNo: item.maintenanceNo, date: item.date || todayStr(),
      machineId: item.machineId, machineName: item.machineName,
      plannedMaintenanceId: item.plannedMaintenanceId || '',
      maintenanceType: item.maintenanceType,
      checklist: item.checklist || [],
      problemDescription: item.problemDescription, actionTaken: item.actionTaken || '',
      sparesUsed: (item.sparesUsed || '').split(/,\s*/).filter(Boolean), downtimeStart: item.downtimeStart || '',
      downtimeEnd: item.downtimeEnd || '', downtimeDuration: item.downtimeDuration || '',
      technicianName: item.technicianName || '', status: item.status,
    }
  }

  function openEdit(item: typeof maintenanceDetails[0]) {
    setForm(fillForm(item))
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: typeof maintenanceDetails[0]) {
    setForm(fillForm(item))
    setErrors({})
    setEditId(item.id)
    setMode('view')
    setShowForm(true)
  }

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    const checklist = form.maintenanceType === 'Planned'
      ? form.checklist
      : null
    const payload: Record<string, unknown> = {
      maintenanceNo: form.maintenanceNo, date: form.date || null,
      machineId: form.machineId, machineName: form.machineName,
      maintenanceType: form.maintenanceType,
      plannedMaintenanceId: form.maintenanceType === 'Planned' ? form.plannedMaintenanceId : null,
      checklist,
      problemDescription: form.problemDescription || null,
      actionTaken: form.actionTaken || null,
      sparesUsed: form.sparesUsed.length > 0 ? form.sparesUsed.join(', ') : null,
      downtimeStart: form.downtimeStart || null,
      downtimeEnd: form.downtimeEnd || null,
      downtimeDuration: form.downtimeDuration || null,
      technicianName: form.technicianName,
    }
    try {
      if (editId) {
        await updateMaintenanceDetail(editId, payload)
      } else {
        await addMaintenanceDetail(payload as Omit<MaintenanceDetail, 'id' | 'createdAt' | 'updatedAt'>)
      }
      await fetchMaintenanceDetails()
      toast.success(editId ? 'Maintenance record updated' : 'Maintenance record created')
      setShowForm(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deleteMaintenanceDetail(deleteId)
      toast.success('Maintenance record deleted')
      setDeleteId(null)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete maintenance record')
    }
  }

  function handleMachineChange(id: string) {
    const m = machines.find((x) => x.id === id)
    const validPlan = plannedMaintenances
      .filter((p) => p.machineId === id)
      .find((p) => !!p.nextDueDate && p.nextDueDate <= todayStr())
    setForm((prev) => ({
      ...prev, machineId: id,
      machineName: m ? m.machineName : '',
      plannedMaintenanceId: validPlan?.id || '',
      checklist: (validPlan?.checkpoints || []).map((c) => ({ id: c.id, text: c.text, isChecked: false })),
    }))
    if (errors.machineId) setErrors((prev) => { const n = { ...prev }; delete n.machineId; return n })
    if (errors.plannedMaintenanceId) setErrors((prev) => { const n = { ...prev }; delete n.plannedMaintenanceId; return n })
  }

  function handlePmChange(id: string) {
    const pm = plannedMaintenances.find((x) => x.id === id)
    setForm((prev) => ({
      ...prev,
      plannedMaintenanceId: id,
      checklist: (pm?.checkpoints || []).map((c) => ({ id: c.id, text: c.text, isChecked: false })),
    }))
    if (errors.plannedMaintenanceId) setErrors((prev) => { const n = { ...prev }; delete n.plannedMaintenanceId; return n })
    if (errors.checklist) setErrors((prev) => { const n = { ...prev }; delete n.checklist; return n })
  }

  function toggleChecklist(idx: number) {
    setForm((prev) => ({
      ...prev,
      checklist: prev.checklist.map((c, i) => (i === idx ? { ...c, isChecked: !c.isChecked } : c)),
    }))
    if (errors.checklist) setErrors((prev) => { const n = { ...prev }; delete n.checklist; return n })
  }

  useEffect(() => {
    const dur = calcDuration(form.downtimeStart, form.downtimeEnd)
    if (dur) setForm((prev) => ({ ...prev, downtimeDuration: dur }))
  }, [form.downtimeStart, form.downtimeEnd])

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  const allChecked = form.checklist.length > 0 && form.checklist.every((c) => c.isChecked)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Maintenance</span><span>/</span><span className="text-text-primary font-medium">{getName('maintenance_detail')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('maintenance_detail')}</h1><p className="text-sm text-text-muted mt-0.5">Maintenance work log — planned & breakdown</p></div>
            {can('MAINTENANCE_DETAIL_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search maintenance records..."
            searchValue={search}
            onSearchChange={(v) => { setSearch(v); setPage(1) }}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={(v) => { setDateFrom(v); setPage(1) }}
            onDateToChange={(v) => { setDateTo(v); setPage(1) }}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setStatus(''); setMachineFilter(''); setPage(1) }}
            count={filtered.length}
          >
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Machine</label>
              <Select className="w-44" options={[{ value: '', label: 'All Machines' }, ...machineOpts]} value={machineFilter} onChange={(e) => { setMachineFilter(e.target.value); setPage(1) }} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Status</label>
              <Select className="w-44" options={[{ value: '', label: 'All Status' }, { value: 'In Progress', label: 'In Progress' }, { value: 'Completed', label: 'Completed' }]} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} />
            </div>
          </FilterBar>

          {paged.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching records found' : 'No records yet. Click "Create New" to add maintenance detail.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Maintenance No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Machine Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Type</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Checklist</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Spares Used</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Technician</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => {
                    const done = (item.checklist || []).filter((c) => c.isChecked).length
                    return (
                      <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                        <td className="px-3 py-2 text-text-primary font-medium">{item.maintenanceNo}</td>
                        <td className="px-3 py-2 text-text-muted">{item.date || '-'}</td>
                        <td className="px-3 py-2 text-text-primary">{item.machineName}</td>
                        <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${item.maintenanceType === 'Planned' ? 'bg-primary/10 text-primary' : 'bg-error/10 text-error'}`}>{item.maintenanceType}</span></td>
                        <td className="px-3 py-2 text-text-muted">{item.maintenanceType === 'Planned' ? `${done}/${(item.checklist || []).length} done` : '-'}</td>
                        <td className="px-3 py-2">
                          {item.sparesUsed ? (
                            <div className="flex flex-wrap gap-1 max-w-[200px]">
                              {item.sparesUsed.split(/,\s*/).filter(Boolean).map((s) => (
                                <span key={s} className="inline-flex items-center px-2 py-0.5 rounded bg-warning/10 text-warning text-[11px] font-medium whitespace-nowrap">{s}</span>
                              ))}
                            </div>
                          ) : '-'}
                        </td>
                        <td className="px-3 py-2 text-text-muted">{item.technicianName || '-'}</td>
                        <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${item.status === 'Completed' ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'}`}>{item.status}</span></td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                            {can('MAINTENANCE_DETAIL_EDIT') && (
                            <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                            )}
                            {can('MAINTENANCE_DETAIL_DELETE') && (
                            <button onClick={() => setDeleteId(item.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />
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
            {mode !== 'view' && (
              <Button onClick={handleSave} disabled={form.maintenanceType === 'Planned' && form.checklist.length > 0 && !allChecked}>
                {form.maintenanceType === 'Planned' && form.checklist.length > 0 && !allChecked ? 'Complete all checkpoints first' : (editId ? 'Update' : 'Save & Complete')}
              </Button>
            )}
          </div>
        }
      >
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            <div>
              <label className="block text-sm font-medium text-text-primary mb-1">Maintenance No <span className="text-text-muted font-normal">(auto)</span></label>
              <input value={form.maintenanceNo} disabled className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-muted" />
            </div>
            <Input id="mtDate" label="Date *" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} error={errors.date} />
            {machineOpts.length > 0 ? (
              <SearchableSelect id="mtMachine" label="Machine Name *" entity="machine" options={machineOpts} placeholder="Search machine by name or ID..." value={form.machineId} onChange={handleMachineChange} error={errors.machineId} disabled={mode === 'view'} />
            ) : (
              <Input id="mtMachine" label="Machine Name *" placeholder="No machines yet" disabled value={form.machineName} />
            )}
            <Select id="mtType" label="Maintenance Type" options={maintTypeOpts} value={form.maintenanceType} onChange={(e) => setVal('maintenanceType', e.target.value)} disabled={mode === 'view' || (mode === 'edit' && form.maintenanceType === 'Breakdown')} />
            <div className="col-span-2">
              <label className="block text-sm font-medium text-text-primary mb-1">Technician Name * <span className="text-text-muted font-normal">(auto-filled with the person adding)</span></label>
              <Input id="mtTechnician" placeholder="e.g. John Doe" value={form.technicianName} readOnly />
            </div>
          </div>

          {form.maintenanceType === 'Planned' && (
            <div>
              <h3 className="text-xs font-semibold text-text-primary mb-3">Planned Maintenance Checklist</h3>
              {pmOpts.length > 0 ? (
                <>
                  <Select id="mtPm" label="Planned Maintenance (for this machine) *" options={pmOpts} placeholder="Select the planned maintenance..." value={form.plannedMaintenanceId} onChange={(e) => handlePmChange(e.target.value)} error={errors.plannedMaintenanceId} disabled={mode === 'view'} />
                  {pmOpts.every((o) => o.disabled) && mode !== 'view' && (
                    <p className="text-xs text-warning mt-1">No plans are due for this machine right now — only due plans (valid) can be selected for maintenance.</p>
                  )}
                </>
              ) : (
                <p className="text-xs text-warning">{form.machineId ? 'No planned maintenance created for this machine yet. Create one under Planned Maintenance first.' : 'Select a machine first to load its planned maintenance.'}</p>
              )}
              {form.checklist.length > 0 && (
                <div className="mt-3 rounded-lg border border-border divide-y divide-border">
                  {form.checklist.map((c, idx) => (
                    <button
                      key={c.id || idx}
                      type="button"
                      disabled={mode === 'view'}
                      onClick={() => toggleChecklist(idx)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors ${mode === 'view' ? 'cursor-default' : 'hover:bg-sidebar-hover'}`}
                    >
                      <span className={`shrink-0 w-4 h-4 rounded border flex items-center justify-center ${c.isChecked ? 'bg-success border-success text-white' : 'border-border'}`}>
                        {c.isChecked && <Check className="w-3 h-3" />}
                      </span>
                      <span className={`text-sm ${c.isChecked ? 'text-text-muted line-through' : 'text-text-primary'}`}>{c.text}</span>
                    </button>
                  ))}
                </div>
              )}
              {errors.checklist && <p className="text-xs text-error mt-1">{errors.checklist}</p>}
              <p className={`text-[11px] mt-2 flex items-center gap-1 ${allChecked ? 'text-success' : 'text-text-muted'}`}>
                <ClipboardCheck className="w-3.5 h-3.5" />
                {form.checklist.length === 0 ? 'Select a planned maintenance to load its checkpoints.' : `${form.checklist.filter((c) => c.isChecked).length}/${form.checklist.length} checkpoints completed`}
              </p>
            </div>
          )}

          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Work Details <span className="text-text-muted font-normal">(optional)</span></h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <div className="col-span-2">
                <label htmlFor="mtProblem" className="block text-xs font-medium text-text-primary mb-1">Problem / Work Description</label>
                <textarea
                  id="mtProblem"
                  className="block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm shadow-sm transition-colors text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary resize-y min-h-[60px]"
                  placeholder="Describe the problem or work performed (optional)..."
                  value={form.problemDescription}
                  onChange={(e) => setVal('problemDescription', e.target.value)}
                  disabled={mode === 'view'}
                />
              </div>
              <div className="col-span-2">
                <label htmlFor="mtAction" className="block text-xs font-medium text-text-primary mb-1">Action Taken</label>
                <textarea
                  id="mtAction"
                  className="block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm shadow-sm transition-colors text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary resize-y min-h-[60px]"
                  placeholder="Describe actions taken (optional)..."
                  value={form.actionTaken}
                  onChange={(e) => setVal('actionTaken', e.target.value)}
                  disabled={mode === 'view'}
                />
              </div>
              {spareOpts.length > 0 ? (
                <MultiSearchSelect id="mtSpares" label="Spares Used" options={spareOpts} value={form.sparesUsed} onChange={(v) => setVal('sparesUsed', v)} placeholder="Select spares used..." searchPlaceholder="Search spare parts..." disabled={mode === 'view'} />
              ) : (
                <Input id="mtSpares" label="Spares Used" placeholder="No spare parts yet" disabled value={form.sparesUsed.join(', ')} />
              )}
            </div>
          </div>
          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Downtime</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Input id="mtDowntimeStart" label="Downtime Start" type="time" value={form.downtimeStart} onChange={(e) => setVal('downtimeStart', e.target.value)} disabled={mode === 'view'} />
              <Input id="mtDowntimeEnd" label="Downtime End" type="time" value={form.downtimeEnd} onChange={(e) => setVal('downtimeEnd', e.target.value)} disabled={mode === 'view'} />
              <Input id="mtDowntimeDur" label="Downtime Duration (hrs)" placeholder="Auto-calculated" disabled value={form.downtimeDuration} />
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
