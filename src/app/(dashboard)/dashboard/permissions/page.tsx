'use client'

import { useEffect, useState, useCallback, useMemo } from 'react'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { getPermissions, createPermission, updatePermission, deletePermission, togglePermissionStatus } from '@/lib/api'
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

  const [showCreate, setShowCreate] = useState(false)
  const [createForm, setCreateForm] = useState({ name: '', slug: '', module: '', description: '' })
  const [editPerm, setEditPerm] = useState<Permission | null>(null)
  const [editForm, setEditForm] = useState({ name: '', description: '' })
  const [viewPerm, setViewPerm] = useState<Permission | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [toggleId, setToggleId] = useState<string | null>(null)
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
        description: createForm.description || null,
      })
      setShowCreate(false)
      setCreateForm({ name: '', slug: '', module: '', description: '' })
      load()
      toast.success('Permission created')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  function openEdit(p: Permission) {
    setEditPerm(p)
    setEditForm({ name: p.name, description: p.description || '' })
  }

  function openView(p: Permission) {
    setViewPerm(p)
  }

  async function handleEditSave() {
    if (!editPerm) return
    setSaving(true)
    try {
      await updatePermission(editPerm.id, editForm)
      setEditPerm(null)
      load()
      toast.success('Permission updated')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deletePermission(deleteId)
      setDeleteId(null)
      load()
      toast.success('Permission deleted')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete')
    }
  }

  async function handleToggle() {
    if (!toggleId) return
    try {
      await togglePermissionStatus(toggleId)
      setToggleId(null)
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
          <p className="text-xs text-text-muted mt-0.5">{permissions.length} permissions across {moduleNames.length} modules</p>
        </div>
        <div className="flex items-center gap-3">
          <Select
            placeholder="All Modules"
            options={moduleNames.map(m => ({ value: m, label: m }))}
            value={filterModule}
            onChange={e => setFilterModule(e.target.value)}
          />
          {can('PERMISSIONS_CREATE') && (
            <Button onClick={() => setShowCreate(true)}><Plus className="w-4 h-4 mr-2" /> Add</Button>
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
                          const firstPerm = actionMap.values().next().value!
                          return (
                            <tr key={base} className="hover:bg-sidebar-hover/50">
                              <td className="px-4 py-2">
                                <span className="font-medium text-text-primary">{base.replace(/_/g, ' ')}</span>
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
                                <Badge variant={firstPerm.isActive !== false ? 'success' : 'danger'}>
                                  {firstPerm.isActive !== false ? 'Active' : 'Inactive'}
                                </Badge>
                              </td>
                              <td className="text-right px-4 py-2">
                                <div className="flex items-center justify-end gap-1">
                                  {can('PERMISSIONS_VIEW') && (
                                    <button onClick={() => openView(firstPerm)} className="p-1 text-text-muted hover:text-primary rounded hover:bg-primary/10">
                                      <Eye className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {can('PERMISSIONS_EDIT') && (
                                    <button onClick={() => openEdit(firstPerm)} className="p-1 text-text-muted hover:text-primary rounded hover:bg-primary/10">
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {can('PERMISSIONS_EDIT') && (
                                    <button onClick={() => setToggleId(firstPerm.id)} className={`p-1 rounded ${firstPerm.isActive !== false ? 'text-success hover:bg-success/10' : 'text-error hover:bg-error/10'}`}>
                                      <ToggleRight className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {can('PERMISSIONS_DELETE') && (
                                    <button onClick={() => setDeleteId(firstPerm.id)} className="p-1 text-text-muted hover:text-error rounded hover:bg-error/10">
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
                    <p className="text-[10px] text-text-muted uppercase tracking-wider mb-1">Other</p>
                    <div className="flex flex-wrap gap-1">
                      {others.map(p => (
                        <Badge key={p.id} variant={p.isActive !== false ? 'success' : 'danger'} className="text-[10px]">
                          {p.name}
                        </Badge>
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
              label="Module"
              placeholder="Type to search modules..."
              options={moduleNames.map(m => ({ value: m, label: m }))}
              value={createForm.module}
              onChange={v => setCreateForm({ ...createForm, module: v })}
              maxResults={30}
              entity="module"
            />
            <Input label="Description" value={createForm.description}
              onChange={e => setCreateForm({ ...createForm, description: e.target.value })} />
            <div className="flex justify-end gap-3">
              <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit" loading={saving}>Create</Button>
            </div>
          </form>
        </Modal>
      )}

      {can('PERMISSIONS_EDIT') && (
        <Modal open={!!editPerm} onClose={() => setEditPerm(null)} title="Edit Permission">
          <div className="space-y-4">
            <Input label="Name" value={editForm.name} onChange={e => setEditForm({ ...editForm, name: e.target.value })} />
            <Input label="Description" value={editForm.description} onChange={e => setEditForm({ ...editForm, description: e.target.value })} />
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setEditPerm(null)}>Cancel</Button>
              <Button onClick={handleEditSave} loading={saving}>Save</Button>
            </div>
          </div>
        </Modal>
      )}

      <Modal open={!!viewPerm} onClose={() => setViewPerm(null)} title="View Permission">
        {viewPerm && (
          <div className="space-y-4">
            <Input label="Name" value={viewPerm.name} disabled />
            <Input label="Slug" value={viewPerm.slug} disabled />
            <Input label="Module" value={viewPerm.module} disabled />
            <Input label="Description" value={viewPerm.description || '-'} disabled />
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setViewPerm(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>

      {can('PERMISSIONS_EDIT') && (
        <Modal open={!!toggleId} onClose={() => setToggleId(null)} title="Toggle Permission Status">
          <p className="text-xs text-text-muted mb-4">Are you sure you want to change this permission&apos;s status?</p>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setToggleId(null)}>Cancel</Button>
            <Button onClick={handleToggle}>Confirm</Button>
          </div>
        </Modal>
      )}

      {can('PERMISSIONS_DELETE') && (
        <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Permission">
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
