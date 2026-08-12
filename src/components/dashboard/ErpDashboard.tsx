'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Card, CardContent } from '@/components/ui/Card'
import {
  getMaterialStats, getSalesStats, getEngineeringStats, getProductionStats, getQualityStats, getVendors,
} from '@/lib/api'
import type { MaterialStats, SalesStats, EngineeringStats, ProductionStats, QualityStats, Vendor } from '@/types'
import {
  ClipboardList, FlaskConical, Factory, Users2, IndianRupee, TriangleAlert, Boxes, ArrowUpRight,
  ShoppingCart, Truck, Warehouse, FileCheck2, CheckCircle2, AlarmClock,
} from 'lucide-react'

const CHART_COLORS = [
  'var(--color-primary)',
  'var(--color-secondary)',
  'var(--color-success)',
  'var(--color-warning)',
  'var(--color-error)',
  'var(--color-text-muted)',
]

const STATUS_LABELS: Record<string, string> = {
  approved: 'Approved',
  amendment: 'Needs update',
  pending: 'Pending',
  draft: 'Draft',
  closed: 'Closed',
  open: 'Pending',
  partial: 'Partial',
  issued: 'Issued',
  released: 'Released',
  passed: 'Passed',
  rejected: 'Rejected',
  scheduled: 'Scheduled',
  'in progress': 'In progress',
  completed: 'Done',
  fail: 'Needs rework',
  pass: 'Passed',
  overdue: 'Overdue',
}

const PO_STATUS_OPTIONS = [
  { value: 'approved', label: 'Approved' },
  { value: 'amendment', label: 'Needs update' },
  { value: 'pending', label: 'Pending' },
  { value: 'draft', label: 'Draft' },
  { value: 'closed', label: 'Closed' },
]

const DAY_MS = 864e5
const TODAY = new Date().toISOString().slice(0, 10)
const DAY30 = new Date(Date.now() - 30 * DAY_MS).toISOString().slice(0, 10)
const DAY90 = new Date(Date.now() - 90 * DAY_MS).toISOString().slice(0, 10)
const YEAR_START = `${new Date().getFullYear()}-01-01`

const friendly = (s: string) => STATUS_LABELS[s.toLowerCase()] ?? s

function fmtMonth(month: string | null) {
  if (!month) return null
  const d = new Date(month)
  return `${d.toLocaleDateString(undefined, { month: 'short' })} '${String(d.getFullYear()).slice(2)}`
}

function toBar(rows: { month: string | null; count: number }[], limit = 8) {
  return rows
    .filter((r) => r.month)
    .slice(-limit)
    .map((r) => ({ label: fmtMonth(r.month) ?? 'N/A', value: Number(r.count) }))
}

function StatCard({ label, value, sub, icon: Icon, color, href }: { label: string; value: string | number; sub?: string; icon: typeof Boxes; color: string; href?: string }) {
  const body = (
    <CardContent className="flex items-center gap-3 py-3 h-full">
      <div className={`p-2.5 rounded-xl ${color}`}>
        <Icon className="w-4 h-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] text-text-muted leading-snug min-h-[31px]">{label}</p>
        <p className="text-lg font-bold text-text-primary leading-tight">{value}</p>
        {sub && <p className="text-[11px] text-text-muted leading-snug min-h-[16px]">{sub}</p>}
      </div>
      {href && (
        <ArrowUpRight className="w-3.5 h-3.5 text-text-muted opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
      )}
    </CardContent>
  )
  if (!href) {
    return <Card className="transition-shadow hover:shadow-md h-full">{body}</Card>
  }
  return (
    <Link href={href} className="block group h-full">
      <Card className="transition-shadow hover:shadow-md border-secondary/40 h-full">
        {body}
      </Card>
    </Link>
  )
}

