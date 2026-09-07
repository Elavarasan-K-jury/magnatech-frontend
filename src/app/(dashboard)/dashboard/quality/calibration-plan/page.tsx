'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { useQualityStore } from '@/store/qualityStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { InstrumentDetailOverlay } from '@/components/quality/InstrumentDetailOverlay'
import { statusBadgeClass } from '@/lib/calibration'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { Pagination } from '@/components/ui/Pagination'

const statusOpts = [
  { value: 'Current Calibration', label: 'Current Calibration' },
  { value: 'Calibrated', label: 'Calibrated' },
  { value: 'Due in 30 Days', label: 'Due in 30 Days' },
  { value: 'Due in 7 Days', label: 'Due in 7 Days' },
  { value: 'Calibration Overdue', label: 'Calibration Overdue' },
]

function calcNextDue(lastDate: string, frequency: string): string {
  if (!lastDate) return ''
  const date = new Date(`${lastDate}T00:00:00`)
  if (isNaN(date.getTime())) return ''
  const f = frequency.trim().toLowerCase()
  const m = f.match(/(\d+)\s*(month|year|week|day)s?/)
  if (m) {
    const n = parseInt(m[1])
    const unit = m[2]
    if (unit === 'month') date.setMonth(date.getMonth() + n)
    else if (unit === 'year') date.setFullYear(date.getFullYear() + n)
    else if (unit === 'week') date.setDate(date.getDate() + 7 * n)
    else date.setDate(date.getDate() + n)
  } else {
    switch (f) {
      case 'monthly': date.setMonth(date.getMonth() + 1); break
      case 'quarterly': date.setMonth(date.getMonth() + 3); break
      case 'half-yearly': date.setMonth(date.getMonth() + 6); break
      case 'yearly': date.setFullYear(date.getFullYear() + 1); break
      default: return ''
    }
  }
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export default function CalibrationPlanPage() {
  const { instruments, calibrationPlans, fetchInstruments, fetchCalibrationPlans } = useQualityStore()
  useEffect(() => { fetchInstruments(); fetchCalibrationPlans() }, [])
  const [search, setSearch] = useState('')
  const { getName } = useFeatureNames()
  const [statuses, setStatuses] = useState<string[]>([])
  const [detailId, setDetailId] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const detailInstrument = detailId ? instruments.find((i) => i.id === detailId) || null : null
  const detailPlan = detailId ? calibrationPlans.find((p) => p.instrumentId === detailId) : undefined

  const purchaseDateOf = (item: typeof calibrationPlans[0]) => instruments.find((i) => i.id === item.instrumentId)?.dateOfPurchase || ''

  const nextDueOf = (item: typeof calibrationPlans[0]) => {
    if (item.nextDueDate) return { date: item.nextDueDate, auto: false }
    const computed =
      calcNextDue(item.lastCalibrationDate || '', item.frequency) ||
      calcNextDue(purchaseDateOf(item) || '', item.frequency)
    return computed ? { date: computed, auto: true } : { date: '', auto: false }
  }

  function statusOf(item: typeof calibrationPlans[0]): string {
    const d = nextDueOf(item).date
    if (!d) return item.lastCalibrationDate ? 'Current Calibration' : 'Calibrated'
    const due = new Date(`${d}T00:00:00`)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const diff = Math.ceil((due.getTime() - today.getTime()) / 86400000)
    if (diff < 0) return 'Calibration Overdue'
    if (diff <= 7) return 'Due in 7 Days'
    if (diff <= 30) return 'Due in 30 Days'
    return 'Current Calibration'
  }

  function toggleStatus(s: string) {
    setStatuses((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]))
  }

  function statusBadge(s: string) {
    const cls = statusBadgeClass(s)
    return <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${cls}`}>{s}</span>
  }

  function statusColor(s: string): string {
    return s === 'Calibration Overdue' ? 'bg-error/10'
      : s === 'Due in 7 Days' ? 'bg-warning/10'
      : s === 'Due in 30 Days' ? 'bg-primary/10'
      : s === 'Current Calibration' ? 'bg-green-50'
      : 'bg-success/10'
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return calibrationPlans.filter(
      (c) =>
        (statuses.length === 0 || statuses.includes(statusOf(c))) &&
        (!q ||
          c.calibrationId.toLowerCase().includes(q) ||
          c.instrumentName.toLowerCase().includes(q))
    )
  }, [calibrationPlans, search, statuses])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Quality</span><span>/</span><span className="text-text-primary font-medium">{getName('calibration_plan')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('calibration_plan')}</h1><p className="text-sm text-text-muted mt-0.5">Instrument calibration schedule — auto-generated from instruments, status by next due date</p></div>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search calibration plans..."
            searchValue={search}
            onSearchChange={(v) => { setSearch(v); setPage(1) }}
            onReset={() => { setSearch(''); setStatuses([]) }}
            count={filtered.length}
          >
            <div className="flex items-end gap-4">
              {statusOpts.map((s) => (
                <label key={s.value} className="flex items-center gap-1.5 cursor-pointer pb-1.5">
                  <input type="checkbox" checked={statuses.includes(s.value)} onChange={() => toggleStatus(s.value)} className="w-3.5 h-3.5 accent-[var(--color-primary)]" />
                  <span className="text-[11px] text-text-primary whitespace-nowrap">{s.label}</span>
                </label>
              ))}
            </div>
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search || status ? 'No matching records found' : 'No instruments yet. Add instruments in the Instrument master — calibration plans appear automatically.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Calibration ID</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Instrument Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Purchase Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Last Calibration</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Next Calibration Due</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Entered By</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Frequency</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Location</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => setDetailId(item.instrumentId)}
                      className="hover:bg-sidebar-hover transition-colors cursor-pointer"
                    >
                      <td className="px-3 py-2 text-text-primary font-medium">{item.calibrationId}</td>
                      <td className="px-3 py-2 text-text-primary">{item.instrumentName}</td>
                      <td className="px-3 py-2 text-text-muted">{purchaseDateOf(item) ? String(purchaseDateOf(item)).slice(0, 10) : '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.lastCalibrationDate || '-'}</td>
                      <td className="px-3 py-2 text-text-primary font-medium">
                        {nextDueOf(item).date ? (
                          <span>{nextDueOf(item).date}{nextDueOf(item).auto && <span className="ml-1 text-[10px] font-normal text-text-muted">(auto)</span>}</span>
                        ) : '-'}
                      </td>
                      <td className="px-3 py-2 text-text-muted">{item.lastCalibratedBy || '-'}</td>
                      <td className={`px-3 py-2 text-center ${statusColor(statusOf(item))}`}>{statusBadge(statusOf(item))}</td>
                      <td className={`px-3 py-2 font-medium text-text-primary ${statusColor(statusOf(item))}`}>{item.frequency}</td>
                      <td className={`px-3 py-2 text-text-primary ${statusColor(statusOf(item))}`}>{instruments.find((i) => i.id === item.instrumentId)?.location || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />
        </CardContent>
      </Card>

      {detailInstrument && (
        <InstrumentDetailOverlay
          instrument={detailInstrument}
          plan={detailPlan}
          onClose={() => setDetailId(null)}
          onEdit={() => { setDetailId(null); if (detailInstrument) window.location.href = `/dashboard/quality/instrument?edit=${detailInstrument.id}` }}
        />
      )}
    </div>
  )
}