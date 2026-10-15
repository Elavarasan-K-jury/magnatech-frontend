'use client'

import { useState, useEffect, useMemo, Fragment } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Pagination } from '@/components/ui/Pagination'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { useTrainingStore } from '@/store/trainingStore'
import { useSettingsStore } from '@/store/settingsStore'
import { useAuthStore } from '@/store/authStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'
import { Plus, Pencil, Trash2, Layers, X, ChevronDown, Eye } from 'lucide-react'
import { toast } from '@/components/ui/Toast'
import { getUserOptions } from '@/lib/api'
import type { SkillMatrix, User as UserType } from '@/types'

const MAX_SCORE = 4

interface SkillRow {
  skill: string
  score: string
}

interface FormData {
  employeeId: string
  employeeCode: string
  employeeName: string
  department: string
  level: string
  role: string
  skills: SkillRow[]
  remarks: string
}

const emptyForm: FormData = { employeeId: '', employeeCode: '', employeeName: '', department: '', level: '', role: '', skills: [], remarks: '' }

function calcScores(skills: SkillRow[]) {
  const scores = skills
    .map((s) => (s.score === '' ? null : Number(s.score)))
    .filter((n): n is number => n !== null && !Number.isNaN(n))
  const total = scores.reduce((a, b) => a + b, 0)
  const skillScore = scores.length > 0 ? Math.round((total / scores.length) * 100) / 100 : 0
  return { totalScore: total, skillScore }
}

