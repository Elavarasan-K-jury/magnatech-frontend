'use client'

import { useState, useEffect, useMemo } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { MultiSearchSelect } from '@/components/ui/MultiSearchSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useTrainingStore } from '@/store/trainingStore'
import { useAuthStore } from '@/store/authStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { Plus, Pencil, Trash2, GraduationCap, Award, Users, ExternalLink, FileText, X, Calendar, User } from 'lucide-react'
import { Pagination } from '@/components/ui/Pagination'
import { toast } from '@/components/ui/Toast'
import { confirmDialog } from '@/components/ui/ConfirmDialog'
import { getUserOptions } from '@/lib/api'
import { resolveFileUrl } from '@/lib/utils'
import type { ExternalTraining, ExternalTrainingAttendee, ExternalTrainingFaculty } from '@/types'

interface FormData {
  topic: string
  trainingDate: string
  durationHours: string
  evaluationMethod: string
  scoringEthos: string
  score: string
  passingScore: string
  effectiveness: 'excellent' | 'good' | 'average' | 'poor' | ''
  evaluatedBy: string
  remarks: string
  certificateIssuedBy: string
  certificateUrl: string
  certificateFileName: string
  status: 'scheduled' | 'completed' | 'cancelled'
  faculties: ExternalTrainingFaculty[]
  attendees: ExternalTrainingAttendee[]
}

const emptyForm: FormData = {
  topic: '', trainingDate: new Date().toISOString().slice(0, 10), durationHours: '',
  evaluationMethod: '', scoringEthos: '', score: '', passingScore: '',
  effectiveness: '', evaluatedBy: '', remarks: '',
  certificateIssuedBy: '', certificateUrl: '', certificateFileName: '',
  status: 'completed', faculties: [], attendees: [],
}

const effectivenessOpts = [
  { value: 'excellent', label: 'Excellent' },
  { value: 'good', label: 'Good' },
  { value: 'average', label: 'Average' },
  { value: 'poor', label: 'Poor' },
]

const statusOpts = [
  { value: 'completed', label: 'Completed' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'cancelled', label: 'Cancelled' },
]

const statusBadgeMap: Record<string, string> = {
  completed: 'bg-success/10 text-success',
  scheduled: 'bg-primary/10 text-primary',
  cancelled: 'bg-error/10 text-error',
}

const effectivenessBadgeMap: Record<string, string> = {
  excellent: 'bg-success/10 text-success',
  good: 'bg-primary/10 text-primary',
  average: 'bg-warning/10 text-warning',
  poor: 'bg-error/10 text-error',
}

function newFaculty(): ExternalTrainingFaculty {
  return { userId: null, employeeCode: null, name: '', organization: '', designation: '', email: '', contact: '' }
}
function newAttendee(): ExternalTrainingAttendee {
  return { name: '', department: '', designation: '', email: '', score: undefined, result: undefined }
}

