'use client'

import { useEffect, useState, useCallback, useMemo } from 'react'
import { Card, CardContent } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useAuthStore } from '@/store/authStore'
import { getLoginLogs, getDepartments } from '@/lib/api'
import { Filter, CalendarDays, Eye } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'

type LoginLog = Awaited<ReturnType<typeof getLoginLogs>>[number]

function fmtDate(d: Date) {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function fmtTime(d: Date) {
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true })
}

export default function LoginLogsPage() {
  const isSuperAdmin = useAuthStore((s) => s.isSuperAdmin)()
  const [logs, setLogs] = useState<LoginLog[]>([])
  const [departments, setDepartments] = useState<Awaited<ReturnType<typeof getDepartments>>>([])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0])
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const fetchLogs = useCallback(async () => {
    setLoading(true)
    try {
      const result = await getLoginLogs({
        date: date || undefined,
        search: search || undefined,
        departmentId: departmentId || undefined,
      })
      setLogs(result)
    } finally {
      setLoading(false)
    }
  }, [date, search, departmentId])

  useEffect(() => {
    fetchLogs()
  }, [fetchLogs])

  useEffect(() => {
    getDepartments().then(setDepartments)
  }, [])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return logs.filter(
      (r) =>
        inDateRange(r.createdAt, dateFrom || fyStart, dateTo || fyEnd) &&
        (!q ||
          (r.user?.firstName || '').toLowerCase().includes(q) ||
          (r.user?.lastName || '').toLowerCase().includes(q) ||
          (r.user?.email || '').toLowerCase().includes(q) ||
          (r.user?.employeeCode || '').toLowerCase().includes(q))
    )
  }, [logs, search, dateFrom, dateTo, fyStart, fyEnd])

  if (!isSuperAdmin) {
    return <p className="text-text-muted">Access denied. Super admin only.</p>
  }

  const grouped = filtered.reduce<Record<string, { user: NonNullable<LoginLog['user']>; sessions: { loginAt: Date; logoutAt: Date | null }[] }>>((acc, log) => {
    if (!log.user) return acc
    const key = log.userId
    if (!acc[key]) {
      acc[key] = { user: log.user, sessions: [] }
    }
    acc[key].sessions.push({ loginAt: new Date(log.createdAt), logoutAt: log.logoutAt ? new Date(log.logoutAt) : null })
    acc[key].sessions.sort((a, b) => b.loginAt.getTime() - a.loginAt.getTime())
    return acc
  }, {})

  const employees = Object.entries(grouped)

  const safePage = Math.min(page, Math.max(1, Math.ceil(employees.length / pageSize)))
  const pagedEmployees = employees.slice((safePage - 1) * pageSize, safePage * pageSize)

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-base font-bold text-text-primary">Login Logs</h2>
        <p className="text-sm text-text-muted mt-1">Employee login / logout sessions</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[160px]">
          <CalendarDays className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
          <input
            type="date"
            value={date}
            max={new Date().toISOString().split('T')[0]}
            onChange={(e) => { setDate(e.target.value); setPage(1) }}
            className="w-full pl-9 pr-4 py-2 rounded-lg bg-surface border border-border text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
        <FilterBar
          searchPlaceholder="Search audit logs..."
          searchValue={search}
          onSearchChange={(v) => { setSearch(v); setPage(1) }}
          dateFrom={dateFrom}
          dateTo={dateTo}
          onDateFromChange={(v) => { setDateFrom(v); setPage(1) }}
          onDateToChange={(v) => { setDateTo(v); setPage(1) }}
          onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setPage(1) }}
          count={employees.length}
        />
        <div className="relative min-w-[160px]">
          <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
          <select
            value={departmentId}
            onChange={(e) => { setDepartmentId(e.target.value); setPage(1) }}
            className="w-full pl-9 pr-4 py-2 rounded-lg bg-surface border border-border text-sm text-text-primary appearance-none focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-2">
        {pagedEmployees.map(([userId, { user, sessions }]) => {
          const isExpanded = expanded[userId]
          const displayed = isExpanded ? sessions : sessions.slice(-1)
          const hasMore = sessions.length > 1 && !isExpanded

          return (
            <Card key={userId}>
              <CardContent className="py-3 px-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-primary/20 flex items-center justify-center shrink-0">
                      <span className="text-xs font-bold text-primary">{user.firstName[0]}{user.lastName[0]}</span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-text-primary truncate">{user.firstName} {user.lastName}</p>
                      <p className="text-xs text-text-muted truncate">
                        {user.department?.name || '-'}
                        {user.employeeCode ? ` · #${user.employeeCode}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge variant="info">
                      {sessions.length} session{sessions.length !== 1 ? 's' : ''}
                    </Badge>
                    {sessions.length > 1 && (
                      <button
                        onClick={() => setExpanded(p => ({ ...p, [userId]: !isExpanded }))}
                        className="p-1.5 rounded-lg hover:bg-sidebar-hover transition-colors"
                        title={isExpanded ? 'Show less' : 'Show all sessions'}
                      >
                        <Eye className="w-4 h-4 text-text-muted" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-xs text-text-muted mt-3 mb-2">{date ? fmtDate(new Date(date)) : ''}</p>

                <div className="rounded-lg bg-background border border-border overflow-hidden">
                  <div className="grid grid-cols-[32px_1fr_1fr] gap-0 text-xs font-semibold text-text-muted uppercase tracking-wider border-b border-border">
                    <div className="py-2 px-3">#</div>
                    <div className="py-2 px-3">Login Time</div>
                    <div className="py-2 px-3">Logout Time</div>
                  </div>
                  {displayed.map((s, i) => (
                    <div key={i} className="grid grid-cols-[32px_1fr_1fr] gap-0 text-xs border-b border-border last:border-b-0 hover:bg-sidebar-hover/50">
                      <div className="py-2.5 px-3 text-xs text-text-muted font-mono">{i + 1}</div>
                      <div className="py-2.5 px-3 text-success font-medium tabular-nums flex items-center gap-1.5">
                        <span className="text-success">↓</span>
                        {fmtTime(s.loginAt)}
                      </div>
                      <div className="py-2.5 px-3 font-medium tabular-nums flex items-center gap-1.5">
                        {s.logoutAt ? (
                          <><span className="text-error">↑</span><span className="text-error">{fmtTime(s.logoutAt)}</span></>
                        ) : (
                          <span className="text-text-muted">—</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                {hasMore && (
                  <p className="text-xs text-text-muted mt-2">
                    +{sessions.length - 1} earlier session{sessions.length - 1 !== 1 ? 's' : ''}
                  </p>
                )}
              </CardContent>
            </Card>
          )
        })}
        {!loading && employees.length === 0 && (
          <p className="text-center text-text-muted py-8">No login logs found for this date.</p>
        )}
        {loading && (
          <p className="text-center text-text-muted py-8">Loading...</p>
        )}
      </div>
      <Pagination total={employees.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />
    </div>
  )
}
