'use client'

import { useId } from 'react'

export const CHART_COLORS = [
  'var(--color-primary)',
  'var(--color-secondary)',
  'var(--color-success)',
  'var(--color-warning)',
  'var(--color-error)',
  'var(--color-text-muted)',
]

const GRID = 'var(--color-border)'
const MUTED = 'var(--color-text-muted)'
const SURFACE = 'var(--color-surface-muted)'

function fmtMonth(month: string | null) {
  if (!month) return 'N/A'
  const d = new Date(month)
  return `${d.toLocaleDateString(undefined, { month: 'short' })} '${String(d.getFullYear()).slice(2)}`
}

function niceMax(max: number) {
  if (max <= 0) return 4
  const rough = max / 4
  const p = 10 ** Math.floor(Math.log10(rough))
  const step = Math.ceil(rough / p) * p
  return step * 4 >= max ? step * 4 : step * 5
}

function smoothPath(pts: { x: number; y: number }[]) {
  if (pts.length === 0) return ''
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`
  let d = `M ${pts[0].x} ${pts[0].y}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[i + 2] ?? p2
    const c1x = p1.x + (p2.x - p0.x) / 6
    const c1y = p1.y + (p2.y - p0.y) / 6
    const c2x = p2.x - (p3.x - p1.x) / 6
    const c2y = p2.y - (p3.y - p1.y) / 6
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`
  }
  return d
}

function EmptyState({ text = 'No data yet' }: { text?: string }) {
  return (
    <div className="h-[130px] flex items-center justify-center text-[11px] text-text-muted">
      {text}
    </div>
  )
}

export interface LineSeries {
  name: string
  color: string
  values: number[]
}

export function alignMonths(rowsList: { name: string; color: string; rows: { month: string | null; count: number | string }[] }[]) {
  const months = Array.from(
    new Set(rowsList.flatMap((r) => r.rows.map((x) => x.month).filter((m): m is string => !!m)))
  )
  months.sort()
  const labels = months.map(fmtMonth)
  const series: LineSeries[] = rowsList.map((r) => ({
    name: r.name,
    color: r.color,
    values: months.map((m) => {
      const row = r.rows.find((x) => x.month === m)
      return row ? Number(row.count) || 0 : 0
    }),
  }))
  return { labels, series }
}

export function LineChart({ labels, series, height = 160 }: { labels: string[]; series: LineSeries[]; height?: number }) {
  const gid = useId().replace(/:/g, '')
  const W = 560
  const H = height
  const PL = 34
  const PR = 10
  const PT = 16
  const PB = 24
  const n = labels.length
  if (n === 0 || series.length === 0) return <EmptyState />
  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.values)))
  const plotH = H - PT - PB
  const y = (v: number) => PT + plotH * (1 - v / max)

  const legend = (
    <div className="flex flex-wrap gap-x-4 gap-y-1">
      {series.map((s) => (
        <span key={s.name} className="flex items-center gap-1.5 text-[10px] text-text-muted">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.color }} />
          {s.name}
          <span className="font-semibold text-text-primary tabular-nums">{s.values.reduce((a, b) => a + b, 0)}</span>
        </span>
      ))}
    </div>
  )

  const grid = [1, 2, 3, 4].map((g) => (
    <g key={g}>
      <line x1={PL} y1={y((max / 4) * g)} x2={W - PR} y2={y((max / 4) * g)} stroke={GRID} strokeWidth="1" strokeDasharray={g === 4 ? '0' : '3 4'} />
      <text x={PL - 6} y={y((max / 4) * g) + 3} textAnchor="end" style={{ fontSize: 9, fill: MUTED }}>{(max / 4) * g}</text>
    </g>
  ))

  if (n === 1) {
    const k = series.length
    const bw = Math.min(56, Math.max(30, 340 / Math.max(1, k)))
    const gap = 22
    const gw = k * bw + (k - 1) * gap
    const x0 = (W - gw) / 2
    const baseY = H - PB
    return (
      <div className="flex flex-col gap-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img">
          {grid}
          <line x1={PL} y1={baseY} x2={W - PR} y2={baseY} stroke={GRID} strokeWidth="1" />
          {series.map((s, i) => {
            const v = s.values[0]
            const h = Math.max(v > 0 ? 6 : 3, (v / max) * plotH)
            const bx = x0 + i * (bw + gap)
            const by = baseY - h
            return (
              <g key={s.name}>
                <path d={topRoundedRect(bx, by, bw, h, 5)} fill={s.color} fillOpacity="0.85">
                  <title>{`${s.name} · ${labels[0]}: ${v}`}</title>
                </path>
                <text x={bx + bw / 2} y={by - 5} textAnchor="middle" style={{ fontSize: 10, fill: MUTED, fontWeight: 700 }}>{v}</text>
              </g>
            )
          })}
          <text x={W / 2} y={H - 8} textAnchor="middle" style={{ fontSize: 9, fill: MUTED }}>{labels[0]}</text>
        </svg>
        {legend}
      </div>
    )
  }

  const x = (i: number) => PL + (i * (W - PL - PR)) / (n - 1)
  const labelStep = Math.max(1, Math.ceil(n / 7))

  return (
    <div className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img">
        <defs>
          {series.map((s, i) => (
            <linearGradient key={i} id={`${gid}-area-${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity="0.25" />
              <stop offset="100%" stopColor={s.color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        {grid}
        <line x1={PL} y1={H - PB} x2={W - PR} y2={H - PB} stroke={GRID} strokeWidth="1" />
        {labels.map((l, i) =>
          i % labelStep === 0 || i === n - 1 ? (
            <text key={i} x={x(i)} y={H - 8} textAnchor="middle" style={{ fontSize: 9, fill: MUTED }}>{l}</text>
          ) : null
        )}
        {series.map((s, si) => {
          const pts = s.values.map((v, i) => ({ x: x(i), y: y(v) }))
          const line = smoothPath(pts)
          const area = pts.length > 1 ? `${line} L ${pts[pts.length - 1].x} ${H - PB} L ${pts[0].x} ${H - PB} Z` : ''
          return (
            <g key={s.name}>
              {area && <path d={area} fill={`url(#${gid}-area-${si})`} />}
              <path d={line} fill="none" stroke={s.color} strokeWidth="2.2" strokeLinecap="round" />
              {pts.map((p, i) => (
                <circle key={i} cx={p.x} cy={p.y} r="3.4" fill="var(--color-background)" stroke={s.color} strokeWidth="2">
                  <title>{`${s.name} · ${labels[i]}: ${s.values[i]}`}</title>
                </circle>
              ))}
            </g>
          )
        })}
      </svg>
      {legend}
    </div>
  )
}

function topRoundedRect(x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h))
  return `M ${x} ${y + h} L ${x} ${y + rr} Q ${x} ${y} ${x + rr} ${y} L ${x + w - rr} ${y} Q ${x + w} ${y} ${x + w} ${y + rr} L ${x + w} ${y + h} Z`
}