export default function SkillMatrixPage() {
  const can = useAuthStore((s) => s.can)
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
        const list = await getUserOptions()
        setUsers(list as unknown as UserType[])
        setUserOpts(list.map((u: any) => {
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
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({})
  const [saving, setSaving] = useState(false)
  const [skillPick, setSkillPick] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const activeSkills = useMemo(
    () => skillMatrixFields.filter((f) => f.isActive !== false).sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
    [skillMatrixFields]
  )

  const skillOpts = useMemo(
    () => activeSkills
      .filter((s) => !form.skills.some((r) => r.skill === s.name))
      .map((s) => ({ value: s.name, label: s.name })),
    [activeSkills, form.skills]
  )

  const { totalScore, skillScore } = calcScores(form.skills)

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
        role: u.role?.name || '',
      }))
    } else {
      setForm((prev) => ({ ...prev, employeeId: '', employeeCode: '', employeeName: '', department: '', level: '', role: '' }))
    }
    if (errors.employeeId) setErrors((prev) => { const n = { ...prev }; delete n.employeeId; return n })
  }

  function addSkill(name: string) {
    if (!name) return
    if (form.skills.some((r) => r.skill === name)) return
    setForm((prev) => ({ ...prev, skills: [...prev.skills, { skill: name, score: '' }] }))
    setSkillPick('')
  }

  function removeSkill(name: string) {
    setForm((prev) => ({ ...prev, skills: prev.skills.filter((r) => r.skill !== name) }))
  }

  function setScore(name: string, value: string) {
    let v = value
    if (v !== '') {
      const n = Number(v)
      if (Number.isNaN(n)) return
      if (n > MAX_SCORE) v = String(MAX_SCORE)
      if (n < 0) v = '0'
    }
    setForm((prev) => ({
      ...prev,
      skills: prev.skills.map((r) => (r.skill === name ? { ...r, score: v } : r)),
    }))
    if (errors[`score_${name}`]) setErrors((prev) => { const n = { ...prev }; delete n[`score_${name}`]; return n })
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setSkillPick('')
    setMode('create')
    setShowForm(true)
  }

  function openEdit(item: SkillMatrix) {
    const skills: SkillRow[] = Object.entries(item.data || {}).map(([skill, score]) => ({
      skill,
      score: score != null && score !== '' ? String(score) : '',
    }))
    const u = users.find((x) => x.id === item.employeeId)
    setForm({
      employeeId: item.employeeId,
      employeeCode: u?.employeeCode || item.employeeCode || '',
      employeeName: item.employeeName,
      department: u?.department?.name || item.department || '',
      level: u?.level || item.level || '',
      role: u?.role?.name || item.role || '',
      skills,
      remarks: item.remarks || '',
    })
    setErrors({})
    setEditId(item.id)
    setSkillPick('')
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: SkillMatrix) {
    openEdit(item)
    setMode('view')
  }

  async function handleSave() {
    const e: Partial<Record<string, string>> = {}
    if (!form.employeeId) e.employeeId = 'Select an employee'
    if (!form.employeeName.trim()) e.employeeName = 'Employee name is required'
    if (form.skills.length === 0) e.skills = 'Select at least one skill'
    for (const row of form.skills) {
      if (row.score === '') e[`score_${row.skill}`] = `Score is required (max ${MAX_SCORE})`
      else if (Number(row.score) > MAX_SCORE) e[`score_${row.skill}`] = `Max score is ${MAX_SCORE}`
    }
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      const data: Record<string, string | number> = {}
      for (const row of form.skills) data[row.skill] = Number(row.score)
      const payload = {
        employeeId: form.employeeId,
        employeeCode: form.employeeCode || null,
        employeeName: form.employeeName.trim(),
        department: form.department || null,
        level: form.level || null,
        role: form.role || null,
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

  function rowScores(item: SkillMatrix) {
    return calcScores(
      Object.entries(item.data || {}).map(([skill, score]) => ({
        skill,
        score: score != null && score !== '' ? String(score) : '',
      }))
    )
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
        {can('TRAINING_SKILL_MATRIX_CREATE') && (
        <Button onClick={openCreate} size="sm"><Plus className="w-4 h-4 mr-1" />New Skill Matrix</Button>
        )}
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
                  <th className="px-4 py-3 w-8"></th>
                  <th className="px-4 py-3">Employee Code</th>
                  <th className="px-4 py-3">Employee Name</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Level</th>
                  <th className="px-4 py-3">Skills</th>
                  <th className="px-4 py-3">Average Skill Score</th>
                  <th className="px-4 py-3">Total Score</th>
                  <th className="px-4 py-3">Remarks</th>
                  <th className="px-4 py-3">Created</th>
<th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={12} className="px-4 py-8 text-center text-sm text-text-muted">
                      No skill matrices yet. Click &quot;New Skill Matrix&quot; to create one.
                    </td>
                  </tr>
                )}
                {paged.map((s) => {
                  const scores = rowScores(s)
                  const skillEntries = Object.entries(s.data || {})
                  const isOpen = expandedId === s.id
                  return (
                    <Fragment key={s.id}>
                      <tr
                        onClick={() => setExpandedId(isOpen ? null : s.id)}
                        className={`border-b border-border transition-colors cursor-pointer ${isOpen ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`}
                      >
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setExpandedId(isOpen ? null : s.id) }}
                            className="p-1 text-text-muted hover:text-primary rounded"
                            title={isOpen ? 'Hide skills' : 'Show skills with scores'}
                          >
                            <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? '' : '-rotate-90'}`} />
                          </button>
                        </td>
                        <td className="px-4 py-3 text-sm font-mono text-text-muted">{s.employeeCode || '-'}</td>
                        <td className="px-4 py-3 text-sm font-medium text-text-primary" onClick={(e) => { e.stopPropagation(); openView(s) }}>{s.employeeName}</td>
                        <td className="px-4 py-3 text-sm text-text-muted">{s.department || '-'}</td>
                        <td className="px-4 py-3 text-sm text-text-muted">{s.role || '-'}</td>
                        <td className="px-4 py-3 text-sm text-text-muted">{s.level || '-'}</td>
                        <td className="px-4 py-3 text-sm">
                          <span className="inline-flex items-center rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[11px] font-medium">
                            {skillEntries.length} skill{skillEntries.length === 1 ? '' : 's'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm text-text-primary font-medium">{scores.skillScore}</td>
                        <td className="px-4 py-3 text-sm text-text-primary font-medium">{scores.totalScore}</td>
                        <td className="px-4 py-3 text-sm text-text-muted max-w-[180px] truncate">{s.remarks || '-'}</td>
                        <td className="px-4 py-3 text-sm text-text-muted whitespace-nowrap">{s.createdAt ? new Date(s.createdAt).toLocaleDateString() : '-'}</td>
<td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={() => openView(s)} className="p-1.5 rounded hover:bg-sidebar-hover text-text-muted hover:text-text-primary transition-colors" title="View"><Eye size={14} /></button>
                            {can('TRAINING_SKILL_MATRIX_EDIT') && (
                            <button onClick={() => openEdit(s)} className="p-1.5 rounded hover:bg-sidebar-hover text-text-muted hover:text-text-primary transition-colors" title="Edit"><Pencil size={14} /></button>
                            )}
                            {can('TRAINING_SKILL_MATRIX_DELETE') && (
                            <button onClick={() => del.openDeleteModal(s.id, s.employeeName)} className="p-1.5 rounded hover:bg-sidebar-hover text-red-500 hover:text-red-700 transition-colors" title="Delete"><Trash2 size={14} /></button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr>
                          <td colSpan={12} className="px-6 py-3 bg-surface-muted">
                            {skillEntries.length === 0 ? (
                              <p className="text-xs text-text-muted py-1">No skills recorded.</p>
                            ) : (
                              <table className="w-full text-xs border border-border rounded-lg overflow-hidden">
                                <thead>
                                  <tr className="border-b border-border bg-surface">
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Skill</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Score</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                  {skillEntries.map(([skill, score]) => (
                                    <tr key={skill} className="hover:bg-sidebar-hover transition-colors">
                                      <td className="px-3 py-2 text-text-primary font-medium">{skill}</td>
                                      <td className="px-3 py-2 text-text-primary">{score != null && score !== '' ? score : '-'}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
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
            <Input id="smDept" label="Department" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} disabled placeholder="Auto-filled" />
            <Input id="smLevel" label="Level" value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })} disabled placeholder="Auto-filled" />
            <Input id="smRole" label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} disabled placeholder="Auto-filled" />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-sm font-medium text-text-primary">Skills</label>
              <span className="text-xs text-text-muted">Max score: {MAX_SCORE}</span>
            </div>
            <p className="text-xs text-text-muted">Select a skill from the dropdown. Each skill appears on the right with a score field (0–{MAX_SCORE}).</p>
            {mode !== 'view' && (
              <SearchableSelect
                id="smSkillPick"
                label="Select Skill"
                placeholder="Type to search skills..."
                entity="skill"
                options={skillOpts}
                value={skillPick}
                onChange={addSkill}
                error={errors.skills}
              />
            )}

            <div className="space-y-2 mt-3">
              {form.skills.length === 0 && (
                <p className="text-xs text-text-muted py-2">No skills selected yet.</p>
              )}
              {form.skills.map((row) => (
                <div key={row.skill} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface-muted px-3 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm text-text-primary font-medium truncate">{row.skill}</span>
                    {mode !== 'view' && (
                      <button type="button" onClick={() => removeSkill(row.skill)} className="p-1 text-text-muted hover:text-error" title="Remove">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="text-xs text-text-muted" htmlFor={`score-${row.skill}`}>Score</label>
                    <input
                      id={`score-${row.skill}`}
                      type="number"
                      min={0}
                      max={MAX_SCORE}
                      step={1}
                      disabled={mode === 'view'}
                      className="w-20 h-8 rounded-lg border border-border bg-surface px-2 text-sm text-text-primary text-right focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-60"
                      value={row.score}
                      onChange={(e) => setScore(row.skill, e.target.value)}
                    />
                    <span className="text-xs text-text-muted">/ {MAX_SCORE}</span>
                  </div>
                  {errors[`score_${row.skill}`] && (
                    <p className="text-error text-xs basis-full">{errors[`score_${row.skill}`]}</p>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center gap-4 rounded-lg border border-border bg-sidebar-hover/40 px-3 py-2 mt-2">
              <div className="text-sm">
                <span className="text-text-muted">Average Skill Score: </span>
                <span className="font-semibold text-text-primary">{skillScore}</span>
              </div>
              <div className="text-sm">
                <span className="text-text-muted">Total Score: </span>
                <span className="font-semibold text-text-primary">{totalScore}</span>
              </div>
              <div className="text-xs text-text-muted ml-auto">
                Average Skill Score = average · Total Score = sum
              </div>
            </div>
            <p className="text-xs text-text-muted">Note: Maximum score per skill is {MAX_SCORE}.</p>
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
