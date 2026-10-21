'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { useTrainingStore } from '@/store/trainingStore'
import { useAuthStore } from '@/store/authStore'
import { getTrainingAssignment, startTrainingAssignment, selfUpdateTrainingRecord } from '@/lib/api'
import type { TrainingAssignment, TrainingRecord } from '@/types'
import { Play, ChevronDown, ChevronUp, CheckCircle2, Circle, Clock, FileText, Award, CalendarClock, ClipboardCheck } from 'lucide-react'
import { toast } from '@/components/ui/Toast'

const statusFilterOpts = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
]

function statusBadge(status: string): string {
  if (status === 'completed') return 'bg-success/10 text-success'
  if (status === 'in_progress') return 'bg-primary/10 text-primary'
  return 'bg-text-muted/10 text-text-muted'
}

function progressColor(pct: number): string {
  if (pct >= 100) return 'bg-success'
  if (pct >= 50) return 'bg-primary'
  return 'bg-warning'
}

function fmt(ts?: string | null): string {
  if (!ts) return ''
  return new Date(ts).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function fmtTime(ts?: string | null): string {
  if (!ts) return ''
  return new Date(ts).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

interface TimelineEntry {
  key: string
  icon: 'assigned' | 'started' | 'item' | 'completed' | 'due'
  title: string
  subtitle: string
}

function isOverdue(a: TrainingAssignment): boolean {
  if (!a.dueDate || a.status === 'completed') return false
  const due = new Date(a.dueDate)
  due.setHours(23, 59, 59, 999)
  return due.getTime() < Date.now()
}

function errMsg(err: unknown, fallback: string): string {
  const e = err as { response?: { data?: { message?: string } }; message?: string }
  return e?.response?.data?.message || e?.message || fallback
}

export default function MyTrainingsPage() {
  const user = useAuthStore((s) => s.user)
  const { assignments, fetchAssignments } = useTrainingStore()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<TrainingAssignment | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [scoreInputs, setScoreInputs] = useState<Record<string, string>>({})

  useEffect(() => { fetchAssignments() }, [fetchAssignments])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return assignments.filter((a) => {
      if (statusFilter && a.status !== statusFilter) return false
      if (!q) return true
      return (
        a.assignmentId.toLowerCase().includes(q) ||
        (a.trainingPlan?.name || '').toLowerCase().includes(q) ||
        (a.trainingItem?.name || '').toLowerCase().includes(q)
      )
    })
  }, [assignments, search, statusFilter])

  const stats = useMemo(() => ({
    total: assignments.length,
    pending: assignments.filter((a) => a.status === 'pending').length,
    inProgress: assignments.filter((a) => a.status === 'in_progress').length,
    completed: assignments.filter((a) => a.status === 'completed').length,
    overdue: assignments.filter(isOverdue).length,
  }), [assignments])

  function nameOf(a: TrainingAssignment): string {
    return a.trainingPlan?.name || a.trainingItem?.name || 'Training'
  }

  async function handleStart(a: TrainingAssignment) {
    setBusyId(a.id)
    try {
      await startTrainingAssignment(a.id)
      toast.success('Training started — good luck!')
      await fetchAssignments()
      if (detailOpen && detail?.id === a.id) await openDetail(a.id)
    } catch (err) {
      toast.error(errMsg(err, 'Could not start training'))
    } finally {
      setBusyId(null)
    }
  }

  async function openDetail(id: string) {
    setLoadingDetail(true)
    try {
      const full = await getTrainingAssignment(id)
      setDetail(full)
      setDetailOpen(true)
    } catch {
      toast.error('Could not load training details')
    } finally {
      setLoadingDetail(false)
    }
  }

  async function handleRecordAction(record: TrainingRecord, payload: Partial<TrainingRecord>, successMsg?: string) {
    setBusyId(record.id)
    try {
      await selfUpdateTrainingRecord(record.id, payload)
      if (successMsg) toast.success(successMsg)
      await fetchAssignments()
      if (detail) {
        const full = await getTrainingAssignment(detail.id)
        setDetail(full)
        if (full.status === 'completed' && detail.status !== 'completed') {
          toast.success('All items completed — training finished!')
        }
      }
    } catch (err) {
      toast.error(errMsg(err, 'Update failed'))
    } finally {
      setBusyId(null)
    }
  }

  const timeline: TimelineEntry[] = useMemo(() => {
    if (!detail) return []
    const entries: TimelineEntry[] = []
    entries.push({
      key: 'assigned',
      icon: 'assigned',
      title: 'Assigned',
      subtitle: `${fmtTime(detail.createdAt)}${detail.assignedByName ? ` · by ${detail.assignedByName}` : ''}`,
    })
    if (detail.startedAt) {
      entries.push({ key: 'started', icon: 'started', title: 'Started', subtitle: fmtTime(detail.startedAt) })
    }
    ;[...(detail.records || [])]
      .filter((r) => r.completedAt)
      .sort((a, b) => new Date(a.completedAt!).getTime() - new Date(b.completedAt!).getTime())
      .forEach((r) => {
        entries.push({
          key: `rec-${r.id}`,
          icon: 'item',
          title: `${r.trainingItem?.name || 'Item'} completed`,
          subtitle: `${fmtTime(r.completedAt)}${r.score != null ? ` · score ${r.score}%` : ''}`,
        })
      })
    if (detail.completedAt) {
      entries.push({ key: 'completed', icon: 'completed', title: 'Training completed', subtitle: fmtTime(detail.completedAt) })
    }
    if (detail.dueDate) {
      entries.push({
        key: 'due',
        icon: 'due',
        title: `Due ${isOverdue(detail) ? '(overdue)' : ''}`,
        subtitle: fmt(detail.dueDate),
      })
    }
    return entries
  }, [detail])

  const timelineIcon: Record<TimelineEntry['icon'], React.ReactNode> = {
    assigned: <Circle className="w-4 h-4 text-primary" />,
    started: <Play className="w-4 h-4 text-primary" />,
    item: <CheckCircle2 className="w-4 h-4 text-success" />,
    completed: <Award className="w-4 h-4 text-success" />,
    due: <CalendarClock className="w-4 h-4 text-warning" />,
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg sm:text-2xl font-bold">My Trainings</h1>
          <p className="text-xs sm:text-sm text-text-muted">Trainings assigned to {user?.firstName || 'you'} — start, complete, and track your progress.</p>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-4">
        {[
          { label: 'Total', count: stats.total },
          { label: 'Pending', count: stats.pending },
          { label: 'In Progress', count: stats.inProgress },
          { label: 'Completed', count: stats.completed },
          { label: 'Overdue', count: stats.overdue },
        ].map((s) => (
          <Card key={s.label} className="p-2 sm:p-3 text-center">
            <div className="text-lg sm:text-2xl font-bold">{s.count}</div>
            <div className="text-[10px] sm:text-xs text-text-muted">{s.label}</div>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-4">
        <Input placeholder="Search trainings..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full sm:max-w-sm" />
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} options={statusFilterOpts} className="w-36 sm:w-40" />
        <span className="text-xs sm:text-sm text-text-muted">{filtered.length} training{filtered.length === 1 ? '' : 's'}</span>
      </div>

      {/* Assignment cards */}
      {filtered.length === 0 ? (
        <Card className="p-6 sm:p-12 text-center text-text-muted">
          <ClipboardCheckEmpty />
          <p className="mt-2 text-xs sm:text-sm">No trainings assigned yet{statusFilter || search ? ' matching your filters' : ''}.</p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
          {filtered.map((a) => {
            const expanded = expandedId === a.id
            const overdue = isOverdue(a)
            const records = a.records || []
            const completedRecords = records.filter((r) => r.status === 'completed').length
            return (
              <Card key={a.id} className="p-3 sm:p-4 flex flex-col gap-2 sm:gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold leading-tight text-sm sm:text-base">{nameOf(a)}</div>
                    <div className="text-[11px] sm:text-xs font-mono text-text-muted mt-0.5">{a.assignmentId}</div>
                  </div>
                  <span className={`inline-flex items-center px-2 py-1 rounded-full text-[11px] sm:text-xs font-medium whitespace-nowrap ${statusBadge(a.status)}`}>
                    {overdue ? 'overdue' : a.status.replace('_', ' ')}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex-1 h-2 bg-surface-tertiary rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${progressColor(a.progressPercent)}`} style={{ width: `${Math.min(a.progressPercent, 100)}%` }} />
                  </div>
                  <span className="text-xs text-text-muted">{a.progressPercent}%</span>
                </div>

                <div className="flex items-center justify-between text-xs text-text-muted">
                  <span>{records.length > 0 ? `${completedRecords}/${records.length} items` : '—'}</span>
                  <span className={overdue ? 'text-error font-medium' : ''}>
                    {a.dueDate ? `Due ${fmt(a.dueDate)}` : 'No due date'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {a.status === 'pending' && (
                    <Button size="sm" onClick={() => handleStart(a)} disabled={busyId === a.id}>
                      <Play className="w-4 h-4 mr-1" /> Start Training
                    </Button>
                  )}
                  {a.status === 'in_progress' && (
                    <Button size="sm" variant="secondary" onClick={() => openDetail(a.id)} disabled={loadingDetail}>
                      Continue <ChevronDown className="w-4 h-4 ml-1" />
                    </Button>
                  )}
                  {a.status === 'completed' && (
                    <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs text-success font-medium">
                      <CheckCircle2 className="w-4 h-4" /> Completed{a.completedAt ? ` ${fmt(a.completedAt)}` : ''}
                    </span>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setExpandedId(expanded ? null : a.id)}>
                    Timeline {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => openDetail(a.id)} disabled={loadingDetail}>Details</Button>
                </div>

                {expanded && (
                  <div className="border-t border-border pt-3 space-y-2">
                    <div className="text-[11px] sm:text-xs font-medium text-text-muted uppercase">Timeline</div>
                    <ol className="space-y-2">
                      {timelineFor(a).map((e) => (
                        <li key={e.key} className="flex items-start gap-2 text-xs sm:text-sm">
                          <span className="mt-0.5 shrink-0">{shortIcon(e.icon)}</span>
                          <span>
                            <span className="font-medium">{e.title}</span>
                            <span className="block text-[11px] sm:text-xs text-text-muted">{e.subtitle}</span>
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}

      {/* Detail panel */}
      <SlidePanel open={detailOpen} onClose={() => { setDetailOpen(false); setDetail(null) }} title={detail ? nameOf(detail) : 'Training'} width="lg">
        {detail && (
          <div className="space-y-4 sm:space-y-5">
            {/* Header info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 text-xs sm:text-sm">
              <div><span className="text-text-muted">Assignment:</span> <span className="font-mono">{detail.assignmentId}</span></div>
              <div><span className="text-text-muted">Status:</span> {isOverdue(detail) ? 'overdue' : detail.status.replace('_', ' ')}</div>
              <div><span className="text-text-muted">Due:</span> {fmt(detail.dueDate) || '—'}</div>
              <div><span className="text-text-muted">Progress:</span> {detail.progressPercent}%</div>
            </div>

            {detail.status === 'pending' && (
              <Button onClick={() => handleStart(detail)} disabled={busyId === detail.id}>
                <Play className="w-4 h-4 mr-1" /> Start Training
              </Button>
            )}

            {/* Items / records */}
            <div>
              <div className="text-[11px] sm:text-xs font-medium text-text-muted uppercase mb-2">Training Items ({(detail.records || []).length})</div>
              <div className="space-y-2 sm:space-y-3">
                {(detail.records || []).map((r) => (
                  <div key={r.id} className="border border-border rounded-lg p-2 sm:p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-medium">{r.trainingItem?.name || 'Item'}</div>
                        <div className="text-[11px] sm:text-xs text-text-muted">
                          {r.status.replace('_', ' ')}
                          {r.score != null ? ` · score ${r.score}%` : ''}
                          {r.completedAt ? ` · done ${fmt(r.completedAt)}` : ''}
                        </div>
                      </div>
                      <span className={`inline-flex items-center px-2 py-1 rounded-full text-[11px] sm:text-xs font-medium whitespace-nowrap ${statusBadge(r.status)}`}>
                        {r.status.replace('_', ' ')}
                      </span>
                    </div>

                    {/* Learning material actions */}
                    <div className="flex flex-wrap items-center gap-2 mt-2">
                      {r.trainingItem?.documentUrl && !r.documentViewed && (
                        <Button size="sm" variant="secondary" disabled={busyId === r.id}
                          onClick={() => handleRecordAction(r, { documentViewed: true }, 'Document marked as viewed')}>
                          <FileText className="w-4 h-4 mr-1" /> Mark Document Viewed
                        </Button>
                      )}
                      {r.trainingItem?.documentUrl && r.documentViewed && (
                        <span className="inline-flex items-center gap-1 text-xs text-success"><FileText className="w-3.5 h-3.5" /> Document viewed</span>
                      )}
                      {r.trainingItem?.documentUrl && (
                        <a href={r.trainingItem.documentUrl} target="_blank" rel="noreferrer" className="text-xs text-primary underline">
                          Open document
                        </a>
                      )}
                      {r.trainingItem?.videoUrl && (
                        <a href={r.trainingItem.videoUrl} target="_blank" rel="noreferrer" className="text-xs text-primary underline">
                          {r.videoWatched ? 'Rewatch video' : 'Watch video'}
                        </a>
                      )}
                    </div>

                    {/* Complete action */}
                    {r.status !== 'completed' && (
                      <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-border/60">
                        <Input
                          type="number" min={0} max={100}
                          placeholder="Score 0-100"
                          value={scoreInputs[r.id] ?? ''}
                          onChange={(e) => setScoreInputs((s) => ({ ...s, [r.id]: e.target.value }))}
                          className="w-32 sm:w-36"
                        />
                        <Button size="sm" disabled={busyId === r.id}
                          onClick={() => {
                            const raw = scoreInputs[r.id]
                            const parsed = raw !== undefined && raw !== '' ? Math.max(0, Math.min(100, parseInt(raw, 10))) : undefined
                            const payload: Partial<TrainingRecord> = { status: 'completed', documentViewed: true }
                            if (parsed !== undefined && !Number.isNaN(parsed)) payload.score = parsed
                            handleRecordAction(r, payload, 'Item completed')
                          }}>
                          <CheckCircle2 className="w-4 h-4 mr-1" /> Mark Completed
                        </Button>
                        {r.status === 'not_started' && (
                          <Button size="sm" variant="secondary" disabled={busyId === r.id}
                            onClick={() => handleRecordAction(r, { status: 'in_progress' })}>
                            Start Item
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
                {(detail.records || []).length === 0 && (
                  <p className="text-sm text-text-muted">No individual items — just mark the assignment started, then complete it.</p>
                )}
              </div>

              {(detail.records || []).length > 0 && detail.status !== 'completed' && (
                <p className="text-xs text-text-muted mt-2">
                  <Clock className="w-3.5 h-3.5 inline mr-1" />
                  Completing all {detail.records.length} item(s) automatically completes this training ({detail.records.filter((r) => r.status === 'completed').length}/{detail.records.length} done).
                </p>
              )}
            </div>

            {/* Timeline */}
            <div>
              <div className="text-[11px] sm:text-xs font-medium text-text-muted uppercase mb-2">Timeline</div>
              <ol className="relative border-l border-border ml-2 space-y-3 sm:space-y-4">
                {timeline.map((e) => (
                  <li key={e.key} className="ml-4">
                    <span className="absolute -left-[9px] mt-0.5 bg-surface">{timelineIcon[e.icon]}</span>
                    <div className="text-xs sm:text-sm font-medium leading-tight">{e.title}</div>
                    <div className="text-[11px] sm:text-xs text-text-muted">{e.subtitle}</div>
                  </li>
                ))}
              </ol>
            </div>

            <div className="flex justify-end pt-2">
              <Button variant="secondary" onClick={() => { setDetailOpen(false); setDetail(null) }}>Close</Button>
            </div>
          </div>
        )}
      </SlidePanel>
    </div>
  )
}

function ClipboardCheckEmpty() {
  return <ClipboardCheck className="w-10 h-10 mx-auto opacity-40" />
}

function shortIcon(icon: TimelineEntry['icon']) {
  if (icon === 'completed') return <Award className="w-4 h-4 text-success" />
  if (icon === 'started') return <Play className="w-4 h-4 text-primary" />
  if (icon === 'item') return <CheckCircle2 className="w-4 h-4 text-success" />
  if (icon === 'due') return <CalendarClock className="w-4 h-4 text-warning" />
  return <Circle className="w-4 h-4 text-primary" />
}

function timelineFor(a: TrainingAssignment): TimelineEntry[] {
  const entries: TimelineEntry[] = [{
    key: 'assigned',
    icon: 'assigned',
    title: 'Assigned',
    subtitle: `${fmtTime(a.createdAt)}${a.assignedByName ? ` · by ${a.assignedByName}` : ''}`,
  }]
  if (a.startedAt) entries.push({ key: 'started', icon: 'started', title: 'Started', subtitle: fmtTime(a.startedAt) })
  if (a.completedAt) entries.push({ key: 'completed', icon: 'completed', title: 'Training completed', subtitle: fmtTime(a.completedAt) })
  if (a.dueDate) entries.push({ key: 'due', icon: 'due', title: `Due${isOverdue(a) ? ' (overdue)' : ''}`, subtitle: fmt(a.dueDate) })
  return entries
}
