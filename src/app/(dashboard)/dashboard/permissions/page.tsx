'use client'

import { useEffect, useState, useCallback } from 'react'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { Table } from '@/components/ui/Table'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { getPermissions, createPermission, updatePermission, deletePermission, togglePermissionStatus, getModulesWithActions } from '@/lib/api'
import { useAuthStore } from '@/store/authStore'
import type { Permission } from '@/types'
import { Eye, Plus, Pencil, Trash2, ToggleRight } from 'lucide-react'
import { toast } from '@/components/ui/Toast'

export default function PermissionsPage() {
  const [permissions, setPermissions] = useState<Permission[]>([])
  const [loading, setLoading] = useState(true)
  const [modules, setModules] = useState<string[]>([])
  const [filterModule, setFilterModule] = useState('')
  const can = useAuthStore((s) => s.can)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [perms, modList] = await Promise.all([getPermissions(), getModulesWithActions()])
      setPermissions(perms)
      const uniqueModules = [...new Set(perms.map(p => p.module))].sort()
      setModules(uniqueModules)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const [showCreate, setShowCreate] = useState(false)
  const [createForm, setCreateForm] = useState({ name: '', slug: '', module: '', description: '' })
  const [editPerm, setEditPerm] = useState<Permission | null>(null)
  const [editForm, setEditForm] = useState({ name: '', description: '' })
  const [viewPerm, setViewPerm] = useState<Permission | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [toggleId, setToggleId] = useState<string | null>(null)

  const filteredPerms = filterModule
    ? permissions.filter(p => p.module === filterModule)
    : permissions

  const groupedPerms = filteredPerms.reduce((acc, p) => {
    if (!acc[p.module]) acc[p.module] = []
    acc[p.module].push(p)
    return acc
  }, {} as Record<string, Permission[]>)

  function autoSlug(name: string) {
    return name.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '')
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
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
    try {
      await updatePermission(editPerm.id, editForm)
      setEditPerm(null)
      load()
      toast.success('Permission updated')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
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
        <h2 className="text-base font-bold text-text-primary">Permissions</h2>
        <div className="flex items-center gap-3">
          <Select
            placeholder="All Modules"
            options={modules.map(m => ({ value: m, label: m }))}
            value={filterModule}
            onChange={e => setFilterModule(e.target.value)}
          />
          {can('PERMISSIONS_CREATE') && (
            <Button onClick={() => setShowCreate(true)}><Plus className="w-4 h-4 mr-2" /> Add</Button>
          )}
        </div>
      </div>

      {loading ? (
        <Card>
          <CardContent className="flex items-center justify-center py-12">
            <div className="text-text-muted text-sm">Loading permissions...</div>
          </CardContent>
        </Card>
      ) : Object.keys(groupedPerms).length === 0 ? (
        <Card>
          <CardContent className="flex items-center justify-center py-12">
            <div className="text-text-muted text-sm">No permissions found</div>
          </CardContent>
        </Card>
      ) : (
        Object.entries(groupedPerms).sort(([a], [b]) => a.localeCompare(b)).map(([module, perms]) => (
          <Card key={module}>
            <CardContent className="p-0">
              <div className="px-4 py-2.5 bg-background border-b border-border">
                <h3 className="text-xs font-semibold text-text-muted uppercase tracking-wider">{module}</h3>
              </div>
              <Table
                columns={[
                  { key: 'name', header: 'Name' },
                  { key: 'slug', header: 'Slug', render: (p: Permission) => (
                    <code className="text-[11px] px-1.5 py-0.5 rounded bg-surface-muted text-text-muted font-mono">{p.slug}</code>
                  )},
                  { key: 'description', header: 'Description', render: (p: Permission) => p.description || '-' },
                  { key: 'isActive', header: 'Status', render: (p: Permission) => (
                    <Badge variant={p.isActive !== false ? 'success' : 'danger'}>{p.isActive !== false ? 'Active' : 'Inactive'}</Badge>
                  )},
                  {
                    key: 'actions' as const, header: '' as const, render: (p: Permission) => (
                      <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                        {can('PERMISSIONS_VIEW') && (
                          <button onClick={() => openView(p)} className="p-1.5 text-text-muted hover:text-primary rounded hover:bg-primary/10">
                            <Eye className="w-4 h-4" />
                          </button>
                        )}
                        {can('PERMISSIONS_EDIT') && (
                          <button onClick={() => openEdit(p)} className="p-1.5 text-text-muted hover:text-primary rounded hover:bg-primary/10">
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        {can('PERMISSIONS_EDIT') && (
                          <button onClick={() => setToggleId(p.id)} className={`p-1.5 rounded ${p.isActive !== false ? 'text-success hover:bg-success/10' : 'text-error hover:bg-error/10'}`}>
                            <ToggleRight className="w-4 h-4" />
                          </button>
                        )}
                        {can('PERMISSIONS_DELETE') && (
                          <button onClick={() => setDeleteId(p.id)} className="p-1.5 text-text-muted hover:text-error rounded hover:bg-error/10">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ),
                  },
                ]}
                data={perms}
              />
            </CardContent>
          </Card>
        ))
      )}

      {can('PERMISSIONS_CREATE') && (
        <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create Permission">
          <form onSubmit={handleCreate} className="space-y-4">
            <Input label="Name" required placeholder="e.g. Purchase Orders View" value={createForm.name}
              onChange={e => setCreateForm({ ...createForm, name: e.target.value })} />
            <Input label="Slug" placeholder="Auto-generated if empty" value={createForm.slug}
              onChange={e => setCreateForm({ ...createForm, slug: e.target.value })} />
            <Input label="Module" required placeholder="e.g. Material Management" value={createForm.module}
              onChange={e => setCreateForm({ ...createForm, module: e.target.value })} />
            <Input label="Description" value={createForm.description}
              onChange={e => setCreateForm({ ...createForm, description: e.target.value })} />
            <div className="flex justify-end gap-3">
              <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit">Create</Button>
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
              <Button onClick={handleEditSave}>Save</Button>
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
