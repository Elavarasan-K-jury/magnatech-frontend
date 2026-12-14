'use client'

import { useState, useEffect, useMemo } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Boxes, RefreshCw, Search, ChevronDown, Layers, AlertTriangle } from 'lucide-react'
import { getStockShortageGroups } from '@/lib/api'
import { toast } from '@/components/ui/Toast'
import { fmtQty } from '@/lib/utils'
import type { ShortageMaterialSummary, StockShortage, StockShortageGroup } from '@/types'

type DisplayStatus = ShortageMaterialSummary['status'] | StockShortageGroup['status']

const STATUS_META: Record<DisplayStatus, { label: string; className: string }> = {
  open: { label: 'PO Required', className: 'bg-error/15 text-error' },
  po_created: { label: 'PO Created', className: 'bg-primary/15 text-primary' },
  inward_created: { label: 'Inward Pending', className: 'bg-warning/15 text-warning' },
  closed: { label: 'Closed', className: 'bg-success/15 text-success' },
  covered: { label: 'Covered', className: 'bg-success/15 text-success' },
}

function statusMeta(status: DisplayStatus) {
  return STATUS_META[status] || STATUS_META.covered
}

function purchasePrice(row: ShortageMaterialSummary | StockShortage) {
  if (row.lastPurchasePrice == null) return '—'
  const price = Number(row.lastPurchasePrice).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `Rs ${price}${row.lastPurchaseUnit ? `/${row.lastPurchaseUnit}` : ''}`
}

function subAssemblyLabel(row: { code?: string | null; name?: string | null }) {
  const code = String(row.code || '').trim()
  const name = String(row.name || '').trim()
  if (code && name) return `${code} - ${name}`
  return code || name || 'Sub Assy'
}

function groupMatchesSearch(group: StockShortageGroup, q: string) {
  if (!q) return true
  const haystack = [
    group.productPartNo,
    group.productPartName,
    group.workOrderBatchNumber,
    ...(group.mrNumbers || []),
    ...group.subAssemblies.map(subAssemblyLabel),
    ...group.directMaterials.flatMap((row) => [row.partNumber, row.partName, row.poNumber, row.lastPoNumber]),
    ...group.subAssemblyMaterials.flatMap((row) => [row.partNumber, row.partName, row.poNumber, row.lastPoNumber, ...(row.subAssemblyLabels || [])]),
  ]
  return haystack.some((value) => String(value || '').toLowerCase().includes(q))
}

function reorderMatchesSearch(row: StockShortage, q: string) {
  if (!q) return true
  return [row.partNumber, row.partName, row.poNumber, row.lastPoNumber]
    .some((value) => String(value || '').toLowerCase().includes(q))
}

function inspectionText(row: ShortageMaterialSummary | StockShortage) {
  if (Number(row.acceptedQty) > 0 || Number(row.rejectedQty) > 0) {
    const unit = row.unit ? ` ${row.unit}` : ''
    return (
      <span>
        <span className="text-success">{fmtQty(row.acceptedQty)}{unit} ok</span>
        {' / '}
        <span className={Number(row.rejectedQty) > 0 ? 'text-error font-semibold' : 'text-text-muted'}>{fmtQty(row.rejectedQty)}{unit} rej</span>
      </span>
    )
  }
  if (row.status === 'inward_created') return 'Pending'
  return '—'
}

