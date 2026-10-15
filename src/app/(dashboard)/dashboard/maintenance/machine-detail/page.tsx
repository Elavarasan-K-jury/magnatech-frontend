'use client'

import { Fragment, useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { MultiSearchSelect } from '@/components/ui/MultiSearchSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { Pagination } from '@/components/ui/Pagination'
import { useMaintenanceStore } from '@/store/maintenanceStore'
import { useSettingsStore } from '@/store/settingsStore'
import { useAuthStore } from '@/store/authStore'
import type { MachineDetail } from '@/types'
import { FilterBar } from '@/components/ui/FilterBar'
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Eye, Plus, Pencil, Trash2, Wrench } from 'lucide-react'
import Link from 'next/link'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { toast } from '@/components/ui/Toast'
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'

interface FormData {
  machineId: string; machineName: string; machineType: string
  makeModel: string; location: string; installationDate: string; status: string; remarks: string
  lastMaintenanceDate: string
  maintenanceTypes: string[]
  specification: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  machineId: '', machineName: '', machineType: '',
  makeModel: '', location: '', installationDate: '', status: 'Running', remarks: '', lastMaintenanceDate: '',
  maintenanceTypes: [],
  specification: '',
}

const maintenanceTypeOpts = [
  { value: 'Daily', label: 'Daily' },
  { value: 'Weekly', label: 'Weekly' },
  { value: 'Monthly', label: 'Monthly' },
  { value: 'Quarterly', label: 'Quarterly' },
  { value: 'Half Year', label: 'Half Year' },
  { value: 'Yearly', label: 'Yearly' },
]

const statusOpts = [
  { value: 'Running', label: 'Running' },
  { value: 'Idle', label: 'Idle' },
  { value: 'Breakdown', label: 'Breakdown' },
  { value: 'Under Maintenance', label: 'Under Maintenance' },
  { value: 'Under Repair', label: 'Under Repair' },
]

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

function statusBadge(status: string): string {
  if (status === 'Running') return 'bg-success/10 text-success'
  if (status === 'Idle') return 'bg-text-muted/10 text-text-muted'
  if (status === 'Breakdown') return 'bg-error/10 text-error'
  if (status === 'Under Maintenance' || status === 'Under Repair') return 'bg-warning/10 text-warning'
  return 'bg-text-muted/10 text-text-muted'
}

