'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { FilterBar } from '@/components/ui/FilterBar'
import { useProductionStore } from '@/store/productionStore'
import { useMaintenanceStore } from '@/store/maintenanceStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useAuthStore } from '@/store/authStore'
import { getBatches, getRouteCards, withPickerFallback, getMaterialBatchOptions, getRouteCardOptions, getUserOptions } from '@/lib/api'
import { Eye, Plus, Pencil, Trash2, X } from 'lucide-react'
import { inDateRange, fmtQty } from '@/lib/utils'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import type { MachineSchedule, Batch, RouteCard } from '@/types'
import { Pagination } from '@/components/ui/Pagination'
import { toast } from '@/components/ui/Toast'

type UserOption = Awaited<ReturnType<typeof getUserOptions>>[number]

interface ScheduleRow {
  key: string
  sequenceNo: number
  operationDetail: string
  assignedUserId: string
  assignedUserName: string
  machine: string
  availableMachines: string[]
  toolIds: string[]
  fixtureIds: string[]
  setupTime: string
  machineTime: string
  quantity: number | null
  scheduledDate: string
  shift: string
  status: string
}

interface Errors {
  batch?: string
  routeCard?: string
  rows?: string
  machine?: string
  quantity?: string
}

const todayStr = () => new Date().toISOString().slice(0, 10)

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

const genKey = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

const normalizeText = (value: string | null | undefined) => String(value || '').trim().toLowerCase()

const uniqueStrings = (values: (string | null | undefined)[]) =>
  [...new Set(values.map((value) => String(value || '').trim()).filter(Boolean))]

const userOptionLabel = (user: UserOption) =>
  `${user.firstName} ${user.lastName}${user.employeeCode ? ` (${user.employeeCode})` : ''} | ${user.department?.name || 'No Dept'} | ${user.role?.name || 'No Role'}`