export default function ShortageStockPage() {
  const [groups, setGroups] = useState<StockShortageGroup[]>([])
  const [reorderRows, setReorderRows] = useState<StockShortage[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  const load = async () => {
    try {
      const data = await getStockShortageGroups(false)
      setGroups(data.groups || [])
      setReorderRows(data.reorderRows || [])
    } catch (err) {
      const apiMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
      toast.error(apiMsg || (err instanceof Error ? err.message : 'Failed to load shortages'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const data = await getStockShortageGroups(false)
        if (!cancelled) {
          setGroups(data.groups || [])
          setReorderRows(data.reorderRows || [])
        }
      } catch (err) {
        const apiMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
        toast.error(apiMsg || (err instanceof Error ? err.message : 'Failed to load shortages'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [])

  function toggleExpanded(key: string) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const visibleGroups = useMemo(() => {
    const q = search.trim().toLowerCase()
    return groups.filter((group) => groupMatchesSearch(group, q))
  }, [groups, search])

  const visibleReorderRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return reorderRows.filter((row) => reorderMatchesSearch(row, q))
  }, [reorderRows, search])

  if (loading) {
    return <div className="flex items-center justify-center h-64"><p className="text-text-muted text-sm">Loading...</p></div>
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: 'rgba(191, 155, 81, 0.1)' }}>
              <Boxes className="w-5 h-5" style={{ color: '#bf9b51' }} />
            </div>
            <div>
              <h1 className="text-lg font-bold text-text-primary">Shortage Stock</h1>
              <p className="text-sm text-text-muted mt-0.5">
                Sub Assembly and raw-material shortages grouped by work order and product
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold bg-error/15 text-error px-2 py-1 rounded-full">
              {visibleGroups.length} group{visibleGroups.length !== 1 ? 's' : ''}
            </span>
            <Button variant="secondary" size="sm" onClick={() => { setLoading(true); load() }}>
              <RefreshCw className="w-4 h-4 mr-1" />Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex justify-end mb-3">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-muted" />
              <input
                type="text"
                placeholder="Search product, work order, Sub Assy, part or PO..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-border bg-surface text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </div>

          {visibleGroups.length === 0 ? (
            <div className="border border-dashed border-border rounded-lg py-10 text-center">
              <p className="text-sm text-text-muted">No shortages — all requirements are covered by stock</p>
            </div>
          ) : (
            <div className="space-y-2">
              {visibleGroups.map((group) => {
                const open = expanded.has(group.key)
                const meta = statusMeta(group.status)
                const rmCount = group.directMaterials.length + group.subAssemblyMaterials.length
                return (
                  <div key={group.key} className="border border-border rounded-lg overflow-hidden bg-surface">
                    <button
                      onClick={() => toggleExpanded(group.key)}
                      className={`w-full flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors ${open ? 'bg-sidebar-hover/60' : 'bg-surface-muted hover:bg-sidebar-hover/40'}`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ChevronDown className={`w-4 h-4 shrink-0 text-text-muted transition-transform ${open ? '' : '-rotate-90'}`} />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="text-xs font-semibold text-text-primary">{group.productPartNo || '—'}</span>
                            <span className="text-[11px] text-text-muted truncate">{group.productPartName || ''}</span>
                          </div>
                          <div className="text-[10px] text-text-muted mt-0.5">
                            WO {group.workOrderBatchNumber || '—'} · Qty {fmtQty(group.workOrderQty)} · {group.mrNumbers.length > 0 ? group.mrNumbers.join(', ') : 'No MR'}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {group.subAssemblies.length > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium">
                            <Layers className="w-2.5 h-2.5" />{group.subAssemblies.length} Sub Assy
                          </span>
                        )}
                        {rmCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sidebar-hover text-text-muted text-[10px] font-medium">
                            <Boxes className="w-2.5 h-2.5" />{rmCount} RM
                          </span>
                        )}
                        {group.rmShortageTotal > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-error/15 text-error text-[10px] font-semibold">
                            <AlertTriangle className="w-2.5 h-2.5" />RM shortage {fmtQty(group.rmShortageTotal)}
                          </span>
                        )}
                        {group.status !== 'covered' && (
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${meta.className}`}>
                            {meta.label}
                          </span>
                        )}
                      </div>
                    </button>

                    {open && (
                      <div className="p-3 space-y-3 border-t border-border">
                        {group.subAssemblies.length > 0 && (
                          <div className="rounded-lg border border-border overflow-hidden">
                            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-surface-muted border-b border-border">
                              <div className="flex items-center gap-2">
                                <Layers className="w-3.5 h-3.5 text-primary" />
                                <span className="text-xs font-semibold text-text-primary">Sub Assemblies</span>
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium">
                                  {group.subAssemblies.length} required
                                </span>
                              </div>
                              <span className="text-[10px] text-text-muted">
                                Total required: <span className="font-semibold text-text-primary">{fmtQty(group.subAssemblyRequiredTotal)}</span>
                              </span>
                            </div>
                            <div className="overflow-x-auto">
                              <table className="w-full text-xs">
                                <thead>
                                  <tr className="border-b border-border bg-surface">
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Product No</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Product Name</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Work Order</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Sub Assembly</th>
                                    <th className="px-3 py-2 text-right font-medium text-text-muted">Qty / Product</th>
                                    <th className="px-3 py-2 text-right font-medium text-text-muted">WO Qty</th>
                                    <th className="px-3 py-2 text-right font-medium text-text-muted">Total Qty</th>
                                    <th className="px-3 py-2 text-right font-medium text-text-muted">Shortage Qty</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                  {group.subAssemblies.map((sub) => (
                                    <tr key={sub.key} className="hover:bg-sidebar-hover/40">
                                      <td className="px-3 py-2 text-text-muted whitespace-nowrap">{group.productPartNo || '—'}</td>
                                      <td className="px-3 py-2 text-text-muted max-w-[160px] truncate">{group.productPartName || '—'}</td>
                                      <td className="px-3 py-2 text-text-muted whitespace-nowrap">{group.workOrderBatchNumber || '—'}</td>
                                      <td className="px-3 py-2 text-text-primary font-medium">
                                        <span className="inline-flex items-center gap-1.5">
                                          <Layers className="w-3 h-3 text-primary" />{subAssemblyLabel(sub)}
                                        </span>
                                      </td>
                                      <td className="px-3 py-2 text-right text-text-muted">{fmtQty(sub.qtyPerProduct)}</td>
                                      <td className="px-3 py-2 text-right text-text-muted">{fmtQty(group.workOrderQty)}</td>
                                      <td className="px-3 py-2 text-right text-text-primary font-medium">{fmtQty(sub.qtyTotal)}</td>
                                      <td className="px-3 py-2 text-right text-error font-bold">{fmtQty(sub.shortageQty)}</td>
                                      <td className="px-3 py-2">
                                        <span className="inline-block px-2 py-0.5 rounded-full bg-warning/15 text-warning text-[10px] font-semibold">Required</span>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}

                        {group.directMaterials.length > 0 && (
                          <div className="rounded-lg border border-border overflow-hidden">
                            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-surface-muted border-b border-border">
                              <div className="flex items-center gap-2">
                                <Boxes className="w-3.5 h-3.5 text-text-muted" />
                                <span className="text-xs font-semibold text-text-primary">Direct Raw Materials (Product Level)</span>
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-sidebar-hover text-text-muted text-[10px] font-medium">
                                  {group.directMaterials.length} component{group.directMaterials.length !== 1 ? 's' : ''}
                                </span>
                              </div>
                            </div>
                            <div className="overflow-x-auto">
                              <table className="w-full text-xs">
                                <thead>
                                  <tr className="border-b border-border bg-surface">
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Product No</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Product Name</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Work Order</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Part No</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Part Name</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                                    <th className="px-3 py-2 text-right font-medium text-text-muted">Qty / Product</th>
                                    <th className="px-3 py-2 text-right font-medium text-text-muted">Total Qty</th>
                                    <th className="px-3 py-2 text-right font-medium text-text-muted">Shortage Qty</th>
                                    <th className="px-3 py-2 text-right font-medium text-text-muted">Available</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">PO No</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Previous Price</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Inspection</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                  {group.directMaterials.map((row) => {
                                    const meta = statusMeta(row.status)
                                    return (
                                      <tr key={row.key} className="hover:bg-sidebar-hover/40">
                                        <td className="px-3 py-2 text-text-muted whitespace-nowrap">{group.productPartNo || '—'}</td>
                                        <td className="px-3 py-2 text-text-muted max-w-[160px] truncate">{group.productPartName || '—'}</td>
                                        <td className="px-3 py-2 text-text-muted whitespace-nowrap">{group.workOrderBatchNumber || '—'}</td>
                                        <td className="px-3 py-2 text-text-primary font-semibold whitespace-nowrap">{row.partNumber}</td>
                                        <td className="px-3 py-2 text-text-muted max-w-[180px] truncate">{row.partName || '—'}</td>
                                        <td className="px-3 py-2 text-text-muted">{row.unit || '—'}</td>
                                        <td className="px-3 py-2 text-right text-text-muted">{fmtQty(row.qtyPerProduct)}</td>
                                        <td className="px-3 py-2 text-right text-text-primary font-medium">{fmtQty(row.qtyTotal)}</td>
                                        <td className={`px-3 py-2 text-right font-bold ${row.shortageQty > 0 ? 'text-error' : 'text-text-muted'}`}>{fmtQty(row.shortageQty)}</td>
                                        <td className="px-3 py-2 text-right text-text-muted">{fmtQty(row.availableQty)}</td>
                                        <td className="px-3 py-2">
                                          <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${meta.className}`}>{meta.label}</span>
                                        </td>
                                        <td className="px-3 py-2 text-text-muted">{row.poNumber || row.lastPoNumber || '—'}</td>
                                        <td className="px-3 py-2 text-text-muted">{purchasePrice(row)}</td>
                                        <td className="px-3 py-2 text-text-muted">{inspectionText(row)}</td>
                                      </tr>
                                    )
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}

                        {group.subAssemblyMaterials.length > 0 && (
                          <div className="rounded-lg border border-border overflow-hidden">
                            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-surface-muted border-b border-border">
                              <div className="flex items-center gap-2">
                                <Layers className="w-3.5 h-3.5 text-primary" />
                                <span className="text-xs font-semibold text-text-primary">Sub Assy Raw Materials</span>
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium">
                                  {group.subAssemblyMaterials.length} merged row{group.subAssemblyMaterials.length !== 1 ? 's' : ''}
                                </span>
                              </div>
                              <span className="text-[10px] text-text-muted">Shared materials across Sub Assemblies are merged</span>
                            </div>
                            <div className="overflow-x-auto">
                              <table className="w-full text-xs">
                                <thead>
                                  <tr className="border-b border-border bg-surface">
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Product No</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Product Name</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Work Order</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Part No</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Part Name</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Sub Assembly</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                                    <th className="px-3 py-2 text-right font-medium text-text-muted">Qty / Product</th>
                                    <th className="px-3 py-2 text-right font-medium text-text-muted">Total Qty</th>
                                    <th className="px-3 py-2 text-right font-medium text-text-muted">Shortage Qty</th>
                                    <th className="px-3 py-2 text-right font-medium text-text-muted">Available</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">PO No</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Previous Price</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Inspection</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                  {group.subAssemblyMaterials.map((row) => {
                                    const meta = statusMeta(row.status)
                                    return (
                                      <tr key={row.key} className="hover:bg-sidebar-hover/40">
                                        <td className="px-3 py-2 text-text-muted whitespace-nowrap">{group.productPartNo || '—'}</td>
                                        <td className="px-3 py-2 text-text-muted max-w-[160px] truncate">{group.productPartName || '—'}</td>
                                        <td className="px-3 py-2 text-text-muted whitespace-nowrap">{group.workOrderBatchNumber || '—'}</td>
                                        <td className="px-3 py-2 text-text-primary font-semibold whitespace-nowrap">{row.partNumber}</td>
                                        <td className="px-3 py-2 text-text-muted max-w-[160px] truncate">{row.partName || '—'}</td>
                                        <td className="px-3 py-2">
                                          <div className="flex flex-wrap gap-1 max-w-[220px]">
                                            {(row.subAssemblyLabels || []).length === 0 ? (
                                              <span className="text-text-muted">—</span>
                                            ) : row.subAssemblyLabels.map((label) => (
                                              <span key={label} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium">
                                                <Layers className="w-2.5 h-2.5" />{label}
                                              </span>
                                            ))}
                                          </div>
                                        </td>
                                        <td className="px-3 py-2 text-text-muted">{row.unit || '—'}</td>
                                        <td className="px-3 py-2 text-right text-text-muted">{fmtQty(row.qtyPerProduct)}</td>
                                        <td className="px-3 py-2 text-right text-text-primary font-medium">{fmtQty(row.qtyTotal)}</td>
                                        <td className={`px-3 py-2 text-right font-bold ${row.shortageQty > 0 ? 'text-error' : 'text-text-muted'}`}>{fmtQty(row.shortageQty)}</td>
                                        <td className="px-3 py-2 text-right text-text-muted">{fmtQty(row.availableQty)}</td>
                                        <td className="px-3 py-2">
                                          <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${meta.className}`}>{meta.label}</span>
                                        </td>
                                        <td className="px-3 py-2 text-text-muted">{row.poNumber || row.lastPoNumber || '—'}</td>
                                        <td className="px-3 py-2 text-text-muted">{purchasePrice(row)}</td>
                                        <td className="px-3 py-2 text-text-muted">{inspectionText(row)}</td>
                                      </tr>
                                    )
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {visibleReorderRows.length > 0 && (
            <div className="mt-4 rounded-lg border border-border overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-surface-muted border-b border-border">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-warning" />
                  <span className="text-xs font-semibold text-text-primary">Stock Register — Below Reorder Level</span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-warning/15 text-warning text-[10px] font-medium">
                    {visibleReorderRows.length} item{visibleReorderRows.length !== 1 ? 's' : ''}
                  </span>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border bg-surface">
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Part No</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Part Name</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">Current Stock</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">Reorder Level</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">Shortage Qty</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">PO No</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Previous Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {visibleReorderRows.map((row) => (
                      <tr key={row.id} className="hover:bg-sidebar-hover/40">
                        <td className="px-3 py-2 text-text-primary font-semibold whitespace-nowrap">{row.partNumber}</td>
                        <td className="px-3 py-2 text-text-muted max-w-[180px] truncate">{row.partName || '—'}</td>
                        <td className="px-3 py-2 text-text-muted">{row.unit || '—'}</td>
                        <td className="px-3 py-2 text-right text-text-muted">{fmtQty(row.availableStock)}</td>
                        <td className="px-3 py-2 text-right text-text-muted">{fmtQty(row.requiredQty)}</td>
                        <td className="px-3 py-2 text-right text-error font-bold">{fmtQty(row.pendingQty)}</td>
                        <td className="px-3 py-2">
                          <span className="inline-block px-2 py-0.5 rounded-full bg-warning/15 text-warning text-[10px] font-semibold">Below Reorder</span>
                        </td>
                        <td className="px-3 py-2 text-text-muted">{row.poNumber || row.lastPoNumber || '—'}</td>
                        <td className="px-3 py-2 text-text-muted">{purchasePrice(row)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="mt-3">
            <p className="text-[11px] text-text-muted">
              Sub Assembly quantities are calculated from BOM Sub Assy qty × work order qty; Sub Assembly shortage equals required quantity until outsourcing is implemented.
              Direct raw materials and Sub Assy raw materials are shown separately. Shared raw materials used by multiple Sub Assemblies are merged into one row with quantities and shortage summed.
              When the same raw material is also used directly, its stock shortage is split proportionally between the direct and Sub Assy rows.
              Requirement shortages close automatically once inspected stock covers the requirement; stock-register shortages clear once stock recovers.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
