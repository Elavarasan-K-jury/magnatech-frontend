'use client'

import { useEffect, useState, useCallback } from 'react'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { Table } from '@/components/ui/Table'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { getRoles, createRole, updateRole, deleteRole, toggleRoleStatus, getDepartmentOptions, getModulesWithActions } from '@/lib/api'
import { useAuthStore } from '@/store/authStore'
import type { Role, Permission, PermissionGroup } from '@/types'
import { Eye, Plus, Pencil, Trash2, ToggleRight, Check } from 'lucide-react'
import { toast } from '@/components/ui/Toast'

const ACTIONS = ['VIEW', 'CREATE', 'EDIT', 'DELETE'] as const
const ACTION_LABELS: Record<string, string> = { VIEW: 'View', CREATE: 'Add', EDIT: 'Edit', DELETE: 'Delete' }

function actionOf(slug: string): string | null {
  const last = slug.split('_').pop() || ''
  return (ACTIONS as readonly string[]).includes(last) ? last : null
}

function extraLabel(slug: string): string {
  const last = slug.split('_').pop() || slug
  return last.charAt(0) + last.slice(1).toLowerCase()
}

function visiblePerms(feature: PermissionGroup['features'][number]): Permission[] {
  return feature.permissions
    .filter((p) => p.scope !== 'hidden')
    .slice()
    .sort((a, b) => {
      const ia = ACTIONS.indexOf((actionOf(a.slug) || 'ZZ') as (typeof ACTIONS)[number])
      const ib = ACTIONS.indexOf((actionOf(b.slug) || 'ZZ') as (typeof ACTIONS)[number])
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)
    })
}

function featureIds(feature: PermissionGroup['features'][number]): string[] {
  return visiblePerms(feature).map((p) => p.id)
}

function descendantIds(group: PermissionGroup): string[] {
  return group.features.flatMap(featureIds)
}

