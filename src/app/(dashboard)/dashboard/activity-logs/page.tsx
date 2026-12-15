'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, ChevronDown, ChevronUp, Clock, User } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useAuthStore } from '@/store/authStore'
import {
  getActivityLogs,
  getActivityLogUsers,
  type ActivityLogRow,
  type ActivityLogUser,
} from '@/lib/api'

const MODULES = [
  'Authentication', 'Audit Logs', 'Administration', 'Users', 'Roles', 'Permissions',
  'Departments', 'Plants', 'Security', 'Performance', 'Materials', 'Sales', 'Engineering',
  'Production', 'Maintenance', 'Quality', 'Settings', 'Training', 'Notifications', 'Design',
  'Files', 'Support',
]

const ACTIONS = [
  'VIEW', 'CREATE', 'UPDATE', 'DELETE', 'APPROVE', 'REJECT', 'CLOSE', 'REOPEN',
  'EXPORT', 'IMPORT', 'UPLOAD', 'DOWNLOAD', 'LOGIN', 'LOGOUT', 'LOGIN_FAILED', 'OTHER',
]

const RESULTS = [
  { value: 'success', label: 'Success' },
  { value: 'failed', label: 'Failed' },
  { value: 'denied', label: 'Denied' },
]

function fmtDateTime(value: string | null) {
  if (!value) return '-'
  return new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  })
}

function fmtDuration(ms: number | null) {
  if (ms === null || ms === undefined) return '-'
  if (ms < 1000) return `${ms} ms`
  return `${(ms / 1000).toFixed(2)} s`
}

function resultBadge(log: ActivityLogRow) {
  if (log.statusCode === 401 || log.statusCode === 403) return { variant: 'warning' as const, label: 'Denied' }
  if (!log.success) return { variant: 'danger' as const, label: 'Failed' }
  return { variant: 'success' as const, label: 'Success' }
}

function actionBadgeVariant(action: string) {
  if (action === 'DELETE' || action === 'REJECT' || action === 'LOGIN_FAILED') return 'danger' as const
  if (action === 'APPROVE' || action === 'CREATE') return 'success' as const
  if (action === 'UPDATE' || action === 'CLOSE' || action === 'REOPEN') return 'warning' as const
  return 'info' as const
}

function logUserLabel(log: ActivityLogRow) {
  if (log.user) {
    return {
      name: `${log.user.firstName || ''} ${log.user.lastName || ''}`.trim() || log.user.email || 'Unknown user',
      meta: [
        log.user.department?.name,
        log.user.employeeCode ? `#${log.user.employeeCode}` : null,
        log.user.role?.name,
      ].filter(Boolean).join(' · '),
    }
  }
  return { name: 'Anonymous / system', meta: log.roleSlug || '-' }
}

