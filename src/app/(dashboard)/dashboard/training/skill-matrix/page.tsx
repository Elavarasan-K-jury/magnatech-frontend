'use client'

import { useState, useEffect, useMemo } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { Pagination } from '@/components/ui/Pagination'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { useTrainingStore } from '@/store/trainingStore'
import { useSettingsStore } from '@/store/settingsStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'
import { Plus, Pencil, Trash2, Layers, User } from 'lucide-react'
import { toast } from '@/components/ui/Toast'
import { getUsers } from '@/lib/api'
import type { SkillMatrix, User as UserType } from '@/types'

interface FormData {
  employeeId: string
  employeeCode: string
  employeeName: string
  department: string
  level: string
  data: Record<string, string>
  remarks: string
}

const emptyForm: FormData = { employeeId: '', employeeCode: '', employeeName: '', department: '', level: '', data: {}, remarks: '' }

export default function SkillMatrixPage() {
  const { skillMatrices, fetchSkillMatrices, addSkillMatrix, updateSkillMatrix, deleteSkillMatrix } = useTrainingStore()
  const { skillMatrixFields, fetchSkillMatrixFields } = useSettingsStore()
  const { getName } = useFeatureNames()
  const [users, setUsers] = useState<UserType[]>([])
  const [userOpts, setUserOpts] = useState<{ value: string; label: string; meta: UserType }[]>([])

  useEffect(() => {
    fetchSkillMatrices()
    fetchSkillMatrixFields({ isActive: 'true' })
    ;(async () => {
      try {
        const res = await getUsers({ isActive: 'true', limit: '500' } as any)
        const list = Array.isArray(res) ? res : (res as any)?.data || []
        setUsers(list)
        setUserOpts(list.map((u: UserType) => {
          const name = `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email
          const dept = u.department?.name || ''
          const code = u.employeeCode ? ` · ${u.employeeCode}` : ''
          const level = u.level ? ` · ${u.level}` : ''
          const label = `${name}${code}  [${dept}${level}]`
          return { value: u.id, label, meta: u }
        }))
      } catch (err: any) {
        console.error('Failed to load users', err)
      }
    })()
  }, [])

  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const del = useDeleteConfirmation({ service: 'training', model: 'skillmatrix', recordName: '', recordType: 'Skill Matrix' })
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Partial<Record<keyof FormData | string, string>>>({})
  const [saving, setSaving] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const activeFields = useMemo(
    () => skillMatrixFields.filter((f) => f.isActive !== false).sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
    [skillMatrixFields]
  )

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return skillMatrices.filter(
      (s) =>
        !q ||
        s.employeeName.toLowerCase().includes(q) ||
        (s.employeeCode || '').toLowerCase().includes(q) ||
        (s.department || '').toLowerCase().includes(q)
    )
  }, [skillMatrices, search])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function onEmployeeChange(value: string) {
    const u = users.find((x) => x.id === value)
    if (u) {
      const name = `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email
      setForm((prev) => ({
        ...prev,
        employeeId: u.id,
        employeeCode: u.employeeCode || '',
        employeeName: name,
        department: u.department?.name || '',
        level: u.level || '',
      }))
    } else {
      setForm((prev) => ({ ...prev, employeeId: '', employeeCode: '', employeeName: '', department: '', level: '' }))
    }
    if (errors.employeeId) setErrors((prev) => { const n = { ...prev }; delete n.employeeId; return n })
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(item: SkillMatrix) {
    const data: Record<string, string> = {}
    for (const f of activeFields) data[f.name] = item.data?.[f.name] != null ? String(item.data[f.name]) : ''
    setForm({
      employeeId: item.employeeId,
      employeeCode: item.employeeCode || '',
      employeeName: item.employeeName,
      department: item.department || '',
      level: item.level || '',
      data,
      remarks: item.remarks || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: SkillMatrix) {
    openEdit(item)
    setMode('view')
  }

  function setField(name: string, value: string) {
    setForm((prev) => ({ ...prev, data: { ...prev.data, [name]: value } }))
    if (errors[name]) setErrors((prev) => { const n = { ...prev }; delete n[name]; return n })
  }

  async function handleSave() {
    const e: Partial<Record<string, string>> = {}
    if (!form.employeeId) e.employeeId = 'Select an employee'
    if (!form.employeeName.trim()) e.employeeName = 'Employee name is required'
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      const data: Record<string, string | number> = {}
      for (const f of activeFields) {
        const raw = form.data[f.name] ?? ''
        if (raw === '' || raw == null) continue
        data[f.name] = f.fieldType === 'number' && raw !== '' && !Number.isNaN(Number(raw)) ? Number(raw) : raw
      }
      const payload = {
        employeeId: form.employeeId,
        employeeCode: form.employeeCode || null,
        employeeName: form.employeeName.trim(),
        department: form.department || null,
        level: form.level || null,
        data,
        remarks: form.remarks.trim() || null,
      } as any
      if (editId) {
        await updateSkillMatrix(editId, payload)
        toast.success('Skill matrix updated')
      } else {
        await addSkillMatrix(payload)
        toast.success('Skill matrix created')
      }
      setShowForm(false)
      setEditId(null)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    await del.confirmDelete(async (id) => {
      await deleteSkillMatrix(id)
      toast.success('Skill matrix deleted')
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-text-muted mb-1">
            <span>Dashboard</span><span>/</span><span>Training</span><span>/</span><span className="text-text-primary font-medium">{getName('skill_matrix')}</span>
          </div>
          <h1 className="text-2xl font-bold">{getName('skill_matrix')}</h1>
        </div>
        <Button onClick={openCreate} size="sm"><Plus className="w-4 h-4 mr-1" />New Skill Matrix</Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between w-full">
            <h2 className="text-sm font-semibold flex items-center gap-2"><Layers className="w-4 h-4" />Skill Matrix ({filtered.length})</h2>
            <input
              className="w-64 h-9 rounded-lg border border-border bg-surface px-3 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="Search employee, code, department..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-left text-xs font-semibold text-text-muted border-b border-border">
                  <th className="px-4 py-3">Employee Code</th>
                  <th className="px-4 py-3">Employee Name</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Level</th>
                  {activeFields.map((f) => (
                    <th key={f.id} className="px-4 py-3">{f.name}</th>
                  ))}
                  <th className="px-4 py-3">Remarks</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5 + activeFields.length + 1} className="px-4 py-8 text-center text-sm text-text-muted">
                      No skill matrices yet. Click &quot;New Skill Matrix&quot; to create one.
                    </td>
                  </tr>
                )}
                {paged.map((s) => (
                  <tr key={s.id} className="border-b border-border hover:bg-sidebar-hover/40">
                    <td className="px-4 py-3 text-sm font-mono text-text-muted">{s.employeeCode || '-'}</td>
                    <td className="px-4 py-3 text-sm font-medium text-text-primary cursor-pointer" onClick={() => openView(s)}>{s.employeeName}</td>
                    <td className="px-4 py-3 text-sm text-text-muted">{s.department || '-'}</td>
                    <td className="px-4 py-3 text-sm text-text-muted">{s.level || '-'}</td>
                    {activeFields.map((f) => (
                      <td key={f.id} className="px-4 py-3 text-sm text-text-primary">
                        {s.data?.[f.name] != null && s.data[f.name] !== '' ? s.data[f.name] : '-'}
                      </td>
                    ))}
                    <td className="px-4 py-3 text-sm text-text-muted max-w-[200px] truncate">{s.remarks || '-'}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => openView(s)} className="p-1.5 rounded hover:bg-sidebar-hover text-text-muted hover:text-text-primary transition-colors" title="View"><Pencil size={14} /></button>
                        <button onClick={() => del.openDeleteModal(s.id, s.employeeName)} className="p-1.5 rounded hover:bg-sidebar-hover text-red-500 hover:text-red-700 transition-colors" title="Delete"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />

      <DeleteConfirmModal open={del.showDeleteModal} onClose={del.closeDeleteModal} onConfirm={handleDelete} recordName={del.recordName} recordType={del.recordType} dependencies={del.dependencies} loading={del.loadingDeps || del.deleting} />

      <SlidePanel
        open={showForm}
        onClose={() => { setShowForm(false); setEditId(null) }}
        title={mode === 'view' ? 'View Skill Matrix' : editId ? 'Edit Skill Matrix' : 'New Skill Matrix'}
        mode={mode === 'view' ? undefined : mode === 'edit' ? 'edit' : 'create'}
        width="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => { setShowForm(false); setEditId(null) }}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="space-y-4">
          <SearchableSelect
            id="smEmployee"
            label="Employee *"
            placeholder="Type to search employee..."
            entity="employee"
            options={userOpts}
            value={form.employeeId}
            onChange={onEmployeeChange}
            disabled={mode === 'view'}
            error={errors.employeeId}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input id="smCode" label="Employee ID" value={form.employeeCode} onChange={(e) => setForm({ ...form, employeeCode: e.target.value })} disabled placeholder="Auto-filled" />
            <Input id="smName" label="Employee Name" value={form.employeeName} onChange={(e) => setForm({ ...form, employeeName: e.target.value })} disabled={mode === 'view'} error={errors.employeeName} />
            <Input id="smDept" label="Department" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} disabled={mode === 'view'} />
            <Input id="smLevel" label="Level" value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })} disabled={mode === 'view'} />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Skill Fields</label>
            {activeFields.length === 0 ? (
              <p className="text-xs text-text-muted">No active skill matrix fields configured. Add fields in Settings → Skill Matrix Fields.</p>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {activeFields.map((f) => (
                  <Input
                    key={f.id}
                    id={`field-${f.id}`}
                    label={f.name}
                    type={f.fieldType === 'number' ? 'number' : 'text'}
                    value={form.data[f.name] ?? ''}
                    onChange={(e) => setField(f.name, e.target.value)}
                    disabled={mode === 'view'}
                    error={errors[f.name]}
                  />
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Remarks</label>
            <textarea
              className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-surface text-text-primary"
              rows={3}
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              disabled={mode === 'view'}
              placeholder="Optional remarks..."
            />
          </div>
        </div>
      </SlidePanel>
    </div>
  )
}