export default function MachineDetailPage() {
  const can = useAuthStore((s) => s.can)
  const { machines, plannedMaintenances, addMachine, updateMachine, deleteMachine, fetchMachines, fetchPlannedMaintenances } = useMaintenanceStore()
  const { machineTypes, fetchMachineTypes } = useSettingsStore()
  const { getName } = useFeatureNames()
  useEffect(() => { fetchMachines(); fetchPlannedMaintenances(); fetchMachineTypes() }, [])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const del = useDeleteConfirmation({ service: 'maintenance', model: 'machinedetail', recordName: '', recordType: 'Machine' })
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  const typeOpts = machineTypes.filter((mt) => mt.isActive).map((mt) => ({ value: mt.name, label: mt.name }))

  const today = new Date().toISOString().slice(0, 10)

  const maintenanceInfo = useMemo(() => {
    const map = new Map<string, { types: string[]; checkpoints: number; schedule: Record<string, { due: string | null; last: string | null; frequencyValue: number | null }> }>()
    for (const m of machines) {
      const plans = plannedMaintenances.filter((p) => p.machineId === m.id)
      const schedule: Record<string, { due: string | null; last: string | null; frequencyValue: number | null }> = {}
      for (const p of plans) {
        schedule[p.frequency] = { due: p.nextDueDate || null, last: p.lastDoneDate || null, frequencyValue: p.frequencyValue || null }
      }
      const types = m.maintenanceTypes?.length ? m.maintenanceTypes : [...new Set(plans.map((p) => p.frequency))]
      const base = m.installationDate || today
      for (const t of types) {
        if (!schedule[t]) {
          schedule[t] = { due: calcNextDue(base, t, 1) || null, last: null, frequencyValue: null }
        }
      }
      map.set(m.id, {
        types: [...new Set(plans.map((p) => p.frequency))],
        checkpoints: plans.reduce((acc, p) => acc + (p.checkpoints || []).length, 0),
        schedule,
      })
    }
    return map
  }, [machines, plannedMaintenances])

  const dueMachines = useMemo(
    () => machines.filter((m) => {
      const info = maintenanceInfo.get(m.id)
      const types = m.maintenanceTypes?.length ? m.maintenanceTypes : (info?.types || [])
      return types.some((t) => {
        const due = info?.schedule[t]?.due
        return !!due && due < today
      })
    }),
    [machines, maintenanceInfo, today],
  )

  const scheduleItems = useMemo(() => {
    const in7 = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    const todayItems: { machineId: string; machineName: string; type: string; due: string }[] = []
    const soonItems: { machineId: string; machineName: string; type: string; due: string }[] = []
    for (const m of machines) {
      const info = maintenanceInfo.get(m.id)
      const types = m.maintenanceTypes?.length ? m.maintenanceTypes : (info?.types || [])
      for (const t of types) {
        const due = info?.schedule[t]?.due
        if (!due) continue
        if (due === today) todayItems.push({ machineId: m.id, machineName: m.machineName, type: t, due })
        else if (due > today && due <= in7) soonItems.push({ machineId: m.id, machineName: m.machineName, type: t, due })
      }
    }
    return { todayItems, soonItems }
  }, [machines, maintenanceInfo, today])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return machines.filter(
      (m) =>
        (!status || m.status === status) &&
        (!q ||
          m.machineId.toLowerCase().includes(q) ||
          m.machineName.toLowerCase().includes(q) ||
          (m.makeModel || '').toLowerCase().includes(q) ||
          (m.location || '').toLowerCase().includes(q))
    )
  }, [machines, search, status])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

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
      status: item.status, remarks: item.remarks || '', lastMaintenanceDate: item.lastMaintenanceDate || '',
      maintenanceTypes: item.maintenanceTypes || [],
      specification: item.specification || '',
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
      status: item.status, remarks: item.remarks || '', lastMaintenanceDate: item.lastMaintenanceDate || '',
      maintenanceTypes: item.maintenanceTypes || [],
      specification: item.specification || '',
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
    setSaving(true)
    try {
      if (editId) {
        await updateMachine(editId, { ...form, lastMaintenanceDate: form.lastMaintenanceDate || null } as Partial<MachineDetail>)
      } else {
        await addMachine({ ...form, lastMaintenanceDate: form.lastMaintenanceDate || null } as Omit<MachineDetail, 'id' | 'createdAt' | 'updatedAt'>)
      }
      await fetchPlannedMaintenances()
      setShowForm(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  function handleDelete() {
    if (!del.deleteTarget) return
    del.confirmDelete(async (id) => { await deleteMachine(id) })
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Maintenance</span><span>/</span><span className="text-text-primary font-medium">{getName('machine_detail')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('machine_detail')}</h1><p className="text-sm text-text-muted mt-0.5">Master list of all machines on the shop floor</p></div>
            {can('MAINTENANCE_MACHINE_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {dueMachines.length > 0 && (
            <div className="mb-4 rounded-lg border border-error/30 bg-error/5 p-3.5">
              <div className="flex items-center gap-2 mb-2">
                <AlertTriangle className="w-4 h-4 text-error shrink-0" />
                <p className="text-xs font-semibold text-error">Maintenance Due — {dueMachines.length} machine{dueMachines.length > 1 ? 's' : ''} overdue for maintenance. Please complete.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {dueMachines.map((m) => (
                  <Link
                    key={m.id}
                    href={`/dashboard/maintenance/maintenance-detail?machine=${m.id}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-error/30 bg-background px-3 py-1 text-[11px] font-medium text-error hover:border-error hover:bg-error/10 transition-colors"
                  >
                    <Wrench className="w-3 h-3" />
                    {m.machineName}
                    {(() => {
                      const info = maintenanceInfo.get(m.id)
                      const types = m.maintenanceTypes?.length ? m.maintenanceTypes : (info?.types || [])
                      const dues = types.map((t) => info?.schedule[t]?.due).filter((d): d is string => !!d && d < today).sort()
                      return dues.length > 0 && <span className="text-error/70">due {dues[0]}</span>
                    })()}
                  </Link>
                ))}
              </div>
            </div>
          )}
          {(scheduleItems.todayItems.length > 0 || scheduleItems.soonItems.length > 0) && (
            <div className="mb-4 rounded-lg border border-success/30 bg-success/5 p-3.5">
              <div className="flex items-center gap-2 mb-2">
                <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                <p className="text-xs font-semibold text-success">
                  Today's Maintenance — {scheduleItems.todayItems.length} due today
                  {scheduleItems.soonItems.length > 0 ? ` · ${scheduleItems.soonItems.length} coming in the next 7 days` : ''}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {scheduleItems.todayItems.map((it) => (
                  <Link
                    key={`${it.machineId}-${it.type}`}
                    href={`/dashboard/maintenance/maintenance-detail?machine=${it.machineId}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-success/40 bg-background px-3 py-1 text-[11px] font-medium text-success hover:border-success hover:bg-success/10 transition-colors"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    {it.machineName} · {it.type}
                    <span className="text-success/70">due today</span>
                  </Link>
                ))}
                {scheduleItems.soonItems.map((it) => (
                  <span
                    key={`${it.machineId}-${it.type}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-background px-3 py-1 text-[11px] font-medium text-success/80"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    {it.machineName} · {it.type}
                    <span className="text-success/60">due {it.due}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
          <FilterBar
            searchPlaceholder="Search machines..."
            searchValue={search}
            onSearchChange={(v) => { setSearch(v); setPage(1) }}
            onReset={() => { setSearch(''); setStatus(''); setPage(1) }}
            count={filtered.length}
          >
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Status</label>
              <Select className="w-44" options={[{ value: '', label: 'All Status' }, ...statusOpts]} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} />
            </div>
          </FilterBar>

          {paged.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching machines found' : 'No records yet. Click "Create New" to add a machine.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 w-8"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Machine ID</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Machine Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Type</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Make / Model</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Maintenance Types</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => {
                    const info = maintenanceInfo.get(item.id)
                    const typeKeys = item.maintenanceTypes?.length ? item.maintenanceTypes : (info?.types || [])
                    const schedule = info?.schedule || {}
                    const isOpen = expandedId === item.id
                    return (
                    <Fragment key={item.id}>
                      <tr className="hover:bg-sidebar-hover transition-colors">
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            onClick={() => setExpandedId(isOpen ? null : item.id)}
                            className="p-1 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"
                            title={isOpen ? 'Collapse schedule' : 'Show maintenance schedule'}
                          >
                            {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </button>
                        </td>
                        <td className="px-3 py-2 text-text-primary font-medium">{item.machineId}</td>
                        <td className="px-3 py-2 text-text-primary">{item.machineName}</td>
                        <td className="px-3 py-2 text-text-muted">{item.machineType || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{item.makeModel || '-'}</td>
                        <td className="px-3 py-2">
                          {typeKeys.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {typeKeys.map((t) => (
                                <span key={t} className="inline-flex items-center px-2 py-0.5 rounded bg-primary/10 text-primary text-[11px] font-medium whitespace-nowrap">{t}</span>
                              ))}
                            </div>
                          ) : '-'}
                        </td>
                        <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${statusBadge(item.status)}`}>{item.status}</span></td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                            {can('MAINTENANCE_MACHINE_EDIT') && (
                            <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                            )}
                             {can('MAINTENANCE_MACHINE_DELETE') && (
                             <button onClick={() => del.openDeleteModal(item.id, item.machineName)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                             )}
                          </div>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-sidebar-hover/40">
                          <td colSpan={8} className="px-4 py-3">
                            <p className="text-[11px] font-medium text-text-muted mb-2">
                              Maintenance Schedule — {item.machineName}
                              {info && info.checkpoints > 0 && <span className="ml-2 text-text-muted/70">({info.checkpoints} checkpoints across plans)</span>}
                            </p>
                            {typeKeys.length > 0 ? (
                              <table className="w-full text-xs">
                                <thead><tr className="border-b border-border">
                                  <th className="px-3 py-1.5 text-left font-medium text-text-muted">Maintenance Type</th>
                                  <th className="px-3 py-1.5 text-left font-medium text-text-muted">Frequency</th>
                                  <th className="px-3 py-1.5 text-left font-medium text-text-muted">Next Due Date</th>
                                  <th className="px-3 py-1.5 text-left font-medium text-text-muted">Last Maintenance Done</th>
                                </tr></thead>
                                <tbody className="divide-y divide-border/60">
                                  {typeKeys.map((t) => {
                                    const s = schedule[t]
                                    const due = s?.due || null
                                    const isDue = !!due && due < today
                                    const dueSoon = !isDue && !!due && due < new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
                                    return (
                                      <tr key={t}>
                                        <td className="px-3 py-1.5"><span className="inline-flex items-center px-2 py-0.5 rounded bg-primary/10 text-primary text-[11px] font-medium">{t}</span></td>
                                        <td className="px-3 py-1.5 text-text-muted">{t}{s?.frequencyValue && s.frequencyValue > 1 ? ` x${s.frequencyValue}` : ''}</td>
                                        <td className="px-3 py-1.5">
                                          {due ? (
                                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${isDue ? 'bg-error/10 text-error' : dueSoon ? 'bg-warning/10 text-warning' : 'bg-success/10 text-success'}`}>
                                              {isDue && <AlertTriangle className="w-3 h-3" />}
                                              {due}
                                            </span>
                                          ) : <span className="text-text-muted/60">Not scheduled yet</span>}
                                        </td>
                                        <td className="px-3 py-1.5 text-text-muted">{s?.last || '-'}</td>
                                      </tr>
                                    )
                                  })}
                                </tbody>
                              </table>
                            ) : (
                              <p className="text-xs text-text-muted">No maintenance types assigned. Edit this machine to add maintenance types.</p>
                            )}
                          </td>
                        </tr>
                      )}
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
        title={editId ? 'Edit Machine' : 'Add Machine'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="mdMachineId" label="Machine ID *" placeholder="e.g. MCH-001" value={form.machineId} onChange={(e) => setVal('machineId', e.target.value)} error={errors.machineId} />
          <Input id="mdMachineName" label="Machine Name *" placeholder="e.g. CNC Turning Center" value={form.machineName} onChange={(e) => setVal('machineName', e.target.value)} error={errors.machineName} />
          <Select id="mdMachineType" label="Machine Type" options={typeOpts} placeholder="Select type..." value={form.machineType} onChange={(e) => setVal('machineType', e.target.value)} />
          <MultiSearchSelect id="mdMaintTypes" label="Maintenance Types" options={maintenanceTypeOpts} value={form.maintenanceTypes} onChange={(v) => setVal('maintenanceTypes', v)} placeholder="Select maintenance types..." searchPlaceholder="Search maintenance types..." disabled={mode === 'view'} />
          <Input id="mdMakeModel" label="Make / Model" placeholder="e.g. Fanuc Robodrill" value={form.makeModel} onChange={(e) => setVal('makeModel', e.target.value)} />
          <Input id="mdLocation" label="Location / Shop Floor Section" placeholder="e.g. Section A" value={form.location} onChange={(e) => setVal('location', e.target.value)} />
          <Input id="mdInstallDate" label="Installation Date" type="date" value={form.installationDate} onChange={(e) => setVal('installationDate', e.target.value)} />
          <Select id="mdStatus" label="Status" options={statusOpts} value={form.status} onChange={(e) => setVal('status', e.target.value)} />
          <Input id="mdRemarks" label="Remarks" placeholder="Additional notes..." value={form.remarks} onChange={(e) => setVal('remarks', e.target.value)} />
          <div className="col-span-2">
            <Input id="mdSpecification" label="Specification" placeholder="e.g. Max RPM: 12000, Travel: 800x500x400mm" value={form.specification} onChange={(e) => setVal('specification', e.target.value)} />
          </div>
        </div>
      </SlidePanel>

      <DeleteConfirmModal
        open={del.showDeleteModal}
        onClose={del.closeDeleteModal}
        onConfirm={handleDelete}
        recordName={del.recordName}
        recordType={del.recordType}
        dependencies={del.dependencies}
        loading={del.loadingDeps}
        deleting={del.deleting}
      />
    </div>
  )
}
