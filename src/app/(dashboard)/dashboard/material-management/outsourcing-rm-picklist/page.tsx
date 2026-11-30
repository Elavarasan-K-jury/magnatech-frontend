'use client'

import { Fragment, useCallback, useEffect, useState } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { ChevronDown, Eye, Layers } from 'lucide-react'
import { fmtQty } from '@/lib/utils'
import { toast } from '@/components/ui/Toast'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import * as api from '@/lib/api'
import type { OutsourcingOrder, OutsourcingOrderItem, OutsourcingOrderLineMaterial } from '@/types'

function formatMake(make: unknown) {
  if (!make) return '-'
  if (Array.isArray(make)) {
    const values = make.map((entry) => {
      if (typeof entry === 'string') return entry
      if (entry && typeof entry === 'object') {
        const record = entry as Record<string, unknown>
        return [record.name, record.partNumber].filter(Boolean).join(' ')
      }
      return String(entry)
    }).filter(Boolean)
    return values.length ? values.join(', ') : '-'
  }
  if (typeof make === 'object') return JSON.stringify(make)
  return String(make)
}

function lineMaterials(line: OutsourcingOrderItem) {
  return line.materials || []
}

function lineRmCount(line: OutsourcingOrderItem) {
  return line.rmLineCount ?? lineMaterials(line).length
}

function lineRmTotal(line: OutsourcingOrderItem) {
  if (line.rmTotalQty != null) return Number(line.rmTotalQty) || 0
  return lineMaterials(line).reduce((sum, material) => (
    sum + (material.quantityTotal != null
      ? Number(material.quantityTotal) || 0
      : (Number(material.quantityRequired) || 0) * (Number(line.quantity) || 0))
  ), 0)
}

