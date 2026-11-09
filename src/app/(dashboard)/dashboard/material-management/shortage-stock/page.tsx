'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Boxes, RefreshCw, Search } from 'lucide-react'
import { getStockShortages } from '@/lib/api'
import { toast } from '@/components/ui/Toast'
import { fmtQty } from '@/lib/utils'
import type { StockShortage } from '@/types'

const STATUS_META: Record<StockShortage['status'], { label: string; className: string }> = {
  open: { label: 'PO Required', className: 'bg-error/15 text-error' },
  po_created: { label: 'PO Created', className: 'bg-primary/15 text-primary' },
  inward_created: { label: 'Inward Received — Inspection Pending', className: 'bg-warning/15 text-warning' },
  closed: { label: 'Closed', className: 'bg-success/15 text-success' },
}

function statusMeta(row: StockShortage) {
  if (row.source === 'stock_register') {
    return { label: 'Below Reorder', className: 'bg-warning/15 text-warning' }
  }
  return STATUS_META[row.status]
}

function purchasePrice(row: StockShortage) {
  if (row.lastPurchasePrice == null) return '—'
  const price = Number(row.lastPurchasePrice).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `Rs ${price}${row.lastPurchaseUnit ? `/${row.lastPurchaseUnit}` : ''}`
}

export default function ShortageStockPage() {
  const [rows, setRows] = useState<StockShortage[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  const load = async () => {
    try {
      const data = await getStockShortages(false)
      setRows(data)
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
        const data = await getStockShortages(false)
        if (!cancelled) setRows(data)
      } catch (err) {
        const apiMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
        toast.error(apiMsg || (err instanceof Error ? err.message : 'Failed to load shortages'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [])

  const visible = rows.filter((r) => {
    if (r.status === 'closed') return false
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      r.partNumber.toLowerCase().includes(q) ||
      (r.partName || '').toLowerCase().includes(q) ||
      (r.workOrderNumber || r.workOrderBatchNumber || '').toLowerCase().includes(q) ||
      (r.mrNumber || '').toLowerCase().includes(q) ||
      (r.poNumber || r.lastPoNumber || '').toLowerCase().includes(q)
    )
  })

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
                Parts required by production that are not yet in stock — track from PO until inspection closes them
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold bg-error/15 text-error px-2 py-1 rounded-full">{visible.length} active</span>
            <Button variant="secondary" size="sm" onClick={() => { setLoading(true); load() }}>
              <RefreshCw className="w-4 h-4 mr-1" />Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex justify-end mb-3">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-muted" />
              <input
                type="text"
                placeholder="Search part, work order or PO..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-border bg-surface text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </div>

          <div className="overflow-x-auto border border-border rounded-lg">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-surface-muted text-text-muted text-left">
                  <th className="px-3 py-2 font-semibold">Part No</th>
                  <th className="px-3 py-2 font-semibold">Part Name</th>
                  <th className="px-3 py-2 font-semibold">Work Order No</th>
                  <th className="px-3 py-2 font-semibold text-right">Required</th>
                  <th className="px-3 py-2 font-semibold text-right">Available</th>
                  <th className="px-3 py-2 font-semibold text-right">Shortage</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold">PO No</th>
                  <th className="px-3 py-2 font-semibold">Previous Price</th>
                  <th className="px-3 py-2 font-semibold">Inspection</th>
                </tr>
              </thead>
              <tbody>
                {visible.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-3 py-8 text-center text-text-muted">
                      No shortages — all requirements are covered by stock
                    </td>
                  </tr>
                ) : (
                  visible.map((r) => (
                    <tr key={r.id} className="border-t border-border/50 hover:bg-sidebar-hover/40 transition-colors">
                      <td className="px-3 py-2 font-semibold text-text-primary">{r.partNumber}</td>
                      <td className="px-3 py-2 text-text-muted max-w-[180px] truncate">{r.partName || '—'}</td>
                      <td className="px-3 py-2 text-text-muted">{r.workOrderNumber || r.workOrderBatchNumber || '—'}</td>
                      <td className="px-3 py-2 text-right text-text-primary">{fmtQty(r.requiredQty)}{r.unit ? ` ${r.unit}` : ''}</td>
                      <td className="px-3 py-2 text-right text-text-muted">{fmtQty(r.availableStock)}</td>
                      <td className="px-3 py-2 text-right font-bold text-error">{fmtQty(r.pendingQty)}</td>
                      <td className="px-3 py-2">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${statusMeta(r).className}`}>
                          {statusMeta(r).label}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-text-muted">{r.poNumber || r.lastPoNumber || '—'}</td>
                      <td className="px-3 py-2 text-text-muted">{purchasePrice(r)}</td>
                      <td className="px-3 py-2 text-text-muted">
                        {Number(r.acceptedQty) > 0 || Number(r.rejectedQty) > 0 ? (
                          <span>
                            <span className="text-success">{fmtQty(r.acceptedQty)} ok</span>
                            {' / '}
                            <span className={Number(r.rejectedQty) > 0 ? 'text-error font-semibold' : 'text-text-muted'}>{fmtQty(r.rejectedQty)} rej</span>
                          </span>
                        ) : r.status === 'inward_created' ? (
                          'Pending'
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-3">
            <p className="text-[11px] text-text-muted">
              Requirement shortages close automatically once inspected stock covers the requirement. Rejected quantities return here until a follow-up PO is raised.
              Stock-register shortages appear when current stock is below reorder level and clear automatically once stock recovers.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