export function BarChart({ data, height = 130 }: { data: { label: string; value: number }[]; height?: number }) {
  const gid = useId().replace(/:/g, '')
  if (data.length === 0) return <EmptyState />
  const W = 560
  const H = height + 26
  const PL = 26
  const PR = 8
  const PT = 14
  const PB = 22
  const plotW = W - PL - PR
  const plotH = H - PT - PB
  const max = niceMax(Math.max(1, ...data.map((d) => d.value)))
  const slot = plotW / data.length
  const barW = Math.min(34, slot * 0.55)
  const showValues = data.length <= 14

  return (
    <div className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img">
        <defs>
          <linearGradient id={`${gid}-bar`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-primary)" stopOpacity="1" />
            <stop offset="100%" stopColor="var(--color-secondary)" stopOpacity="0.55" />
          </linearGradient>
        </defs>
        {[1, 2, 3, 4].map((k) => (
          <g key={k}>
            <line x1={PL} y1={PT + plotH - (plotH * k) / 4} x2={W - PR} y2={PT + plotH - (plotH * k) / 4} stroke={GRID} strokeWidth="1" strokeDasharray="3 4" opacity={k === 4 ? 0.6 : 1} />
            <text x={PL - 5} y={PT + plotH - (plotH * k) / 4 + 3} textAnchor="end" style={{ fontSize: 9, fill: MUTED }}>{Math.round((max / 4) * k)}</text>
          </g>
        ))}
        <line x1={PL} y1={PT + plotH} x2={W - PR} y2={PT + plotH} stroke={GRID} strokeWidth="1" />
        {data.map((d, i) => {
          const h = Math.max(d.value > 0 ? 4 : 2, (d.value / max) * plotH)
          const cx = PL + slot * i + slot / 2
          const bx = cx - barW / 2
          const by = PT + plotH - h
          return (
            <g key={d.label + i}>
              <path d={topRoundedRect(bx, by, barW, h, 4)} fill={`url(#${gid}-bar)`}>
                <title>{`${d.label}: ${d.value}`}</title>
              </path>
              {showValues && (
                <text x={cx} y={by - 4} textAnchor="middle" style={{ fontSize: 9, fill: MUTED, fontWeight: 600 }}>{d.value}</text>
              )}
              <text x={cx} y={H - 7} textAnchor="middle" style={{ fontSize: 9, fill: MUTED }}>{d.label}</text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export function DonutChart({ data, size = 150 }: { data: { label: string; value: number }[]; size?: number }) {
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

  if (data.length === 0 || data.every((d) => d.value === 0)) return <EmptyState />

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={SURFACE} strokeWidth="16" />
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

function polar(cx: number, cy: number, r: number, deg: number) {
  const a = ((deg - 90) * Math.PI) / 180
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }
}

export function PieChart({ data, size = 150 }: { data: { label: string; value: number }[]; size?: number }) {
  const valid = data.filter((d) => d.value > 0)
  const total = valid.reduce((s, d) => s + d.value, 0)
  if (valid.length === 0) return <EmptyState />
  const cx = size / 2
  const cy = size / 2
  const r = size / 2 - 4

  const slices = valid.reduce<{ label: string; value: number; i: number; frac: number; start: number; end: number; mid: number; full: boolean }[]>((acc, d, i) => {
    const prev = acc[acc.length - 1]
    const startFrac = prev ? prev.end / 360 : 0
    const frac = d.value / total
    const start = startFrac * 360
    const end = (startFrac + frac) * 360
    acc.push({ ...d, i, frac, start, end, mid: (start + end) / 2, full: frac > 0.999 })
    return acc
  }, [])

  return (
    <div className="flex flex-col items-center gap-4">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="max-w-full">
        {slices.map((s) => {
          if (s.full) {
            return (
              <circle key={s.label} cx={cx} cy={cy} r={r} fill={CHART_COLORS[s.i % CHART_COLORS.length]}>
                <title>{`${s.label}: ${s.value} (${Math.round(s.frac * 100)}%)`}</title>
              </circle>
            )
          }
          const p0 = polar(cx, cy, r, s.start)
          const p1 = polar(cx, cy, r, s.end)
          const large = s.end - s.start > 180 ? 1 : 0
          const dx = Math.cos(((s.mid - 90) * Math.PI) / 180) * 5
          const dy = Math.sin(((s.mid - 90) * Math.PI) / 180) * 5
          return (
            <path
              key={s.label}
              d={`M ${cx} ${cy} L ${p0.x} ${p0.y} A ${r} ${r} 0 ${large} 1 ${p1.x} ${p1.y} Z`}
              fill={CHART_COLORS[s.i % CHART_COLORS.length]}
              style={{ transition: 'transform .15s ease' }}
              transform={`translate(${dx} ${dy})`}
              onMouseEnter={(e) => (e.currentTarget.style.transform = `translate(${dx * 1.8}px, ${dy * 1.8}px)`)}
              onMouseLeave={(e) => (e.currentTarget.style.transform = `translate(${dx}px, ${dy}px)`)}
            >
              <title>{`${s.label}: ${s.value} (${Math.round(s.frac * 100)}%)`}</title>
            </path>
          )
        })}
      </svg>
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 w-full">
        {slices.map((s) => (
          <div key={s.label} className="flex items-center gap-1.5 text-xs">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: CHART_COLORS[s.i % CHART_COLORS.length] }} />
            <span className="text-text-primary capitalize">{s.label}</span>
            <span className="text-text-muted tabular-nums">
              {s.value} <span className="opacity-60">({Math.round(s.frac * 100)}%)</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function Histogram({ values, height = 140, unitLabel }: { values: number[]; height?: number; unitLabel?: string }) {
  const gid = useId().replace(/:/g, '')
  const clean = values.filter((v) => Number.isFinite(v))
  if (clean.length === 0) return <EmptyState />
  const W = 560
  const H = height + 34
  const PL = 26
  const PR = 8
  const PT = 14
  const PB = 30
  const plotW = W - PL - PR
  const plotH = H - PT - PB

  const min = Math.min(...clean)
  const max = Math.max(...clean)
  const k = max === min ? 1 : Math.min(10, Math.max(4, Math.ceil(Math.log2(clean.length) + 1)))
  const span = max === min ? Math.max(1, max) : max - min
  const binW = span / k
  const counts = new Array(k).fill(0)
  for (const v of clean) {
    const idx = max === min ? 0 : Math.min(k - 1, Math.floor((v - min) / binW))
    counts[idx]++
  }
  const cMax = Math.max(1, ...counts)
  const mean = clean.reduce((a, b) => a + b, 0) / clean.length
  const xOf = (v: number) => PL + ((v - min) / span) * plotW
  const barW = plotW / k
  const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1))

  return (
    <div className="flex flex-col gap-1">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img">
        <defs>
          <linearGradient id={`${gid}-hist`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-primary)" stopOpacity="0.9" />
            <stop offset="100%" stopColor="var(--color-primary)" stopOpacity="0.35" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={PL} y1={PT + plotH - plotH * f} x2={W - PR} y2={PT + plotH - plotH * f} stroke={GRID} strokeWidth="1" strokeDasharray="3 4" />
            <text x={PL - 5} y={PT + plotH - plotH * f + 3} textAnchor="end" style={{ fontSize: 9, fill: MUTED }}>{Math.round(cMax * f)}</text>
          </g>
        ))}
        {counts.map((c, i) => {
          const h = c > 0 ? Math.max(3, (c / cMax) * plotH) : 0
          const bx = PL + i * barW
          return (
            <g key={i}>
              {h > 0 && (
                <rect x={bx + 0.5} y={PT + plotH - h} width={Math.max(1, barW - 1)} height={h} fill={`url(#${gid}-hist)`}>
                  <title>{`${fmt(min + i * binW)} – ${fmt(min + (i + 1) * binW)}: ${c}`}</title>
                </rect>
              )}
            </g>
          )
        })}
        {max !== min && (
          <g>
            <line x1={xOf(mean)} y1={PT} x2={xOf(mean)} y2={PT + plotH} stroke="var(--color-warning)" strokeWidth="1.5" strokeDasharray="4 3" />
            <text x={xOf(mean) + 4} y={PT + 9} style={{ fontSize: 9, fill: 'var(--color-warning)', fontWeight: 600 }}>{`avg ${fmt(mean)}`}</text>
          </g>
        )}
        <line x1={PL} y1={PT + plotH} x2={W - PR} y2={PT + plotH} stroke={GRID} strokeWidth="1" />
        <text x={PL} y={H - 16} textAnchor="start" style={{ fontSize: 9, fill: MUTED }}>{fmt(min)}</text>
        {max !== min && <text x={PL + plotW / 2} y={H - 16} textAnchor="middle" style={{ fontSize: 9, fill: MUTED }}>{fmt(min + span / 2)}</text>}
        <text x={W - PR} y={H - 16} textAnchor="end" style={{ fontSize: 9, fill: MUTED }}>{fmt(max)}</text>
        <text x={PL + plotW / 2} y={H - 4} textAnchor="middle" style={{ fontSize: 9, fill: MUTED, fontStyle: 'italic' }}>
          {unitLabel ?? 'value'}
          {` · ${clean.length} records`}
        </text>
      </svg>
    </div>
  )
}

export function ScatterPlot({ points, xLabel, yLabel, height = 150 }: { points: { label: string; x: number; y: number }[]; xLabel: string; yLabel: string; height?: number }) {
  const clean = points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
  if (clean.length === 0) return <EmptyState />
  const W = 560
  const H = height + 26
  const PL = 34
  const PR = 10
  const PT = 12
  const PB = 30
  const plotW = W - PL - PR
  const plotH = H - PT - PB
  const maxX = niceMax(Math.max(1, ...clean.map((p) => p.x)))
  const maxY = niceMax(Math.max(1, ...clean.map((p) => p.y)))
  const xOf = (v: number) => PL + (v / maxX) * plotW
  const yOf = (v: number) => PT + plotH * (1 - v / maxY)

  let trend: { x1: number; y1: number; x2: number; y2: number } | null = null
  if (clean.length >= 2) {
    const n = clean.length
    const sx = clean.reduce((a, p) => a + p.x, 0)
    const sy = clean.reduce((a, p) => a + p.y, 0)
    const sxy = clean.reduce((a, p) => a + p.x * p.y, 0)
    const sxx = clean.reduce((a, p) => a + p.x * p.x, 0)
    const denom = n * sxx - sx * sx
    if (Math.abs(denom) > 1e-9) {
      const b = (n * sxy - sx * sy) / denom
      const a = (sy - b * sx) / n
      const y0 = Math.max(0, Math.min(maxY, a))
      const y1 = Math.max(0, Math.min(maxY, a + b * maxX))
      trend = { x1: xOf(0), y1: yOf(y0), x2: xOf(maxX), y2: yOf(y1) }
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img">
        {[0, 0.5, 1].map((f) => (
          <g key={`gx-${f}`}>
            <line x1={PL} y1={PT + plotH - plotH * f} x2={W - PR} y2={PT + plotH - plotH * f} stroke={GRID} strokeWidth="1" strokeDasharray="3 4" />
            <text x={PL - 5} y={PT + plotH - plotH * f + 3} textAnchor="end" style={{ fontSize: 9, fill: MUTED }}>{Math.round(maxY * f)}</text>
          </g>
        ))}
        {[0.5, 1].map((f) => (
          <g key={`gx2-${f}`}>
            <line x1={PL + plotW * f} y1={PT} x2={PL + plotW * f} y2={PT + plotH} stroke={GRID} strokeWidth="1" strokeDasharray="3 4" />
            <text x={PL + plotW * f} y={PT + plotH + 12} textAnchor="middle" style={{ fontSize: 9, fill: MUTED }}>{Math.round(maxX * f)}</text>
          </g>
        ))}
        <line x1={PL} y1={PT + plotH} x2={W - PR} y2={PT + plotH} stroke={GRID} strokeWidth="1" />
        <text x={PL} y={PT + plotH + 12} textAnchor="start" style={{ fontSize: 9, fill: MUTED }}>0</text>
        {trend && <line x1={trend.x1} y1={trend.y1} x2={trend.x2} y2={trend.y2} stroke="var(--color-success)" strokeWidth="1.5" strokeDasharray="5 4" opacity="0.8" />}
        {clean.map((p, i) => (
          <circle
            key={p.label + i}
            cx={xOf(p.x)}
            cy={yOf(p.y)}
            r="5"
            fill="var(--color-primary)"
            fillOpacity="0.75"
            stroke="var(--color-primary)"
            strokeWidth="1.5"
          >
            <title>{`${p.label} — ${xLabel}: ${p.x}, ${yLabel}: ${p.y}`}</title>
          </circle>
        ))}
        <text x={PL + plotW / 2} y={H - 4} textAnchor="middle" style={{ fontSize: 9, fill: MUTED, fontStyle: 'italic' }}>{xLabel}</text>
        <text x={10} y={PT + plotH / 2} textAnchor="middle" transform={`rotate(-90 10 ${PT + plotH / 2})`} style={{ fontSize: 9, fill: MUTED, fontStyle: 'italic' }}>{yLabel}</text>
      </svg>
      <div className="flex items-center gap-4 text-[10px] text-text-muted">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-primary/75" />
          each dot = one part
        </span>
        {trend && (
          <span className="flex items-center gap-1.5">
            <span className="w-4 h-0 border-t-2 border-dashed border-success" />
            trend
          </span>
        )}
      </div>
    </div>
  )
}