function RmMaterialsTable({ line }: { line: OutsourcingOrderItem }) {
  const materials = lineMaterials(line)
  if (!materials.length) {
    return <p className="px-3 py-2 text-[11px] text-text-muted">No RM snapshot available for this line.</p>
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[11px]">
        <thead>
          <tr className="border-b border-border bg-surface">
            <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">RM Part No</th>
            <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">Name</th>
            <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">Revision</th>
            <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">Make</th>
            <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">Manufacturing No</th>
            <th className="px-2.5 py-1.5 text-right font-medium text-text-muted">Qty / Sub Assy</th>
            <th className="px-2.5 py-1.5 text-right font-medium text-text-muted">Total Required</th>
            <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">Unit</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {materials.map((material: OutsourcingOrderLineMaterial, index: number) => (
            <tr key={`${material.partId || material.partNo}-${index}`}>
              <td className="px-2.5 py-1.5 text-text-primary font-medium">{material.partNo}</td>
              <td className="px-2.5 py-1.5 text-text-muted">{material.partName || '-'}</td>
              <td className="px-2.5 py-1.5 text-text-muted">{material.revision || '-'}</td>
              <td className="px-2.5 py-1.5 text-text-muted">{formatMake(material.make)}</td>
              <td className="px-2.5 py-1.5 text-text-muted">{formatMake(material.manufacturingNo)}</td>
              <td className="px-2.5 py-1.5 text-right text-text-muted">{fmtQty(material.quantityRequired)}</td>
              <td className="px-2.5 py-1.5 text-right text-text-primary font-medium">
                {fmtQty(material.quantityTotal != null
                  ? material.quantityTotal
                  : (Number(material.quantityRequired) || 0) * (Number(line.quantity) || 0))}
              </td>
              <td className="px-2.5 py-1.5 text-text-muted">{material.unit || '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function LineCard({ line }: { line: OutsourcingOrderItem }) {
  return (
    <div className="rounded-xl border border-border overflow-hidden">
      <div className="grid gap-3 bg-surface-muted px-3 py-2.5 sm:grid-cols-3">
        <div>
          <p className="text-[10px] uppercase tracking-wide text-text-muted">Product</p>
          <p className="text-xs font-medium text-text-primary">{line.productNo || '-'}</p>
          <p className="text-[10px] text-text-muted">{line.productName || ''}</p>
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-wide text-text-muted">Sub Assy</p>
          <p className="text-xs font-medium text-text-primary">{line.subAssemblyCode || '-'}</p>
          <p className="text-[10px] text-text-muted">{line.subAssemblyName || ''}</p>
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-wide text-text-muted">Sub Assy Qty</p>
          <p className="text-xs font-medium text-text-primary">{fmtQty(line.quantity)} {line.unit || ''}</p>
        </div>
      </div>
      <RmMaterialsTable line={line} />
    </div>
  )
}

export default function OutsourcingRmPicklistPage() {
  const { getName } = useFeatureNames()
  const [orders, setOrders] = useState<OutsourcingOrder[]>([])
  const [total, setTotal] = useState(0)
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())
  const [viewOrder, setViewOrder] = useState<OutsourcingOrder | null>(null)

  const loadPicklist = useCallback(() => {
    const params: Record<string, string> = {
      page: String(page),
      limit: String(pageSize),
    }
    if (search.trim()) params.search = search.trim()
    if (dateFrom) params.startDate = dateFrom
    if (dateTo) params.endDate = dateTo

    api.getOutsourcingRmPicklist(params)
      .then((res) => {
        setOrders(res.data || [])
        setTotal(res.meta?.total ?? (res.data || []).length)
      })
      .catch(() => {
        setOrders([])
        setTotal(0)
        toast.error('Failed to load RM picklist')
      })
  }, [page, pageSize, search, dateFrom, dateTo])

  useEffect(() => {
    const timer = setTimeout(loadPicklist, 250)
    return () => clearTimeout(timer)
  }, [loadPicklist])

  function toggleGroup(key: string) {
    setExpandedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function resetFilters() {
    setSearch('')
    setDateFrom('')
    setDateTo('')
    setPage(1)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Material Management</span><span>/</span><span className="text-text-primary font-medium">{getName('outsourcing_rm_picklist')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold text-text-primary">{getName('outsourcing_rm_picklist')}</h1>
              <p className="mt-0.5 text-sm text-text-muted">Approved outsourcing orders with linked raw materials</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-semibold text-primary">
              <Layers className="h-3.5 w-3.5" />
              {total} order{total === 1 ? '' : 's'}
            </span>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search RM picklist no, PO, product, sub assy, RM, make or manufacturing no..."
            searchValue={search}
            onSearchChange={(value) => { setSearch(value); setPage(1) }}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={(value) => { setDateFrom(value); setPage(1) }}
            onDateToChange={(value) => { setDateTo(value); setPage(1) }}
            onReset={resetFilters}
            count={total}
          />

          {orders.length === 0 ? (
            <p className="py-6 text-center text-xs text-text-muted">
              {search || dateFrom || dateTo ? 'No approved outsourcing picklists match the filters.' : 'No approved outsourcing picklists yet.'}
            </p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="w-8 px-3 py-2 text-left font-medium text-text-muted"></th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">RM Picklist No</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Outsourcing PO</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Supplier</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Product / Sub Assy</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">RM Lines</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">Total RM Qty</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {orders.map((order) => {
                      const lines = order.lines || order.items || []
                      const open = expandedKeys.has(order.id)
                      const rmLines = lines.reduce((sum, line) => sum + lineRmCount(line), 0)
                      const rmTotal = lines.reduce((sum, line) => sum + lineRmTotal(line), 0)
                      return (
                        <Fragment key={order.id}>
                          <tr className={`cursor-pointer transition-colors ${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`} onClick={() => toggleGroup(order.id)}>
                            <td className="px-3 py-2.5">
                              <button onClick={(event) => { event.stopPropagation(); toggleGroup(order.id) }} className="rounded p-1 text-text-muted hover:text-primary">
                                <ChevronDown className={`h-4 w-4 transition-transform ${open ? '' : '-rotate-90'}`} />
                              </button>
                            </td>
                            <td className="px-3 py-2.5 font-semibold text-text-primary whitespace-nowrap">{order.rmPicklistNumber || '-'}</td>
                            <td className="px-3 py-2.5 font-medium text-text-primary">{order.outsourcingPoNumber}</td>
                            <td className="px-3 py-2.5 text-text-muted">{order.poDate || '-'}</td>
                            <td className="px-3 py-2.5 text-text-primary">{order.supplier?.name || '-'}</td>
                            <td className="px-3 py-2.5 text-text-muted">
                              {lines.length
                                ? lines.map((line) => `${line.productNo || '-'} / ${line.subAssemblyCode || '-'}`).join(', ')
                                : '-'}
                            </td>
                            <td className="px-3 py-2.5 text-right font-medium text-text-primary">{rmLines}</td>
                            <td className="px-3 py-2.5 text-right font-medium text-text-primary">{fmtQty(rmTotal)}</td>
                            <td className="px-3 py-2.5 text-right">
                              <button
                                onClick={(event) => { event.stopPropagation(); setViewOrder(order) }}
                                className="rounded-lg p-1.5 text-text-muted hover:bg-sidebar-hover hover:text-primary"
                                title="View picklist"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                          {open && (
                            <tr>
                              <td colSpan={9} className="bg-surface-muted px-6 py-3">
                                <div className="space-y-3">
                                  {lines.length
                                    ? lines.map((line, index) => <LineCard key={line.id || `${line.subAssemblyId}-${index}`} line={line} />)
                                    : <p className="py-2 text-center text-xs text-text-muted">No line items</p>}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination
                total={total}
                page={page}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={(size) => { setPageSize(size); setPage(1) }}
              />
            </>
          )}
        </CardContent>
      </Card>

      <SlidePanel
        mode="view"
        open={Boolean(viewOrder)}
        onClose={() => setViewOrder(null)}
        title={viewOrder?.rmPicklistNumber || 'RM Picklist'}
        width="lg"
      >
        {viewOrder && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4 rounded-xl border border-border bg-surface-muted p-4">
              <div>
                <p className="text-[10px] uppercase tracking-wide text-text-muted">RM Picklist No</p>
                <p className="text-sm font-semibold text-text-primary">{viewOrder.rmPicklistNumber || '-'}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-text-muted">Outsourcing PO</p>
                <p className="text-sm font-semibold text-text-primary">{viewOrder.outsourcingPoNumber}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-text-muted">PO Date</p>
                <p className="text-sm font-medium text-text-primary">{viewOrder.poDate || '-'}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-text-muted">Supplier</p>
                <p className="text-sm font-medium text-text-primary">{viewOrder.supplier?.name || '-'}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-text-muted">Status</p>
                <p className="text-sm font-medium capitalize text-text-primary">{viewOrder.status}</p>
              </div>
            </div>

            <div className="space-y-3">
              {(viewOrder.lines || viewOrder.items || []).map((line, index) => (
                <LineCard key={line.id || `${line.subAssemblyId}-${index}`} line={line} />
              ))}
            </div>
          </div>
        )}
      </SlidePanel>
    </div>
  )
}
