'use client'

import { Fragment, useCallback, useEffect, useState } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { Select } from '@/components/ui/Select'
import { AlertTriangle, ChevronDown, IndianRupee, Layers, Package, Warehouse } from 'lucide-react'
import { fmtQty } from '@/lib/utils'
import { toast } from '@/components/ui/Toast'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import * as api from '@/lib/api'
import type { VendorStockGroup, VendorStockSummary, VendorStockVendor } from '@/types'

function money(value: number | null | undefined) {
  return `Rs ${Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function SummaryCard({
  label,
  value,
  icon: Icon,
}: {
  label: string
  value: string | number
  icon: React.ComponentType<{ className?: string }>
}) {
  return (
    <div className="rounded-xl border border-border bg-surface-muted px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] uppercase tracking-wide text-text-muted">{label}</p>
        <Icon className="h-4 w-4 text-primary" />
      </div>
      <p className="mt-1 text-lg font-bold text-text-primary">{value}</p>
    </div>
  )
}

export default function VendorStockPage() {
  const { getName } = useFeatureNames()
  const [groups, setGroups] = useState<VendorStockGroup[]>([])
  const [summary, setSummary] = useState<VendorStockSummary | null>(null)
  const [vendors, setVendors] = useState<VendorStockVendor[]>([])
  const [total, setTotal] = useState(0)
  const [search, setSearch] = useState('')
  const [vendorId, setVendorId] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(false)

  const loadVendorStock = useCallback(() => {
    const params: Record<string, string> = {
      page: String(page),
      limit: String(pageSize),
    }
    if (search.trim()) params.search = search.trim()
    if (vendorId) params.vendorId = vendorId
    if (dateFrom) params.startDate = dateFrom
    if (dateTo) params.endDate = dateTo

    setLoading(true)
    api.getVendorStock(params)
      .then((res) => {
        setGroups(res.data || [])
        setTotal(res.meta?.total ?? (res.data || []).length)
        setSummary(res.meta?.summary ?? null)
      })
      .catch(() => {
        setGroups([])
        setTotal(0)
        setSummary(null)
        toast.error('Failed to load vendor stock')
      })
      .finally(() => setLoading(false))
  }, [page, pageSize, search, vendorId, dateFrom, dateTo])

  useEffect(() => {
    const timer = setTimeout(loadVendorStock, 250)
    return () => clearTimeout(timer)
  }, [loadVendorStock])

  useEffect(() => {
    api.getVendorStockVendors()
      .then(setVendors)
      .catch(() => setVendors([]))
  }, [])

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
    setVendorId('')
    setDateFrom('')
    setDateTo('')
    setPage(1)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Material Management</span><span>/</span><span className="text-text-primary font-medium">{getName('vendor_stock')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold text-text-primary">{getName('vendor_stock')}</h1>
              <p className="mt-0.5 text-sm text-text-muted">RM issued to outsourcing vendors, valued at latest purchase order price</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-semibold text-primary">
              <Warehouse className="h-3.5 w-3.5" />
              {total} group{total === 1 ? '' : 's'}
            </span>
          </div>
        </CardHeader>
        <CardContent>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <SummaryCard label="Vendors" value={summary?.vendors ?? 0} icon={Warehouse} />
            <SummaryCard label="RM Picklists" value={summary?.picklists ?? 0} icon={Layers} />
            <SummaryCard label="RM Lines" value={summary?.rmLines ?? 0} icon={Package} />
            <SummaryCard label="Issued Value" value={money(summary?.issuedValue)} icon={IndianRupee} />
            <SummaryCard label="Received Value" value={money(summary?.receivedValue)} icon={IndianRupee} />
            <SummaryCard label="Pending Value" value={money(summary?.pendingValue)} icon={IndianRupee} />
          </div>

          <FilterBar
            searchPlaceholder="Search vendor, RM picklist, PO, sub assy, product, RM, make or heat code..."
            searchValue={search}
            onSearchChange={(value) => { setSearch(value); setPage(1) }}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={(value) => { setDateFrom(value); setPage(1) }}
            onDateToChange={(value) => { setDateTo(value); setPage(1) }}
            onReset={resetFilters}
            count={total}
            countLabel="group"
          >
            <div className="w-56">
              <Select
                id="vendorStockVendor"
                label="Vendor"
                options={[
                  { value: '', label: 'All Vendors' },
                  ...vendors.map((vendor) => ({
                    value: vendor.id,
                    label: `${vendor.name}${vendor.code ? ` (${vendor.code})` : ''}`,
                  })),
                ]}
                value={vendorId}
                onChange={(event) => { setVendorId(event.target.value); setPage(1) }}
              />
            </div>
          </FilterBar>

          {loading ? (
            <p className="py-6 text-center text-xs text-text-muted">Loading vendor stock...</p>
          ) : groups.length === 0 ? (
            <p className="py-6 text-center text-xs text-text-muted">
              {search || vendorId || dateFrom || dateTo ? 'No vendor stock matches the filters.' : 'No RM has been issued to vendors yet.'}
            </p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="w-8 px-3 py-2 text-left font-medium text-text-muted"></th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Vendor</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">RM Picklist / PO</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Sub Assy / Product</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">RM Lines</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">Issued Qty</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">Received Qty</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">Pending Qty</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">Pending Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {groups.map((group) => {
                      const open = expandedKeys.has(group.id)
                      return (
                        <Fragment key={group.id}>
                          <tr
                            className={`cursor-pointer transition-colors ${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`}
                            onClick={() => toggleGroup(group.id)}
                          >
                            <td className="px-3 py-2.5">
                              <button
                                onClick={(event) => { event.stopPropagation(); toggleGroup(group.id) }}
                                className="rounded p-1 text-text-muted hover:text-primary"
                              >
                                <ChevronDown className={`h-4 w-4 transition-transform ${open ? '' : '-rotate-90'}`} />
                              </button>
                            </td>
                            <td className="px-3 py-2.5">
                              <p className="font-semibold text-text-primary">{group.vendor?.name || '-'}</p>
                              <p className="text-[10px] text-text-muted">{group.vendor?.code || ''}</p>
                            </td>
                            <td className="px-3 py-2.5">
                              <p className="font-medium text-text-primary">{group.rmPicklistNumber || '-'}</p>
                              <p className="text-[10px] text-text-muted">
                                {[group.outsourcingPoNumber, group.poDate].filter(Boolean).join(' · ') || '-'}
                              </p>
                            </td>
                            <td className="px-3 py-2.5">
                              <p className="font-medium text-text-primary">{group.subAssemblyCode || '-'}</p>
                              <p className="text-[10px] text-text-muted">
                                {[group.subAssemblyName, group.productNo].filter(Boolean).join(' · ') || '-'}
                              </p>
                              <p className="text-[10px] text-text-muted">
                                Ordered {fmtQty(group.subAssemblyOrdered)} · Received {fmtQty(group.subAssemblyReceived)} · Pending {fmtQty(group.subAssemblyPending)}
                              </p>
                            </td>
                            <td className="px-3 py-2.5 text-right font-medium text-text-primary">{group.lines.length}</td>
                            <td className="px-3 py-2.5 text-right font-medium text-text-primary">{fmtQty(group.issuedQuantity)}</td>
                            <td className="px-3 py-2.5 text-right font-medium text-success">{fmtQty(group.receivedQuantity)}</td>
                            <td className="px-3 py-2.5 text-right font-medium text-text-primary">{fmtQty(group.pendingQuantity)}</td>
                            <td className="px-3 py-2.5 text-right font-semibold text-text-primary">{money(group.pendingValue)}</td>
                          </tr>
                          {open && (
                            <tr>
                              <td colSpan={9} className="bg-surface-muted px-6 py-3">
                                {group.missingPriceCount > 0 && (
                                  <p className="mb-2 inline-flex items-center gap-1.5 rounded-lg bg-warning/10 px-2.5 py-1 text-[10px] font-medium text-warning">
                                    <AlertTriangle className="h-3.5 w-3.5" />
                                    {group.missingPriceCount} RM line{group.missingPriceCount === 1 ? '' : 's'} have no purchase order price
                                  </p>
                                )}
                                <div className="overflow-x-auto rounded-xl border border-border bg-surface">
                                  <table className="w-full text-[11px]">
                                    <thead>
                                      <tr className="border-b border-border bg-surface-muted">
                                        <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">RM Part No</th>
                                        <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">Description</th>
                                        <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">Revision</th>
                                        <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">Make</th>
                                        <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">Manufacturer</th>
                                        <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">Heat Code</th>
                                        <th className="px-2.5 py-1.5 text-right font-medium text-text-muted">Issued Qty</th>
                                        <th className="px-2.5 py-1.5 text-right font-medium text-text-muted">Received Qty</th>
                                        <th className="px-2.5 py-1.5 text-right font-medium text-text-muted">Pending Qty</th>
                                        <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">Unit</th>
                                        <th className="px-2.5 py-1.5 text-right font-medium text-text-muted">PO Price</th>
                                        <th className="px-2.5 py-1.5 text-right font-medium text-text-muted">Received Value</th>
                                        <th className="px-2.5 py-1.5 text-right font-medium text-text-muted">Pending Value</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border">
                                      {group.lines.map((line) => (
                                        <tr key={line.id}>
                                          <td className="px-2.5 py-1.5 font-medium text-text-primary">{line.partNumber}</td>
                                          <td className="px-2.5 py-1.5 text-text-muted">{line.description || '-'}</td>
                                          <td className="px-2.5 py-1.5 text-text-muted">{line.revision || '-'}</td>
                                          <td className="px-2.5 py-1.5 text-text-muted">{line.make || '-'}</td>
                                          <td className="px-2.5 py-1.5 text-text-muted">{line.manufacturer || '-'}</td>
                                          <td className="px-2.5 py-1.5 text-text-muted">{line.heatCode || '-'}</td>
                                          <td className="px-2.5 py-1.5 text-right font-medium text-text-primary">{fmtQty(line.quantityIssued)}</td>
                                          <td className="px-2.5 py-1.5 text-right font-medium text-success">{fmtQty(line.quantityReceived)}</td>
                                          <td className="px-2.5 py-1.5 text-right font-medium text-text-primary">{fmtQty(line.quantityPending)}</td>
                                          <td className="px-2.5 py-1.5 text-text-muted">{line.unit || '-'}</td>
                                          <td className="px-2.5 py-1.5 text-right text-text-muted" title={line.pricePoNumber || undefined}>
                                            {line.unitPrice == null ? '-' : money(line.unitPrice)}
                                          </td>
                                          <td className="px-2.5 py-1.5 text-right text-text-muted">
                                            {line.unitPrice == null ? '-' : money(line.receivedValue)}
                                          </td>
                                          <td className="px-2.5 py-1.5 text-right font-medium text-text-primary">
                                            {line.unitPrice == null ? '-' : money(line.pendingValue)}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                                <div className="mt-2 flex flex-wrap items-center justify-end gap-6 text-[11px]">
                                  <span className="text-text-muted">Sub Assy Received: <b className="text-text-primary">{fmtQty(group.subAssemblyReceived)}</b></span>
                                  <span className="text-text-muted">Sub Assy Pending: <b className="text-text-primary">{fmtQty(group.subAssemblyPending)}</b></span>
                                  <span className="text-text-muted">RM Received Value: <b className="text-text-primary">{money(group.receivedValue)}</b></span>
                                  <span className="text-text-muted">RM Pending Value: <b className="text-text-primary">{money(group.pendingValue)}</b></span>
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
    </div>
  )
}