export default function MachineSchedulePage() {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const { machineSchedules, addMachineSchedule, updateMachineSchedule, deleteMachineSchedule, fetchMachineSchedules } = useProductionStore()
  const { machines, fetchMachines } = useMaintenanceStore()
  const { processMachineMappings, fetchProcessMachineMappings } = useEngineeringStore()
  const { tools, fetchTools } = useProductionStore()
  const { fixtureDetails, fetchFixtureDetails } = useProductionStore()
  const { logEntries, fetchLogEntries } = useProductionStore()
  useEffect(() => { fetchMachineSchedules(); fetchMachines(); fetchTools(); fetchFixtureDetails(); fetchLogEntries(); fetchProcessMachineMappings({ limit: '200' }) }, [])
  const [batches, setBatches] = useState<Batch[]>([])
  const [routeCards, setRouteCards] = useState<RouteCard[]>([])
  const [users, setUsers] = useState<UserOption[]>([])
  useEffect(() => {
    withPickerFallback(getBatches({ limit: '500' }), getMaterialBatchOptions as unknown as () => Promise<Batch[]>).then((rows) => setBatches(rows)).catch(() => setBatches([]))
    withPickerFallback(getRouteCards({ limit: '500' }), getRouteCardOptions as unknown as () => Promise<RouteCard[]>).then((rows) => setRouteCards(rows)).catch(() => setRouteCards([]))
    getUserOptions().then((rows) => setUsers(rows)).catch(() => setUsers([]))
  }, [])

  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [routeCardNo, setRouteCardNo] = useState('')
  const [rows, setRows] = useState<ScheduleRow[]>([])
  const [errors, setErrors] = useState<Errors>({})
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [saving, setSaving] = useState(false)

  const selectedRouteCard = useMemo(() => routeCards.find((r) => r.routeCardNo === routeCardNo) || null, [routeCards, routeCardNo])
  const selectedBatch = useMemo(
    () => (selectedRouteCard ? batches.find((b) => b.id === selectedRouteCard.batchId || b.batchNumber === selectedRouteCard.workOrderBatchNumber) || null : null),
    [batches, selectedRouteCard],
  )

  const scheduledBatchNos = useMemo(
    () => new Set(machineSchedules.map((m) => m.workOrderBatchNumber).filter(Boolean)),
    [machineSchedules],
  )

  const routeCardOpts = useMemo(
    () =>
      routeCards
        .filter((r) => {
          const batchNo = batches.find((b) => b.id === r.batchId)?.batchNumber || r.workOrderBatchNumber || ''
          return !scheduledBatchNos.has(batchNo)
        })
        .map((r) => ({ value: r.routeCardNo, label: `${r.routeCardNo} | ${r.partNumberName || 'Part'}${r.revision ? ` | Rev: ${r.revision}` : ''}${r.workOrderBatchNumber ? ` | ${r.workOrderBatchNumber}` : ''} | ${r.lines?.length || 0} ops` })),
    [routeCards, batches, scheduledBatchNos],
  )

  const machineOpts = useMemo(
    () => machines
      .filter((m) => !['Breakdown', 'Under Maintenance', 'Under Repair'].includes(m.status) || rows.some((r) => r.machine === m.machineName || r.availableMachines.includes(m.machineName)))
      .map((m) => ({ value: m.machineName, label: `${m.machineName}${m.machineType ? ` | ${m.machineType}` : ''}${m.makeModel ? ` | ${m.makeModel}` : ''}` })),
    [machines, rows],
  )

  const machineByName = useMemo(() => new Map(machines.map((m) => [m.machineName, m])), [machines])

  const machineLabel = (name: string) => {
    const machine = machineByName.get(name)
    return machine
      ? `${name}${machine.machineType ? ` | ${machine.machineType}` : ''}${machine.makeModel ? ` | ${machine.makeModel}` : ''}`
      : name
  }

  const assignableUsers = useMemo(
    () => users.filter((user) => (user.role?.name || '').trim().toLowerCase() !== 'system administrator'),
    [users]
  )

  const userOpts = useMemo(
    () => assignableUsers.map((user) => ({ value: user.id, label: userOptionLabel(user) })),
    [assignableUsers]
  )

  const userOptionsFor = (row: ScheduleRow) => {
    if (row.assignedUserId && !userOpts.some((option) => option.value === row.assignedUserId)) {
      const current = users.find((user) => user.id === row.assignedUserId)
      return [
        { value: row.assignedUserId, label: current ? userOptionLabel(current) : `${row.assignedUserName || 'Unknown user'} (unavailable)` },
        ...userOpts,
      ]
    }
    return userOpts
  }

  const mappingByOperation = useMemo(() => {
    const map = new Map<string, typeof processMachineMappings>()
    for (const mapping of processMachineMappings) {
      const key = normalizeText(mapping.operationDetail)
      if (!key) continue
      map.set(key, [...(map.get(key) || []), mapping])
    }
    return map
  }, [processMachineMappings])

  function mappedMachineNames(rc: RouteCard, line: { operationDetail: string }) {
    const candidates = mappingByOperation.get(normalizeText(line.operationDetail)) || []
    if (candidates.length === 0) return []
    const partNumberName = rc.partNumberName || ''
    let mapping = candidates.find((m) => rc.productId && (m.productId === rc.productId || m.productNumber === rc.productId))
    if (!mapping && partNumberName) {
      mapping = candidates.find((m) => m.productNumber && partNumberName.includes(m.productNumber))
    }
    if (!mapping && candidates.length === 1) mapping = candidates[0]
    if (!mapping) return []
    return uniqueStrings([
      mapping.machineName,
      ...(mapping.alternativeMachines || []).map((alt) => alt.name),
    ])
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return machineSchedules.filter(
      (m) =>
        inDateRange(m.scheduledDate, dateFrom, dateTo) &&
        (!statusFilter || m.status === statusFilter) &&
        (!q ||
          m.machineName.toLowerCase().includes(q) ||
          (m.workOrderBatchNumber || '').toLowerCase().includes(q) ||
          (m.operationDetail || '').toLowerCase().includes(q) ||
          (m.assignedUserName || '').toLowerCase().includes(q) ||
          (m.scheduleId || '').toLowerCase().includes(q))
    )
  }, [machineSchedules, search, dateFrom, dateTo, statusFilter])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function producedFor(item: MachineSchedule) {
    const rcs = routeCards.filter((r) => r.workOrderBatchNumber === item.workOrderBatchNumber)
    return logEntries
      .filter((e) => e.operationDetail === item.operationDetail && rcs.some((r) => r.routeCardNo === e.routeCardNo))
      .reduce((acc, e) => acc + (e.quantityProduced || 0), 0)
  }

  function targetFor(item: MachineSchedule) {
    const b = batches.find((x) => x.batchNumber === item.workOrderBatchNumber)
    return b && Number.isFinite(Number(b.quantity)) ? Number(b.quantity) : null
  }

  function derivedStatus(item: MachineSchedule) {
    const produced = producedFor(item)
    const target = targetFor(item)
    if (target != null && produced >= target) return 'Completed'
    if (produced > 0) return 'In Progress'
    return 'Pending'
  }

  function loadRows(rc: RouteCard) {
    const batch = batches.find((b) => b.id === rc.batchId || b.batchNumber === rc.workOrderBatchNumber)
    const batchQuantity = batch ? Number(batch.quantity) : NaN
    const defaultQuantity = Number.isInteger(batchQuantity) && batchQuantity > 0 ? batchQuantity : null
    setRows((rc.lines || []).map((l) => {
      const mappedMachines = mappedMachineNames(rc, l)
      return {
        key: genKey(),
        sequenceNo: Number(l.sequenceNo),
        operationDetail: l.operationDetail,
        assignedUserId: '',
        assignedUserName: '',
        machine: l.machineAssigned || mappedMachines[0] || '',
        availableMachines: uniqueStrings([l.machineAssigned, ...(l.alternateMachines || []), ...mappedMachines]),
        toolIds: l.toolIds || [],
        fixtureIds: l.fixtureIds || [],
        setupTime: l.setupTime || '',
        machineTime: l.machineTime || '',
        quantity: defaultQuantity,
        scheduledDate: todayStr(),
        shift: 'General',
        status: 'Scheduled',
      }
    }))
    setErrors((prev) => { const n = { ...prev }; delete n.rows; delete n.machine; delete n.quantity; return n })
  }

  function handleRouteCardChange(val: string) {
    setRouteCardNo(val)
    const rc = routeCards.find((r) => r.routeCardNo === val)
    if (rc) loadRows(rc)
  }

  function openCreate() {
    setRouteCardNo('')
    setRows([])
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(item: MachineSchedule) {
    setRouteCardNo('')
    setRows([{
      key: genKey(),
      sequenceNo: 1,
      operationDetail: item.operationDetail || '',
      assignedUserId: item.assignedUserId || '',
      assignedUserName: item.assignedUserName || '',
      machine: item.machineName,
      availableMachines: [],
      toolIds: [],
      fixtureIds: [],
      setupTime: item.setupTime || '',
      machineTime: item.machineTime || '',
      quantity: item.quantity ?? null,
      scheduledDate: item.scheduledDate || todayStr(),
      shift: item.shift || 'General',
      status: item.status,
    }])
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: MachineSchedule) {
    openEdit(item)
    setMode('view')
  }

  function validate(): Errors {
    const e: Errors = {}
    if (mode === 'create') {
      if (!routeCardNo.trim()) e.routeCard = 'Select a Route Card'
      if (rows.length === 0) e.rows = 'Select a Route Card to load its processes'
      rows.forEach((r) => {
        if (!r.machine.trim()) e.machine = 'Machine is required for every process'
        if (r.quantity == null || !Number.isInteger(r.quantity) || r.quantity <= 0) e.quantity = 'Quantity is required for every process'
        if (!r.scheduledDate.trim()) e.rows = 'Scheduled date is required for every process'
      })
    } else {
      if (rows.length === 0 || !rows[0].machine.trim()) e.machine = 'Machine Name is required'
      if (rows.length > 0 && (rows[0].quantity == null || !Number.isInteger(rows[0].quantity) || rows[0].quantity <= 0)) {
        e.quantity = 'Quantity is required'
      }
    }
    return e
  }

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      if (editId) {
        const row = rows[0]
        await updateMachineSchedule(editId, {
          machineName: row.machine,
          operationDetail: row.operationDetail,
          assignedUserId: row.assignedUserId || null,
          assignedUserName: row.assignedUserName || null,
          scheduledDate: row.scheduledDate,
          shift: row.shift,
          setupTime: row.setupTime,
          machineTime: row.machineTime,
          quantity: row.quantity,
          status: row.status,
        })
        await fetchMachineSchedules()
        toast.success('Schedule updated')
        setShowForm(false)
        return
      }
      const scheduleId = `SCH-${Date.now()}`
      const batchNumber = selectedBatch?.batchNumber || selectedRouteCard?.workOrderBatchNumber || ''
      await Promise.all(rows.map((r) =>
        addMachineSchedule({
          scheduleId,
          machineName: r.machine,
          workOrderBatchNumber: batchNumber,
          operationDetail: r.operationDetail,
          assignedUserId: r.assignedUserId || null,
          assignedUserName: r.assignedUserName || null,
          scheduledDate: r.scheduledDate,
          shift: r.shift,
          setupTime: r.setupTime,
          machineTime: r.machineTime,
          quantity: r.quantity,
          status: r.status,
        })
      ))
      await fetchMachineSchedules()
      toast.success('Schedules created')
      setShowForm(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deleteMachineSchedule(deleteId)
      toast.success('Schedule deleted')
      setDeleteId(null)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete schedule')
    }
  }

  function setRow<K extends keyof ScheduleRow>(key: string, k: K, v: ScheduleRow[K]) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, [k]: v } : r)))
    setErrors((prev) => { const n = { ...prev }; delete n.machine; delete n.quantity; return n })
  }

  function setAssignedUser(key: string, userId: string) {
    const user = users.find((item) => item.id === userId)
    setRows((prev) => prev.map((r) => (r.key === key
      ? { ...r, assignedUserId: userId, assignedUserName: user ? `${user.firstName} ${user.lastName}`.trim() : '' }
      : r)))
  }

  function clearAssignedUser(key: string) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, assignedUserId: '', assignedUserName: '' } : r)))
  }

  function removeRow(key: string) {
    setRows((prev) => prev.filter((r) => r.key !== key))
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Production</span><span>/</span><span className="text-text-primary font-medium">{getName('machine_schedule')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('machine_schedule')}</h1><p className="text-sm text-text-muted mt-0.5">Machine scheduling and allocation</p></div>
            {can('PRODUCTION_MACHINE_SCHEDULE_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search schedules..."
            searchValue={search}
            onSearchChange={(v: string) => { setSearch(v); setPage(1) }}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setStatusFilter(''); setPage(1) }}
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
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Schedule ID</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Batch</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Machine</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Operation</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Quantity</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Scheduled Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Shift</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Log Entry Production</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.scheduleId}</td>
                      <td className="px-3 py-2 text-text-muted">{item.workOrderBatchNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.machineName}</td>
                      <td className="px-3 py-2 text-text-muted">
                        <div>{item.operationDetail || '-'}</div>
                        <div className="text-[10px] text-text-muted/70">
                          {item.assignedUserName ? `Assigned: ${item.assignedUserName}` : 'Unassigned'}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-text-muted">{item.quantity != null ? fmtQty(item.quantity) : '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.scheduledDate || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.shift || '-'}</td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1.5">
                          <span className={`text-xs font-semibold ${producedFor(item) > 0 ? 'text-text-primary' : 'text-text-muted'}`}>{producedFor(item)} <span className="font-normal text-text-muted">/ {targetFor(item) ?? '-'}</span></span>
                          {(() => {
                            const rcs = routeCards.filter((r) => r.workOrderBatchNumber === item.workOrderBatchNumber)
                            const n = logEntries.filter((e) => e.operationDetail === item.operationDetail && rcs.some((r) => r.routeCardNo === e.routeCardNo)).length
                            return n > 0 ? <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] bg-primary/10 text-primary font-medium">{n} log{n > 1 ? 's' : ''}</span> : null
                          })()}
                        </div>
                      </td>
                      <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${derivedStatus(item) === 'Completed' ? 'bg-success/10 text-success' : derivedStatus(item) === 'In Progress' ? 'bg-warning/10 text-warning' : 'bg-text-muted/10 text-text-muted'}`}>{derivedStatus(item)}</span></td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="View schedule"><Eye className="w-3.5 h-3.5" /></button>
                          {can('PRODUCTION_MACHINE_SCHEDULE_EDIT') && (
                            <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Edit schedule"><Pencil className="w-3.5 h-3.5" /></button>
                          )}
                          {can('PRODUCTION_MACHINE_SCHEDULE_DELETE') && (
                            <button onClick={() => setDeleteId(item.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover" title="Delete schedule"><Trash2 className="w-3.5 h-3.5" /></button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />
        </CardContent>
      </Card>

      <SlidePanel mode={mode} width="lg"
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Machine Schedule' : 'Schedule Machines'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create Schedules'}</Button>}
          </div>
        }
      >
        {mode === 'create' && (
          <SearchableSelect
            id="msRouteCard"
            label="Route Card *"
            entity="route card"
            placeholder="Type at least 1 letter to search route cards..."
            options={routeCardOpts}
            value={routeCardNo}
            onChange={handleRouteCardChange}
            maxResults={20}
            error={errors.routeCard}
          />
        )}

        {(selectedBatch || selectedRouteCard) && (
          <div className="mt-4 rounded-lg border border-border bg-surface-muted p-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
            <div className="text-text-primary"><span className="text-text-muted">Product:</span> {selectedRouteCard?.partNumberName || selectedBatch?.description || '-'}</div>
            <div className="text-text-primary"><span className="text-text-muted">Revision:</span> {selectedRouteCard?.revision || '-'}</div>
            <div className="text-text-primary"><span className="text-text-muted">Quantity:</span> {selectedBatch ? `${fmtQty(Number(selectedBatch.quantity))} ${selectedBatch.unit || ''}` : '-'}</div>
            <div className="text-text-primary"><span className="text-text-muted">Batch:</span> {selectedBatch?.batchNumber || selectedRouteCard?.workOrderBatchNumber || '-'}</div>
          </div>
        )}

        <div className="mt-4">
          <p className="text-[11px] font-medium text-text-muted mb-1">{mode === 'create' ? 'Processes to Schedule' : 'Scheduled Process'}</p>
          {rows.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center border border-dashed border-border rounded-lg bg-surface-muted">{mode === 'create' ? 'Select a Route Card to load its processes automatically.' : 'No process data.'}</p>
          ) : (
            <div className="space-y-2">
              {rows.map((r) => (
                <div key={r.key} className="rounded-lg border border-border p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[11px] font-semibold text-text-muted">Process {r.sequenceNo}</span>
                      <div className="text-xs font-medium text-text-primary truncate" title={r.operationDetail}>{r.operationDetail}</div>
                      {(r.setupTime || r.machineTime) && (
                        <div className="text-[10px] text-text-muted leading-tight">
                          {r.setupTime ? `Setup ${r.setupTime}` : ''}{r.setupTime && r.machineTime ? ' · ' : ''}{r.machineTime ? `Mach ${r.machineTime}` : ''}
                        </div>
                      )}
                    </div>
                    {mode === 'create' && (
                      <button onClick={() => removeRow(r.key)} className="shrink-0 p-1 text-text-muted hover:text-error rounded hover:bg-sidebar-hover" title="Remove process"><X className="w-3.5 h-3.5" /></button>
                    )}
                  </div>
                  {r.toolIds.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
                      <span className="text-[10px] font-medium text-text-muted">Tools:</span>
                      {r.toolIds.map((tid) => {
                        const t = tools.find((x) => x.id === tid)
                        return t ? (
                          <span key={tid} className="inline-flex items-center px-2 py-0.5 rounded bg-primary/10 text-primary text-[11px] font-medium">{t.partNumber}{t.description ? ` - ${t.description}` : ''}</span>
                        ) : null
                      })}
                    </div>
                  )}
                  {r.fixtureIds.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
                      <span className="text-[10px] font-medium text-text-muted">Fixtures:</span>
                      {r.fixtureIds.map((fid) => {
                        const f = fixtureDetails.find((x) => x.id === fid)
                        return f ? (
                          <span key={fid} className="inline-flex items-center px-2 py-0.5 rounded bg-success/10 text-success text-[11px] font-medium">{f.fixtureId} - {f.fixtureName}</span>
                        ) : null
                      })}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                    <div className="col-span-2">
                      <Select
                        label="Machine *"
                        placeholder="Select machine..."
                        options={r.availableMachines.length > 0
                          ? r.availableMachines.map((n) => ({ value: n, label: machineLabel(n) }))
                          : r.machine
                            ? [{ value: r.machine, label: machineLabel(r.machine) }, ...machineOpts.filter((o) => o.value !== r.machine)]
                            : machineOpts}
                        value={r.machine}
                        onChange={(e) => setRow(r.key, 'machine', e.target.value)}
                        disabled={mode === 'view'}
                      />
                    </div>
                    <div className="col-span-2">
                      <div className="flex items-center justify-between mb-1">
                        <label htmlFor={`msUser-${r.key}`} className="block text-[11px] font-medium text-text-muted">Assigned User</label>
                        {mode !== 'view' && r.assignedUserId && (
                          <button
                            type="button"
                            onClick={() => clearAssignedUser(r.key)}
                            className="text-[10px] font-medium text-text-muted hover:text-error"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <SearchableSelect
                        id={`msUser-${r.key}`}
                        entity="user"
                        options={userOptionsFor(r)}
                        placeholder="Search user by name, department or role..."
                        value={r.assignedUserId}
                        onChange={(userId) => setAssignedUser(r.key, userId)}
                        disabled={mode === 'view'}
                        maxResults={20}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-text-muted mb-1">Quantity *</label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        inputMode="numeric"
                        disabled={mode === 'view'}
                        className="w-full rounded-lg border border-border bg-surface px-2 py-1.5 text-sm text-text-primary focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-60"
                        value={r.quantity ?? ''}
                        onChange={(e) => setRow(r.key, 'quantity', e.target.value === '' ? null : Number(e.target.value))}
                        placeholder="Enter quantity"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-text-muted mb-1">Scheduled Date *</label>
                      <input type="date" disabled={mode === 'view'} className="w-full rounded-lg border border-border bg-surface px-2 py-1.5 text-sm text-text-primary focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-60" value={r.scheduledDate} onChange={(e) => setRow(r.key, 'scheduledDate', e.target.value)} />
                    </div>
                    <Select label="Shift" options={shiftOpts} value={r.shift} onChange={(e) => setRow(r.key, 'shift', e.target.value)} disabled={mode === 'view'} />
                    <Select label="Status" options={statusOpts} value={r.status} onChange={(e) => setRow(r.key, 'status', e.target.value)} disabled={mode === 'view'} />
                  </div>
                </div>
              ))}
            </div>
          )}
          {(errors.rows || errors.machine || errors.quantity) && <p className="text-xs text-error mt-1">{errors.rows || errors.machine || errors.quantity}</p>}
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Machine Schedule" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this machine schedule? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
