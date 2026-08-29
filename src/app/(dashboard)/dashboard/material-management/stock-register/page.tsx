'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useMaterialStore } from '@/store/materialStore'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import type { StockRegister } from '@/types'
import { useFeatureNames } from '@/hooks/useFeatureNames'

interface FormData {
  partNumber: string; description: string; unit: string
  currentStock: number | null; reorderLevel: number | null; locationBin: string
}

const emptyForm: FormData = {
  partNumber: '', description: '', unit: '',
  currentStock: null, reorderLevel: null, locationBin: '',
}

export default function StockRegisterPage() {
  const { getName } = useFeatureNames()
  const { stockRegister, updateStockRegister, fetchStockRegister } = useMaterialStore()
  useEffect(() => { fetchStockRegister() }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return stockRegister.filter(
      (r) =>
        inDateRange(r.updatedAt, dateFrom || fyStart, dateTo || fyEnd) &&
        (!q ||
          r.partNumber.toLowerCase().includes(q) ||
          (r.description || '').toLowerCase().includes(q) ||
          (r.locationBin || '').toLowerCase().includes(q))
    )
  }, [stockRegister, search, dateFrom, dateTo, fyStart, fyEnd])

  function openEdit(item: StockRegister) {
    setForm({
      partNumber: item.partNumber, description: item.description || '',
      unit: item.unit || '', currentStock: item.currentStock,
      reorderLevel: item.reorderLevel, locationBin: item.locationBin || '',
    })
    setEditId(item.id)
    setShowForm(true)
  }

  async function handleSave() {
    if (!editId) return
    await updateStockRegister(editId, { locationBin: form.locationBin || null })
    setShowForm(false)
  }

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Material Management</span><span>/</span><span className="text-text-primary font-medium">{getName('stock_register')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('stock_register')}</h1><p className="text-sm text-text-muted mt-0.5">Stock movement register</p></div>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search stock entries..."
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
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching stock entries found' : 'No stock entries recorded yet.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Current Stock</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Reorder Level</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Location / Bin</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Last Updated</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.partNumber}</td>
                      <td className="px-3 py-2 text-text-muted">{item.description || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.unit || '-'}</td>
                      <td className="px-3 py-2 text-text-primary font-medium">{Number(item.currentStock) || 0}</td>
                      <td className="px-3 py-2 text-text-muted">{item.reorderLevel != null ? Number(item.reorderLevel) : '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.locationBin || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.lastUpdated ? new Date(item.lastUpdated).toLocaleDateString() : (item.updatedAt ? new Date(item.updatedAt).toLocaleDateString() : '-')}</td>
                      <td className="px-3 py-2 text-right">
                        <Button size="sm" onClick={() => openEdit(item)} style={{ backgroundColor: 'var(--color-warning)', color: 'var(--color-background)' }}>Add / Edit</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} /></>
          )}
        </CardContent>
      </Card>

      <SlidePanel mode="edit"
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Edit Stock Entry"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            <Button onClick={handleSave}>Update</Button>
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <div className="col-span-2"><Input id="srPart" label="Part Number" value={form.partNumber} disabled /></div>
          <Input id="srDesc" label="Description" value={form.description} disabled />
          <Input id="srUnit" label="Unit" value={form.unit} disabled />
          <Input id="srStock" label="Current Stock" value={form.currentStock ?? ''} disabled />
          <Input id="srReorder" label="Reorder Level" value={form.reorderLevel ?? ''} disabled />
          <Input id="srBin" label="Location / Bin" placeholder="e.g. Aisle-01 Rack-B" value={form.locationBin} onChange={(e) => setForm((prev) => ({ ...prev, locationBin: e.target.value }))} />
        </div>
      </SlidePanel>
    </div>
  )
}
