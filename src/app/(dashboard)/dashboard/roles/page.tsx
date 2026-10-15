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
import type { Role, Permission } from '@/types'
import { Eye, Plus, Pencil, Trash2, ToggleRight, Check } from 'lucide-react'
import { toast } from '@/components/ui/Toast'

const ACTIONS = ['VIEW', 'CREATE', 'EDIT', 'DELETE'] as const
type CrudAction = typeof ACTIONS[number]

function isCrudAction(s: string): s is CrudAction {
  return (ACTIONS as readonly string[]).includes(s)
}

function slugToAction(slug: string): string | null {
  const parts = slug.split('_')
  const last = parts[parts.length - 1]
  return isCrudAction(last) ? last : null
}

function isCrudModule(perms: Permission[]): boolean {
  return perms.some(p => slugToAction(p.slug))
}

function resolvePermIds(module: string, selectedActions: string[], allPerms: { module: string; permissions: Permission[] }[]): string[] {
  const group = allPerms.find(g => g.module === module)
  if (!group) return []
  return group.permissions
    .filter(p => {
      const a = slugToAction(p.slug)
      return a ? selectedActions.includes(a) : selectedActions.includes(p.slug)
    })
    .map(p => p.id)
}

function PermSection({ modGroups, selected, onChange }: {
  modGroups: { module: string; permissions: Permission[] }[]
  selected: Record<string, string[]>
  onChange: (v: Record<string, string[]>) => void
}) {
  const groups = modGroups

  function toggleAction(module: string, action: string) {
    const cur = selected[module] || []
    onChange({ ...selected, [module]: cur.includes(action) ? cur.filter(a => a !== action) : [...cur, action] })
  }

  function groupSelectionTokens(module: string): string[] {
    const g = modGroups.find(x => x.module === module)
    if (!g) return []
    const crud = g.permissions.map(p => slugToAction(p.slug)).filter(Boolean) as string[]
    const others = g.permissions.filter(p => !slugToAction(p.slug)).map(p => p.slug)
    return [...crud, ...others]
  }

  function toggleAll(module: string, checked: boolean) {
    onChange({ ...selected, [module]: checked ? groupSelectionTokens(module) : [] })
  }

  function isAllChecked(module: string) {
    const tokens = groupSelectionTokens(module)
    const cur = selected[module] || []
    return tokens.length > 0 && tokens.every(t => cur.includes(t))
  }

  function isSomeChecked(module: string) {
    return (selected[module] || []).length > 0
  }

  return (
    <div className="max-h-80 overflow-y-auto border border-border rounded-lg p-2 space-y-3">
      {groups.map(group => {
        const crudPerms = group.permissions.filter(p => slugToAction(p.slug))
        const otherPerms = group.permissions.filter(p => !slugToAction(p.slug))
        const isCrud = crudPerms.length > 0

        if (!isCrud) {
          const allChecked = group.permissions.every(p => selected[group.module]?.some(a => a === p.slug))
          const someChecked = group.permissions.some(p => selected[group.module]?.some(a => a === p.slug))
          return (
            <div key={group.module}>
              <label className="flex items-center gap-2 px-1 py-0.5 cursor-pointer rounded text-xs font-medium text-text-primary hover:bg-sidebar-hover"
                onClick={() => {
                  const allSlugs = group.permissions.map(p => p.slug)
                  onChange({ ...selected, [group.module]: allChecked ? [] : allSlugs })
                }}>
                <span className={`w-4 h-4 rounded border-2 flex items-center justify-center flex-shrink-0 ${allChecked ? 'border-primary bg-primary' : someChecked ? 'border-primary border-dashed' : 'border-border'}`}>
                  {(allChecked || someChecked) && <Check className="w-2.5 h-2.5 text-white" />}
                </span>
                {group.module}
              </label>
              <div className="flex flex-wrap gap-1 ml-6 mt-0.5">
                {group.permissions.map(p => {
                  const checked = selected[group.module]?.includes(p.slug) || false
                  return (
                    <label key={p.id} className={`flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer text-xs transition-colors ${checked ? 'bg-primary/10 text-text-primary' : 'text-text-muted hover:bg-sidebar-hover'}`}>
                      <input type="checkbox" checked={checked}
                        onChange={() => toggleAction(group.module, p.slug)}
                        className="sr-only" />
                      <span className={`w-3 h-3 rounded border-2 flex items-center justify-center flex-shrink-0 ${checked ? 'border-primary bg-primary' : 'border-border'}`}>
                        {checked && <Check className="w-2 h-2 text-white" />}
                      </span>
                      {p.name}
                    </label>
                  )
                })}
              </div>
            </div>
          )
        }

        const curActions = selected[group.module] || []
        return (
          <div key={group.module}>
            <div className="flex items-center gap-2 px-1 py-0.5">
              <label className="flex items-center gap-2 cursor-pointer rounded text-xs font-medium text-text-primary hover:bg-sidebar-hover"
                onClick={() => toggleAll(group.module, !isAllChecked(group.module))}>
                <span className={`w-4 h-4 rounded border-2 flex items-center justify-center flex-shrink-0 ${isAllChecked(group.module) ? 'border-primary bg-primary' : isSomeChecked(group.module) ? 'border-primary border-dashed' : 'border-border'}`}>
                  {(isAllChecked(group.module) || isSomeChecked(group.module)) && <Check className="w-2.5 h-2.5 text-white" />}
                </span>
                <span className="font-medium">{group.module}</span>
              </label>
            </div>
            <div className="flex items-center gap-1 ml-6 mt-0.5 flex-wrap">
              {ACTIONS.map(action => {
                const checked = curActions.includes(action)
                return (
                  <label key={action} className={`flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer text-xs transition-colors ${checked ? 'bg-primary/10 text-primary font-medium' : 'text-text-muted hover:bg-sidebar-hover'}`}>
                    <input type="checkbox" checked={checked} onChange={() => toggleAction(group.module, action)} className="sr-only" />
                    <span className={`w-3 h-3 rounded border-2 flex items-center justify-center flex-shrink-0 ${checked ? 'border-primary bg-primary' : 'border-border'}`}>
                      {checked && <Check className="w-2 h-2 text-white" />}
                    </span>
                    {action === 'VIEW' ? 'View' : action === 'CREATE' ? 'Create' : action === 'EDIT' ? 'Edit' : 'Delete'}
                  </label>
                )
              })}
              {otherPerms.map(p => {
                const checked = (curActions || []).includes(p.slug)
                return (
                  <label key={p.id} className={`flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer text-xs transition-colors ${checked ? 'bg-primary/10 text-primary font-medium' : 'text-text-muted hover:bg-sidebar-hover'}`}>
                    <input type="checkbox" checked={checked} onChange={() => toggleAction(group.module, p.slug)} className="sr-only" />
                    <span className={`w-3 h-3 rounded border-2 flex items-center justify-center flex-shrink-0 ${checked ? 'border-primary bg-primary' : 'border-border'}`}>
                      {checked && <Check className="w-2 h-2 text-white" />}
                    </span>
                    {p.name}
                  </label>
                )
              })}
            </div>
          </div>
        )
      })}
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

  const [modGroups, setModGroups] = useState<{ module: string; permissions: Permission[] }[]>([])
  const [showCreate, setShowCreate] = useState(false)
  const [createForm, setCreateForm] = useState({ name: '', slug: '', description: '', departmentId: '' })
  const [createActions, setCreateActions] = useState<Record<string, string[]>>({})
  const [editRole, setEditRole] = useState<Role | null>(null)
  const [editForm, setEditForm] = useState({ name: '', description: '', departmentId: '' })
  const [editActions, setEditActions] = useState<Record<string, string[]>>({})
  const [viewRole, setViewRole] = useState<Role | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [toggleId, setToggleId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    getModulesWithActions().then(setModGroups)
  }, [])

  function actionsToPermIds(actions: Record<string, string[]>, modGroups: { module: string; permissions: Permission[] }[]): string[] {
    const ids: string[] = []
    for (const [module, acts] of Object.entries(actions)) {
      const group = modGroups.find(g => g.module === module)
      if (!group) continue
      const isCrud = group.permissions.some(p => slugToAction(p.slug))
      if (isCrud) {
        ids.push(...resolvePermIds(module, acts, modGroups))
      } else {
        ids.push(...group.permissions.filter(p => acts.includes(p.slug as CrudAction)).map(p => p.id))
      }
    }
    return ids
  }

  function permsToActions(perms: Permission[], modGroups: { module: string; permissions: Permission[] }[]): Record<string, string[]> {
    const result: Record<string, string[]> = {}
    for (const p of perms || []) {
      const group = modGroups.find(g => g.permissions.some(x => x.id === p.id))
      if (!group) continue
      const module = group.module
      const action = slugToAction(p.slug) || p.slug
      if (!result[module]) result[module] = []
      if (!result[module].includes(action)) result[module].push(action)
    }
    return result
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    const permissionIds = actionsToPermIds(createActions, modGroups)
    setSaving(true)
    try {
      await createRole({ ...createForm, description: createForm.description || null, permissionIds })
      setShowCreate(false)
      setCreateForm({ name: '', slug: '', description: '', departmentId: '' })
      setCreateActions({})
      load()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  function openEdit(r: Role) {
    setEditRole(r)
    setEditForm({ name: r.name, description: r.description || '', departmentId: r.departmentId || '' })
    setEditActions(permsToActions(r.permissions || [], modGroups))
  }

  function openView(r: Role) {
    setViewRole(r)
  }

  async function handleEditSave() {
    if (!editRole) return
    const permissionIds = actionsToPermIds(editActions, modGroups)
    setSaving(true)
    try {
      await updateRole(editRole.id, { ...editForm, permissionIds })
      setEditRole(null)
      load()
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
              <PermSection modGroups={modGroups} selected={createActions} onChange={setCreateActions} />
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
              <PermSection modGroups={modGroups} selected={editActions} onChange={setEditActions} />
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
