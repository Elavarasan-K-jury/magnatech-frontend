'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { useMaterialStore } from '@/store/materialStore'
import { useAuthStore } from '@/store/authStore'
import { inDateRange } from '@/lib/utils'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import type { StockRegister, Location } from '@/types'
import { MapPin, Plus, Pencil, Trash2 } from 'lucide-react'
import { toast } from '@/components/ui/Toast'

type Tab = 'stock' | 'locations'

interface StockFormData {
  partNumber: string; description: string; unit: string
  currentStock: number | null; reorderLevel: number | null; locationBin: string
}

const emptyStockForm: StockFormData = {
  partNumber: '', description: '', unit: '',
  currentStock: null, reorderLevel: null, locationBin: '',
}

interface LocationFormData {
  name: string; code: string; description: string
}

const emptyLocationForm: LocationFormData = { name: '', code: '', description: '' }

export default function StockRegisterPage() {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const {
    stockRegister, fetchStockRegister, updateStockRegister,
    locations, fetchLocations, addLocation, updateLocation, deleteLocation,
  } = useMaterialStore()

  useEffect(() => { fetchStockRegister(); fetchLocations() }, [])
  const [tab, setTab] = useState<Tab>('stock')

  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  /* ─── Stock Register state ─── */
  const [showStockForm, setShowStockForm] = useState(false)
  const [editStockId, setEditStockId] = useState<string | null>(null)
  const [stockForm, setStockForm] = useState<StockFormData>({ ...emptyStockForm })

  /* ─── Location state ─── */
  const [showLocationForm, setShowLocationForm] = useState(false)
  const [editLocationId, setEditLocationId] = useState<string | null>(null)
  const [locationForm, setLocationForm] = useState<LocationFormData>({ ...emptyLocationForm })

  const locationOptions = useMemo(() =>
    locations.map((l) => ({ value: l.name, label: l.code ? `${l.name} (${l.code})` : l.name })),
    [locations]
  )

  const filteredStock = useMemo(() => {
    const q = search.toLowerCase().trim()
    return stockRegister.filter(
      (r) =>
        inDateRange(r.updatedAt, dateFrom, dateTo) &&
        (!q ||
          r.partNumber.toLowerCase().includes(q) ||
          (r.description || '').toLowerCase().includes(q) ||
          (r.locationBin || '').toLowerCase().includes(q))
    )
  }, [stockRegister, search, dateFrom, dateTo])

  const filteredLocations = useMemo(() => {
    const q = search.toLowerCase().trim()
    return locations.filter(
      (l) =>
        !q ||
        l.name.toLowerCase().includes(q) ||
        (l.code || '').toLowerCase().includes(q) ||
        (l.description || '').toLowerCase().includes(q)
    )
  }, [locations, search])

  /* ─── Stock handlers ─── */
  function openStockEdit(item: StockRegister) {
    setStockForm({
      partNumber: item.partNumber, description: item.description || '',
      unit: item.unit || '', currentStock: item.currentStock,
      reorderLevel: item.reorderLevel, locationBin: item.locationBin || '',
    })
    setEditStockId(item.id)
    setShowStockForm(true)
  }

  async function handleStockSave() {
    if (!editStockId) return
    try {
      await updateStockRegister(editStockId, {
        locationBin: stockForm.locationBin || null,
        reorderLevel: stockForm.reorderLevel,
      })
      toast.success('Stock entry updated')
      setShowStockForm(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to update stock')
    }
  }

  /* ─── Location handlers ─── */
  function openLocationCreate() {
    setLocationForm({ ...emptyLocationForm })
    setEditLocationId(null)
    setShowLocationForm(true)
  }

  function openLocationEdit(loc: Location) {
    setLocationForm({ name: loc.name, code: loc.code || '', description: loc.description || '' })
    setEditLocationId(loc.id)
    setShowLocationForm(true)
  }

  async function handleLocationSave() {
    if (!locationForm.name.trim()) return
    try {
      if (editLocationId) {
        await updateLocation(editLocationId, {
          name: locationForm.name,
          code: locationForm.code || null,
          description: locationForm.description || null,
        })
      } else {
        await addLocation({
          name: locationForm.name,
          code: locationForm.code || null,
          description: locationForm.description || null,
        })
      }
      toast.success(editLocationId ? 'Location updated' : 'Location created')
      setShowLocationForm(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    }
  }

  async function handleLocationDelete(id: string) {
    if (!confirm('Delete this location?')) return
    try {
      await deleteLocation(id)
      toast.success('Location deleted')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete location')
    }
  }

  /* ─── Pagination ─── */
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const activeList = tab === 'stock' ? filteredStock : filteredLocations
  const safePage = Math.min(page, Math.max(1, Math.ceil(activeList.length / pageSize)))
  const pagedStock = filteredStock.slice((safePage - 1) * pageSize, safePage * pageSize)
  const pagedLocations = filteredLocations.slice((safePage - 1) * pageSize, safePage * pageSize)

  useEffect(() => { setPage(1) }, [tab, search])

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Material Management</span><span>/</span><span className="text-text-primary font-medium">{getName('stock_register')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('stock_register')}</h1><p className="text-sm text-text-muted mt-0.5">Stock movement register &amp; location management</p></div>
            {tab === 'locations' && can('MATERIAL_STOCK_REGISTER_CREATE') && (
              <Button onClick={openLocationCreate}><Plus className="w-4 h-4 mr-1" />Add Location</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {/* Tabs */}
          <div className="flex gap-1 mb-4 border-b border-border">
            {([
              { key: 'stock' as Tab, label: 'Stock Register' },
              { key: 'locations' as Tab, label: 'Location / Bin' },
            ]).map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                  tab === t.key
                    ? 'border-primary text-primary'
                    : 'border-transparent text-text-muted hover:text-text-primary'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <FilterBar
            searchPlaceholder={tab === 'stock' ? 'Search stock entries...' : 'Search locations...'}
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={tab === 'stock' ? dateFrom : ''}
            dateTo={tab === 'stock' ? dateTo : ''}
            onDateFromChange={tab === 'stock' ? setDateFrom : () => {}}
            onDateToChange={tab === 'stock' ? setDateTo : () => {}}
            onReset={() => { setSearch(''); if (tab === 'stock') { setDateFrom(''); setDateTo('') } }}
            count={activeList.length}
          />

          {/* ─── Stock Register Tab ─── */}
          {tab === 'stock' && (
            filteredStock.length === 0 ? (
              <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching stock entries found' : 'No stock entries recorded yet.'}</p>
            ) : (
              <><div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead><tr className="border-b border-border">
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Make</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Manufacturer</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Current Stock</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Reorder Level</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Location / Bin</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Last Updated</th>
                    <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                  </tr></thead>
                  <tbody className="divide-y divide-border">
                    {pagedStock.map((item) => (
                      <tr
                        key={item.id}
                        className={`hover:bg-sidebar-hover transition-colors ${
                          item.reorderLevel != null && Number(item.currentStock) < Number(item.reorderLevel)
                            ? 'bg-warning/10'
                            : ''
                        }`}
                      >
                        <td className="px-3 py-2 text-text-primary font-medium">{item.partNumber}</td>
                        <td className="px-3 py-2 text-text-muted">{item.description || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{item.make || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{item.manufacturer || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{item.unit || '-'}</td>
                        <td className="px-3 py-2 text-text-primary font-medium">{Number(item.currentStock) || 0}</td>
                        <td className={`px-3 py-2 ${
                          item.reorderLevel != null && Number(item.currentStock) < Number(item.reorderLevel)
                            ? 'text-warning font-semibold'
                            : 'text-text-muted'
                        }`}>{item.reorderLevel != null ? Number(item.reorderLevel) : '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{item.locationBin || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{item.lastUpdated ? new Date(item.lastUpdated).toLocaleDateString() : (item.updatedAt ? new Date(item.updatedAt).toLocaleDateString() : '-')}</td>
                        <td className="px-3 py-2 text-right">
                          {can('MATERIAL_STOCK_REGISTER_EDIT') && (
                            <Button size="sm" onClick={() => openStockEdit(item)} style={{ backgroundColor: 'var(--color-warning)', color: 'var(--color-background)' }}>Add / Edit</Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination total={filteredStock.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} /></>
            )
          )}

          {/* ─── Locations Tab ─── */}
          {tab === 'locations' && (
            filteredLocations.length === 0 ? (
              <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching locations found' : 'No locations created yet. Click "Add Location" to create one.'}</p>
            ) : (
              <><div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead><tr className="border-b border-border">
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Name</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Code</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                    <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                  </tr></thead>
                  <tbody className="divide-y divide-border">
                    {pagedLocations.map((loc) => (
                      <tr key={loc.id} className="hover:bg-sidebar-hover transition-colors">
                        <td className="px-3 py-2 text-text-primary font-medium flex items-center gap-2">
                          <MapPin className="w-3.5 h-3.5 text-primary" />
                          {loc.name}
                        </td>
                        <td className="px-3 py-2 text-text-muted">{loc.code || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{loc.description || '-'}</td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {can('MATERIAL_STOCK_REGISTER_EDIT') && (
                              <Button size="sm" variant="ghost" onClick={() => openLocationEdit(loc)}>
                                <Pencil className="w-3.5 h-3.5" />
                              </Button>
                            )}
                            {can('MATERIAL_STOCK_REGISTER_DELETE') && (
                              <Button size="sm" variant="ghost" onClick={() => handleLocationDelete(loc.id)}>
                                <Trash2 className="w-3.5 h-3.5 text-error" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination total={filteredLocations.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} /></>
            )
          )}
        </CardContent>
      </Card>

      {/* ─── Stock Edit Panel ─── */}
      <SlidePanel mode="edit"
        open={showStockForm}
        onClose={() => setShowStockForm(false)}
        title="Edit Stock Entry"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowStockForm(false)}>Cancel</Button>
            <Button onClick={handleStockSave}>Update</Button>
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <div className="col-span-2"><Input id="srPart" label="Part Number" value={stockForm.partNumber} disabled /></div>
          <Input id="srDesc" label="Description" value={stockForm.description} disabled />
          <Input id="srUnit" label="Unit" value={stockForm.unit} disabled />
          <Input id="srStock" label="Current Stock" value={stockForm.currentStock ?? ''} disabled />
          <Input
            id="srReorder"
            label="Reorder Level"
            type="number"
            min="0"
            step="any"
            value={stockForm.reorderLevel ?? ''}
            onChange={(e) => setStockForm((prev) => ({
              ...prev,
              reorderLevel: e.target.value === '' ? null : Number(e.target.value),
            }))}
          />
          <div className="col-span-2">
            <SearchableSelect
              id="srBin"
              label="Location / Bin"
              options={locationOptions}
              value={stockForm.locationBin}
              onChange={(val) => setStockForm((prev) => ({ ...prev, locationBin: val }))}
              placeholder="Search or select a location..."
              entity="location"
            />
          </div>
        </div>
      </SlidePanel>

      {/* ─── Location Create/Edit Panel ─── */}
      <SlidePanel mode="edit"
        open={showLocationForm}
        onClose={() => setShowLocationForm(false)}
        title={editLocationId ? 'Edit Location / Bin' : 'Add Location / Bin'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowLocationForm(false)}>Cancel</Button>
            <Button onClick={handleLocationSave}>{editLocationId ? 'Update' : 'Create'}</Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Input id="locName" label="Location Name" placeholder="e.g. Aisle-01 Rack-A" value={locationForm.name} onChange={(e) => setLocationForm((p) => ({ ...p, name: e.target.value }))} />
          <Input id="locCode" label="Code (optional)" placeholder="e.g. LOC-001" value={locationForm.code} onChange={(e) => setLocationForm((p) => ({ ...p, code: e.target.value }))} />
          <Input id="locDesc" label="Description (optional)" placeholder="e.g. Ground floor, left wing" value={locationForm.description} onChange={(e) => setLocationForm((p) => ({ ...p, description: e.target.value }))} />
        </div>
      </SlidePanel>
    </div>
  )
}
