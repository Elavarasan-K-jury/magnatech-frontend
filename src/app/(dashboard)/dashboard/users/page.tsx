'use client'

import { useEffect, useState, useCallback, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader, CardContent } from '@/components/ui/Card'
import { Table } from '@/components/ui/Table'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { FilterBar } from '@/components/ui/FilterBar'
import { MultiSearchSelect } from '@/components/ui/MultiSearchSelect'
import { getUsers, createUser, deleteUser, toggleUserStatus, getDepartmentOptions, getRoleOptions, getRole, getModulesWithActions, updateUser, getPlantOptions, getCompany } from '@/lib/api'
import { useAuthStore } from '@/store/authStore'
import { useCapabilityStore } from '@/store/capabilityStore'
import type { User, Permission, PermissionAction, TemporaryCredential, Plant } from '@/types'
import { Eye, Plus, Pencil, Trash2, ToggleRight, Check, Copy, KeyRound, Building2 } from 'lucide-react'
import { toast } from '@/components/ui/Toast'
import { inDateRange } from '@/lib/utils'

const ACTIONS = ['VIEW', 'CREATE', 'EDIT', 'DELETE']
const ACTION_MAP = { VIEW: 'canView', CREATE: 'canCreate', EDIT: 'canEdit', DELETE: 'canDelete' } as const

function groupPerms(perms: Permission[]) {
  const groups: Record<string, { module: string; crud: Record<string, Permission[]>; others: Permission[] }> = {}
  if (!Array.isArray(perms)) return []
  for (const p of perms) {
    if (!p || typeof p.slug !== 'string' || typeof p.module !== 'string') continue
    if (!groups[p.module]) groups[p.module] = { module: p.module, crud: {}, others: [] }
    const action = ACTIONS.find((a) => p.slug.endsWith(`_${a}`))
    if (action) {
      const base = p.slug.slice(0, -`_${action}`.length)
      if (!groups[p.module].crud[base]) groups[p.module].crud[base] = []
      groups[p.module].crud[base].push(p)
    } else {
      groups[p.module].others.push(p)
    }
  }
  return Object.values(groups)
}