function Panel({ title, subtitle, icon: Icon, count, viewHref, children }: { title: string; subtitle?: string; icon: typeof Boxes; count?: number; viewHref?: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="py-3 flex flex-col">
        <div className="flex items-start justify-between mb-4 gap-2">
          <div className="flex items-start gap-2 min-w-0">
            <div className="p-2 rounded-lg bg-surface-muted shrink-0">
              <Icon className="w-4 h-4 text-text-muted" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-semibold text-text-primary leading-snug">{title}</h3>
              {subtitle && <p className="text-[10px] text-text-muted mt-0.5 leading-snug">{subtitle}</p>}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {count !== undefined && (
              <span className="text-[11px] font-semibold text-text-muted tabular-nums">{count}</span>
            )}
            {viewHref && (
              <Link href={viewHref} className="flex items-center gap-0.5 text-[11px] font-semibold text-secondary hover:underline">
                View <ArrowUpRight className="w-3 h-3" />
              </Link>
            )}
          </div>
        </div>
        <div className="flex-1 min-h-[150px]">{children}</div>
      </CardContent>
    </Card>
  )
}

function BarChart({ data, height = 130 }: { data: { label: string; value: number }[]; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value))
  return (
    <div className="flex flex-col gap-2">
      <div
        className="relative w-full"
        style={{
          height: `${height}px`,
          backgroundImage:
            'linear-gradient(to bottom, var(--color-border) 1px, transparent 1px)',
          backgroundSize: '100% 33.333%',
          backgroundPosition: '0 0',
        }}
      >
        <div className="absolute inset-0 flex items-end justify-around gap-2 px-1">
          {data.length === 0 && (
            <div className="flex items-center justify-center h-full text-[11px] text-text-muted">No data</div>
          )}
          {data.map((d, i) => (
            <div key={d.label + i} className="group relative flex-1 flex items-end justify-center self-stretch">
              <div
                className="absolute -top-7 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-md bg-surface border border-border shadow-sm text-[10px] font-semibold text-text-primary tabular-nums opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap"
              >
                {d.value}
              </div>
              <div
                className="w-[60%] max-w-8 rounded-t-md transition-all duration-300 group-hover:opacity-70"
                style={{
                  height: `${Math.max(d.value > 0 ? 5 : 2, Math.round((d.value / max) * height))}px`,
                  backgroundColor: CHART_COLORS[i % CHART_COLORS.length],
                }}
              />
            </div>
          ))}
        </div>
      </div>
      <div className="flex justify-around gap-2 px-1">
        {data.map((d, i) => (
          <div key={d.label + i} className="flex-1 text-center text-[10px] text-text-muted truncate">
            {d.label}
          </div>
        ))}
      </div>
    </div>
  )
}

