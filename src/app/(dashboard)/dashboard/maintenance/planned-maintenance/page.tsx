'use client'

import { Fragment, useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { Pagination } from '@/components/ui/Pagination'
import { useMaintenanceStore } from '@/store/maintenanceStore'
import { useAuthStore } from '@/store/authStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { getUserOptions } from '@/lib/api'
import { ChevronDown, ChevronUp, Plus, X, Eye, Pencil, Trash2, ClipboardList, Wrench } from 'lucide-react'
import { toast } from '@/components/ui/Toast'
import type { User, PlannedMaintenance } from '@/types'
import { useFeatureNames } from '@/hooks/useFeatureNames'

interface CheckpointDraft {
  key: string
  text: string
}

interface FormData {
  pmId: string; machineId: string; machineName: string
  frequency: string; frequencyValue: string; lastDoneDate: string; nextDueDate: string
  responsiblePerson: string; checkpoints: CheckpointDraft[]
}
type Errors = Partial<Record<keyof FormData, string>>

const genKey = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

const emptyForm = (): FormData => ({
  pmId: '', machineId: '', machineName: '',
  frequency: '', frequencyValue: '1', lastDoneDate: '', nextDueDate: '',
  responsiblePerson: '', checkpoints: [{ key: genKey(), text: '' }],
})

const freqOpts = [
  { value: 'Daily', label: 'Daily' },
  { value: 'Weekly', label: 'Weekly' },
  { value: 'Monthly', label: 'Monthly' },
  { value: 'Quarterly', label: 'Quarterly' },
  { value: 'Half Year', label: 'Half Year' },
  { value: 'Yearly', label: 'Yearly' },
]

const MAX_CHECKPOINTS = 10

const todayStr = () => new Date().toISOString().slice(0, 10)

function calcNextDue(lastDone: string, frequency: string, freqValue: number): string {
  if (!lastDone) return ''
  const [y, m, d] = lastDone.split('-').map(Number)
  if (!y || !m || !d) return ''
  const date = new Date(Date.UTC(y, m - 1, d))
  switch (frequency) {
    case 'Daily': date.setUTCDate(date.getUTCDate() + (freqValue || 1)); break
    case 'Weekly': date.setUTCDate(date.getUTCDate() + 7 * (freqValue || 1)); break
    case 'Monthly': date.setUTCMonth(date.getUTCMonth() + (freqValue || 1)); break
    case 'Quarterly': date.setUTCMonth(date.getUTCMonth() + 3 * (freqValue || 1)); break
    case 'Half Year': date.setUTCMonth(date.getUTCMonth() + 6 * (freqValue || 1)); break
    case 'Yearly': date.setUTCFullYear(date.getUTCFullYear() + (freqValue || 1)); break
    default: break
  }
  return date.toISOString().slice(0, 10)
}

export default function PlannedMaintenancePage() {
  const can = useAuthStore((s) => s.can)
  const { machines, plannedMaintenances, addPlannedMaintenance, updatePlannedMaintenance, deletePlannedMaintenance, fetchMachines, fetchPlannedMaintenances } = useMaintenanceStore()
  const { getName } = useFeatureNames()
  useEffect(() => { fetchMachines(); fetchPlannedMaintenances() }, [])
  const [users, setUsers] = useState<User[]>([])
  useEffect(() => {
    getUserOptions().then((u) => setUsers(u as unknown as User[])).catch(() => setUsers([]))
  }, [])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [jumpId, setJumpId] = useState('')
  const [form, setForm] = useState<FormData>(emptyForm())
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  const machineOpts = machines.map((m) => ({ value: m.id, label: `${m.machineName}${m.machineId ? ` (${m.machineId})` : ''}` }))
  const machineById = useMemo(() => new Map(machines.map((m) => [m.id, m])), [machines])

  const planOpts = [...plannedMaintenances]
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    .map((p) => ({
      value: p.id,
      label: `${p.pmId} — ${p.machineName} | ${p.frequency}${p.frequencyValue && p.frequencyValue > 1 ? ` x${p.frequencyValue}` : ''} | ${(p.checkpoints || []).length} checkpoints | Due ${p.nextDueDate || '—'} | Last ${p.lastDoneDate || '—'} | ${p.status}`,
    }))

  const userOpts = users.map((u) => ({
    value: `${u.firstName} ${u.lastName} (${u.department?.name || 'No Dept'} - ${u.role?.name || 'No Role'})`,
    label: `${u.firstName} ${u.lastName} | ${u.department?.name || 'No Dept'} | ${u.role?.name || 'No Role'}`,
  }))

  const fixedPrefix = useMemo(() => `PM-${todayStr().replace(/-/g, '')}-`, [])
  const nextSeq = useMemo(
    () => plannedMaintenances.filter((p) => p.pmId && p.pmId.startsWith(fixedPrefix)).length + 1,
    [plannedMaintenances, fixedPrefix],
  )
  const genPmId = () => `${fixedPrefix}${String(nextSeq).padStart(3, '0')}`

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return plannedMaintenances.filter(
      (p) =>
        (!status || p.status === status) &&
        (!q ||
          p.pmId.toLowerCase().includes(q) ||
          p.machineName.toLowerCase().includes(q) ||
          (p.responsiblePerson || '').toLowerCase().includes(q) ||
          p.frequency.toLowerCase().includes(q))
    )
  }, [plannedMaintenances, search, status])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const searching = search.trim() !== '' || status !== ''

  const machineGroups = useMemo(() => {
    const map = new Map<string, PlannedMaintenance[]>()
    for (const m of machines) map.set(m.id, [])
    for (const p of paged) {
      const arr = map.get(p.machineId)
      if (arr) arr.push(p)
      else map.set(p.machineId, [p])
    }
    const groups = [...map.entries()]
      .filter(([, plans]) => (searching ? plans.length > 0 : true))
      .sort((a, b) => new Date(b[1][0]?.createdAt || 0).getTime() - new Date(a[1][0]?.createdAt || 0).getTime())
    for (const [, plans] of groups) plans.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    return groups
  }, [machines, paged, machineById, searching])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.machineId) e.machineId = 'Machine Name is required'
    if (!form.frequency) e.frequency = 'Frequency is required'
    const filled = form.checkpoints.filter((c) => c.text.trim())
    if (filled.length === 0) e.checkpoints = 'Add at least one maintenance checkpoint'
    if (filled.length > 0 && form.checkpoints.some((c) => !c.text.trim())) e.checkpoints = 'Remove empty checkpoint rows before saving'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm(), pmId: genPmId(), checkpoints: [{ key: genKey(), text: '' }] })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: typeof plannedMaintenances[0]) {
    setForm({
      pmId: item.pmId, machineId: item.machineId, machineName: item.machineName,
      frequency: item.frequency,
      frequencyValue: item.frequencyValue?.toString() || '1',
      lastDoneDate: item.lastDoneDate || '', nextDueDate: item.nextDueDate || '',
      responsiblePerson: item.responsiblePerson || '',
      checkpoints: (item.checkpoints || []).length > 0
        ? (item.checkpoints || []).map((c) => ({ key: c.id || genKey(), text: c.text }))
        : [{ key: genKey(), text: '' }],
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: typeof plannedMaintenances[0]) {
    openEdit(item)
    setMode('view')
  }

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      const checkpoints = form.checkpoints
        .filter((c) => c.text.trim())
        .map((c) => ({ id: c.key, text: c.text.trim() }))
      const payload = {
        pmId: form.pmId, machineId: form.machineId, machineName: form.machineName,
        maintenanceType: 'Planned',
        frequency: form.frequency,
        frequencyValue: form.frequencyValue ? parseInt(form.frequencyValue) : 1,
        checkpoints,
        lastDoneDate: editId ? (form.lastDoneDate || null) : null,
        nextDueDate: editId
          ? (form.nextDueDate || null)
          : (calcNextDue(todayStr(), form.frequency, form.frequencyValue ? parseInt(form.frequencyValue) : 1) || null),
        responsiblePerson: form.responsiblePerson || null,
        status: 'Active',
      }
      if (editId) {
        await updatePlannedMaintenance(editId, payload)
      } else {
        await addPlannedMaintenance(payload)
      }
      toast.success(editId ? 'Plan updated' : 'Plan created')
      setShowForm(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save planned maintenance')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deletePlannedMaintenance(deleteId)
      toast.success('Planned maintenance deleted')
      setDeleteId(null)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete planned maintenance')
    }
  }

  function handleMachineChange(id: string) {
    const m = machines.find((x) => x.id === id)
    setForm((prev) => ({
      ...prev, machineId: id,
      machineName: m ? m.machineName : '',
    }))
    if (errors.machineId) setErrors((prev) => { const n = { ...prev }; delete n.machineId; return n })
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  function setCheckpoint(key: string, text: string) {
    setForm((prev) => ({
      ...prev,
      checkpoints: prev.checkpoints.map((c) => (c.key === key ? { ...c, text } : c)),
    }))
    if (errors.checkpoints) setErrors((prev) => { const n = { ...prev }; delete n.checkpoints; return n })
  }

  function addCheckpoint() {
    setForm((prev) => (prev.checkpoints.length >= MAX_CHECKPOINTS ? prev : { ...prev, checkpoints: [...prev.checkpoints, { key: genKey(), text: '' }] }))
  }

  function removeCheckpoint(key: string) {
    setForm((prev) => ({ ...prev, checkpoints: prev.checkpoints.filter((c) => c.key !== key) }))
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Maintenance</span><span>/</span><span className="text-text-primary font-medium">{getName('planned_maintenance')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('planned_maintenance')}</h1><p className="text-sm text-text-muted mt-0.5">Preventive maintenance schedule with checkpoints</p></div>
            {can('MAINTENANCE_PLANNED_MAINTENANCE_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search planned maintenance..."
            searchValue={search}
            onSearchChange={(v) => { setSearch(v); setPage(1) }}
            onReset={() => { setSearch(''); setStatus(''); setJumpId(''); setPage(1) }}
            count={filtered.length}
          >
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Status</label>
              <Select className="w-40" options={[{ value: '', label: 'All Status' }, { value: 'Active', label: 'Active' }, { value: 'Completed', label: 'Completed' }]} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} />
            </div>
            {planOpts.length > 0 && (
              <div>
                <label className="block text-[11px] font-medium text-text-muted mb-1">Jump to Plan</label>
                <Select className="w-96" options={[{ value: '', label: 'Select a plan to edit...' }, ...planOpts]} value={jumpId} onChange={(e) => {
                  const pid = e.target.value
                  setJumpId('')
                  if (!pid) return
                  const plan = plannedMaintenances.find((p) => p.id === pid)
                  if (plan) openEdit(plan)
                }} />
              </div>
            )}
          </FilterBar>

          {machineGroups.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search || status ? 'No matching records found' : 'No machines yet. Add machines in Machine Detail first.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 w-8"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">PM ID</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Maintenance Type</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Checkpoints</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Responsible Person</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Created</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {machineGroups.map(([machineId, plans]) => {
                    const machine = machineById.get(machineId)
                    const isOpen = expandedId === machineId
                    return (
                    <Fragment key={machineId}>
                      <tr className="bg-sidebar-hover/60">
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            onClick={() => setExpandedId(isOpen ? null : machineId)}
                            className="p-1 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"
                            title={isOpen ? 'Collapse machine details' : 'Show machine details'}
                          >
                            {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </button>
                        </td>
                        <td colSpan={7} className="px-3 py-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Wrench className="w-3.5 h-3.5 text-primary shrink-0" />
                            <span className="text-text-primary font-semibold">{machine?.machineName || 'Unknown machine'}</span>
                            {machine?.machineId && <span className="text-[10px] text-text-muted bg-border/60 rounded px-1.5 py-0.5">{machine.machineId}</span>}
                            {machine?.machineType && <span className="text-[11px] text-text-muted">{machine.machineType}</span>}
                            {machine?.status && (
                              <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${machine.status === 'Running' ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'}`}>{machine.status}</span>
                            )}
                            <span className="ml-auto text-[11px] text-text-muted">{plans.length} plan{plans.length !== 1 ? 's' : ''}</span>
                          </div>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-sidebar-hover/40">
                          <td colSpan={8} className="px-4 py-3">
                            <p className="text-[11px] font-medium text-text-muted mb-2">Machine Details</p>
                            {machine ? (
                              <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-2 text-xs">
                                <div><p className="text-[10px] text-text-muted uppercase tracking-wide">Machine ID</p><p className="text-text-primary font-medium mt-0.5">{machine.machineId}</p></div>
                                <div><p className="text-[10px] text-text-muted uppercase tracking-wide">Machine Type</p><p className="text-text-primary mt-0.5">{machine.machineType || '-'}</p></div>
                                <div><p className="text-[10px] text-text-muted uppercase tracking-wide">Make / Model</p><p className="text-text-primary mt-0.5">{machine.makeModel || '-'}</p></div>
                                <div><p className="text-[10px] text-text-muted uppercase tracking-wide">Location</p><p className="text-text-primary mt-0.5">{machine.location || '-'}</p></div>
                                <div><p className="text-[10px] text-text-muted uppercase tracking-wide">Installation Date</p><p className="text-text-primary mt-0.5">{machine.installationDate || '-'}</p></div>
                                <div><p className="text-[10px] text-text-muted uppercase tracking-wide">Status</p><p className="text-text-primary mt-0.5">{machine.status}</p></div>
                                <div><p className="text-[10px] text-text-muted uppercase tracking-wide">Last Maintenance</p><p className="text-text-primary mt-0.5">{machine.lastMaintenanceDate || '-'}</p></div>
                              </div>
                            ) : (
                              <p className="text-xs text-text-muted">Machine not found in master list.</p>
                            )}
                          </td>
                        </tr>
                      )}
                      {plans.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-4 py-3 text-xs text-text-muted">No plans created for this machine yet.</td>
                        </tr>
                      ) : plans.map((item) => (
                        <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                          <td className="px-3 py-2"></td>
                          <td className="px-3 py-2 text-text-primary font-medium">{item.pmId}</td>
                          <td className="px-3 py-2">
                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-primary/10 text-primary text-[11px] font-medium">{item.frequency}{item.frequencyValue && item.frequencyValue > 1 ? ` x${item.frequencyValue}` : ''}</span>
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-1">
                              <ClipboardList className="w-3 h-3 text-text-muted" />
                              <span className="text-text-muted">{(item.checkpoints || []).length} items</span>
                            </div>
                            <div className="text-[10px] text-text-muted/70 max-w-[220px] truncate" title={(item.checkpoints || []).map((c) => c.text).join(' · ')}>
                              {(item.checkpoints || []).map((c) => c.text).join(' · ')}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-text-muted">{item.responsiblePerson || '-'}</td>
                          <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${item.status === 'Active' ? 'bg-success/10 text-success' : 'bg-text-muted/10 text-text-muted'}`}>{item.status}</span></td>
                          <td className="px-3 py-2 text-text-muted whitespace-nowrap">{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}</td>
                          <td className="px-3 py-2 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                              {can('MAINTENANCE_PLANNED_MAINTENANCE_EDIT') && (
                              <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                              )}
                              {can('MAINTENANCE_PLANNED_MAINTENANCE_DELETE') && (
                              <button onClick={() => setDeleteId(item.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </Fragment>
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
        title={editId ? 'Edit Planned Maintenance' : 'Add Planned Maintenance'}
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            <div>
              <label className="block text-sm font-medium text-text-primary mb-1">PM ID <span className="text-text-muted font-normal">(auto)</span></label>
              <input value={form.pmId} disabled className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-muted" />
            </div>
            {machineOpts.length > 0 ? (
              <SearchableSelect id="pmMachine" label="Machine Name *" entity="machine" options={machineOpts} placeholder="Search machine by name or ID..." value={form.machineId} onChange={handleMachineChange} error={errors.machineId} disabled={mode === 'view'} />
            ) : (
              <Input id="pmMachine" label="Machine Name *" placeholder="No machines yet" disabled value={form.machineName} />
            )}
            <Select id="pmFreq" label="Maintenance Type *" options={freqOpts} placeholder="Select maintenance type..." value={form.frequency} onChange={(e) => setVal('frequency', e.target.value)} error={errors.frequency} disabled={mode === 'view'} />
            <Input id="pmFreqVal" label="Cycle (multiplier)" type="number" min="1" placeholder="e.g. 1" value={form.frequencyValue} onChange={(e) => setVal('frequencyValue', e.target.value)} disabled={mode === 'view'} />
            <div className="col-span-2">
              <label className="block text-sm font-medium text-text-primary mb-1">Responsible Person <span className="text-text-muted font-normal">(search by name - shows department & role)</span></label>
              <SearchableSelect
                id="pmPerson"
                entity="employee"
                placeholder={userOpts.length > 0 ? 'Search employee name / department / role...' : 'No employees found'}
                options={userOpts}
                value={form.responsiblePerson}
                onChange={(v) => setVal('responsiblePerson', v)}
                disabled={mode === 'view'}
                maxResults={15}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold text-text-primary">Maintenance Checkpoints <span className="text-text-muted font-normal">(add up to {MAX_CHECKPOINTS} - e.g. daily checks, monthly checks, etc.)</span></h3>
              {mode !== 'view' && (
                <Button variant="secondary" size="sm" onClick={addCheckpoint} disabled={form.checkpoints.length >= MAX_CHECKPOINTS}><Plus className="w-3.5 h-3.5 mr-1" />Add Checkpoint</Button>
              )}
            </div>
            {errors.checkpoints && <p className="text-sm text-error mb-2">{errors.checkpoints}</p>}
            <div className="space-y-2">
              {form.checkpoints.map((cp, idx) => (
                <div key={cp.key} className="flex items-center gap-2">
                  <span className="shrink-0 text-[11px] text-text-muted w-6 text-right">{idx + 1}.</span>
                  <input
                    value={cp.text}
                    disabled={mode === 'view'}
                    placeholder="e.g. Check coolant level, inspect hoses..."
                    onChange={(e) => setCheckpoint(cp.key, e.target.value)}
                    className="flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-60 placeholder:text-text-muted/40"
                  />
                  {mode !== 'view' && (
                    <button onClick={() => removeCheckpoint(cp.key)} className="shrink-0 p-1 text-text-muted hover:text-error rounded" title="Remove checkpoint"><X className="w-3.5 h-3.5" /></button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Planned Maintenance" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this planned maintenance record? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