export default function ActivityLogsPage() {
  const isSuperAdmin = useAuthStore((s) => s.isSuperAdmin)()
  const can = useAuthStore((s) => s.can)
  const allowed = isSuperAdmin || can('AUDIT_LOGS_VIEW')

  const [logs, setLogs] = useState<ActivityLogRow[]>([])
  const [users, setUsers] = useState<ActivityLogUser[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [userId, setUserId] = useState('')
  const [module, setModule] = useState('')
  const [action, setAction] = useState('')
  const [result, setResult] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})

  const fetchLogs = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await getActivityLogs({
        userId: userId || undefined,
        module: module || undefined,
        action: action || undefined,
        result: result || undefined,
        dateFrom: dateFrom ? new Date(`${dateFrom}T00:00:00`).toISOString() : undefined,
        dateTo: dateTo ? new Date(`${dateTo}T23:59:59.999`).toISOString() : undefined,
        search: search || undefined,
        page,
        limit: pageSize,
      })
      const maxPage = Math.max(1, Math.ceil(response.total / pageSize))
      setTotal(response.total)
      if (page > maxPage) setPage(maxPage)
      else setLogs(response.logs)
    } catch (err) {
      setLogs([])
      setTotal(0)
      setError(err instanceof Error ? err.message : 'Failed to load activity logs')
    } finally {
      setLoading(false)
    }
  }, [userId, module, action, result, dateFrom, dateTo, search, page, pageSize])

  useEffect(() => {
    if (!allowed) return
    void Promise.resolve().then(fetchLogs)
  }, [allowed, fetchLogs])

  useEffect(() => {
    if (!allowed) return
    getActivityLogUsers()
      .then(setUsers)
      .catch(() => setUsers([]))
  }, [allowed])

  const resetFilters = () => {
    setUserId('')
    setModule('')
    setAction('')
    setResult('')
    setDateFrom('')
    setDateTo('')
    setSearch('')
    setPage(1)
  }

  const selectedUser = useMemo(
    () => users.find((user) => user.id === userId) || null,
    [users, userId]
  )

  if (!allowed) {
    return <p className="text-text-muted">Access denied. Audit log access is required.</p>
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-text-primary">Activity Logs</h2>
          <p className="text-sm text-text-muted mt-1">
            System-recorded user operations across all modules, with automatic timestamps.
          </p>
        </div>
        <Badge variant="info">
          <Activity className="w-3 h-3 mr-1" />
          {total} log{total !== 1 ? 's' : ''}
        </Badge>
      </div>

      <FilterBar
        searchPlaceholder="Search path, module, action, or role..."
        searchValue={search}
        onSearchChange={(value) => { setSearch(value); setPage(1) }}
        dateFrom={dateFrom}
        dateTo={dateTo}
        onDateFromChange={(value) => { setDateFrom(value); setPage(1) }}
        onDateToChange={(value) => { setDateTo(value); setPage(1) }}
        onReset={resetFilters}
        count={total}
        countLabel="log"
      >
        <div className="relative min-w-[210px]">
          <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
          <select
            value={userId}
            onChange={(event) => { setUserId(event.target.value); setPage(1) }}
            className="w-full pl-9 pr-4 py-2 rounded-lg bg-surface border border-border text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="">All Users</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {`${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email}
                {user.isActive ? '' : ' (inactive)'}
              </option>
            ))}
          </select>
        </div>

        <select
          value={module}
          onChange={(event) => { setModule(event.target.value); setPage(1) }}
          className="min-w-[150px] px-3 py-2 rounded-lg bg-surface border border-border text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-primary"
        >
          <option value="">All Modules</option>
          {MODULES.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>

        <select
          value={action}
          onChange={(event) => { setAction(event.target.value); setPage(1) }}
          className="min-w-[140px] px-3 py-2 rounded-lg bg-surface border border-border text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-primary"
        >
          <option value="">All Actions</option>
          {ACTIONS.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>

        <select
          value={result}
          onChange={(event) => { setResult(event.target.value); setPage(1) }}
          className="min-w-[130px] px-3 py-2 rounded-lg bg-surface border border-border text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-primary"
        >
          <option value="">All Results</option>
          {RESULTS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </FilterBar>

      {selectedUser && (
        <div className="flex items-center gap-2 text-xs text-text-muted">
          <User className="w-3.5 h-3.5" />
          Filtering by {selectedUser.firstName} {selectedUser.lastName}
          {selectedUser.department?.name ? ` · ${selectedUser.department.name}` : ''}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-error/30 bg-error/10 px-4 py-3 text-sm text-error">
          {error}
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted/60 text-left text-[11px] uppercase tracking-wider text-text-muted">
                <th className="px-4 py-3 font-semibold">Timestamp</th>
                <th className="px-4 py-3 font-semibold">User</th>
                <th className="px-4 py-3 font-semibold">Module</th>
                <th className="px-4 py-3 font-semibold">Action</th>
                <th className="px-4 py-3 font-semibold">Result</th>
                <th className="px-4 py-3 font-semibold">Path</th>
                <th className="px-4 py-3 font-semibold">Duration</th>
                <th className="px-4 py-3 font-semibold">IP</th>
                <th className="px-4 py-3 font-semibold w-10"></th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => {
                const user = logUserLabel(log)
                const state = resultBadge(log)
                const isExpanded = !!expanded[log.id]
                return (
                  <FragmentRow
                    key={log.id}
                    log={log}
                    user={user}
                    state={state}
                    isExpanded={isExpanded}
                    onToggle={() => setExpanded((current) => ({ ...current, [log.id]: !current[log.id] }))}
                  />
                )
              })}
            </tbody>
          </table>
        </div>

        {!loading && logs.length === 0 && (
          <CardContent className="py-10 text-center text-sm text-text-muted">
            No activity logs match the selected filters.
          </CardContent>
        )}
        {loading && (
          <CardContent className="py-10 text-center text-sm text-text-muted">
            Loading activity logs...
          </CardContent>
        )}

        <Pagination
          total={total}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(size) => { setPageSize(size); setPage(1) }}
          alwaysShow={total > 0}
        />
      </Card>

      <div className="flex items-center gap-2 text-xs text-text-muted">
        <Clock className="w-3.5 h-3.5" />
        Timestamps are recorded automatically by the server; clients cannot set or change them.
      </div>
    </div>
  )
}

