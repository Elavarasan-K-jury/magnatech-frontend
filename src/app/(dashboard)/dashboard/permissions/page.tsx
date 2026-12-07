'use client'

import { useEffect, useState, useCallback, useMemo } from 'react'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { getPermissions, createPermission, createPermissionModule, updatePermission, deletePermission, togglePermissionStatus } from '@/lib/api'
import { useAuthStore } from '@/store/authStore'
import type { Permission } from '@/types'
import { Eye, Plus, Pencil, Trash2, ToggleRight, Check } from 'lucide-react'
import { toast } from '@/components/ui/Toast'

const CRUD = ['VIEW', 'CREATE', 'EDIT', 'DELETE'] as const

function isCrudSlug(slug: string): typeof CRUD[number] | null {
  for (const action of CRUD) {
    if (slug.endsWith(`_${action}`)) return action
  }
  return null
}

function getBaseSlug(slug: string): string {
  for (const action of CRUD) {
    if (slug.endsWith(`_${action}`)) return slug.slice(0, -`_${action}`.length)
  }
  return slug
}

export default function PermissionsPage() {
  const [permissions, setPermissions] = useState<Permission[]>([])
  const [loading, setLoading] = useState(true)
  const [filterModule, setFilterModule] = useState('')
  const can = useAuthStore((s) => s.can)

  const load = useCallback(async () => {
    setLoading(true)
    try { setPermissions(await getPermissions()) } finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  const modules = useMemo(() => {
    const map = new Map<string, Permission[]>()
    for (const p of permissions) {
      if (!map.has(p.module)) map.set(p.module, [])
      map.get(p.module)!.push(p)
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b))
  }, [permissions])

  const filteredModules = filterModule
    ? modules.filter(([name]) => name === filterModule)
    : modules

  const moduleNames = useMemo(() => [...new Set(permissions.map(p => p.module))].sort(), [permissions])

  const headlineNames = useMemo(
    () => permissions.filter(p => p.scope === 'headline').map(p => p.module).sort(),
    [permissions]
  )

  const [showCreate, setShowCreate] = useState(false)
  const [createForm, setCreateForm] = useState({ name: '', slug: '', module: '', feature: '', description: '' })
  const [showCreateModule, setShowCreateModule] = useState(false)
  const [moduleForm, setModuleForm] = useState({ headline: '', module: '', description: '' })
  const [moduleActions, setModuleActions] = useState<string[]>(['VIEW', 'CREATE', 'EDIT', 'DELETE'])
  const [editGroup, setEditGroup] = useState<Permission[] | null>(null)
  const [editForms, setEditForms] = useState<{ id: string; name: string; description: string }[]>([])
  const [viewGroup, setViewGroup] = useState<Permission[] | null>(null)
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null)
  const [toggleIds, setToggleIds] = useState<string[] | null>(null)
  const [saving, setSaving] = useState(false)

  function autoSlug(name: string) {
    return name.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '')
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await createPermission({
        name: createForm.name,
        slug: createForm.slug || autoSlug(createForm.name),
        module: createForm.module,
        feature: createForm.feature || null,
        description: createForm.description || null,
      })
      setShowCreate(false)
      setCreateForm({ name: '', slug: '', module: '', feature: '', description: '' })
      load()
      toast.success('Permission created')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  async function handleCreateModule(e: React.FormEvent) {
    e.preventDefault()
    if (moduleActions.length === 0) {
      toast.error('Select at least one action')
      return
    }
    setSaving(true)
    try {
      await createPermissionModule({
        module: moduleForm.module,
        headline: moduleForm.headline || null,
        actions: moduleActions,
        description: moduleForm.description || null,
      })
      setShowCreateModule(false)
      setModuleForm({ headline: '', module: '', description: '' })
      setModuleActions(['VIEW', 'CREATE', 'EDIT', 'DELETE'])
      load()
      toast.success('Module created')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  function openEdit(group: Permission[]) {
    setEditGroup(group)
    setEditForms(group.map(p => ({ id: p.id, name: p.name, description: p.description || '' })))
  }

  function openView(group: Permission[]) {
    setViewGroup(group)
  }

  async function handleEditSave() {
    if (!editGroup) return
    setSaving(true)
    try {
      for (const f of editForms) {
        await updatePermission(f.id, { name: f.name, description: f.description || null })
      }
      setEditGroup(null)
      load()
      toast.success('Permission updated')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteIds?.length) return
    try {
      for (const id of deleteIds) {
        await deletePermission(id)
      }
      setDeleteIds(null)
      load()
      toast.success('Permission deleted')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete')
    }
  }

  async function handleToggle() {
    if (!toggleIds?.length) return
    try {
      for (const id of toggleIds) {
        await togglePermissionStatus(id)
      }
      setToggleIds(null)
      load()
      toast.success('Status updated')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to toggle status')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-text-primary">Permissions</h2>
          <p className="text-xs text-text-muted mt-0.5">{permissions.length} permissions across {moduleNames.length} sections</p>
        </div>
        <div className="flex items-center gap-3">
          <Select
            placeholder="All Sections"
            options={moduleNames.map(m => ({ value: m, label: m }))}
            value={filterModule}
            onChange={e => setFilterModule(e.target.value)}
          />
          {can('PERMISSIONS_CREATE') && (
            <>
              <Button variant="secondary" onClick={() => setShowCreateModule(true)}>Create Module</Button>
              <Button onClick={() => setShowCreate(true)}><Plus className="w-4 h-4 mr-2" /> Add</Button>
            </>
          )}
        </div>
      </div>

      {loading ? (
        <Card><CardContent className="flex items-center justify-center py-12">
          <div className="text-text-muted text-sm">Loading permissions...</div>
        </CardContent></Card>
      ) : filteredModules.length === 0 ? (
        <Card><CardContent className="flex items-center justify-center py-12">
          <div className="text-text-muted text-sm">No permissions found</div>
        </CardContent></Card>
      ) : (
        filteredModules.map(([moduleName, perms]) => {
          const crudGroups = new Map<string, Map<typeof CRUD[number], Permission>>()
          const others: Permission[] = []

          for (const p of perms) {
            const action = isCrudSlug(p.slug)
            if (action) {
              const base = getBaseSlug(p.slug)
              if (!crudGroups.has(base)) crudGroups.set(base, new Map())
              crudGroups.get(base)!.set(action, p)
            } else {
              others.push(p)
            }
          }

          const sortedGroups = Array.from(crudGroups.entries()).sort(([a], [b]) => a.localeCompare(b))

          return (
            <Card key={moduleName}>
              <CardContent className="p-0">
                <div className="px-4 py-2.5 bg-background border-b border-border flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-text-muted uppercase tracking-wider">{moduleName}</h3>
                  <span className="text-[10px] text-text-muted">{perms.length} permissions</span>
                </div>

                {sortedGroups.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-border text-text-muted text-[10px] uppercase tracking-wider">
                          <th className="text-left px-4 py-2 font-medium w-64">Permission</th>
                          {CRUD.map(a => (
                            <th key={a} className="text-center px-3 py-2 font-medium w-20">{a}</th>
                          ))}
                          <th className="text-right px-4 py-2 font-medium w-24">Status</th>
                          <th className="text-right px-4 py-2 font-medium w-28">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {sortedGroups.map(([base, actionMap]) => {
                          const groupPerms = Array.from(actionMap.values())
                          const allActive = groupPerms.every(p => p.isActive !== false)
                          return (
                            <tr key={base} className="hover:bg-sidebar-hover/50">
                              <td className="px-4 py-2">
                                <span className="font-medium text-text-primary">{actionMap.get('VIEW')?.feature || actionMap.get('CREATE')?.feature || actionMap.get('EDIT')?.feature || actionMap.get('DELETE')?.feature || base.replace(/_/g, ' ')}</span>
                              </td>
                              {CRUD.map(action => {
                                const perm = actionMap.get(action)
                                if (!perm) return <td key={action} className="text-center px-3 py-2">-</td>
                                return (
                                  <td key={action} className="text-center px-3 py-2">
                                    <Badge variant={perm.isActive !== false ? 'success' : 'danger'} className="text-[9px]">
                                      {perm.isActive !== false ? action.charAt(0) : '-'}
                                    </Badge>
                                  </td>
                                )
                              })}
                              <td className="text-right px-4 py-2">
                                <Badge variant={allActive ? 'success' : 'danger'}>
                                  {allActive ? 'Active' : 'Inactive'}
                                </Badge>
                              </td>
                              <td className="text-right px-4 py-2">
                                <div className="flex items-center justify-end gap-1">
                                  {can('PERMISSIONS_VIEW') && (
                                    <button onClick={() => openView(groupPerms)} className="p-1 text-text-muted hover:text-primary rounded hover:bg-primary/10">
                                      <Eye className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {can('PERMISSIONS_EDIT') && (
                                    <button onClick={() => openEdit(groupPerms)} className="p-1 text-text-muted hover:text-primary rounded hover:bg-primary/10">
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {can('PERMISSIONS_EDIT') && (
                                    <button onClick={() => setToggleIds(groupPerms.map(p => p.id))} className={`p-1 rounded ${allActive ? 'text-success hover:bg-success/10' : 'text-error hover:bg-error/10'}`}>
                                      <ToggleRight className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {can('PERMISSIONS_DELETE') && (
                                    <button onClick={() => setDeleteIds(groupPerms.map(p => p.id))} className="p-1 text-text-muted hover:text-error rounded hover:bg-error/10">
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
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

                {others.length > 0 && (
                  <div className="px-4 py-2 border-t border-border">
                    <p className="text-[10px] text-text-muted uppercase tracking-wider mb-1">Sections & other permissions</p>
                    <div className="divide-y divide-border">
                      {others.map(p => (
                        <div key={p.id} className="flex items-center justify-between py-1.5">
                          <div className="flex items-center gap-2">
                            <Badge variant={p.isActive !== false ? 'success' : 'danger'} className="text-[10px]">
                              {p.isActive !== false ? 'Active' : 'Inactive'}
                            </Badge>
                            <span className="text-xs text-text-primary">{p.name}</span>
                            <span className="text-[10px] text-text-muted">{p.slug}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            {can('PERMISSIONS_VIEW') && (
                              <button onClick={() => openView([p])} className="p-1 text-text-muted hover:text-primary rounded hover:bg-primary/10">
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {can('PERMISSIONS_EDIT') && (
                              <button onClick={() => openEdit([p])} className="p-1 text-text-muted hover:text-primary rounded hover:bg-primary/10">
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {can('PERMISSIONS_EDIT') && (
                              <button onClick={() => setToggleIds([p.id])} className={`p-1 rounded ${p.isActive !== false ? 'text-success hover:bg-success/10' : 'text-error hover:bg-error/10'}`}>
                                <ToggleRight className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {can('PERMISSIONS_DELETE') && (
                              <button onClick={() => setDeleteIds([p.id])} className="p-1 text-text-muted hover:text-error rounded hover:bg-error/10">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )
        })
      )}

      {can('PERMISSIONS_CREATE') && (
        <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create Permission">
          <form onSubmit={handleCreate} className="space-y-4">
            <Input label="Name" required placeholder="e.g. Quality Plan View" value={createForm.name}
              onChange={e => setCreateForm({ ...createForm, name: e.target.value })} />
            <Input label="Slug" placeholder="Auto-generated if empty" value={createForm.slug}
              onChange={e => setCreateForm({ ...createForm, slug: e.target.value })} />
            <SearchableSelect
              label="Section"
              placeholder="Type to search sections..."
              options={moduleNames.map(m => ({ value: m, label: m }))}
              value={createForm.module}
              onChange={v => setCreateForm({ ...createForm, module: v })}
              maxResults={30}
              entity="module"
            />
            <Input label="Feature" placeholder="e.g. Tool Crib" value={createForm.feature}
              onChange={e => setCreateForm({ ...createForm, feature: e.target.value })} />
            <Input label="Description" value={createForm.description}
              onChange={e => setCreateForm({ ...createForm, description: e.target.value })} />
            <div className="flex justify-end gap-3">
              <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit" loading={saving}>Create</Button>
            </div>
          </form>
        </Modal>
      )}

      {can('PERMISSIONS_CREATE') && (
        <Modal open={showCreateModule} onClose={() => setShowCreateModule(false)} title="Create Module">
          <form onSubmit={handleCreateModule} className="space-y-4">
            <Select label="Section" required placeholder="Select section"
              options={headlineNames.map(m => ({ value: m, label: m }))}
              value={moduleForm.headline}
              onChange={e => setModuleForm({ ...moduleForm, headline: e.target.value })} />
            <Input label="Feature name" required placeholder="e.g. Tool Crib" value={moduleForm.module}
              onChange={e => setModuleForm({ ...moduleForm, module: e.target.value })} />
            <Input label="Description" value={moduleForm.description}
              onChange={e => setModuleForm({ ...moduleForm, description: e.target.value })} />
            <div>
              <label className="block text-sm font-medium text-text-muted mb-2">Actions</label>
              <div className="flex flex-wrap gap-2">
                {CRUD.map(action => {
                  const checked = moduleActions.includes(action)
                  return (
                    <label key={action} className={`relative flex items-center gap-1 px-2 py-1 rounded cursor-pointer text-xs transition-colors ${checked ? 'bg-primary/10 text-primary font-medium' : 'text-text-muted hover:bg-sidebar-hover'}`}>
                      <input type="checkbox" checked={checked} className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                        onChange={() => setModuleActions(checked ? moduleActions.filter(a => a !== action) : [...moduleActions, action])} />
                      <span className={`w-3 h-3 rounded border-2 flex items-center justify-center flex-shrink-0 ${checked ? 'border-primary bg-primary' : 'border-border'}`}>
                        {checked && <Check className="w-2 h-2 text-white" />}
                      </span>
                      {action.charAt(0) + action.slice(1).toLowerCase()}
                    </label>
                  )
                })}
              </div>
            </div>
            <div className="flex justify-end gap-3">
              <Button type="button" variant="secondary" onClick={() => setShowCreateModule(false)}>Cancel</Button>
              <Button type="submit" loading={saving}>Create Module</Button>
            </div>
          </form>
        </Modal>
      )}

      {can('PERMISSIONS_EDIT') && (
        <Modal open={!!editGroup} onClose={() => setEditGroup(null)} title="Edit Permissions" size="lg">
          <div className="space-y-3">
            {editForms.map((f, i) => (
              <div key={f.id} className="space-y-2 p-2 border border-border rounded-lg">
                <Input label={`Name`} value={f.name}
                  onChange={e => setEditForms(forms => forms.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
                <Input label="Description" value={f.description}
                  onChange={e => setEditForms(forms => forms.map((x, j) => j === i ? { ...x, description: e.target.value } : x))} />
              </div>
            ))}
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setEditGroup(null)}>Cancel</Button>
              <Button onClick={handleEditSave} loading={saving}>Save</Button>
            </div>
          </div>
        </Modal>
      )}

      <Modal open={!!viewGroup} onClose={() => setViewGroup(null)} title="View Permissions" size="lg">
        {viewGroup && (
          <div className="space-y-3">
            <div className="divide-y divide-border border border-border rounded-lg">
              {viewGroup.map(p => (
                <div key={p.id} className="px-3 py-2 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-text-primary">{p.name}</span>
                    <Badge variant={p.isActive !== false ? 'success' : 'danger'}>
                      {p.isActive !== false ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                  <div className="text-[11px] text-text-muted">Slug: {p.slug} · Module: {p.module}</div>
                  {p.description && <div className="text-[11px] text-text-muted">{p.description}</div>}
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setViewGroup(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>

      {can('PERMISSIONS_EDIT') && (
        <Modal open={!!toggleIds} onClose={() => setToggleIds(null)} title="Toggle Permission Status">
          <p className="text-xs text-text-muted mb-4">Are you sure you want to change the status of {toggleIds?.length || 0} permission(s)?</p>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setToggleIds(null)}>Cancel</Button>
            <Button onClick={handleToggle}>Confirm</Button>
          </div>
        </Modal>
      )}

      {can('PERMISSIONS_DELETE') && (
        <Modal open={!!deleteIds} onClose={() => setDeleteIds(null)} title="Delete Permission">
          <p className="text-xs text-text-muted mb-4">Are you sure you want to delete {deleteIds?.length || 0} permission(s)? This cannot be undone.</p>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setDeleteIds(null)}>Cancel</Button>
            <Button variant="danger" onClick={handleDelete}>Delete</Button>
          </div>
        </Modal>
      )}
    </div>
  )
}