function DonutChart({ data, size = 150 }: { data: { label: string; value: number }[]; size?: number }) {
  const total = Math.max(1, data.reduce((s, d) => s + d.value, 0))
  const r = size / 2 - 10
  const c = 2 * Math.PI * r
  const gap = 3
  const segments = data.reduce<{ label: string; value: number; frac: number; offset: number }[]>((acc, d, i) => {
    const prev = acc[i - 1]
    const frac = d.value / total
    acc.push({ label: d.label, value: d.value, frac, offset: prev ? prev.offset + prev.frac : 0 })
    return acc
  }, [])

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-surface-muted)" strokeWidth="16" />
          {segments.map((d, i) => (
            <circle
              key={d.label + i}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={CHART_COLORS[i % CHART_COLORS.length]}
              strokeWidth="16"
              strokeDasharray={`${Math.max(0, d.frac * c - gap)} ${c - Math.max(0, d.frac * c - gap)}`}
              strokeDashoffset={-d.offset * c}
              strokeLinecap="round"
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold text-text-primary leading-none tabular-nums">
            {data.reduce((s, d) => s + d.value, 0)}
          </span>
          <span className="text-[10px] text-text-muted mt-1">total</span>
        </div>
      </div>
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 w-full">
        {segments.map((d, i) => (
          <div key={d.label + i} className="flex items-center gap-1.5 text-xs">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
            <span className="text-text-primary capitalize">{d.label}</span>
            <span className="text-text-muted tabular-nums">
              {d.value} <span className="opacity-60">({Math.round(d.frac * 100)}%)</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

const selectCls = 'bg-surface border border-border rounded-lg px-2.5 py-1.5 text-xs text-text-primary focus:outline-none focus:border-secondary'

function SectionTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="flex items-baseline gap-3 flex-wrap">
      <h4 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">{title}</h4>
      <span className="text-xs text-text-muted/70">{subtitle}</span>
    </div>
  )
}

function AttentionRow({ tone, message, href }: { tone: 'warning' | 'danger' | 'info'; message: string; href: string }) {
  const dot = tone === 'danger' ? 'bg-error' : tone === 'warning' ? 'bg-warning' : 'bg-secondary'
  return (
    <Link href={href} className="group flex items-center justify-between gap-3 py-2.5 px-3 rounded-lg bg-background border border-border hover:border-secondary/50 transition-colors">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className={`w-2 h-2 rounded-full shrink-0 ${dot}`} />
        <span className="text-xs text-text-primary leading-snug">{message}</span>
      </div>
      <ArrowUpRight className="w-3.5 h-3.5 text-text-muted opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
    </Link>
  )
}

export default function ErpDashboard() {
  const [material, setMaterial] = useState<MaterialStats | null>(null)
  const [sales, setSales] = useState<SalesStats | null>(null)
  const [engineering, setEngineering] = useState<EngineeringStats | null>(null)
  const [production, setProduction] = useState<ProductionStats | null>(null)
  const [quality, setQuality] = useState<QualityStats | null>(null)
  const [vendors, setVendors] = useState<Vendor[]>([])
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [poStatus, setPoStatus] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    getVendors()
      .then((r) => setVendors(r.data ?? []))
      .catch(() => setVendors([]))
  }, [])

  useEffect(() => {
    const params: Record<string, string> = {}
    if (fromDate) params.from = fromDate
    if (toDate) params.to = toDate
    if (poStatus) params.status = poStatus
    if (supplierId) params.supplierId = supplierId
    Promise.all([
      getMaterialStats(params).catch(() => null),
      getSalesStats(params).catch(() => null),
      getEngineeringStats(params).catch(() => null),
      getProductionStats(params).catch(() => null),
      getQualityStats(params).catch(() => null),
    ]).then(([m, s, e, p, q]) => {
      setMaterial(m)
      setSales(s)
      setEngineering(e)
      setProduction(p)
      setQuality(q)
      if (!m && !s && !e && !p && !q) setError('Could not load ERP stats. Check service availability.')
    })
  }, [fromDate, toDate, poStatus, supplierId])

  const presets = [
    {
      label: 'All time',
      active: !fromDate && !toDate,
      apply: () => { setFromDate(''); setToDate('') },
    },
    {
      label: '30 days',
      active: fromDate === DAY30 && toDate === TODAY,
      apply: () => { setFromDate(DAY30); setToDate(TODAY) },
    },
    {
      label: '90 days',
      active: fromDate === DAY90 && toDate === TODAY,
      apply: () => { setFromDate(DAY90); setToDate(TODAY) },
    },
    {
      label: 'This year',
      active: fromDate === YEAR_START && toDate === TODAY,
      apply: () => { setFromDate(YEAR_START); setToDate(TODAY) },
    },
  ]

  const mHref = (page: string) => `/dashboard/material-management/${page}`
  const sHref = (page: string) => `/dashboard/sales/${page}`
  const pHref = (page: string) => `/dashboard/production/${page}`
  const qHref = (page: string) => `/dashboard/quality/${page}`
  const reqHref = '/dashboard/production/material-requisition'

  const openReqs = material?.materialRequirements.open ?? 0
  const orderTotal = sales?.customerOrders.totalAmount ?? 0
  const invoiced = sales?.customerOrders.invoicedAmount ?? 0
  const salesValue = orderTotal > 0 ? orderTotal : invoiced
  const salesValueLabel = orderTotal > 0 ? `Invoiced so far: ${invoiced > 0 ? `₹${invoiced.toLocaleString()}` : 'none yet'}` : (invoiced > 0 ? 'From invoices issued' : 'No sales recorded yet')

  const attention: { tone: 'warning' | 'danger' | 'info'; message: string; href: string }[] = []
  if (material && material.quarantine.total > 0) {
    attention.push({
      tone: 'warning',
      message: `${material.quarantine.total} batch${material.quarantine.total > 1 ? 'es' : ''} awaiting inspection (${material.quarantine.totalQuantity} qty)`,
      href: qHref('incoming-inspection'),
    })
  }
  if (quality && quality.calibrationPlans.overdue > 0) {
    attention.push({ tone: 'danger', message: `${quality.calibrationPlans.overdue} instrument check${quality.calibrationPlans.overdue > 1 ? 's' : ''} overdue`, href: qHref('calibration-plan') })
  }
  if (material && openReqs > 0) {
    attention.push({ tone: 'info', message: `${openReqs} material request${openReqs > 1 ? 's' : ''} waiting to be fulfilled`, href: reqHref })
  }
  if (material) {
    const amend = material.purchaseOrders.byStatus.find((s) => s.status === 'amendment')?.count ?? 0
    if (amend > 0) {
      attention.push({ tone: 'info', message: `${amend} supplier order${amend > 1 ? 's' : ''} need${amend > 1 ? '' : 's'} an update`, href: mHref('purchase-orders') })
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="py-3 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold text-text-muted uppercase tracking-wider mr-1">Filters</span>
          {presets.map((p) => (
            <button
              key={p.label}
              onClick={p.apply}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                p.active
                  ? 'bg-primary text-background'
                  : 'bg-surface border border-border text-text-muted hover:text-text-primary'
              }`}
            >
              {p.label}
            </button>
          ))}
          <span className="w-px h-5 bg-border mx-1" />
          <label className="flex items-center gap-1.5 text-xs text-text-muted">
            From
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className={selectCls}
            />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-text-muted">
            To
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className={selectCls}
            />
          </label>
          <span className="w-px h-5 bg-border mx-1" />
          <select value={poStatus} onChange={(e) => setPoStatus(e.target.value)} className={selectCls}>
            <option value="">All order statuses</option>
            {PO_STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={selectCls}>
            <option value="">All suppliers</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>{v.name}</option>
            ))}
          </select>
        </CardContent>
      </Card>

      {error && <p className="text-xs text-error">{error}</p>}

      <section className="space-y-4">
        <SectionTitle title="At a Glance" subtitle="The headline numbers for the selected period" />
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {sales && (
            <StatCard label="Sales Value" value={salesValue > 0 ? `₹${salesValue.toLocaleString()}` : 'No invoiced value yet'} sub={salesValueLabel} icon={IndianRupee} color="text-success bg-success/10" href={sHref('customer-order')} />
          )}
          {material && (
            <>
              <StatCard label="Supplier Orders" value={material.purchaseOrders.total} sub={material.purchaseOrders.byStatus.length > 0 ? `${material.purchaseOrders.byStatus[0].count} ${friendly(material.purchaseOrders.byStatus[0].status).toLowerCase()}` : 'None yet'} icon={ShoppingCart} color="text-primary bg-primary/10" href={mHref('purchase-orders')} />
              <StatCard label="Materials in Stock" value={material.stock.totalQuantity} sub={`across ${material.stock.totalParts} part numbers`} icon={Warehouse} color="text-secondary bg-secondary/10" href={mHref('stock-register')} />
              <StatCard label="Material Requests" value={material.materialRequirements.total} sub={openReqs > 0 ? `${openReqs} still open` : 'All fulfilled'} icon={ClipboardList} color="text-primary bg-primary/10" href={reqHref} />
              <StatCard label="Awaiting Inspection" value={material.quarantine.total} sub={`${material.quarantine.totalQuantity} qty in quarantine`} icon={FileCheck2} color="text-warning bg-warning/10" href={qHref('incoming-inspection')} />
              <StatCard label="Rejections & Returns" value={material.rejectionReturns.total} sub="Reported back to suppliers" icon={TriangleAlert} color="text-error bg-error/10" href={mHref('rejection-return')} />
            </>
          )}
        </div>
      </section>

      <section className="space-y-4">
        <SectionTitle title="Needs Attention" subtitle="Things you may want to look at today" />
        <Card>
          <CardContent className="py-3 space-y-1.5">
            {attention.length === 0 && (
              <div className="flex items-center gap-2 py-1 text-xs text-success">
                <CheckCircle2 className="w-4 h-4" />
                All clear — nothing needs attention for this period.
              </div>
            )}
            {attention.map((a, i) => <AttentionRow key={i} {...a} />)}
          </CardContent>
        </Card>
      </section>

      {material && (
        <section className="space-y-4">
          <SectionTitle title="Buying" subtitle="Supplier orders, goods received and materials" />
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <StatCard label="Orders Placed" value={material.purchaseOrders.total} icon={ShoppingCart} color="text-primary bg-primary/10" href={mHref('purchase-orders')} />
            <StatCard label="Goods Received" value={material.purchaseInwards.total} icon={Truck} color="text-secondary bg-secondary/10" href={mHref('material-inward')} />
            <StatCard label="Stock Parts" value={material.stock.totalParts} icon={Warehouse} color="text-success bg-success/10" href={mHref('stock-register')} />
            <StatCard label="Suppliers" value={material.vendors.total} icon={Users2} color="text-secondary bg-secondary/10" href={mHref('supplier-detail')} />
            <StatCard label="Material Requests" value={material.materialRequirements.total} icon={ClipboardList} color="text-primary bg-primary/10" href={reqHref} />
            <StatCard label="Material Issued" value={material.materialIssues.total} icon={Truck} color="text-secondary bg-secondary/10" href={mHref('material-issue')} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            <Panel title="Order Status" subtitle="How supplier orders are progressing" icon={ShoppingCart} count={material.purchaseOrders.total} viewHref={mHref('purchase-orders')}>
              <DonutChart data={material.purchaseOrders.byStatus.map((s) => ({ label: friendly(s.status), value: s.count }))} />
            </Panel>
            <Panel title="Orders Placed by Month" subtitle="Supplier orders created per month" icon={ShoppingCart} count={material.purchaseOrders.total} viewHref={mHref('purchase-orders')}>
              <BarChart data={toBar(material.purchaseOrders.byMonth)} />
            </Panel>
            <Panel title="Goods Received by Month" subtitle="Supplier deliveries per month" icon={Truck} count={material.purchaseInwards.total} viewHref={mHref('material-inward')}>
              <BarChart data={toBar(material.purchaseInwards.byMonth)} />
            </Panel>
          </div>

          {material.materialRequirements.byStatus.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              <Panel title="Material Requests by Stage" subtitle="Requests waiting, partially or fully issued" icon={ClipboardList} count={material.materialRequirements.total} viewHref={reqHref}>
                <DonutChart data={material.materialRequirements.byStatus.map((s) => ({ label: friendly(s.status), value: s.count }))} />
              </Panel>
            </div>
          )}
        </section>
      )}

      {sales && (
        <section className="space-y-4">
          <SectionTitle title="Selling" subtitle="Quotes, orders and invoices" />
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <StatCard label="Quotes Sent" value={sales.quotations.total} icon={ClipboardList} color="text-primary bg-primary/10" href={sHref('quotation')} />
            <StatCard label="Orders Won" value={sales.customerOrders.total} icon={CheckCircle2} color="text-success bg-success/10" href={sHref('customer-order')} />
            <StatCard label="Production Orders" value={sales.workOrders.total} icon={Factory} color="text-secondary bg-secondary/10" href={sHref('work-order')} />
            <StatCard label="Invoices Issued" value={sales.saleInvoices.total} icon={IndianRupee} color="text-warning bg-warning/10" href={sHref('sale-invoice')} />
            <StatCard label="Customers" value={sales.customers.total} icon={Users2} color="text-secondary bg-secondary/10" href={sHref('customer-detail')} />
            <StatCard label="Sales Value" value={salesValue > 0 ? `₹${salesValue.toLocaleString()}` : 'No invoiced value yet'} icon={IndianRupee} color="text-success bg-success/10" href={sHref('customer-order')} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            <Panel title="Quotes Sent by Month" subtitle="Quotations issued per month" icon={ClipboardList} count={sales.quotations.total} viewHref={sHref('quotation')}>
              <BarChart data={toBar(sales.quotations.byMonth)} />
            </Panel>
            <Panel title="Orders Won by Month" subtitle="Confirmed customer orders per month" icon={CheckCircle2} count={sales.customerOrders.total} viewHref={sHref('customer-order')}>
              <BarChart data={toBar(sales.customerOrders.byMonth)} />
            </Panel>
            <Panel title="Production Orders by Month" subtitle="Work orders created per month" icon={Factory} count={sales.workOrders.total} viewHref={sHref('work-order')}>
              <BarChart data={toBar(sales.workOrders.byMonth)} />
            </Panel>
          </div>
        </section>
      )}

      {production && (
        <section className="space-y-4">
          <SectionTitle title="Making" subtitle="Shop floor activity" />
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <StatCard label="Job Cards" value={production.routeCards.total} icon={Factory} color="text-primary bg-primary/10" href={pHref('route-card')} />
            <StatCard label="Machines Scheduled" value={production.machineSchedules.total} icon={Factory} color="text-secondary bg-secondary/10" href={pHref('machine-schedule')} />
            <StatCard label="Job Logs" value={production.logEntries.total} icon={ClipboardList} color="text-secondary bg-secondary/10" href={pHref('log-entry')} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Panel title="Job Cards by Stage" subtitle="Pending, in progress or done" icon={Factory} count={production.routeCards.total} viewHref={pHref('route-card')}>
              <DonutChart data={production.routeCards.byStatus.map((s) => ({ label: friendly(s.status), value: s.count }))} />
            </Panel>
            <Panel title="Machines by Stage" subtitle="Scheduled, in progress or done" icon={Factory} count={production.machineSchedules.total} viewHref={pHref('machine-schedule')}>
              <DonutChart data={production.machineSchedules.byStatus.map((s) => ({ label: friendly(s.status), value: s.count }))} />
            </Panel>
          </div>
        </section>
      )}

      {quality && (
        <section className="space-y-4">
          <SectionTitle title="Checking" subtitle="Inspections and instrument checks" />
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <StatCard label="Incoming Checks" value={quality.inspections.incoming} icon={FlaskConical} color="text-secondary bg-secondary/10" href={qHref('incoming-inspection')} />
            <StatCard label="In-Process Checks" value={quality.inspections.inprocess} icon={FlaskConical} color="text-secondary bg-secondary/10" href={qHref('inprocess-inspection')} />
            <StatCard label="Final Checks" value={quality.inspections.final} icon={FlaskConical} color="text-secondary bg-secondary/10" href={qHref('final-inspection')} />
            <StatCard label="First Article Checks" value={quality.faiReports.total} icon={FileCheck2} color="text-primary bg-primary/10" href={qHref('fai-report')} />
            <StatCard label="Instruments" value={quality.instruments.total} icon={Boxes} color="text-secondary bg-secondary/10" href={qHref('instrument')} />
            <StatCard label="Checks Overdue" value={quality.calibrationPlans.overdue} icon={AlarmClock} color="text-error bg-error/10" href={qHref('calibration-plan')} />
          </div>

          {quality.faiReports.byStatus.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Panel title="First Article Results" subtitle="Passed or needing rework" icon={FileCheck2} count={quality.faiReports.total} viewHref={qHref('fai-report')}>
                <DonutChart data={quality.faiReports.byStatus.map((s) => ({ label: friendly(s.status), value: s.count }))} />
              </Panel>
              <Panel title="First Article Checks by Month" subtitle="First article inspections per month" icon={FileCheck2} count={quality.faiReports.total} viewHref={qHref('fai-report')}>
                <BarChart data={toBar(quality.faiReports.byMonth)} />
              </Panel>
            </div>
          )}
        </section>
      )}

      {engineering && engineering.engineeringChangeNotes.byMonth.length > 0 && (
        <section className="space-y-4">
          <SectionTitle title="Design Changes" subtitle="Engineering change notes issued per month" />
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            <Panel title="Design Changes by Month" subtitle="Engineering change notes per month" icon={TriangleAlert} count={engineering.engineeringChangeNotes.total} viewHref="/dashboard/engineering/engineering-change-note">
              <BarChart data={toBar(engineering.engineeringChangeNotes.byMonth)} />
            </Panel>
          </div>
        </section>
      )}
    </div>
  )
}
