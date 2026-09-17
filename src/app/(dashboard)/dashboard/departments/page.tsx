'use client'

import { useEffect, useState, useCallback } from 'react'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { Table } from '@/components/ui/Table'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { getDepartments, createDepartment, updateDepartment, deleteDepartment, toggleDepartmentStatus } from '@/lib/api'
import { useAuthStore } from '@/store/authStore'
import type { Department } from '@/types'
import { Eye, Plus, Pencil, Trash2, ToggleRight } from 'lucide-react'
import { toast } from '@/components/ui/Toast'

export default function DepartmentsPage() {
  const [depts, setDepts] = useState<Department[]>([])
  const [loading, setLoading] = useState(true)
  const can = useAuthStore((s) => s.can)

  const load = useCallback(async () => {
    setLoading(true)
    try { setDepts(await getDepartments()) } finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  const [showCreate, setShowCreate] = useState(false)
  const [createForm, setCreateForm] = useState({ name: '', slug: '', description: '' })
  const [editDept, setEditDept] = useState<Department | null>(null)
  const [editForm, setEditForm] = useState({ name: '', description: '' })
  const [viewDept, setViewDept] = useState<Department | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [toggleId, setToggleId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await createDepartment({ ...createForm, description: createForm.description || null })
      setShowCreate(false)
      setCreateForm({ name: '', slug: '', description: '' })
      load()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  function openEdit(d: Department) {
    setEditDept(d)
    setEditForm({ name: d.name, description: d.description || '' })
  }

  function openView(d: Department) {
    setViewDept(d)
  }

  async function handleEditSave() {
    if (!editDept) return
    setSaving(true)
    try {
      await updateDepartment(editDept.id, editForm)
      setEditDept(null)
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
      await deleteDepartment(deleteId)
      setDeleteId(null)
      load()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete')
    }
  }

  async function handleToggle() {
    if (!toggleId) return
    try {
      await toggleDepartmentStatus(toggleId)
      setToggleId(null)
      load()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to toggle status')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-text-primary">Departments</h2>
        {can('DEPARTMENTS_CREATE') && <Button onClick={() => setShowCreate(true)}><Plus className="w-4 h-4 mr-2" /> Add</Button>}
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-text-muted text-sm">Loading departments...</div>
            </div>
          ) : (
          <Table
            columns={[
              { key: 'name', header: 'Name' },
              { key: 'slug', header: 'Slug' },
              { key: 'description', header: 'Description', render: (d: Department) => d.description || '-' },
              { key: 'isActive', header: 'Status', render: (d: Department) => (
                <Badge variant={d.isActive ? 'success' : 'danger'}>{d.isActive ? 'Active' : 'Inactive'}</Badge>
              )},
              {
                key: 'actions' as const, header: '' as const, render: (d: Department) => (
                  <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                    {can('DEPARTMENTS_VIEW') && (
                      <button onClick={() => openView(d)} className="p-1.5 text-text-muted hover:text-primary rounded hover:bg-primary/10">
                        <Eye className="w-4 h-4" />
                      </button>

                    )}

                    {can('DEPARTMENTS_EDIT') && (
                      <button onClick={() => openEdit(d)} className="p-1.5 text-text-muted hover:text-primary rounded hover:bg-primary/10">
                        <Pencil className="w-4 h-4" />
                      </button>
                    )}
                    {can('DEPARTMENTS_EDIT') && (
                      <button onClick={() => setToggleId(d.id)} className={`p-1.5 rounded ${d.isActive ? 'text-success hover:bg-success/10' : 'text-error hover:bg-error/10'}`}>
                        <ToggleRight className="w-4 h-4" />
                      </button>
                    )}
                    {can('DEPARTMENTS_DELETE') && (
                      <button onClick={() => setDeleteId(d.id)} className="p-1.5 text-text-muted hover:text-error rounded hover:bg-error/10">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ),
              },
            ]}
            data={depts}
          />
          )}
        </CardContent>
      </Card>

      {can('DEPARTMENTS_CREATE') && (
        <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create Department">
          <form onSubmit={handleCreate} className="space-y-4">
            <Input label="Name" required value={createForm.name} onChange={e => setCreateForm({ ...createForm, name: e.target.value })} />
            <Input label="Slug" required value={createForm.slug} onChange={e => setCreateForm({ ...createForm, slug: e.target.value })} />
            <Input label="Description" value={createForm.description} onChange={e => setCreateForm({ ...createForm, description: e.target.value })} />
            <div className="flex justify-end gap-3">
              <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit" loading={saving}>Create</Button>
            </div>
          </form>
        </Modal>
      )}

      {can('DEPARTMENTS_EDIT') && (
        <Modal open={!!editDept} onClose={() => setEditDept(null)} title="Edit Department">
          <div className="space-y-4">
            <Input label="Name" value={editForm.name} onChange={e => setEditForm({ ...editForm, name: e.target.value })} />
            <Input label="Description" value={editForm.description} onChange={e => setEditForm({ ...editForm, description: e.target.value })} />
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setEditDept(null)}>Cancel</Button>
              <Button onClick={handleEditSave} loading={saving}>Save</Button>
            </div>
          </div>
        </Modal>
      )}

      <Modal open={!!viewDept} onClose={() => setViewDept(null)} title="View Department">
        {viewDept && (
          <div className="space-y-4">
            <Input label="Name" value={viewDept.name} disabled />
            <Input label="Slug" value={viewDept.slug} disabled />
            <Input label="Description" value={viewDept.description || '-'} disabled />
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setViewDept(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>

      {can('DEPARTMENTS_EDIT') && (
        <Modal open={!!toggleId} onClose={() => setToggleId(null)} title="Toggle Department Status">
          <p className="text-xs text-text-muted mb-4">Are you sure you want to change this department's status?</p>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setToggleId(null)}>Cancel</Button>
            <Button onClick={handleToggle}>Confirm</Button>
          </div>
        </Modal>
      )}

      {can('DEPARTMENTS_DELETE') && (
        <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Department">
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
