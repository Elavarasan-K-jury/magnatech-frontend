'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useProductionStore } from '@/store/productionStore'
import { useAuthStore } from '@/store/authStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Eye, Plus, Pencil, Trash2 } from 'lucide-react'
import { toast } from '@/components/ui/Toast'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import type { FixtureDetail } from '@/types'
import { Pagination } from '@/components/ui/Pagination'

interface FormData {
  fixtureId: string; fixtureName: string; linkedPartNumber: string; linkedMachine: string
  condition: string; location: string; lastMaintenanceDate: string; remarks: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  fixtureId: '', fixtureName: '', linkedPartNumber: '', linkedMachine: '',
  condition: 'Good', location: '', lastMaintenanceDate: '', remarks: '',
}

const conditionOpts = [
  { value: 'Good', label: 'Good' },
  { value: 'Needs Maintenance', label: 'Needs Maintenance' },
  { value: 'Under Repair', label: 'Under Repair' },
  { value: 'Scrapped', label: 'Scrapped' },
]

export default function FixtureDetailPage() {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const { fixtureDetails, addFixtureDetail, updateFixtureDetail, deleteFixtureDetail, fetchFixtureDetails } = useProductionStore()
  useEffect(() => { fetchFixtureDetails() }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [condition, setCondition] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [saving, setSaving] = useState(false)

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return fixtureDetails.filter(
      (f) =>
        inDateRange(f.lastMaintenanceDate || f.createdAt, dateFrom || fyStart, dateTo || fyEnd) &&
        (!condition || f.condition === condition) &&
        (!q ||
          f.fixtureName.toLowerCase().includes(q) ||
          f.fixtureId.toLowerCase().includes(q) ||
          (f.linkedPartNumber || '').toLowerCase().includes(q) ||
          (f.linkedMachine || '').toLowerCase().includes(q))
    )
  }, [fixtureDetails, search, dateFrom, dateTo, fyStart, fyEnd, condition])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function validate(): Errors {
    const e: Errors = {}
    if (!form.fixtureId.trim()) e.fixtureId = 'Fixture ID is required'
    if (!form.fixtureName.trim()) e.fixtureName = 'Fixture Name is required'
    if (!form.condition.trim()) e.condition = 'Condition is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: FixtureDetail) {
    setForm({
      fixtureId: item.fixtureId, fixtureName: item.fixtureName,
      linkedPartNumber: item.linkedPartNumber || '', linkedMachine: item.linkedMachine || '',
      condition: item.condition, location: item.location || '',
      lastMaintenanceDate: item.lastMaintenanceDate || '', remarks: item.remarks || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: FixtureDetail) {
    setForm({
      fixtureId: item.fixtureId, fixtureName: item.fixtureName,
      linkedPartNumber: item.linkedPartNumber || '', linkedMachine: item.linkedMachine || '',
      condition: item.condition, location: item.location || '',
      lastMaintenanceDate: item.lastMaintenanceDate || '', remarks: item.remarks || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('view')
    setShowForm(true)

  }
  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      if (editId) {
        await updateFixtureDetail(editId, form)
      } else {
        await addFixtureDetail(form)
      }
      toast.success(editId ? 'Fixture updated' : 'Fixture created')
      setShowForm(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save fixture')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deleteFixtureDetail(deleteId)
      toast.success('Fixture deleted')
      setDeleteId(null)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete fixture')
    }
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Production</span><span>/</span><span className="text-text-primary font-medium">{getName('fixture_detail')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('fixture_detail')}</h1><p className="text-sm text-text-muted mt-0.5">Jigs, fixtures, and tooling master</p></div>
            {can('PRODUCTION_FIXTURE_DETAIL_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search fixtures..."
            searchValue={search}
            onSearchChange={(v: string) => { setSearch(v); setPage(1) }}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setCondition(''); setPage(1) }}
            count={filtered.length}
          >
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Condition</label>
              <Select className="w-44" options={[{ value: '', label: 'All Conditions' }, ...conditionOpts]} value={condition} onChange={(e) => setCondition(e.target.value)} />
            </div>
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching fixtures found' : 'No records yet. Click "Create New" to add a fixture.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Fixture ID</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Fixture Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Linked Part</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Linked Machine</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Condition</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Location</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Last Maintenance</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.fixtureId}</td>
                      <td className="px-3 py-2 text-text-primary">{item.fixtureName}</td>
                      <td className="px-3 py-2 text-text-muted">{item.linkedPartNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.linkedMachine || '-'}</td>
                      <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${item.condition === 'Good' ? 'bg-success/10 text-success' : item.condition === 'Needs Maintenance' ? 'bg-warning/10 text-warning' : item.condition === 'Under Repair' ? 'bg-error/10 text-error' : 'bg-text-muted/10 text-text-muted'}`}>{item.condition}</span></td>
                      <td className="px-3 py-2 text-text-muted">{item.location || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.lastMaintenanceDate || '-'}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                          {can('PRODUCTION_FIXTURE_DETAIL_EDIT') && (
                            <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                          )}
                          {can('PRODUCTION_FIXTURE_DETAIL_DELETE') && (
                            <button onClick={() => setDeleteId(item.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Fixture Detail' : 'Add Fixture Detail'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="fdFixtureId" label="Fixture ID *" placeholder="e.g. FIX-001" value={form.fixtureId} onChange={(e) => setVal('fixtureId', e.target.value)} error={errors.fixtureId} />
          <Input id="fdFixtureName" label="Fixture Name *" placeholder="e.g. Jig Bracket A" value={form.fixtureName} onChange={(e) => setVal('fixtureName', e.target.value)} error={errors.fixtureName} />
          <Input id="fdPart" label="Linked Part Number" placeholder="e.g. PRT-001" value={form.linkedPartNumber} onChange={(e) => setVal('linkedPartNumber', e.target.value)} />
          <Input id="fdMachine" label="Linked Machine" placeholder="e.g. CNC-01" value={form.linkedMachine} onChange={(e) => setVal('linkedMachine', e.target.value)} />
          <Select id="fdCondition" label="Condition *" options={conditionOpts} value={form.condition} onChange={(e) => setVal('condition', e.target.value)} error={errors.condition} />
          <Input id="fdLocation" label="Location" placeholder="e.g. Tool Rack A3" value={form.location} onChange={(e) => setVal('location', e.target.value)} />
          <Input id="fdMaint" label="Last Maintenance Date" type="date" value={form.lastMaintenanceDate} onChange={(e) => setVal('lastMaintenanceDate', e.target.value)} />
          <Input id="fdRemarks" label="Remarks" placeholder="Additional notes..." value={form.remarks} onChange={(e) => setVal('remarks', e.target.value)} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Fixture Detail" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this fixture detail? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
