'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { Table } from '@/components/ui/Table'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { getPlants, createPlant, updatePlant, deletePlant, togglePlantStatus, getCompany } from '@/lib/api'
import { useAuthStore } from '@/store/authStore'
import { useCapabilityStore } from '@/store/capabilityStore'
import type { Plant } from '@/types'
import { Eye, Plus, Pencil, Trash2, ToggleRight, Factory, Building2, Check } from 'lucide-react'
import { Logo } from '@/components/ui/Logo'
import { toast } from '@/components/ui/Toast'

function errorMessage(err: unknown, fallback: string) {
  const value = err as { response?: { data?: { message?: string } }; message?: string }
  return value?.response?.data?.message || value?.message || fallback
}

const EMPTY = {
  name: '', code: '', address: '', city: '', state: '', country: '', pincode: '', phone: '', email: '', gstNumber: '', isActive: true, isHeadquarters: false,
}

export default function PlantsPage() {
  const router = useRouter()
  const isSuperAdmin = useAuthStore((s) => s.isSuperAdmin)
  const activePlantId = useAuthStore((s) => s.activePlantId)
  const setActivePlant = useAuthStore((s) => s.setActivePlant)
  const multiLevelOrg = useCapabilityStore((s) => s.multiLevelOrg)
  const [plants, setPlants] = useState<Plant[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [label, setLabel] = useState('Plants')
  const [singular, setSingular] = useState('Plant')
  const [showCreate, setShowCreate] = useState(false)
  const [createForm, setCreateForm] = useState(EMPTY)
  const [editPlant, setEditPlant] = useState<Plant | null>(null)
  const [editForm, setEditForm] = useState(EMPTY)
  const [viewPlant, setViewPlant] = useState<Plant | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [toggleId, setToggleId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [showSwitchOrg, setShowSwitchOrg] = useState(false)
  const [switchTargetId, setSwitchTargetId] = useState<string | null>(null)
  const [switchingOrg, setSwitchingOrg] = useState(false)

  const admin = isSuperAdmin()

  useEffect(() => {
    if (!admin || !multiLevelOrg) router.replace('/dashboard')
  }, [admin, multiLevelOrg, router])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await getPlants()
      setPlants(res.data)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!admin || !multiLevelOrg) return
    let active = true
    getPlants()
      .then((res) => { if (active) setPlants(res.data) })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [admin, multiLevelOrg])
  useEffect(() => {
    getCompany().then((company) => {
      setLabel(company.facilityLabelPlural || 'Plants')
      setSingular(company.facilityLabelSingular || 'Plant')
    }).catch(() => {})
  }, [])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    if (!q) return plants
    return plants.filter((plant) =>
      plant.name.toLowerCase().includes(q) ||
      plant.code.toLowerCase().includes(q) ||
      (plant.city || '').toLowerCase().includes(q) ||
      (plant.state || '').toLowerCase().includes(q)
    )
  }, [plants, search])

  function openEdit(plant: Plant) {
    setEditPlant(plant)
    setEditForm({
      name: plant.name, code: plant.code, address: plant.address || '', city: plant.city || '',
      state: plant.state || '', country: plant.country || '', pincode: plant.pincode || '',
      phone: plant.phone || '', email: plant.email || '', gstNumber: plant.gstNumber || '',
      isActive: plant.isActive, isHeadquarters: !!plant.isHeadquarters,
    })
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await createPlant({ ...createForm, code: createForm.code.toUpperCase() })
      setShowCreate(false)
      setCreateForm(EMPTY)
      await load()
      toast.success(`${singular} created`)
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to save'))
    } finally {
      setSaving(false)
    }
  }

  async function handleEditSave() {
    if (!editPlant) return
    setSaving(true)
    try {
      const updates: Partial<typeof editForm> = { ...editForm }
      delete updates.code
      await updatePlant(editPlant.id, updates)
      setEditPlant(null)
      await load()
      toast.success(`${singular} updated`)
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to save'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deletePlant(deleteId)
      setDeleteId(null)
      await load()
      toast.success(`${singular} deleted`)
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to delete'))
    }
  }

  async function handleToggle() {
    if (!toggleId) return
    try {
      await togglePlantStatus(toggleId)
      setToggleId(null)
      await load()
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to toggle status'))
    }
  }

  function handleSwitchOrganization() {
    if (!switchTargetId) return
    setShowSwitchOrg(false)
    setSwitchingOrg(true)
    setActivePlant(switchTargetId)
    window.setTimeout(() => { window.location.href = '/dashboard' }, 900)
  }

  if (!admin || !multiLevelOrg) return null

  const hasHeadquarters = plants.some((plant) => plant.isHeadquarters)
  const activePlant = plants.find((plant) => plant.id === activePlantId)
  const availablePlants = plants.filter((plant) => plant.isActive && plant.id !== activePlantId)
  const switchTarget = plants.find((plant) => plant.id === switchTargetId)
  const fromName = activePlantId === 'all'
    ? `All ${label}`
    : activePlant?.name || `Current ${singular}`
  const fromMeta = activePlantId === 'all'
    ? 'Organization-wide view'
    : [activePlant?.code, activePlant?.isHeadquarters ? 'HQ' : null].filter(Boolean).join(' · ') || `Current ${singular}`

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Factory className="w-5 h-5 text-primary" />
          <h2 className="text-base font-bold text-text-primary">{label}</h2>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => { setSwitchTargetId(null); setShowSwitchOrg(true) }}>
            <Building2 className="w-4 h-4 mr-2" /> Switch Organization
          </Button>
          <Button onClick={() => { setCreateForm({ ...EMPTY, isHeadquarters: !hasHeadquarters }); setShowCreate(true) }}><Plus className="w-4 h-4 mr-2" /> Add {singular}</Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="p-3 border-b border-border">
            <Input placeholder={`Search ${label.toLowerCase()}...`} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-text-muted text-sm">Loading {label.toLowerCase()}...</div>
            </div>
          ) : (
            <Table
              columns={[
                { key: 'name', header: 'Name', render: (p: Plant) => (
                  <div className="flex items-center gap-2">
                    <span>{p.name}</span>
                    {p.isHeadquarters && <Badge variant="success">HQ</Badge>}
                  </div>
                ) },
                { key: 'code', header: 'Code' },
                { key: 'city', header: 'Location', render: (p: Plant) => [p.city, p.state, p.country].filter(Boolean).join(', ') || '-' },
                { key: 'phone', header: 'Phone', render: (p: Plant) => p.phone || '-' },
                { key: 'isActive', header: 'Status', render: (p: Plant) => (
                  <Badge variant={p.isActive ? 'success' : 'danger'}>{p.isActive ? 'Active' : 'Inactive'}</Badge>
                ) },
                {
                  key: 'actions' as const, header: '' as const, render: (p: Plant) => (
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button onClick={() => setViewPlant(p)} className="p-1.5 text-text-muted hover:text-primary rounded hover:bg-primary/10" title="View">
                        <Eye className="w-4 h-4" />
                      </button>
                      <button onClick={() => openEdit(p)} className="p-1.5 text-text-muted hover:text-primary rounded hover:bg-primary/10" title="Edit">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button onClick={() => setToggleId(p.id)} className={`p-1.5 rounded ${p.isActive ? 'text-success hover:bg-success/10' : 'text-error hover:bg-error/10'}`} title="Toggle status">
                        <ToggleRight className="w-4 h-4" />
                      </button>
                      <button onClick={() => setDeleteId(p.id)} className="p-1.5 text-text-muted hover:text-error rounded hover:bg-error/10" title="Delete">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ),
                },
              ]}
              data={filtered}
            />
          )}
        </CardContent>
      </Card>

      <Modal open={showCreate} onClose={() => setShowCreate(false)} title={`Create ${singular}`}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Name" required value={createForm.name} onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })} />
            <Input label="Code" required value={createForm.code} onChange={(e) => setCreateForm({ ...createForm, code: e.target.value.toUpperCase() })} placeholder="e.g. PL01" />
            <Input label="City" value={createForm.city} onChange={(e) => setCreateForm({ ...createForm, city: e.target.value })} />
            <Input label="State" value={createForm.state} onChange={(e) => setCreateForm({ ...createForm, state: e.target.value })} />
            <Input label="Country" value={createForm.country} onChange={(e) => setCreateForm({ ...createForm, country: e.target.value })} />
            <Input label="Pincode" value={createForm.pincode} onChange={(e) => setCreateForm({ ...createForm, pincode: e.target.value })} />
            <Input label="Phone" value={createForm.phone} onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })} />
            <Input label="Email" type="email" value={createForm.email} onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })} />
            <Input label="GST Number" value={createForm.gstNumber} onChange={(e) => setCreateForm({ ...createForm, gstNumber: e.target.value })} />
          </div>
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input type="checkbox" checked={createForm.isHeadquarters}
              onChange={(e) => setCreateForm({ ...createForm, isHeadquarters: e.target.checked })}
              className="w-4 h-4 mt-0.5 accent-[var(--color-primary)]" />
            <span>
              <span className="block text-sm text-text-primary">Headquarters / Main Plant</span>
              <span className="block text-xs text-text-muted mt-0.5">
                Only one headquarters is allowed. Selecting this will move HQ from the current plant.
              </span>
            </span>
          </label>
          <div>
            <label className="block text-sm font-medium text-text-primary mb-1">Address</label>
            <Textarea rows={3} value={createForm.address} onChange={(e) => setCreateForm({ ...createForm, address: e.target.value })} />
          </div>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Create</Button>
          </div>
        </form>
      </Modal>

      <Modal open={!!editPlant} onClose={() => setEditPlant(null)} title={`Edit ${singular}`}>
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Name" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
            <Input label="Code" value={editForm.code} disabled helperText="Plant code cannot be changed after creation" />
            <Input label="City" value={editForm.city} onChange={(e) => setEditForm({ ...editForm, city: e.target.value })} />
            <Input label="State" value={editForm.state} onChange={(e) => setEditForm({ ...editForm, state: e.target.value })} />
            <Input label="Country" value={editForm.country} onChange={(e) => setEditForm({ ...editForm, country: e.target.value })} />
            <Input label="Pincode" value={editForm.pincode} onChange={(e) => setEditForm({ ...editForm, pincode: e.target.value })} />
            <Input label="Phone" value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} />
            <Input label="Email" type="email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} />
            <Input label="GST Number" value={editForm.gstNumber} onChange={(e) => setEditForm({ ...editForm, gstNumber: e.target.value })} />
          </div>
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input type="checkbox" checked={editForm.isHeadquarters}
              onChange={(e) => setEditForm({ ...editForm, isHeadquarters: e.target.checked })}
              className="w-4 h-4 mt-0.5 accent-[var(--color-primary)]" />
            <span>
              <span className="block text-sm text-text-primary">Headquarters / Main Plant</span>
              <span className="block text-xs text-text-muted mt-0.5">
                Only one headquarters is allowed. Selecting this will move HQ from the current plant.
              </span>
            </span>
          </label>
          <div>
            <label className="block text-sm font-medium text-text-primary mb-1">Address</label>
            <Textarea rows={3} value={editForm.address} onChange={(e) => setEditForm({ ...editForm, address: e.target.value })} />
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setEditPlant(null)}>Cancel</Button>
            <Button onClick={handleEditSave} loading={saving}>Save</Button>
          </div>
        </div>
      </Modal>

      <Modal open={!!viewPlant} onClose={() => setViewPlant(null)} title={`View ${singular}`}>
        {viewPlant && (
          <div className="space-y-3">
            <Input label="Name" value={viewPlant.name} disabled />
            <Input label="Code" value={viewPlant.code} disabled />
            <Input label="Location" value={[viewPlant.city, viewPlant.state, viewPlant.country].filter(Boolean).join(', ') || '-'} disabled />
            <Input label="Phone" value={viewPlant.phone || '-'} disabled />
            <Input label="Email" value={viewPlant.email || '-'} disabled />
            <Input label="GST Number" value={viewPlant.gstNumber || '-'} disabled />
            <Input label="Headquarters" value={viewPlant.isHeadquarters ? 'Yes' : 'No'} disabled />
            <Input label="Address" value={viewPlant.address || '-'} disabled />
            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setViewPlant(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!toggleId} onClose={() => setToggleId(null)} title={`Toggle ${singular} Status`}>
        <p className="text-xs text-text-muted mb-4">Change this {singular.toLowerCase()}&apos;s active status?</p>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setToggleId(null)}>Cancel</Button>
          <Button onClick={handleToggle}>Confirm</Button>
        </div>
      </Modal>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title={`Delete ${singular}`}>
        <p className="text-xs text-text-muted mb-4">Are you sure? Deactivate it instead if users are assigned.</p>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button>
          <Button variant="danger" onClick={handleDelete}>Delete</Button>
        </div>
      </Modal>

      <Modal open={showSwitchOrg} onClose={() => setShowSwitchOrg(false)} title="Switch Organization">
        <div className="space-y-3 mb-4">
          <div className="rounded-lg border border-border p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-text-muted mb-1">From</p>
            <p className="text-sm font-semibold text-text-primary">{fromName}</p>
            <p className="text-xs text-text-muted mt-0.5">{fromMeta}</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-text-muted mb-1.5">To</p>
            {availablePlants.length === 0 ? (
              <p className="rounded-lg border border-border p-3 text-xs text-text-muted">
                No other active {label.toLowerCase()} available.
              </p>
            ) : (
              <div className="max-h-52 space-y-1.5 overflow-y-auto rounded-lg">
                {availablePlants.map((plant) => {
                  const selected = switchTargetId === plant.id
                  return (
                    <button
                      key={plant.id}
                      type="button"
                      onClick={() => setSwitchTargetId(plant.id)}
                      className={`w-full flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors ${selected ? 'border-primary bg-primary/5' : 'border-border hover:bg-sidebar-hover'}`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-text-primary">
                          {plant.name} ({plant.code}){plant.isHeadquarters ? ' · HQ' : ''}
                        </span>
                        <span className="block truncate text-xs text-text-muted">
                          {[plant.city, plant.state, plant.country].filter(Boolean).join(', ') || 'No location'}
                        </span>
                      </span>
                      <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${selected ? 'border-primary bg-primary text-white' : 'border-border'}`}>
                        {selected && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>
        <p className="text-xs text-text-muted mb-4">
          Select the {singular.toLowerCase()} you want to switch to.
        </p>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setShowSwitchOrg(false)}>Cancel</Button>
          <Button onClick={handleSwitchOrganization} disabled={!switchTargetId}>Switch</Button>
        </div>
      </Modal>

      {switchingOrg && (
        <div className="plant-switch-overlay fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5" role="status" aria-live="polite">
          <Logo className="h-16 w-48 sm:h-20 sm:w-60" />
          <span className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-primary" aria-hidden="true" />
          <div className="text-center">
            <p className="text-sm font-semibold text-text-primary">Switching to {switchTarget?.name || singular}</p>
            <p className="mt-1 text-xs text-text-muted">Loading {switchTarget?.name || singular.toLowerCase()} data…</p>
          </div>
        </div>
      )}
    </div>
  )
}
