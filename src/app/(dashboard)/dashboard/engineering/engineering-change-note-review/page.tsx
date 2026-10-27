'use client'

import { useState, useEffect, Fragment } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useAuthStore } from '@/store/authStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Eye, ChevronDown, ChevronRight, CheckCircle2, Check } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { toast } from '@/components/ui/Toast'
import type { EngineeringChangeNote, EngineeringChangeAction } from '@/types'

const actionStatusStyles: Record<string, string> = {
  'Completed': 'bg-success/10 text-success',
  'In Progress': 'bg-amber-500/10 text-amber-600',
  'Pending': 'bg-text-muted/10 text-text-muted',
}

type ActionStatus = 'Overdue' | 'Due Today' | 'Pending' | 'On Time' | 'Completed Late'

function getActionStatus(action: { targetDate: string | null; status?: string | null; completedAt?: string | null }): ActionStatus {
  const { targetDate } = action
  if (!targetDate) return 'Pending'
  const target = new Date(targetDate + 'T00:00:00')
  if (action.status === 'Completed') {
    if (!action.completedAt) return 'On Time'
    const done = new Date(action.completedAt)
    const doneDay = new Date(done.getFullYear(), done.getMonth(), done.getDate())
    return doneDay <= target ? 'On Time' : 'Completed Late'
  }
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  if (target < today) return 'Overdue'
  if (target.getTime() === today.getTime()) return 'Due Today'
  return 'Pending'
}

const statusStyles: Record<ActionStatus, string> = {
  'Overdue': 'bg-error/10 text-error',
  'Due Today': 'bg-amber-500/10 text-amber-600',
  'Pending': 'bg-primary/10 text-primary',
  'On Time': 'bg-success/10 text-success',
  'Completed Late': 'bg-error/10 text-error',
}

type EcnStatus = 'Overdue' | 'Due Today' | 'Pending' | 'No Actions' | 'Completed'

function getEcnStatus(actions: { targetDate: string | null; status?: string | null; completedAt?: string | null }[]): EcnStatus {
  if (!actions || actions.length === 0) return 'No Actions'
  if (actions.every((a) => a.status === 'Completed')) return 'Completed'
  const open = actions.filter((a) => a.status !== 'Completed')
  if (open.some((a) => getActionStatus(a) === 'Overdue')) return 'Overdue'
  if (open.some((a) => getActionStatus(a) === 'Due Today')) return 'Due Today'
  return 'Pending'
}

const ecnStatusStyles: Record<EcnStatus, string> = {
  'Overdue': 'bg-error/10 text-error',
  'Due Today': 'bg-amber-500/10 text-amber-600',
  'Pending': 'bg-primary/10 text-primary',
  'No Actions': 'bg-text-muted/10 text-text-muted',
  'Completed': 'bg-success/10 text-success',
}

const approvalStyles: Record<string, string> = {
  'Approved': 'bg-success/10 text-success',
  'Pending': 'bg-primary/10 text-primary',
}

function getActionSequence(actions: EngineeringChangeAction[], actionId: string) {
  const idx = actions.findIndex((x) => x.id === actionId)
  const previousIncomplete = actions.slice(0, idx).some((x) => x.status !== 'Completed')
  return { index: idx, previousIncomplete }
}

