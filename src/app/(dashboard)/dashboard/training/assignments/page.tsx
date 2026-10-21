'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useTrainingStore } from '@/store/trainingStore'
import { useAuthStore } from '@/store/authStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { Plus, Pencil, Trash2, ChevronDown, ChevronUp } from 'lucide-react'
import { Pagination } from '@/components/ui/Pagination'
import { MultiSearchSelect } from '@/components/ui/MultiSearchSelect'
import { getUserOptions, getTrainingItemOptions, getTrainingPlanOptions } from '@/lib/api'
import { toast } from '@/components/ui/Toast'
import { confirmDialog } from '@/components/ui/ConfirmDialog'

interface FormData {
  trainingPlanId: string
  trainingItemId: string
  userId: string
  userName: string
  userDept: string
  userRole: string
  dueDate: string
  status: string
  notes: string
  selectedUserIds: string[]
}

const emptyForm: FormData = {
  trainingPlanId: '', trainingItemId: '', userId: '', userName: '', userDept: '', userRole: '',
  dueDate: '', status: 'pending', notes: '',
  selectedUserIds: [],
}

const statusFilterOpts = [
  { value: '', label: 'All Statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'overdue', label: 'Overdue' },
]

const assignmentTypeOpts = [
  { value: 'plan', label: 'Assign Training Plan' },
  { value: 'item', label: 'Assign Individual Item' },
]

function statusBadge(status: string): string {
  if (status === 'completed') return 'bg-success/10 text-success'
  if (status === 'in_progress') return 'bg-primary/10 text-primary'
  if (status === 'overdue') return 'bg-error/10 text-error'
  return 'bg-text-muted/10 text-text-muted'
}

function progressColor(pct: number): string {
  if (pct >= 100) return 'bg-success'
  if (pct >= 50) return 'bg-primary'
  return 'bg-warning'
}

export default function TrainingAssignmentsPage() {
  const can = useAuthStore((s) => s.can)
  const { assignments, fetchAssignments, addAssignment, updateAssignment, deleteAssignment, fetchStats, stats } = useTrainingStore()
  const { getName } = useFeatureNames()
  const [userOpts, setUserOpts] = useState<{ value: string; label: string; meta: any }[]>([])
  const [planOpts, setPlanOpts] = useState<{ value: string; label: string }[]>([])
  const [itemOpts, setItemOpts] = useState<{ value: string; label: string }[]>([])
  useEffect(() => {
    fetchAssignments(); fetchStats()
    getTrainingPlanOptions().then((ps) => setPlanOpts(ps.map((p) => ({ value: p.id, label: `${p.planId} - ${p.name}` })))).catch(() => setPlanOpts([]))
    getTrainingItemOptions().then((is) => setItemOpts(is.map((i) => ({ value: i.id, label: i.name })))).catch(() => setItemOpts([]))
    ;(async () => {
      try {
        const list = await getUserOptions()
        setUserOpts(list.map((u: any) => {
          const name = `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email
          const dept = u.department?.name || ''
          const role = u.role?.name || ''
          const code = u.employeeCode ? ` · ${u.employeeCode}` : ''
          const label = `${name}${code}  [${dept}${dept && role ? ' · ' : ''}${role}]`
          return { value: u.id, label, meta: u }
        }))
      } catch (err: any) { console.error('Failed to load users', err) }
    })()
  }, [])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [assignType, setAssignType] = useState<'plan' | 'item'>('plan')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  useEffect(() => { setPage(1) }, [search, statusFilter])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return assignments.filter((a) => {
      if (statusFilter && a.status !== statusFilter) return false
      if (!q) return true
      return (
        a.assignmentId.toLowerCase().includes(q) ||
        (a.userName || '').toLowerCase().includes(q) ||
        (a.trainingPlan?.name || '').toLowerCase().includes(q) ||
        (a.trainingItem?.name || '').toLowerCase().includes(q)
      )
    })
  }, [assignments, search, statusFilter])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setAssignType('plan')
    setMode('create')
    setShowForm(true)
  }

  function openEdit(a: typeof assignments[0]) {
    const u = a.userId ? userOpts.find((o) => o.value === a.userId) : null
    const meta = u?.meta as any | undefined
    setForm({
      trainingPlanId: a.trainingPlanId || '',
      trainingItemId: a.trainingItemId || '',
      userId: a.userId,
      userName: a.userName || (meta ? `${meta.firstName || ''} ${meta.lastName || ''}`.trim() : ''),
      userDept: meta?.department?.name || '',
      userRole: meta?.role?.name || '',
      dueDate: a.dueDate ? a.dueDate.slice(0, 10) : '',
      status: a.status || 'pending',
      notes: a.notes || '',
      selectedUserIds: a.userId ? [a.userId] : [],
    })
    setAssignType(a.trainingPlanId ? 'plan' : 'item')
    setEditId(a.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(a: typeof assignments[0]) {
    const u = a.userId ? userOpts.find((o) => o.value === a.userId) : null
    const meta = u?.meta as any | undefined
    setForm({
      trainingPlanId: a.trainingPlanId || '',
      trainingItemId: a.trainingItemId || '',
      userId: a.userId,
      userName: a.userName || (meta ? `${meta.firstName || ''} ${meta.lastName || ''}`.trim() : ''),
      userDept: meta?.department?.name || '',
      userRole: meta?.role?.name || '',
      dueDate: a.dueDate ? a.dueDate.slice(0, 10) : '',
      status: a.status || 'pending',
      notes: a.notes || '',
      selectedUserIds: a.userId ? [a.userId] : [],
    })
    setAssignType(a.trainingPlanId ? 'plan' : 'item')
    setMode('view')
    setShowForm(true)
  }

  async function handleSave() {
    const e: Record<string, string> = {}
    if (editId) {
      // Edit mode: only status / notes apply
    } else {
      if (form.selectedUserIds.length === 0) e.userId = 'Pick at least one employee'
      if (assignType === 'plan' && !form.trainingPlanId) e.trainingPlanId = 'Select a training plan'
      if (assignType === 'item' && !form.trainingItemId) e.trainingItemId = 'Select a training item'
    }
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      if (editId) {
        await updateAssignment(editId, {
          status: form.status,
          notes: form.notes,
        })
      } else {
        const planId = assignType === 'plan' ? form.trainingPlanId : undefined
        const itemId = assignType === 'item' ? form.trainingItemId : undefined
        const dueDate = form.dueDate || undefined
        let ok = 0
        for (const uid of form.selectedUserIds) {
          const u = userOpts.find((o) => o.value === uid)
          const userName = u?.meta ? `${u.meta.firstName || ''} ${u.meta.lastName || ''}`.trim() : ''
          await addAssignment({
            trainingPlanId: planId,
            trainingItemId: itemId,
            userId: uid,
            userName: userName || undefined,
            dueDate,
          })
          ok++
        }
        toast.success(`Created ${ok} assignment${ok === 1 ? '' : 's'}`)
      }
      setShowForm(false)
      setEditId(null)
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Save failed'
      setErrors({ userId: msg })
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try { await deleteAssignment(deleteId) } catch {}
    setDeleteId(null)
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg sm:text-2xl font-bold">{getName('training_assignments')}</h1>
        {can('TRAINING_ASSIGNMENT_CREATE') && (
        <Button onClick={openCreate} size="sm"><Plus className="w-4 h-4 mr-1" />Assign Training</Button>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-4">
        {[
          { label: 'Total', count: stats?.assignments ?? assignments.length },
          { label: 'Pending', count: stats?.pending ?? assignments.filter((a) => a.status === 'pending').length },
          { label: 'In Progress', count: stats?.inProgress ?? assignments.filter((a) => a.status === 'in_progress').length },
          { label: 'Completed', count: stats?.completed ?? assignments.filter((a) => a.status === 'completed').length },
          { label: 'Overdue', count: stats?.overdue ?? assignments.filter((a) => a.status === 'overdue').length },
        ].map((s) => (
          <Card key={s.label} className="p-2 sm:p-3 text-center">
            <div className="text-lg sm:text-2xl font-bold">{s.count}</div>
            <div className="text-[10px] sm:text-xs text-text-muted">{s.label}</div>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2 sm:gap-4">
            <Input placeholder="Search assignments..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full sm:max-w-sm" />
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} options={statusFilterOpts} className="w-36 sm:w-40" />
            <span className="text-xs sm:text-sm text-text-muted">{filtered.length} assignments</span>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase w-8" />
                <th className="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase">Assignment</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase">Employee</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase">Training</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase">Progress</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase">Due Date</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase">Status</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-text-muted uppercase">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.map((a) => {
                const expanded = expandedId === a.id
                return (
                  <>
                    <tr key={a.id} className="border-b border-border hover:bg-surface-secondary/50">
                      <td className="px-4 py-3">
                        <button onClick={() => setExpandedId(expanded ? null : a.id)} className="p-1 hover:bg-surface-tertiary rounded">
                          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-sm font-mono text-text-muted cursor-pointer" onClick={() => openView(a)}>{a.assignmentId}</td>
                      <td className="px-4 py-3 text-sm font-medium cursor-pointer" onClick={() => openView(a)}>{a.userName || a.userId}</td>
                      <td className="px-4 py-3 text-sm cursor-pointer" onClick={() => openView(a)}>
                        {a.trainingPlan?.name || a.trainingItem?.name || '-'}
                      </td>
                      <td className="px-4 py-3 cursor-pointer" onClick={() => openView(a)}>
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-2 bg-surface-tertiary rounded-full overflow-hidden">
                            <div className={`h-full rounded-full ${progressColor(a.progressPercent)}`} style={{ width: `${Math.min(a.progressPercent, 100)}%` }} />
                          </div>
                          <span className="text-xs text-text-muted">{a.progressPercent}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-text-muted cursor-pointer" onClick={() => openView(a)}>
                        {a.dueDate ? a.dueDate.slice(0, 10) : '-'}
                      </td>
                      <td className="px-4 py-3 cursor-pointer" onClick={() => openView(a)}>
                        <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${statusBadge(a.status)}`}>
                          {a.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {can('TRAINING_ASSIGNMENT_EDIT') && (
                          <Button variant="ghost" size="sm" onClick={() => openEdit(a)}><Pencil className="w-4 h-4" /></Button>
                          )}
                          {can('TRAINING_ASSIGNMENT_DELETE') && (
                          <Button variant="ghost" size="sm" onClick={() => setDeleteId(a.id)}><Trash2 className="w-4 h-4 text-error" /></Button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {expanded && (
                      <tr key={`${a.id}-detail`} className="border-b border-border bg-surface-secondary/30">
                        <td colSpan={8} className="px-4 py-3">
                          <div className="grid grid-cols-4 gap-4 text-sm">
                            <div><span className="text-text-muted">Assigned by:</span> {a.assignedByName || a.assignedBy || '-'}</div>
                            <div><span className="text-text-muted">Score:</span> {a.score != null ? `${a.score}%` : '-'}</div>
                            <div><span className="text-text-muted">Notes:</span> {a.notes || '-'}</div>
                            <div><span className="text-text-muted">Trainer:</span> {a.trainerName || '-'}</div>
                          </div>
                          {a.records && a.records.length > 0 && (
                            <div className="mt-3">
                              <div className="text-xs font-medium text-text-muted mb-1">Training Records ({a.records.length})</div>
                              <div className="grid grid-cols-3 gap-2">
                                {a.records.map((r) => (
                                  <div key={r.id} className="text-xs p-2 bg-surface rounded-lg">
                                    <div className="font-medium">{r.trainingItem?.name || 'Item'}</div>
                                    <div className="text-text-muted">{r.status} {r.score != null ? `• ${r.score}%` : ''}</div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </>
                )
              })}
              {filtered.length === 0 && (
                <tr><td colSpan={8} className="px-4 py-12 text-center text-text-muted">No assignments found</td></tr>
              )}
            </tbody>
          </table>
          </div>
        </CardContent>
      </Card>

      <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />

      <SlidePanel open={showForm} onClose={() => setShowForm(false)} title={mode === 'create' ? 'Assign Training' : mode === 'edit' ? 'Edit Assignment' : 'View Assignment'}>
        <div className="space-y-4">
          {mode === 'create' && (
            <div>
              <label className="block text-sm font-medium mb-1">Assignment Type</label>
              <Select value={assignType} onChange={(e) => setAssignType(e.target.value as 'plan' | 'item')} options={assignmentTypeOpts} />
            </div>
          )}
          {assignType === 'plan' && (
            <div>
              <label className="block text-sm font-medium mb-1">Training Plan *</label>
              <Select value={form.trainingPlanId} onChange={(e) => setForm({ ...form, trainingPlanId: e.target.value })} options={planOpts} disabled={mode === 'view'} placeholder="Select a training plan" />
              {errors.trainingPlanId && <p className="text-error text-xs mt-1">{errors.trainingPlanId}</p>}
            </div>
          )}
          {assignType === 'item' && (
            <div>
              <label className="block text-sm font-medium mb-1">Training Item *</label>
              <Select value={form.trainingItemId} onChange={(e) => setForm({ ...form, trainingItemId: e.target.value })} options={itemOpts} disabled={mode === 'view'} placeholder="Select a training item" />
              {errors.trainingItemId && <p className="text-error text-xs mt-1">{errors.trainingItemId}</p>}
            </div>
          )}
          {mode !== 'view' && !editId ? (
            <div>
              <label className="block text-sm font-medium mb-1">Assign To Employees * (search & multi-select)</label>
              <MultiSearchSelect
                options={userOpts}
                value={form.selectedUserIds}
                onChange={(ids) => {
                  const first = ids[0] ? userOpts.find((o) => o.value === ids[0]) : null
                  setForm((f) => ({
                    ...f,
                    selectedUserIds: ids,
                    userId: ids[0] || '',
                    userName: first?.meta ? `${first.meta.firstName || ''} ${first.meta.lastName || ''}`.trim() : '',
                    userDept: first?.meta?.department?.name || '',
                    userRole: first?.meta?.role?.name || '',
                  }))
                }}
                placeholder="Pick one or more employees..."
                searchPlaceholder="Search by name, code, email, dept, or role..."
              />
              {errors.userId && <p className="text-error text-xs mt-1">{errors.userId}</p>}
              {form.selectedUserIds.length > 0 && (
                <p className="text-xs text-text-muted mt-2">
                  {form.selectedUserIds.length} employee{form.selectedUserIds.length === 1 ? '' : 's'} will be assigned.
                  {form.userDept && form.userRole && <> First: <span className="font-medium">{form.userName}</span> · {form.userDept} · {form.userRole}</>}
                </p>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">User</label>
                <Input value={form.userName} disabled />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Department</label>
                <Input value={form.userDept} disabled />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Role</label>
                <Input value={form.userRole} disabled />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Status</label>
                <Input value={form.status} disabled />
              </div>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium mb-1">Due Date</label>
            <Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} disabled={mode === 'view' || !!editId} />
          </div>
          {editId && (
            <div>
              <label className="block text-sm font-medium mb-1">Status</label>
              <Select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                disabled={mode === 'view'}
                options={[
                  { value: 'pending', label: 'Pending' },
                  { value: 'in_progress', label: 'In Progress' },
                  { value: 'completed', label: 'Completed' },
                  { value: 'overdue', label: 'Overdue' },
                ]}
              />
            </div>
          )}
          <div>
            <label className="block text-sm font-medium mb-1">Notes</label>
            <textarea className="w-full border border-border rounded-lg px-3 py-2 text-sm" rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} disabled={mode === 'view'} />
          </div>
          {mode !== 'view' && (
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save'}</Button>
            </div>
          )}
          {mode === 'view' && (
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="secondary" onClick={() => setShowForm(false)}>Close</Button>
              <Button onClick={() => { setMode('edit') }}>Edit</Button>
            </div>
          )}
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Assignment">
        <p className="text-sm text-text-muted mb-4">Are you sure you want to delete this assignment?</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button>
          <Button variant="danger" onClick={handleDelete}>Delete</Button>
        </div>
      </Modal>
    </div>
  )
}