function FragmentRow({
  log, user, state, isExpanded, onToggle,
}: {
  log: ActivityLogRow
  user: { name: string; meta: string }
  state: { variant: 'success' | 'warning' | 'danger'; label: string }
  isExpanded: boolean
  onToggle: () => void
}) {
  return (
    <>
      <tr className="border-b border-border/70 last:border-b-0 hover:bg-sidebar-hover/40">
        <td className="px-4 py-3 whitespace-nowrap text-xs text-text-muted tabular-nums">
          {fmtDateTime(log.occurredAt)}
        </td>
        <td className="px-4 py-3">
          <p className="text-xs font-medium text-text-primary whitespace-nowrap">{user.name}</p>
          <p className="text-[11px] text-text-muted whitespace-nowrap">{user.meta || '-'}</p>
        </td>
        <td className="px-4 py-3 whitespace-nowrap text-xs text-text-primary">{log.module}</td>
        <td className="px-4 py-3 whitespace-nowrap">
          <Badge variant={actionBadgeVariant(log.action)}>{log.action}</Badge>
        </td>
        <td className="px-4 py-3 whitespace-nowrap">
          <Badge variant={state.variant}>{state.label}</Badge>
          <span className="ml-1.5 text-[11px] text-text-muted">{log.statusCode ?? '-'}</span>
        </td>
        <td className="px-4 py-3">
          <span className="block max-w-[300px] truncate text-xs text-text-primary" title={log.path}>
            <span className="text-text-muted mr-1">{log.method}</span>{log.path}
          </span>
        </td>
        <td className="px-4 py-3 whitespace-nowrap text-xs text-text-muted tabular-nums">
          {fmtDuration(log.durationMs)}
        </td>
        <td className="px-4 py-3 whitespace-nowrap text-xs text-text-muted">{log.ipAddress || '-'}</td>
        <td className="px-4 py-3">
          <button
            type="button"
            onClick={onToggle}
            className="p-1.5 rounded-lg hover:bg-sidebar-hover transition-colors"
            title={isExpanded ? 'Hide details' : 'Show details'}
          >
            {isExpanded ? <ChevronUp className="w-4 h-4 text-text-muted" /> : <ChevronDown className="w-4 h-4 text-text-muted" />}
          </button>
        </td>
      </tr>
      {isExpanded && (
        <tr className="border-b border-border/70 bg-surface-muted/30">
          <td colSpan={9} className="px-4 py-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <p><span className="text-text-muted">Request ID:</span> <span className="font-mono text-text-primary">{log.requestId || '-'}</span></p>
                <p><span className="text-text-muted">Session ID:</span> <span className="font-mono text-text-primary">{log.sessionId || '-'}</span></p>
                <p><span className="text-text-muted">Role slug:</span> {log.roleSlug || '-'}</p>
              </div>
              <div className="space-y-1">
                <p><span className="text-text-muted">User agent:</span> {log.userAgent || '-'}</p>
                <p><span className="text-text-muted">Query:</span> <span className="font-mono text-text-primary">{log.details?.query ? JSON.stringify(log.details.query) : '-'}</span></p>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  )
}