export default function EngineeringChangeNoteReviewPage() {
  const { getName } = useFeatureNames()
  const { ecns, fetchEcns, approveECN, updateECNActionStatus } = useEngineeringStore()
  const { user } = useAuthStore()
  const isAdmin = user?.roleSlug === 'system-admin' || user?.role?.slug === 'system-admin' || (user?.permissions || []).includes('ALL_ACCESS') || (user?.permissions || []).includes('SYSTEM_ADMIN')
  const canApprove = ((user?.permissions?.includes('ECN_APPROVE')) ?? false) || isAdmin
  useEffect(() => { fetchEcns() }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [reviewItem, setReviewItem] = useState<EngineeringChangeNote | null>(null)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set())
  const [approving, setApproving] = useState<string | null>(null)
  const [busyActionId, setBusyActionId] = useState<string | null>(null)

  const filtered = ecns
    .filter((e) => inDateRange(e.date, dateFrom || fyStart, dateTo || fyEnd))
    .filter((e) => {
      if (!search) return true
      const q = search.toLowerCase()
      return e.ecnNo.toLowerCase().includes(q) ||
        (e.productNo || '').toLowerCase().includes(q) ||
        (e.name || '').toLowerCase().includes(q) ||
        (e.ecnDetails || '').toLowerCase().includes(q)
    })
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())

  function toggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  const liveReviewItem = reviewItem ? ecns.find((e) => e.id === reviewItem.id) || reviewItem : null

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Engineering / Planning</span><span>/</span><span className="text-text-primary font-medium">{getName('ecn_review')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('ecn_review')}</h1><p className="text-sm text-text-muted mt-0.5">Review ECNs and their action status against target dates</p></div>
            <span className="inline-flex items-center rounded-full bg-primary/10 text-primary px-3 py-1 text-xs font-medium">{filtered.length} ECN{filtered.length !== 1 && 's'}</span>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search ECNs..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo('') }}
            count={filtered.length}
          />

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching ECNs found' : 'No ECNs yet. Create an ECN in Engineering Change Note first.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">ECN No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Reason for Change</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Approval</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Action Status</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Review</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => {
                    const status = getEcnStatus(item.actions || [])
                    const approved = item.approvalStatus === 'Approved'
                    const actions = item.actions || []
                    const allCompleted = actions.length > 0 && actions.every((a) => a.status === 'Completed')
                    return (
                      <Fragment key={item.id}>
                        <tr onClick={() => toggleExpand(item.id)} className={`transition-colors cursor-pointer ${expandedIds.has(item.id) ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`}>
                          <td className="px-3 py-2">
                            {expandedIds.has(item.id) ? <ChevronDown className="w-3.5 h-3.5 text-text-muted" /> : <ChevronRight className="w-3.5 h-3.5 text-text-muted" />}
                          </td>
                          <td className="px-3 py-2 text-text-primary font-medium">{item.ecnNo}</td>
                          <td className="px-3 py-2 text-text-muted">{item.date || '-'}</td>
                          <td className="px-3 py-2 text-text-primary">{item.productNo || '-'}</td>
                          <td className="px-3 py-2 text-text-muted">{item.name || '-'}</td>
                          <td className="px-3 py-2 text-text-muted">{item.revision || '-'}</td>
                          <td className="px-3 py-2 text-text-muted max-w-[200px] truncate" title={item.ecnDetails || ''}>{item.ecnDetails || '-'}</td>
                          <td className="px-3 py-2">
                            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${approvalStyles[item.approvalStatus || 'Pending']}`}>
                              {approved ? <CheckCircle2 className="w-3 h-3 mr-1" /> : null}{approved ? 'Approved' : 'Pending Approval'}
                            </span>
                          </td>
                          <td className="px-3 py-2">
                            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${ecnStatusStyles[status]}`}>{status}</span>
                          </td>
                          <td className="px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-2">
                              <Button size="sm" variant="secondary" onClick={() => setReviewItem(item)}><Eye className="w-3.5 h-3.5 mr-1" />Review</Button>
                              {!approved && canApprove && (
                                <Button
                                  size="sm"
                                  disabled={approving === item.id || !allCompleted}
                                  title={allCompleted ? 'Approve this ECN' : 'Approve once all actions are completed'}
                                  onClick={async () => {
                                    setApproving(item.id)
                                    try {
                                      await approveECN(item.id)
                                      toast.success('ECN approved')
                                    } catch (err: any) {
                                      toast.error(err?.response?.data?.message || err?.message || 'Failed to approve ECN')
                                    } finally {
                                      setApproving(null)
                                    }
                                  }}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 mr-1" />{approving === item.id ? 'Approving...' : 'Approve'}
                                </Button>
                              )}
                            </div>
                            {!approved && canApprove && !allCompleted && actions.length > 0 && (
                              <p className="text-[10px] text-amber-600 mt-1">
                                {actions.filter((a) => a.status !== 'Completed').length} action{actions.filter((a) => a.status !== 'Completed').length !== 1 && 's'} pending - approve after all actions are completed
                              </p>
                            )}
                          </td>
                        </tr>
                        {expandedIds.has(item.id) && (
                          <tr>
                            <td colSpan={10} className="px-6 py-3 bg-surface-muted">
                              {actions.length === 0 ? (
                                <p className="text-xs text-text-muted py-1">No actions assigned.</p>
                              ) : (
                                <table className="w-full text-xs border border-border rounded-lg overflow-hidden">
                                  <thead><tr className="border-b border-border bg-surface">
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Action</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Assigned To</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Target Date</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Target Status</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Action Status</th>
                                    <th className="px-3 py-2 text-right font-medium text-text-muted">Take Action</th>
                                  </tr></thead>
                                  <tbody className="divide-y divide-border">
                                    {actions.map((a) => {
                                      const s = getActionStatus(a)
                                      const isAssigned = user ? a.employeeId === user.id : false
                                      const { previousIncomplete } = getActionSequence(actions, a.id)
                                      const canComplete = (isAssigned || isAdmin) && a.status !== 'Completed' && (!previousIncomplete || isAdmin)
                                      return (
                                        <tr key={a.id} className="hover:bg-sidebar-hover transition-colors">
                                          <td className="px-3 py-2 text-text-primary whitespace-pre-wrap">{a.action}</td>
                                          <td className="px-3 py-2 text-text-muted">
                                            {a.employeeName || 'N/A'}
                                            {(a.employeeDepartment || a.employeeRole) ? ` (${[a.employeeDepartment, a.employeeRole].filter(Boolean).join(' - ')})` : ''}
                                          </td>
                                          <td className="px-3 py-2 text-text-muted">{a.targetDate || '-'}</td>
                                          <td className="px-3 py-2">
                                            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${statusStyles[s]}`}>{s}</span>
                                          </td>
                                          <td className="px-3 py-2">
                                            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${actionStatusStyles[a.status || 'Pending']}`}>
                                              {a.status || 'Pending'}
                                            </span>
                                            {a.status === 'Completed' && a.completedAt && (
                                              <p className="text-[10px] text-text-muted mt-0.5">
                                                Completed by {a.completedBy || a.employeeName || 'assigned employee'} on{' '}
                                                {new Date(a.completedAt).toLocaleDateString()} at{' '}
                                                {new Date(a.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                              </p>
                                            )}
                                          </td>
                                          <td className="px-3 py-2 text-right">
                                            {a.status === 'Completed' ? (
                                              <span className="inline-flex items-center gap-1 text-[11px] text-success font-medium"><Check className="w-3.5 h-3.5" />Done</span>
                                            ) : (
                                              <div className="flex items-center justify-end gap-1.5">
                                                <Button
                                                  size="sm"
                                                  variant="secondary"
                                                  title="View full ECN details"
                                                  onClick={() => setReviewItem(item)}
                                                ><Eye className="w-3.5 h-3.5 mr-1" />View</Button>
                                                <Button
                                                  size="sm"
                                                  disabled={busyActionId === a.id || !canComplete}
                                                  title={!isAssigned && !isAdmin ? 'Only the assigned employee can complete this action' : previousIncomplete && !isAdmin ? 'Complete previous actions first' : 'Mark this action as completed'}
                                                  onClick={async () => {
                                                    setBusyActionId(a.id)
                                                    try {
                                                      await updateECNActionStatus(item.id, a.id, 'Completed')
                                                      toast.success('Action completed')
                                                    } catch (err: any) {
                                                      toast.error(err?.response?.data?.message || err?.message || 'Failed to complete action')
                                                    } finally {
                                                      setBusyActionId(null)
                                                    }
                                                  }}
                                                >
                                                  <Check className="w-3.5 h-3.5 mr-1" />{busyActionId === a.id ? 'Completing...' : 'Complete'}
                                                </Button>
                                              </div>
                                            )}
                                            {!isAssigned && !isAdmin && a.status !== 'Completed' && (
                                              <p className="text-[10px] text-text-muted mt-1">Assigned employee only</p>
                                            )}
                                            {isAssigned && !isAdmin && a.status !== 'Completed' && previousIncomplete && (
                                              <p className="text-[10px] text-amber-600 mt-1">Locked - complete previous action first</p>
                                            )}
                                          </td>
                                        </tr>
                                      )
                                    })}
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
          )}
        </CardContent>
      </Card>

      <SlidePanel
        open={!!reviewItem}
        onClose={() => setReviewItem(null)}
        title={liveReviewItem?.approvalStatus === 'Approved' ? `ECN Review - ${liveReviewItem.ecnNo} (Approved)` : liveReviewItem ? `ECN Review - ${liveReviewItem.ecnNo}` : 'ECN Review'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setReviewItem(null)}>Close</Button>
          </div>
        }
      >
        {liveReviewItem && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-text-muted mb-1">Approval Status</p>
                <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${approvalStyles[liveReviewItem.approvalStatus || 'Pending']}`}>
                  {liveReviewItem.approvalStatus === 'Approved' ? <CheckCircle2 className="w-3 h-3 mr-1" /> : null}
                  {liveReviewItem.approvalStatus === 'Approved' ? 'Approved' : 'Pending Approval'}
                </span>
              </div>
              {liveReviewItem.approvalStatus === 'Approved' && liveReviewItem.approvedBy && (
                <p className="text-[11px] text-text-muted">Approved by: <span className="text-text-primary">{liveReviewItem.approvedBy}</span>{liveReviewItem.approvedAt ? ` on ${new Date(liveReviewItem.approvedAt).toLocaleDateString()}` : ''}</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <div>
                <p className="text-xs font-medium text-text-muted mb-1">ECN No</p>
                <p className="text-sm text-text-primary font-medium">{liveReviewItem.ecnNo}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-text-muted mb-1">Date</p>
                <p className="text-sm text-text-primary">{liveReviewItem.date || '-'}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-text-muted mb-1">Product No</p>
                <p className="text-sm text-text-primary">{liveReviewItem.productNo || '-'}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-text-muted mb-1">Revision</p>
                <p className="text-sm text-text-primary">{liveReviewItem.revision || '-'}</p>
              </div>
              <div className="col-span-2">
                <p className="text-xs font-medium text-text-muted mb-1">Name</p>
                <p className="text-sm text-text-primary">{liveReviewItem.name || '-'}</p>
              </div>
              <div className="col-span-2">
                <p className="text-xs font-medium text-text-muted mb-1">Reason for Change</p>
                <p className="text-sm text-text-primary whitespace-pre-wrap">{liveReviewItem.ecnDetails || '-'}</p>
              </div>
            </div>
            <div>
              <p className="text-xs font-medium text-text-muted mb-2">Actions</p>
              {!liveReviewItem.actions || liveReviewItem.actions.length === 0 ? (
                <p className="text-xs text-text-muted">No actions assigned.</p>
              ) : (
                <div className="space-y-2">
                  {liveReviewItem.actions.map((a, i) => {
                    const s = getActionStatus(a)
                    const isAssigned = user ? a.employeeId === user.id : false
                    const { previousIncomplete } = getActionSequence(liveReviewItem.actions, a.id)
                    const canComplete = (isAssigned || isAdmin) && a.status !== 'Completed' && (!previousIncomplete || isAdmin)
                    return (
                      <div key={a.id} className="rounded-lg border border-border p-3">
                        <div className="flex items-center justify-between mb-1">
                          <p className="text-xs font-medium text-text-muted">Action {i + 1}</p>
                          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${actionStatusStyles[a.status || 'Pending']}`}>{a.status || 'Pending'}</span>
                        </div>
                        <p className="text-sm text-text-primary whitespace-pre-wrap">{a.action}</p>
                        <div className="flex items-center justify-between mt-1.5">
                          <p className="text-xs text-text-muted">
                            Assigned to: <span className="text-text-primary">{a.employeeName || 'N/A'}</span>
                            {(a.employeeDepartment || a.employeeRole) ? (
                              <span className="text-text-muted"> ({[a.employeeDepartment, a.employeeRole].filter(Boolean).join(' - ')})</span>
                            ) : null}
                          </p>
                          <p className="text-[11px] text-text-muted">Target: <span className="text-text-primary">{a.targetDate || '-'}</span></p>
                        </div>
                        {a.status === 'Completed' && a.completedAt && (
                          <p className="text-[11px] text-success mt-1">
                            Completed by {a.completedBy || a.employeeName || 'assigned employee'} on{' '}
                            {new Date(a.completedAt).toLocaleDateString()} at{' '}
                            {new Date(a.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        )}
                        <div className="flex items-center justify-between mt-2">
                          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${statusStyles[s]}`}>{s}</span>
                          {a.status === 'Completed' ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-success font-medium"><Check className="w-3.5 h-3.5" />Done</span>
                          ) : (
                            <Button
                              size="sm"
                              disabled={busyActionId === a.id || !canComplete}
                              title={!isAssigned && !isAdmin ? 'Only the assigned employee can complete this action' : previousIncomplete && !isAdmin ? 'Complete previous actions first' : 'Mark this action as completed'}
                              onClick={async () => {
                                setBusyActionId(a.id)
                                try {
                                  await updateECNActionStatus(liveReviewItem.id, a.id, 'Completed')
                                  toast.success('Action completed')
                                } catch (err: any) {
                                  toast.error(err?.response?.data?.message || err?.message || 'Failed to complete action')
                                } finally {
                                  setBusyActionId(null)
                                }
                              }}
                            >
                              <Check className="w-3.5 h-3.5 mr-1" />{busyActionId === a.id ? 'Completing...' : 'Complete'}
                            </Button>
                          )}
                        </div>
                        {!isAssigned && !isAdmin && a.status !== 'Completed' && (
                          <p className="text-[10px] text-text-muted mt-1">Only the assigned employee can take this action</p>
                        )}
                        {isAssigned && !isAdmin && a.status !== 'Completed' && previousIncomplete && (
                          <p className="text-[10px] text-amber-600 mt-1">Locked - complete previous action first</p>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
            <p className="text-[11px] text-text-muted">
              Actions are completed in sequence by each assigned employee (date captured automatically). Administrators can complete any action on behalf of the assignee. Once all actions are completed, the ECN can be approved from the list.
            </p>
          </div>
        )}
      </SlidePanel>
    </div>
  )
}