export default function UsersPage() {
  const router = useRouter()
  const can = useAuthStore((s) => s.can)
  const multiLevelOrg = useCapabilityStore((s) => s.multiLevelOrg)
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [plantFilter, setPlantFilter] = useState('')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [toggleId, setToggleId] = useState<string | null>(null)
  const [editUser, setEditUser] = useState<User | null>(null)
  const [editForm, setEditForm] = useState({ firstName: '', lastName: '', email: '', employeeCode: '', level: '', departmentId: '', roleId: '', whatsappSupportVisible: false })
  const [viewUser, setViewUser] = useState<User | null>(null)
  const [depts, setDepts] = useState<{ value: string; label: string }[]>([])
  const [plantOptions, setPlantOptions] = useState<Plant[]>([])
  const [plantLabel, setPlantLabel] = useState('Plants')
  const [createPlantIds, setCreatePlantIds] = useState<string[]>([])
  const [createPrimaryPlantId, setCreatePrimaryPlantId] = useState('')
  const [allRoles, setAllRoles] = useState<{ id: string; name: string }[]>([])
  const [showCreate, setShowCreate] = useState(false)
  const [createForm, setCreateForm] = useState({ firstName: '', lastName: '', email: '', employeeCode: '', level: '', password: '', departmentId: '', roleId: '', whatsappSupportVisible: false })
  const [rolePerms, setRolePerms] = useState<Permission[]>([])
  const [roleHasAll, setRoleHasAll] = useState(false)
  const [actionSelections, setActionSelections] = useState<Record<string, { canCreate: boolean; canView: boolean; canEdit: boolean; canDelete: boolean }>>({})
  const [saving, setSaving] = useState(false)
  const [tempCredential, setTempCredential] = useState<TemporaryCredential | null>(null)

  const filteredRoles = allRoles
    .map(r => ({ value: r.id, label: r.name }))

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params: Record<string, string> = {}
      if (search) params.search = search
      const res = await getUsers(params)
      setUsers(res.data)
    } finally {
      setLoading(false)
    }
  }, [search])

  useEffect(() => { load() }, [load])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return users.filter(
      (u) =>
        inDateRange(u.createdAt, dateFrom, dateTo) &&
        (!statusFilter || (statusFilter === 'active' ? u.isActive : !u.isActive)) &&
        (!multiLevelOrg || !plantFilter || (u.plants || []).some((plant) => plant.id === plantFilter)) &&
        (!q ||
          (u.firstName || '').toLowerCase().includes(q) ||
          (u.lastName || '').toLowerCase().includes(q) ||
          (u.email || '').toLowerCase().includes(q) ||
          (u.employeeCode || '').toLowerCase().includes(q) ||
          (u.department?.name || '').toLowerCase().includes(q) ||
          (u.role?.name || '').toLowerCase().includes(q))
    )
  }, [users, search, dateFrom, dateTo, statusFilter, plantFilter, multiLevelOrg])
  useEffect(() => {
    getDepartmentOptions().then(d => setDepts(d.map(x => ({ value: x.id, label: x.name }))))
    getRoleOptions().then(r => setAllRoles(r.map(x => ({ id: x.id, name: x.name }))))
    if (multiLevelOrg) {
      getPlantOptions().then(setPlantOptions).catch(() => {})
    }
    getCompany().then((company) => setPlantLabel(company.facilityLabelPlural || 'Plants')).catch(() => {})
  }, [multiLevelOrg])

  useEffect(() => {
    if (!createForm.roleId) {
      setRolePerms([])
      setRoleHasAll(false)
      setActionSelections({})
      return
    }
    getRole(createForm.roleId).then(role => {
      const perms = role.permissions || []
      setRolePerms(perms)
      const hasAll = perms.some(p => p.module === 'All')
      setRoleHasAll(hasAll)
      if (!hasAll) {
        const init: Record<string, { canCreate: boolean; canView: boolean; canEdit: boolean; canDelete: boolean }> = {}
        for (const p of perms) {
          const action = p.slug.split('_').pop()
          const key = ACTION_MAP[action as keyof typeof ACTION_MAP]
          if (key) {
            init[p.id] = { canCreate: false, canView: false, canEdit: false, canDelete: false, [key]: true }
          } else {
            init[p.id] = { canCreate: true, canView: true, canEdit: true, canDelete: true }
          }
        }
        setActionSelections(init)
      } else {
        setActionSelections({})
      }
    })
  }, [createForm.roleId])

  function setAction(permId: string, key: string, value: boolean) {
    setActionSelections(prev => ({
      ...prev,
      [permId]: { ...prev[permId], [key]: value },
    }))
  }

  function setAllPermActions(permId: string, value: boolean) {
    setActionSelections(prev => ({
      ...prev,
      [permId]: { canCreate: value, canView: value, canEdit: value, canDelete: value },
    }))
  }

  function toggleAllModulePerms(modulePerms: Permission[], checked: boolean) {
    setActionSelections(prev => {
      const next = { ...prev }
      for (const p of modulePerms) {
        next[p.id] = { canCreate: checked, canView: checked, canEdit: checked, canDelete: checked }
      }
      return next
    })
  }

  const permGroups = groupPerms(rolePerms)

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    const { password, ...rest } = createForm
    const payload: Record<string, unknown> = {
      ...rest,
      password: password || undefined,
      level: rest.level || null,
      ...(multiLevelOrg ? {
        plantIds: createPlantIds,
        primaryPlantId: createPrimaryPlantId || createPlantIds[0] || null,
      } : {}),
    }
    if (!roleHasAll && Object.keys(actionSelections).length > 0) {
      payload.permissionActions = Object.entries(actionSelections).map(([permissionId, actions]) => ({ permissionId, ...actions }))
    }
    setSaving(true)
    try {
      const created = await createUser(payload as Parameters<typeof createUser>[0])
      setShowCreate(false)
      setCreateForm({ firstName: '', lastName: '', email: '', employeeCode: '', level: '', password: '', departmentId: '', roleId: '', whatsappSupportVisible: false })
      setCreatePlantIds([])
      setCreatePrimaryPlantId('')
      setRolePerms([])
      setRoleHasAll(false)
      setActionSelections({})
      if (created.temporaryPassword) {
        setTempCredential({ email: created.email, temporaryPassword: created.temporaryPassword })
      }
      load()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  async function handleToggle() {
    if (!toggleId) return
    try {
      await toggleUserStatus(toggleId)
      setToggleId(null)
      load()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to toggle status')
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deleteUser(deleteId)
      setDeleteId(null)
      load()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete')
    }
  }

  function openEdit(u: User) {
    setEditUser(u)
    setEditForm({ firstName: u.firstName, lastName: u.lastName, email: u.email, employeeCode: u.employeeCode || '', level: u.level || '', departmentId: u.departmentId, roleId: u.roleId, whatsappSupportVisible: u.whatsappSupportVisible ?? false })
  }

  function openView(u: User) {
    setViewUser(u)
  }

  async function handleEditSave() {
    if (!editUser) return
    const { employeeCode, ...rest } = editForm
    setSaving(true)
    try {
      await updateUser(editUser.id, { ...rest, employeeCode: employeeCode || undefined, level: rest.level || null })
      setEditUser(null)
      load()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-text-primary">Users</h2>
        {can('USERS_CREATE') && <Button onClick={() => setShowCreate(true)}><Plus className="w-4 h-4 mr-2" /> Create User</Button>}
      </div>

      <Card>
        <CardHeader>
          <FilterBar
            searchPlaceholder="Search users..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setStatusFilter(''); setPlantFilter('') }}
            count={filtered.length}
          >
            <Select
              label="Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'active', label: 'Active' },
                { value: 'inactive', label: 'Inactive' },
              ]}
              className="w-44"
            />
            {multiLevelOrg && (
              <Select
                label={plantLabel}
                value={plantFilter}
                onChange={(e) => setPlantFilter(e.target.value)}
                options={[
                  { value: '', label: `All ${plantLabel}` },
                  ...plantOptions.map((plant) => ({ value: plant.id, label: `${plant.name} (${plant.code})` })),
                ]}
                className="w-52"
              />
            )}
          </FilterBar>
        </CardHeader>
        <CardContent className="p-0">
          <Table
            columns={[
              { key: 'name', header: 'Name', render: (u: User) => `${u.firstName} ${u.lastName}` },
              { key: 'email', header: 'Email' },
              { key: 'department', header: 'Department', render: (u: User) => u.department?.name || '-' },
              { key: 'role', header: 'Role', render: (u: User) => u.role?.name || '-' },
              ...(multiLevelOrg ? [{
                key: 'plants',
                header: plantLabel,
                render: (u: User) => {
                  const assigned = u.plants || []
                  if (assigned.length === 0) return <span className="text-text-muted">-</span>
                  return (
                    <div className="flex flex-wrap gap-1 max-w-56">
                      {assigned.map((plant) => (
                        <Badge key={plant.id} variant={plant.id === u.primaryPlantId ? 'success' : 'default'}>
                          {plant.name}{plant.id === u.primaryPlantId ? ' · Primary' : ''}
                        </Badge>
                      ))}
                    </div>
                  )
                },
              }] : []),
              { key: 'level', header: 'Level', render: (u: User) => u.level || '-' },
              { key: 'isActive', header: 'Status', render: (u: User) => (
                <Badge variant={u.isActive ? 'success' : 'danger'}>{u.isActive ? 'Active' : 'Inactive'}</Badge>
              )},
              { key: 'createdAt', header: 'Created', render: (u: User) => (
                <span className="text-text-muted whitespace-nowrap">{u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '-'}</span>
              )},
              {
                key: 'actions' as const, header: '' as const, render: (u: User) => (
                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  {can('USERS_VIEW') && (
                    <button onClick={() => openView(u)} className="p-1.5 text-text-muted hover:text-primary rounded hover:bg-primary/10">
                      <Eye className="w-4 h-4" />
                    </button>

                  )}

                  {multiLevelOrg && can('USERS_EDIT') && (
                    <button
                      onClick={() => router.push(`/dashboard/users/${u.id}`)}
                      className="p-1.5 text-text-muted hover:text-primary rounded hover:bg-primary/10"
                      title={`Manage ${plantLabel.toLowerCase()} access`}
                    >
                      <Building2 className="w-4 h-4" />
                    </button>
                  )}
                  {can('USERS_EDIT') && (
                    <button onClick={() => openEdit(u)} className="p-1.5 text-text-muted hover:text-primary rounded hover:bg-primary/10">
                      <Pencil className="w-4 h-4" />
                    </button>
                  )}
                  {can('USERS_EDIT') && (
                    <button onClick={() => setToggleId(u.id)} className={`p-1.5 rounded ${u.isActive ? 'text-success hover:bg-success/10' : 'text-error hover:bg-error/10'}`}>
                      <ToggleRight className="w-4 h-4" />
                    </button>
                  )}
                  {can('USERS_DELETE') && (
                    <button onClick={() => setDeleteId(u.id)} className="p-1.5 text-text-muted hover:text-error rounded hover:bg-error/10">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                ),
              },
            ]}
            data={filtered}
            onRowClick={(u) => router.push(`/dashboard/users/${u.id}`)}
          />
        </CardContent>
      </Card>

      {can('USERS_CREATE') && (
        <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create User" size="lg"
          footer={
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit" form="create-user-form" loading={saving}>Create</Button>
            </div>
          }>
          <form id="create-user-form" onSubmit={handleCreate} className="space-y-4">
            <Input label="First Name" required value={createForm.firstName} onChange={e => setCreateForm({ ...createForm, firstName: e.target.value })} />
            <Input label="Last Name" required value={createForm.lastName} onChange={e => setCreateForm({ ...createForm, lastName: e.target.value })} />
            <Input label="Email" required type="email" value={createForm.email} onChange={e => setCreateForm({ ...createForm, email: e.target.value })} />
            <Input label="Employee Code" value={createForm.employeeCode} onChange={e => setCreateForm({ ...createForm, employeeCode: e.target.value })} />
            <Input label="Level" value={createForm.level} onChange={e => setCreateForm({ ...createForm, level: e.target.value })} placeholder="e.g. L1, L2" />
            <Input label="Temporary Password (leave blank to generate securely)" type="password" value={createForm.password} onChange={e => setCreateForm({ ...createForm, password: e.target.value })} />
            <Select label="Department" required options={depts} placeholder="Select department" value={createForm.departmentId} onChange={e => { setCreateForm({ ...createForm, departmentId: e.target.value, roleId: '' }) }} />
            <Select label="Role" required options={filteredRoles} placeholder={createForm.departmentId ? 'Select role' : 'Select department first'} value={createForm.roleId} onChange={e => setCreateForm({ ...createForm, roleId: e.target.value })} />
            {multiLevelOrg && (
              <>
                <MultiSearchSelect
                  label={plantLabel}
                  options={plantOptions.map((plant) => ({ value: plant.id, label: `${plant.name} (${plant.code})` }))}
                  value={createPlantIds}
                  onChange={(ids) => {
                    setCreatePlantIds(ids)
                    if (!ids.includes(createPrimaryPlantId)) setCreatePrimaryPlantId(ids[0] || '')
                  }}
                  placeholder={`Select ${plantLabel.toLowerCase()}`}
                />
                {createPlantIds.length > 1 && (
                  <Select
                    label="Primary Plant"
                    options={createPlantIds.map((id) => {
                      const plant = plantOptions.find((x) => x.id === id)
                      return { value: id, label: plant ? `${plant.name} (${plant.code})` : id }
                    })}
                    value={createPrimaryPlantId}
                    onChange={(e) => setCreatePrimaryPlantId(e.target.value)}
                  />
                )}
              </>
            )}
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input type="checkbox" checked={createForm.whatsappSupportVisible} onChange={e => setCreateForm({ ...createForm, whatsappSupportVisible: e.target.checked })} className="w-4 h-4 accent-[var(--color-primary)]" />
              <span className="text-sm text-text-primary">Show WhatsApp support button for this user</span>
            </label>

            {createForm.roleId && roleHasAll && (
              <div className="p-4 bg-primary/5 border border-primary/20 rounded-lg text-center">
                <Badge variant="success">Administrator Access</Badge>
                <p className="text-xs text-text-muted mt-2">This user has full Administrator access.</p>
              </div>
            )}

            {createForm.roleId && !roleHasAll && rolePerms.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-text-muted mb-2">Permission Actions</label>
                <p className="text-xs text-text-muted mb-3">Select what actions this user can perform per permission.</p>
                <div className="overflow-y-auto border border-border rounded-lg max-h-80">
                  {permGroups.map((g) => {
                    const hasCrud = Object.keys(g.crud).length > 0
                    if (!hasCrud && g.others.length === 0) return null
                    const modulePermIds = [...Object.values(g.crud).flat(), ...g.others].map(p => p.id)
                    const allChecked = modulePermIds.every(id => {
                      const a = actionSelections[id]
                      return a && a.canCreate && a.canView && a.canEdit && a.canDelete
                    })
                    return (
                      <div key={g.module} className="border-b border-border last:border-b-0">
                        <div className="flex items-center justify-between px-3 py-2 bg-background border-b border-border">
                          <h4 className="text-xs font-semibold text-text-muted uppercase tracking-wider">{g.module}</h4>
                          <label className="relative flex items-center gap-1.5 text-xs text-text-muted cursor-pointer hover:text-text-primary">
                            <input type="checkbox" checked={allChecked} onChange={() => toggleAllModulePerms(modulePermIds.map(id => rolePerms.find(p => p.id === id)!).filter(Boolean), !allChecked)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                            <span className={`w-3.5 h-3.5 rounded border-2 flex items-center justify-center ${allChecked ? 'border-primary bg-primary' : 'border-border'}`}>
                              {allChecked && <Check className="w-2 h-2 text-white" />}
                            </span>
                            ALL
                          </label>
                        </div>
                        <div className="p-2">
                          {hasCrud && (
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="border-b border-border text-text-muted text-xs uppercase tracking-wider">
                                  <th className="text-left py-1 pr-2 font-medium">Module</th>
                                  {ACTIONS.map((a) => (
                                    <th key={a} className="text-center py-1 px-1.5 font-medium w-12">{a}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border">
                                {Object.keys(g.crud).sort().map((base) => (
                                  <tr key={base} className="hover:bg-sidebar-hover/50">
                                    <td className="py-1.5 pr-2 font-medium text-text-primary text-xs">{base}</td>
                                    {ACTIONS.map((action) => {
                                      const p = g.crud[base].find((x) => x.slug.endsWith(`_${action}`))
                                      if (!p) return <td key={action} className="text-center py-1.5 px-1.5" />
                                      const key = ACTION_MAP[action as keyof typeof ACTION_MAP]
                                      const checked = actionSelections[p.id]?.[key] ?? false
                                      return (
                                        <td key={action} className="text-center py-1.5 px-1.5">
                                          <label className="relative inline-flex items-center justify-center cursor-pointer">
                                            <input type="checkbox" checked={checked}
                                              onChange={() => setAction(p.id, key, !checked)}
                                              className="absolute inset-0 h-full w-full cursor-pointer opacity-0 peer" />
                                            <span className={`w-3.5 h-3.5 rounded border-2 flex items-center justify-center transition-all ${
                                              checked ? 'border-primary bg-primary' : 'border-border peer-hover:border-primary/50'
                                            }`}>
                                              {checked && <Check className="w-2 h-2 text-white" />}
                                            </span>
                                          </label>
                                        </td>
                                      )
                                    })}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                          {g.others.map((p) => {
                            const checked = actionSelections[p.id]?.canCreate && actionSelections[p.id]?.canView && actionSelections[p.id]?.canEdit && actionSelections[p.id]?.canDelete
                            return (
                              <div key={p.id} className="flex items-center justify-between px-2 py-1.5 hover:bg-sidebar-hover/50 rounded">
                                <span className="text-xs font-medium text-text-primary">{p.name}</span>
                                <label className="relative flex items-center gap-1.5 text-xs text-text-muted cursor-pointer">
                                  <input type="checkbox" checked={!!checked}
                                    onChange={() => setAllPermActions(p.id, !checked)}
                                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                                  <span className={`w-3.5 h-3.5 rounded border-2 flex items-center justify-center ${
                                    checked ? 'border-primary bg-primary' : 'border-border'
                                  }`}>
                                    {checked && <Check className="w-2 h-2 text-white" />}
                                  </span>
                                  All Actions
                                </label>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </form>
        </Modal>
      )}

      <Modal open={!!viewUser} onClose={() => setViewUser(null)} title="View User">
        {viewUser && (
          <div className="space-y-4">
            <Input label="First Name" value={viewUser.firstName} disabled />
            <Input label="Last Name" value={viewUser.lastName} disabled />
            <Input label="Email" value={viewUser.email} disabled />
            <Input label="Employee Code" value={viewUser.employeeCode || '-'} disabled />
            <Input label="Level" value={viewUser.level || '-'} disabled />
            <Input label="Department" value={viewUser.department?.name || '-'} disabled />
            <Input label="Role" value={viewUser.role?.name || '-'} disabled />
            {multiLevelOrg && <Input label={plantLabel} value={(viewUser.plants || []).map((plant) => `${plant.name} (${plant.code})`).join(', ') || '-'} disabled />}
            <Input label="WhatsApp Support" value={viewUser.whatsappSupportVisible ? 'Visible' : 'Hidden'} disabled />
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setViewUser(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>

      {can('USERS_EDIT') && (
        <Modal open={!!toggleId} onClose={() => setToggleId(null)} title="Toggle User Status">
          <p className="text-xs text-text-muted mb-4">Are you sure you want to change this user's status?</p>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setToggleId(null)}>Cancel</Button>
            <Button onClick={handleToggle}>Confirm</Button>
          </div>
        </Modal>
      )}

      <Modal open={!!tempCredential} onClose={() => setTempCredential(null)} title="Temporary Password">
        {tempCredential && (
          <div className="space-y-4">
            <div className="p-3 text-xs text-warning bg-warning/10 rounded-lg border border-warning/30 flex items-start gap-2">
              <KeyRound className="w-4 h-4 shrink-0 mt-0.5" />
              This password is shown only once. Share it securely; the user must change it at first sign-in.
            </div>
            <div>
              <p className="text-xs text-text-muted mb-1">Email</p>
              <p className="text-sm text-text-primary break-all">{tempCredential.email}</p>
            </div>
            <div>
              <p className="text-xs text-text-muted mb-1">Temporary Password</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 px-3 py-2 rounded-lg bg-surface-muted border border-border text-sm text-text-primary break-all">
                  {tempCredential.temporaryPassword}
                </code>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    navigator.clipboard.writeText(tempCredential.temporaryPassword)
                    toast.success('Temporary password copied')
                  }}
                >
                  <Copy className="w-4 h-4" />
                </Button>
              </div>
            </div>
            <div className="flex justify-end pt-2 border-t border-border">
              <Button onClick={() => setTempCredential(null)}>Done</Button>
            </div>
          </div>
        )}
      </Modal>

      {can('USERS_DELETE') && (
        <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete User">
          <p className="text-xs text-text-muted mb-4">Are you sure you want to delete this user? This action cannot be undone.</p>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button>
            <Button variant="danger" onClick={handleDelete}>Delete</Button>
          </div>
        </Modal>
      )}

      {can('USERS_EDIT') && (
        <Modal open={!!editUser} onClose={() => setEditUser(null)} title="Edit User" size="lg">
          <div className="space-y-4">
            <Input label="First Name" value={editForm.firstName} onChange={(e) => setEditForm({ ...editForm, firstName: e.target.value })} />
            <Input label="Last Name" value={editForm.lastName} onChange={(e) => setEditForm({ ...editForm, lastName: e.target.value })} />
            <Input label="Email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} />
            <Input label="Employee Code" value={editForm.employeeCode} onChange={(e) => setEditForm({ ...editForm, employeeCode: e.target.value })} />
            <Input label="Level" value={editForm.level} onChange={(e) => setEditForm({ ...editForm, level: e.target.value })} placeholder="e.g. L1, L2" />
            <Select label="Department" options={depts} placeholder="Select department" value={editForm.departmentId} onChange={e => setEditForm({ ...editForm, departmentId: e.target.value })} />
            <Select label="Role" options={allRoles.map(r => ({ value: r.id, label: r.name }))} placeholder="Select role" value={editForm.roleId} onChange={e => setEditForm({ ...editForm, roleId: e.target.value })} />
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input type="checkbox" checked={editForm.whatsappSupportVisible} onChange={e => setEditForm({ ...editForm, whatsappSupportVisible: e.target.checked })} className="w-4 h-4 accent-[var(--color-primary)]" />
              <span className="text-sm text-text-primary">Show WhatsApp support button for this user</span>
            </label>
            <div className="flex justify-end gap-3 pt-2 border-t border-border">
              <Button variant="secondary" onClick={() => setEditUser(null)}>Cancel</Button>
              <Button onClick={handleEditSave} loading={saving}>Save</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}