function PermSection({ groups, selected, onChange }: {
  groups: PermissionGroup[]
  selected: Set<string>
  onChange: (next: Set<string>) => void
}) {
  function toggleId(id: string) {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    onChange(next)
  }

  function setMany(ids: string[], value: boolean) {
    const next = new Set(selected)
    for (const id of ids) {
      if (value) next.add(id)
      else next.delete(id)
    }
    onChange(next)
  }

  function setHeadline(group: PermissionGroup, value: boolean) {
    const next = new Set(selected)
    if (group.headline) {
      if (value) next.add(group.headline.id)
      else next.delete(group.headline.id)
    }
    if (!value) {
      for (const id of descendantIds(group)) next.delete(id)
    }
    onChange(next)
  }

  function Box({ checked, partial, disabled = false }: { checked: boolean; partial?: boolean; disabled?: boolean }) {
    return (
      <span className={`w-4 h-4 rounded border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
        checked ? 'border-primary bg-primary' : partial ? 'border-primary border-dashed' : 'border-border'
      } ${disabled ? 'opacity-70' : ''}`}>
        {(checked || partial) && <Check className="w-2.5 h-2.5 text-white" />}
      </span>
    )
  }

  return (
    <div className="max-h-[24rem] overflow-y-auto border border-border rounded-lg divide-y divide-border">
      {groups.map((group) => {
        const headlineId = group.headline?.id
        const covered = !!headlineId && selected.has(headlineId)
        const descendants = descendantIds(group)
        const someDescendant = descendants.some((id) => selected.has(id))

        return (
          <div key={headlineId || group.module}>
            <div
              data-section={group.headline?.slug || group.module}
              className="flex items-center justify-between gap-3 px-3 py-2 bg-background border-b-2 border-border sticky top-0 z-10"
            >
              {group.headline ? (
                <label
                  className="flex items-center gap-2 min-w-0 cursor-pointer"
                  onClick={(e) => { e.preventDefault(); setHeadline(group, !covered) }}
                >
                  <input type="checkbox" className="sr-only" checked={covered} readOnly />
                  <Box checked={covered} partial={!covered && someDescendant} />
                  <span className={`text-xs font-semibold truncate ${covered ? 'text-primary' : 'text-text-primary'}`}>
                    {group.headline.name}
                  </span>
                </label>
              ) : (
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-4 h-4 flex-shrink-0" />
                  <span className="text-xs font-semibold text-text-primary truncate">{group.module}</span>
                </span>
              )}
              <span className={`text-[10px] uppercase tracking-wide flex-shrink-0 ${covered ? 'text-primary font-semibold' : 'text-text-muted'}`}>
                {descendants.length} permissions{covered ? ' · granted' : ''}
              </span>
            </div>

            <div className="px-3 py-1.5 divide-y divide-border/60">
              {group.features.map((feature) => {
                const ids = featureIds(feature)
                if (ids.length === 0) return null
                const all = ids.every((id) => selected.has(id))
                const some = ids.some((id) => selected.has(id))

                return (
                  <div key={feature.feature} className="grid grid-cols-[190px_1fr] items-center gap-2 py-1">
                    <label
                      className={`flex items-center gap-1.5 min-w-0 ${covered ? 'opacity-70' : 'cursor-pointer rounded px-1 -mx-1 hover:bg-sidebar-hover'}`}
                      onClick={(e) => { if (covered) { e.preventDefault(); return } e.preventDefault(); setMany(ids, !(covered || all)) }}
                      title={feature.feature}
                    >
                      <input type="checkbox" className="sr-only" checked={covered || all} readOnly />
                      <Box checked={covered || all} partial={!covered && some && !all} disabled={covered} />
                      <span className="text-xs text-text-primary truncate">{feature.feature}</span>
                    </label>
                    <div className="flex gap-1">
                      {visiblePerms(feature).map((p) => {
                        const action = actionOf(p.slug)
                        const label = action ? ACTION_LABELS[action] : extraLabel(p.slug)
                        const checked = covered || selected.has(p.id)
                        return (
                          <label
                            key={p.id}
                            title={p.slug}
                            className={`flex items-center justify-center gap-1 min-w-[76px] px-2 py-0.5 rounded text-xs transition-colors ${
                              covered ? 'border border-primary/25 bg-primary/10 text-primary font-medium opacity-70 cursor-default'
                                : checked ? 'border border-primary/40 bg-primary/10 text-primary font-medium cursor-pointer'
                                : 'border border-border text-text-muted hover:bg-sidebar-hover cursor-pointer'
                            }`}
                            onClick={(e) => { if (covered) { e.preventDefault(); return } e.preventDefault(); toggleId(p.id) }}
                          >
                            <input type="checkbox" className="sr-only" checked={checked} readOnly />
                            <span className={`w-3 h-3 rounded border-2 flex items-center justify-center flex-shrink-0 ${checked ? 'border-primary bg-primary' : 'border-border'}`}>
                              {checked && <Check className="w-2 h-2 text-white" />}
                            </span>
                            {label}
                          </label>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
      {groups.length === 0 && (
        <div className="text-xs text-text-muted text-center py-6">No permissions available</div>
      )}
    </div>
  )
}

export default function RolesPage() {
  const [roles, setRoles] = useState<Role[]>([])
  const [loading, setLoading] = useState(true)
  const [depts, setDepts] = useState<{ value: string; label: string }[]>([])
  const can = useAuthStore((s) => s.can)

  const load = useCallback(async () => {
    setLoading(true)
    try { setRoles(await getRoles()) } finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])
  useEffect(() => {
    getDepartmentOptions().then(d => setDepts(d.map(x => ({ value: x.id, label: x.name }))))
  }, [])

  const [modGroups, setModGroups] = useState<PermissionGroup[]>([])
  const [showCreate, setShowCreate] = useState(false)
  const [createForm, setCreateForm] = useState({ name: '', slug: '', description: '', departmentId: '' })
  const [createPerms, setCreatePerms] = useState<Set<string>>(new Set())
  const [editRole, setEditRole] = useState<Role | null>(null)
  const [editForm, setEditForm] = useState({ name: '', description: '', departmentId: '' })
  const [editPerms, setEditPerms] = useState<Set<string>>(new Set())
  const [viewRole, setViewRole] = useState<Role | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [toggleId, setToggleId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    getModulesWithActions().then(setModGroups)
  }, [])

  function permsToSelection(perms: Permission[] | undefined): Set<string> {
    return new Set((perms || []).map(p => p.id))
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await createRole({ ...createForm, description: createForm.description || null, permissionIds: [...createPerms] })
      setShowCreate(false)
      setCreateForm({ name: '', slug: '', description: '', departmentId: '' })
      setCreatePerms(new Set())
      load()
      toast.success('Role saved. Users with this role must sign out and back in to pick up new permissions.')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  function openEdit(r: Role) {
    setEditRole(r)
    setEditForm({ name: r.name, description: r.description || '', departmentId: r.departmentId || '' })
    setEditPerms(permsToSelection(r.permissions))
  }

  function openView(r: Role) {
    setViewRole(r)
  }

  async function handleEditSave() {
    if (!editRole) return
    setSaving(true)
    try {
      await updateRole(editRole.id, { ...editForm, permissionIds: [...editPerms] })
      setEditRole(null)
      load()
      toast.success('Permissions saved. Users with this role must sign out and back in to pick up the change.')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deleteRole(deleteId)
      setDeleteId(null)
      load()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete')
    }
  }

  async function handleToggle() {
    if (!toggleId) return
    try {
      await toggleRoleStatus(toggleId)
      setToggleId(null)
      load()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to toggle status')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-text-primary">Roles</h2>
        {can('ROLES_CREATE') && <Button onClick={() => setShowCreate(true)}><Plus className="w-4 h-4 mr-2" /> Add</Button>}
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-text-muted text-sm">Loading roles...</div>
            </div>
          ) : (
          <Table
            columns={[
              { key: 'name', header: 'Name' },
              { key: 'slug', header: 'Slug' },
              { key: 'department', header: 'Department', render: (r: Role) => r.department?.name || '-' },
              { key: 'isActive', header: 'Status', render: (r: Role) => (
                <Badge variant={r.isActive ? 'success' : 'danger'}>{r.isActive ? 'Active' : 'Inactive'}</Badge>
              )},
              {
                key: 'actions' as const, header: '' as const, render: (r: Role) => (
                  <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                    {can('ROLES_VIEW') && (
                      <button onClick={() => openView(r)} className="p-1.5 text-text-muted hover:text-primary rounded hover:bg-primary/10">
                        <Eye className="w-4 h-4" />
                      </button>

                    )}

                    {can('ROLES_EDIT') && (
                      <button onClick={() => openEdit(r)} className="p-1.5 text-text-muted hover:text-primary rounded hover:bg-primary/10">
                        <Pencil className="w-4 h-4" />
                      </button>
                    )}
                    {can('ROLES_EDIT') && (
                      <button onClick={() => setToggleId(r.id)} className={`p-1.5 rounded ${r.isActive ? 'text-success hover:bg-success/10' : 'text-error hover:bg-error/10'}`}>
                        <ToggleRight className="w-4 h-4" />
                      </button>
                    )}
                    {can('ROLES_DELETE') && (
                      <button onClick={() => setDeleteId(r.id)} className="p-1.5 text-text-muted hover:text-error rounded hover:bg-error/10">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ),
              },
            ]}
            data={roles}
          />
          )}
        </CardContent>
      </Card>

      {can('ROLES_CREATE') && (
        <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create Role" size="lg"
          footer={
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit" form="create-role-form" loading={saving}>Create Role</Button>
            </div>
          }>
          <form id="create-role-form" onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Input label="Name" required value={createForm.name} onChange={e => setCreateForm({ ...createForm, name: e.target.value })} />
              <Input label="Slug" required value={createForm.slug} onChange={e => setCreateForm({ ...createForm, slug: e.target.value })} />
            </div>
            <Input label="Description" value={createForm.description} onChange={e => setCreateForm({ ...createForm, description: e.target.value })} />
            <Select label="Department" required placeholder="Select department"
              options={depts} value={createForm.departmentId}
              onChange={e => setCreateForm({ ...createForm, departmentId: e.target.value })} />
            <div>
              <label className="block text-sm font-medium text-text-muted mb-2">Permissions</label>
              <PermSection groups={modGroups} selected={createPerms} onChange={setCreatePerms} />
            </div>
          </form>
        </Modal>
      )}

      {can('ROLES_EDIT') && (
        <Modal open={!!editRole} onClose={() => setEditRole(null)} title="Edit Role" size="lg"
          footer={
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setEditRole(null)}>Cancel</Button>
              <Button onClick={handleEditSave} loading={saving}>Save</Button>
            </div>
          }>
          <div className="space-y-4">
            <Input label="Name" value={editForm.name} onChange={e => setEditForm({ ...editForm, name: e.target.value })} />
            <Input label="Description" value={editForm.description} onChange={e => setEditForm({ ...editForm, description: e.target.value })} />
            <Select label="Department" placeholder="Select department"
              options={depts} value={editForm.departmentId}
              onChange={e => setEditForm({ ...editForm, departmentId: e.target.value })} />
            <div>
              <label className="block text-sm font-medium text-text-muted mb-2">Permissions</label>
              <PermSection groups={modGroups} selected={editPerms} onChange={setEditPerms} />
            </div>
          </div>
        </Modal>
      )}

      <Modal open={!!viewRole} onClose={() => setViewRole(null)} title="View Role" size="lg">
        {viewRole && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Input label="Name" value={viewRole.name} disabled />
              <Input label="Slug" value={viewRole.slug} disabled />
            </div>
            <Input label="Description" value={viewRole.description || '-'} disabled />
            <Select label="Department" options={depts} value={viewRole.departmentId || ''} disabled />
            <div>
              <label className="block text-sm font-medium text-text-muted mb-2">Permissions ({(viewRole.permissions || []).length})</label>
              <div className="max-h-60 overflow-y-auto border border-border rounded-lg p-2 flex flex-wrap gap-1.5">
                {(viewRole.permissions || []).length === 0 && (
                  <span className="text-xs text-text-muted">No permissions granted</span>
                )}
                {(viewRole.permissions || []).map(p => (
                  <span key={p.id} className="px-2 py-0.5 rounded text-xs bg-primary/10 text-primary">{p.name}</span>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setViewRole(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>

      {can('ROLES_EDIT') && (
        <Modal open={!!toggleId} onClose={() => setToggleId(null)} title="Toggle Role Status">
          <p className="text-xs text-text-muted mb-4">Are you sure you want to change this role's status?</p>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setToggleId(null)}>Cancel</Button>
            <Button onClick={handleToggle}>Confirm</Button>
          </div>
        </Modal>
      )}

      {can('ROLES_DELETE') && (
        <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Role">
          <p className="text-xs text-text-muted mb-4">Are you sure? This cannot be undone.</p>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button>
            <Button variant="danger" onClick={handleDelete}>Delete</Button>
          </div>
        </Modal>
      )}
    </div>
  )
}