export default function ExternalTrainingPage() {
  const can = useAuthStore((s) => s.can)
  const { externalTrainings, fetchExternalTrainings, addExternalTraining, updateExternalTraining, deleteExternalTraining } = useTrainingStore()
  const { getName } = useFeatureNames()
  const [userOpts, setUserOpts] = useState<{ value: string; label: string; meta: any }[]>([])
  useEffect(() => {
    fetchExternalTrainings()
    ;(async () => {
      try {
        const list = await getUserOptions()
        setUserOpts(list.map((u: any) => ({
          value: u.id,
          label: `${u.firstName || ''} ${u.lastName || ''}${u.employeeCode ? ' (' + u.employeeCode + ')' : ''}${u.email ? ' — ' + u.email : ''}`.trim(),
          meta: u,
        })))
      } catch (err: any) { console.error('Failed to load employees', err) }
    })()
  }, [])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm, faculties: [newFaculty()], attendees: [newAttendee()] })
  const [errors, setErrors] = useState<Partial<Record<keyof FormData, string>>>({})
  const [saving, setSaving] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  useEffect(() => { setPage(1) }, [search, statusFilter])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return externalTrainings.filter((e) => {
      if (statusFilter && e.status !== statusFilter) return false
      if (!q) return true
      return (
        (e.topic || '').toLowerCase().includes(q) ||
        (e.certificateIssuedBy || '').toLowerCase().includes(q) ||
        (e.evaluatedBy || '').toLowerCase().includes(q) ||
        (e.attendees || []).some((a) => (a.name || '').toLowerCase().includes(q))
      )
    })
  }, [externalTrainings, search, statusFilter])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function openCreate() {
    setForm({ ...emptyForm, faculties: [newFaculty()], attendees: [newAttendee()] })
    setEditId(null)
    setMode('create')
    setShowForm(true)
    setErrors({})
  }

  function loadRecord(e: ExternalTraining, m: 'view' | 'edit') {
    setForm({
      topic: e.topic || '',
      trainingDate: e.trainingDate || '',
      durationHours: e.durationHours != null ? String(e.durationHours) : '',
      evaluationMethod: e.evaluationMethod || '',
      scoringEthos: e.scoringEthos || '',
      score: e.score != null ? String(e.score) : '',
      passingScore: e.passingScore != null ? String(e.passingScore) : '',
      effectiveness: e.effectiveness || '',
      evaluatedBy: e.evaluatedBy || '',
      remarks: e.remarks || '',
      certificateIssuedBy: e.certificateIssuedBy || '',
      certificateUrl: e.certificateUrl || '',
      certificateFileName: e.certificateFileName || '',
      status: e.status,
      faculties: e.faculties?.length ? e.faculties : [newFaculty()],
      attendees: e.attendees?.length ? e.attendees : [newAttendee()],
    })
    setEditId(e.id)
    setMode(m)
    setShowForm(true)
    setErrors({})
  }

  function openEdit(e: ExternalTraining) { loadRecord(e, 'edit') }
  function openView(e: ExternalTraining) { loadRecord(e, 'view') }

  async function handleSave() {
    const e: Partial<Record<keyof FormData, string>> = {}
    if (!form.topic.trim()) e.topic = 'Topic is required'
    if (!form.trainingDate) e.trainingDate = 'Date of training is required'
    if (form.score && isNaN(parseFloat(form.score))) e.score = 'Score must be a number'
    if (form.passingScore && isNaN(parseFloat(form.passingScore))) e.passingScore = 'Passing score must be a number'
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      const cleanFaculties = (form.faculties || []).filter((f) => f.name?.trim())
      const cleanAttendees = (form.attendees || []).filter((a) => a.name?.trim())
      const payload: Partial<ExternalTraining> = {
        topic: form.topic.trim(),
        trainingDate: form.trainingDate,
        durationHours: form.durationHours ? parseFloat(form.durationHours) : null,
        evaluationMethod: form.evaluationMethod.trim() || null,
        scoringEthos: form.scoringEthos.trim() || null,
        score: form.score ? parseFloat(form.score) : null,
        passingScore: form.passingScore ? parseFloat(form.passingScore) : null,
        effectiveness: form.effectiveness || null,
        evaluatedBy: form.evaluatedBy.trim() || null,
        remarks: form.remarks.trim() || null,
        certificateIssuedBy: form.certificateIssuedBy.trim() || null,
        certificateUrl: form.certificateUrl.trim() || null,
        certificateFileName: form.certificateFileName.trim() || null,
        status: form.status,
        faculties: cleanFaculties,
        attendees: cleanAttendees,
      }
      if (editId) {
        await updateExternalTraining(editId, payload)
        toast.success('External training updated')
      } else {
        await addExternalTraining(payload)
        toast.success('External training recorded')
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
    if (!deleteId) return
    const ok = await confirmDialog.ask({
      title: 'Delete External Training',
      message: 'Are you sure you want to delete this external training record? This action cannot be undone.',
      confirmLabel: 'Delete',
      variant: 'danger',
    })
    if (!ok) { setDeleteId(null); return }
    try {
      await deleteExternalTraining(deleteId)
      toast.success('Deleted')
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete')
    }
    setDeleteId(null)
  }

  function addFaculty() { setForm((f) => ({ ...f, faculties: [...f.faculties, newFaculty()] })) }
  function removeFaculty(i: number) { setForm((f) => ({ ...f, faculties: f.faculties.filter((_, idx) => idx !== i) })) }
  function updateFaculty(i: number, patch: Partial<ExternalTrainingFaculty>) {
    setForm((f) => ({ ...f, faculties: f.faculties.map((x, idx) => idx === i ? { ...x, ...patch } : x) }))
  }
  function addAttendee() { setForm((f) => ({ ...f, attendees: [...f.attendees, newAttendee()] })) }
  function removeAttendee(i: number) { setForm((f) => ({ ...f, attendees: f.attendees.filter((_, idx) => idx !== i) })) }
  function updateAttendee(i: number, patch: Partial<ExternalTrainingAttendee>) {
    setForm((f) => ({ ...f, attendees: f.attendees.map((x, idx) => idx === i ? { ...x, ...patch } : x) }))
  }

  function statsFor(e: ExternalTraining) {
    const total = e.attendees?.length || 0
    const passed = e.attendees?.filter((a) => a.result === 'pass').length || 0
    const failed = e.attendees?.filter((a) => a.result === 'fail').length || 0
    return { total, passed, failed }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">External Training</h1>
        {can('TRAINING_EXTERNAL_CREATE') && (
        <Button onClick={openCreate} size="sm"><Plus className="w-4 h-4 mr-1" />Record External Training</Button>
        )}
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <Input placeholder="Search by topic, faculty, attendee..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
        <div className="w-48">
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} options={[{ value: '', label: 'All Status' }, ...statusOpts]} />
        </div>
      </div>

      <Card>
        <CardHeader>
          <h2 className="text-sm font-semibold flex items-center gap-2"><GraduationCap className="w-4 h-4" />External Training Records ({filtered.length})</h2>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full">
            <thead>
              <tr className="text-left text-xs font-semibold text-text-muted border-b border-border">
                <th className="px-4 py-3">Topic</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Faculty</th>
                <th className="px-4 py-3">Attendees</th>
                <th className="px-4 py-3">Score</th>
                <th className="px-4 py-3">Effectiveness</th>
                <th className="px-4 py-3">Certificate</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-sm text-text-muted">
                    No external training records. Click "Record External Training" to add one.
                  </td>
                </tr>
              )}
              {paged.map((e) => {
                const s = statsFor(e)
                return (
                  <tr key={e.id} className="border-b border-border hover:bg-sidebar-hover/40">
                    <td className="px-4 py-3 text-sm font-medium text-text-primary cursor-pointer" onClick={() => openView(e)}>{e.topic}</td>
                    <td className="px-4 py-3 text-sm text-text-muted whitespace-nowrap">{e.trainingDate}</td>
                    <td className="px-4 py-3 text-sm text-text-muted">
                      {(e.faculties || []).slice(0, 1).map((f) => f.name).join('') || '-'}
                      {(e.faculties?.length || 0) > 1 && <span className="text-text-muted/60 text-xs"> +{e.faculties!.length - 1}</span>}
                    </td>
                    <td className="px-4 py-3 text-sm text-text-muted">
                      <div className="flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /><span>{s.total}</span>{s.passed > 0 && <span className="text-success text-xs">({s.passed} pass)</span>}{s.failed > 0 && <span className="text-error text-xs">({s.failed} fail)</span>}</div>
                    </td>
                    <td className="px-4 py-3 text-sm text-text-muted">{e.score != null ? <><span className="font-medium">{e.score}</span>{e.passingScore != null && <span className="text-xs text-text-muted/70"> / {e.passingScore}</span>}</> : '-'}</td>
                    <td className="px-4 py-3">
                      {e.effectiveness ? <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${effectivenessBadgeMap[e.effectiveness] || 'bg-text-muted/10 text-text-muted'}`}>{e.effectiveness}</span> : <span className="text-text-muted text-xs">-</span>}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {e.certificateUrl ? (
                        <a href={resolveFileUrl(e.certificateUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline text-xs"><Award className="w-3.5 h-3.5" />{e.certificateFileName || 'View'}</a>
                      ) : <span className="text-text-muted text-xs">-</span>}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${statusBadgeMap[e.status] || 'bg-text-muted/10 text-text-muted'}`}>{e.status}</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {can('TRAINING_EXTERNAL_EDIT') && (
                        <button onClick={() => openView(e)} className="p-1.5 rounded hover:bg-sidebar-hover text-text-muted hover:text-text-primary transition-colors" title="View"><Pencil size={14} /></button>
                        )}
                        {can('TRAINING_EXTERNAL_DELETE') && (
                        <button onClick={() => setDeleteId(e.id)} className="p-1.5 rounded hover:bg-sidebar-hover text-red-500 hover:text-red-700 transition-colors" title="Delete"><Trash2 size={14} /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete External Training" footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button onClick={handleDelete} className="bg-error hover:bg-error/90 text-white">Delete</Button></div>}>
        <p className="text-sm text-text-muted">This action cannot be undone.</p>
      </Modal>

      <SlidePanel
        open={showForm}
        onClose={() => { setShowForm(false); setEditId(null) }}
        title={mode === 'view' ? 'View External Training' : editId ? 'Edit External Training' : 'Record External Training'}
        mode={mode === 'view' ? undefined : mode === 'edit' ? 'edit' : 'create'}
        width="full"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => { setShowForm(false); setEditId(null) }}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : editId ? 'Update' : 'Save'}</Button>}
          </div>
        }
      >
        <div className="space-y-4">
          {/* Training Details */}
          <Card>
            <CardHeader><h3 className="text-sm font-semibold flex items-center gap-2"><GraduationCap className="w-4 h-4" />Training Details</h3></CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium mb-1">Topic *</label>
                  <Input value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} disabled={mode === 'view'} placeholder="e.g. AS9100D Lead Auditor Certification" />
                  {errors.topic && <p className="text-error text-xs mt-1">{errors.topic}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1 flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" />Date of Training *</label>
                  <Input type="date" value={form.trainingDate} onChange={(e) => setForm({ ...form, trainingDate: e.target.value })} disabled={mode === 'view'} />
                  {errors.trainingDate && <p className="text-error text-xs mt-1">{errors.trainingDate}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Duration (hours)</label>
                  <Input type="number" step="0.5" value={form.durationHours} onChange={(e) => setForm({ ...form, durationHours: e.target.value })} disabled={mode === 'view'} placeholder="e.g. 24" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Faculties */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <h3 className="text-sm font-semibold flex items-center gap-2"><User className="w-4 h-4" />Faculties ({form.faculties.length})</h3>
              {mode !== 'view' && <Button size="sm" variant="secondary" onClick={addFaculty}><Plus className="w-3.5 h-3.5 mr-1" />Add Faculty</Button>}
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {form.faculties.map((f, i) => (
                  <div key={i} className="p-3 border border-border rounded-lg bg-surface-muted/30 space-y-2">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                      <div className="md:col-span-4">
                        <label className="block text-[10px] font-medium text-text-muted mb-0.5">Faculty Name *</label>
                        <Input value={f.name} onChange={(e) => updateFaculty(i, { name: e.target.value })} disabled={mode === 'view'} placeholder="Faculty name" className="text-xs" />
                      </div>
                      <div className="md:col-span-3">
                        <label className="block text-[10px] font-medium text-text-muted mb-0.5">Organization (institute / company)</label>
                        <Input value={f.organization || ''} onChange={(e) => updateFaculty(i, { organization: e.target.value })} disabled={mode === 'view'} placeholder="e.g. TÜV SÜD South Asia" className="text-xs" />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-[10px] font-medium text-text-muted mb-0.5">Designation</label>
                        <Input value={f.designation || ''} onChange={(e) => updateFaculty(i, { designation: e.target.value })} disabled={mode === 'view'} placeholder="Title" className="text-xs" />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-[10px] font-medium text-text-muted mb-0.5">Email</label>
                        <Input value={f.email || ''} onChange={(e) => updateFaculty(i, { email: e.target.value })} disabled={mode === 'view'} placeholder="email" className="text-xs" />
                      </div>
                      <div className="md:col-span-1 flex items-end">
                        {mode !== 'view' && <button type="button" onClick={() => removeFaculty(i)} className="p-2 text-red-500 hover:text-red-700 hover:bg-error/10 rounded transition-colors" title="Remove"><X className="w-3.5 h-3.5" /></button>}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                      <div className="md:col-span-4">
                        <label className="block text-[10px] font-medium text-text-muted mb-0.5">Contact (phone)</label>
                        <Input value={f.contact || ''} onChange={(e) => updateFaculty(i, { contact: e.target.value })} disabled={mode === 'view'} placeholder="phone" className="text-xs" />
                      </div>
                    </div>
                  </div>
                ))}
                {form.faculties.length === 0 && <p className="text-xs text-text-muted italic">No faculty added. Click "Add Faculty" to add one.</p>}
              </div>
            </CardContent>
          </Card>

          {/* Attendees */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <h3 className="text-sm font-semibold flex items-center gap-2"><Users className="w-4 h-4" />Attendees ({form.attendees.length})</h3>
              {mode !== 'view' && form.attendees.length === 0 && <Button size="sm" variant="secondary" onClick={addAttendee}><Plus className="w-3.5 h-3.5 mr-1" />Add Attendees</Button>}
            </CardHeader>
            <CardContent>
              {mode !== 'view' ? (
                <MultiSearchSelect
                  options={userOpts}
                  value={form.attendees.map((a) => a.userId).filter(Boolean) as string[]}
                  onChange={(selectedIds) => {
                    const next: ExternalTrainingAttendee[] = selectedIds.map((id) => {
                      const existing = form.attendees.find((a) => a.userId === id)
                      if (existing) return existing
                      const u = userOpts.find((o) => o.value === id)
                      return {
                        userId: id,
                        employeeCode: u?.meta?.employeeCode || null,
                        name: u?.meta ? `${u.meta.firstName || ''} ${u.meta.lastName || ''}`.trim() : '',
                        department: u?.meta?.department?.name || null,
                        designation: u?.meta?.role?.name || null,
                        email: u?.meta?.email || null,
                      }
                    })
                    setForm((f) => ({ ...f, attendees: next }))
                  }}
                  placeholder="Pick employees who attended the training..."
                  searchPlaceholder="Search by name, code, or email..."
                  disabled={false}
                />
              ) : (
                <p className="text-xs text-text-muted">Click a record to view attendees.</p>
              )}

              {form.attendees.length > 0 && (
                <div className="space-y-2 mt-3">
                  <div className="text-[10px] font-medium text-text-muted uppercase tracking-wide">Per-attendee score & result</div>
                  {form.attendees.map((a, i) => (
                    <div key={a.userId || i} className="grid grid-cols-1 md:grid-cols-12 gap-2 p-2 border border-border rounded-lg bg-surface-muted/30">
                      <div className="md:col-span-3">
                        <label className="block text-[10px] font-medium text-text-muted mb-0.5">Name</label>
                        <Input value={a.name} onChange={(e) => updateAttendee(i, { name: e.target.value })} disabled={mode === 'view'} placeholder="Employee name" className="text-xs" />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-[10px] font-medium text-text-muted mb-0.5">Department</label>
                        <Input value={a.department || ''} onChange={(e) => updateAttendee(i, { department: e.target.value })} disabled={mode === 'view'} placeholder="Dept" className="text-xs" />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-[10px] font-medium text-text-muted mb-0.5">Designation</label>
                        <Input value={a.designation || ''} onChange={(e) => updateAttendee(i, { designation: e.target.value })} disabled={mode === 'view'} placeholder="Role" className="text-xs" />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-[10px] font-medium text-text-muted mb-0.5">Score</label>
                        <Input type="number" step="0.01" value={a.score ?? ''} onChange={(e) => updateAttendee(i, { score: e.target.value ? parseFloat(e.target.value) : undefined })} disabled={mode === 'view'} placeholder="0-100" className="text-xs" />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-[10px] font-medium text-text-muted mb-0.5">Result</label>
                        <select disabled={mode === 'view'} value={a.result || ''} onChange={(e) => updateAttendee(i, { result: e.target.value as any })} className="w-full rounded-lg border border-border bg-surface px-2 py-1.5 text-xs">
                          <option value="">-</option>
                          <option value="pass">Pass</option>
                          <option value="fail">Fail</option>
                          <option value="absent">Absent</option>
                        </select>
                      </div>
                      {mode !== 'view' && (
                        <div className="md:col-span-1 flex items-end justify-end">
                          <button type="button" onClick={() => removeAttendee(i)} className="p-2 text-red-500 hover:text-red-700 hover:bg-error/10 rounded transition-colors" title="Remove"><X className="w-3.5 h-3.5" /></button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Evaluation */}
          <Card>
            <CardHeader><h3 className="text-sm font-semibold flex items-center gap-2"><FileText className="w-4 h-4" />Evaluation & Scoring</h3></CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium mb-1">Evaluation Method</label>
                  <Input value={form.evaluationMethod} onChange={(e) => setForm({ ...form, evaluationMethod: e.target.value })} disabled={mode === 'view'} placeholder="e.g. Written exam + Practical assessment" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium mb-1">Scoring Ethos</label>
                  <textarea className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-surface" rows={2} value={form.scoringEthos} onChange={(e) => setForm({ ...form, scoringEthos: e.target.value })} disabled={mode === 'view'} placeholder="e.g. 70% written, 30% practical; pass mark 70%" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Average Score</label>
                  <Input type="number" step="0.01" value={form.score} onChange={(e) => setForm({ ...form, score: e.target.value })} disabled={mode === 'view'} placeholder="0-100" />
                  {errors.score && <p className="text-error text-xs mt-1">{errors.score}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Passing Score</label>
                  <Input type="number" step="0.01" value={form.passingScore} onChange={(e) => setForm({ ...form, passingScore: e.target.value })} disabled={mode === 'view'} placeholder="e.g. 70" />
                  {errors.passingScore && <p className="text-error text-xs mt-1">{errors.passingScore}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Effectiveness</label>
                  <Select value={form.effectiveness} onChange={(e) => setForm({ ...form, effectiveness: e.target.value as any })} options={[{ value: '', label: '-' }, ...effectivenessOpts]} disabled={mode === 'view'} />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Status</label>
                  <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as any })} options={statusOpts} disabled={mode === 'view'} />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium mb-1">Evaluated By</label>
                  <Input value={form.evaluatedBy} onChange={(e) => setForm({ ...form, evaluatedBy: e.target.value })} disabled={mode === 'view'} placeholder="Name of evaluator" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium mb-1">Remarks</label>
                  <textarea className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-surface" rows={2} value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} disabled={mode === 'view'} placeholder="Any additional notes..." />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Certificate */}
          <Card>
            <CardHeader><h3 className="text-sm font-semibold flex items-center gap-2"><Award className="w-4 h-4" />Certificate</h3></CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Certificate Issued By</label>
                  <Input value={form.certificateIssuedBy} onChange={(e) => setForm({ ...form, certificateIssuedBy: e.target.value })} disabled={mode === 'view'} placeholder="e.g. TÜV SÜD South Asia" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Certificate URL</label>
                  <Input value={form.certificateUrl} onChange={(e) => setForm({ ...form, certificateUrl: e.target.value })} disabled={mode === 'view'} placeholder="https://... (link to uploaded cert)" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium mb-1">Certificate File Name</label>
                  <Input value={form.certificateFileName} onChange={(e) => setForm({ ...form, certificateFileName: e.target.value })} disabled={mode === 'view'} placeholder="e.g. AS9100D-Sarah-Cert.pdf" />
                  {form.certificateUrl && (
                    <p className="text-xs text-text-muted mt-1 flex items-center gap-1">
                      <ExternalLink className="w-3 h-3" />
                      <a href={resolveFileUrl(form.certificateUrl)} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">View certificate</a>
                    </p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </SlidePanel>
    </div>
  )
}