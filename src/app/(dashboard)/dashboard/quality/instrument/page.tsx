'use client'

import { useState, useMemo, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useQualityStore } from '@/store/qualityStore'
import { useAuthStore } from '@/store/authStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { Plus, Pencil, Trash2, ChevronDown, AlertTriangle, CalendarClock } from 'lucide-react'
import { FrequencySelect } from '@/components/ui/FrequencySelect'
import { normalizeFrequency } from '@/lib/frequencyOptions'
import { calibrationStatusOf, statusBadgeClass } from '@/lib/calibration'
import { InstrumentDetailOverlay } from '@/components/quality/InstrumentDetailOverlay'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'
import { toast } from '@/components/ui/Toast'

interface FormData {
  instrumentId: string; instrumentName: string; makeModel: string; range: string
  leastCount: string; calibrationFrequency: string; acceptableError: string; dateOfPurchase: string; location: string; remarks: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  instrumentId: '', instrumentName: '', makeModel: '', range: '',
  leastCount: '', calibrationFrequency: '', acceptableError: '', dateOfPurchase: '', location: '', remarks: '',
}

export default function InstrumentPage() {
  const can = useAuthStore((s) => s.can)
  const { instruments, calibrationPlans, addInstrument, updateInstrument, deleteInstrument, fetchInstruments, fetchCalibrationPlans } = useQualityStore()
  useEffect(() => { fetchInstruments(); fetchCalibrationPlans() }, [])
  const { getName } = useFeatureNames()
  const searchParams = useSearchParams()
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const del = useDeleteConfirmation({ service: 'quality', model: 'instrument', recordName: '', recordType: 'Instrument' })
  const [detailId, setDetailId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  const planOf = (inst: typeof instruments[0]) => calibrationPlans.find((p) => p.instrumentId === inst.id)

  const calInfoOf = (inst: typeof instruments[0]) => calibrationStatusOf(
    planOf(inst)?.nextDueDate || '',
    planOf(inst)?.lastCalibrationDate || '',
    inst.calibrationFrequency || '',
    inst.dateOfPurchase ? String(inst.dateOfPurchase).slice(0, 10) : ''
  )

  const statusOf = (inst: typeof instruments[0]) => calInfoOf(inst).status

  const overdueInsts = useMemo(() => instruments.filter((i) => calInfoOf(i).status === 'Calibration Overdue'), [instruments])
  const sevenInsts = useMemo(() => instruments.filter((i) => calInfoOf(i).status === 'Due in 7 Days'), [instruments])
  const thirtyInsts = useMemo(() => instruments.filter((i) => calInfoOf(i).status === 'Due in 30 Days'), [instruments])

  const detailInstrument = detailId ? instruments.find((i) => i.id === detailId) || null : null

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return instruments.filter(
      (i) =>
        !q ||
        i.instrumentId.toLowerCase().includes(q) ||
        i.instrumentName.toLowerCase().includes(q) ||
        (i.makeModel || '').toLowerCase().includes(q)
    )
  }, [instruments, search])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.instrumentId.trim()) e.instrumentId = 'Serial Number is required'
    if (!form.instrumentName.trim()) e.instrumentName = 'Description / Name is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(item: typeof instruments[0]) {
    setForm({
      instrumentId: item.instrumentId, instrumentName: item.instrumentName,
      makeModel: item.makeModel || '', range: item.range || '',
      leastCount: item.leastCount || '', calibrationFrequency: item.calibrationFrequency || '',
      acceptableError: item.acceptableError || '', dateOfPurchase: item.dateOfPurchase ? String(item.dateOfPurchase).slice(0, 10) : '', location: item.location || '',
      remarks: item.remarks || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  useEffect(() => {
    const editParam = searchParams.get('edit')
    if (editParam && instruments.length > 0) {
      const inst = instruments.find((i) => i.id === editParam)
      if (inst) openEdit(inst)
      window.history.replaceState({}, '', '/dashboard/quality/instrument')
    }
  }, [searchParams, instruments])

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      const payload = { ...form, calibrationFrequency: normalizeFrequency(form.calibrationFrequency) }
      if (editId) {
        await updateInstrument(editId, payload)
      } else {
        await addInstrument(payload)
      }
      setShowForm(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save instrument')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    await del.confirmDelete(async (id) => {
      await deleteInstrument(id)
    })
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Quality</span><span>/</span><span className="text-text-primary font-medium">{getName('instrument')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('instrument')}</h1><p className="text-sm text-text-muted mt-0.5">Measuring instruments and gauges master</p></div>
            {can('QUALITY_INSTRUMENT_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="mb-4 rounded-lg border border-border bg-surface-muted p-4">
            <div className="flex items-center gap-2 mb-3">
              <CalendarClock className="w-4 h-4 text-secondary shrink-0" />
              <p className="text-xs font-semibold text-text-primary">Calibration Status — All Dues</p>
              <span className="text-[11px] text-text-muted">Click a chip to record calibration</span>
            </div>
            <div className="space-y-0">
              <div className="flex items-start gap-3 pb-3 border-b border-border">
                <span className="w-40 shrink-0 inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-error/10 text-error">Calibration Overdue ({overdueInsts.length})</span>
                <div className="flex flex-wrap gap-2 flex-1">
                  {overdueInsts.length === 0 ? <span className="text-[11px] text-text-muted py-0.5">None</span> : overdueInsts.map((m) => (
                    <button
                      key={m.id} type="button" onClick={() => setDetailId(m.id)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-error/30 bg-background px-3 py-1 text-[11px] font-medium text-error hover:border-error hover:bg-error/10 transition-colors"
                    >
                      <AlertTriangle className="w-3 h-3" />
                      {m.instrumentName}
                      <span className="text-error/70">due {calInfoOf(m).date}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-start gap-3 py-3 border-b border-border">
                <span className="w-40 shrink-0 inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-warning/10 text-warning">Due in 7 Days ({sevenInsts.length})</span>
                <div className="flex flex-wrap gap-2 flex-1">
                  {sevenInsts.length === 0 ? <span className="text-[11px] text-text-muted py-0.5">None</span> : sevenInsts.map((m) => (
                    <button
                      key={m.id} type="button" onClick={() => setDetailId(m.id)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-warning/40 bg-background px-3 py-1 text-[11px] font-medium text-warning hover:border-warning hover:bg-warning/10 transition-colors"
                    >
                      <CalendarClock className="w-3 h-3" />
                      {m.instrumentName}
                      <span className="text-warning/70">due {calInfoOf(m).date}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-start gap-3 pt-3">
                <span className="w-40 shrink-0 inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-primary/10 text-primary">Due in 30 Days ({thirtyInsts.length})</span>
                <div className="flex flex-wrap gap-2 flex-1">
                  {thirtyInsts.length === 0 ? <span className="text-[11px] text-text-muted py-0.5">None</span> : thirtyInsts.map((m) => (
                    <button
                      key={m.id} type="button" onClick={() => setDetailId(m.id)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1 text-[11px] font-medium text-text-primary hover:border-primary hover:bg-primary/10 hover:text-primary transition-colors"
                    >
                      <CalendarClock className="w-3 h-3 text-text-muted" />
                      {m.instrumentName}
                      <span className="text-text-muted">due {calInfoOf(m).date}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <FilterBar
            searchPlaceholder="Search by serial no, name, make..."
            searchValue={search}
            onSearchChange={setSearch}
            onReset={() => setSearch('')}
            count={filtered.length}
          />

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching instruments found' : 'No records yet. Click "Create New" to add an instrument.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Serial Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description / Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Range</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Least Count</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date of Purchase</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Acceptable Error</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Calibration Status</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Location</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Remarks</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.instrumentId}</td>
                      <td className="px-3 py-2 text-text-primary">{item.instrumentName}</td>
                      <td className="px-3 py-2 text-text-muted">{item.range || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.leastCount || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.dateOfPurchase ? String(item.dateOfPurchase).slice(0, 10) : '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.acceptableError || '-'}</td>
                      <td className="px-3 py-2">
                        <button type="button" onClick={() => setDetailId(item.id)} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium ${statusBadgeClass(statusOf(item))} hover:opacity-80 transition-opacity`} title="Click to view details & record calibration">
                          {statusOf(item)}<ChevronDown className="w-3 h-3" />
                        </button>
                      </td>
                      <td className="px-3 py-2 text-text-muted">{item.location || '-'}</td>
                      <td className="px-3 py-2 text-text-muted max-w-[180px] truncate" title={item.remarks || ''}>{item.remarks || '-'}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => setDetailId(item.id)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Open details"><ChevronDown className="w-3.5 h-3.5" /></button>
                          {can('QUALITY_INSTRUMENT_EDIT') && (
                          <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                          )}
                          {can('QUALITY_INSTRUMENT_DELETE') && (
                          <button onClick={() => del.openDeleteModal(item.id, item.instrumentName)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                          )}
                        </div>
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

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Instrument' : 'Add Instrument'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="instId" label="Serial Number *" placeholder="e.g. INS-001" value={form.instrumentId} onChange={(e) => setVal('instrumentId', e.target.value)} error={errors.instrumentId} />
          <Input id="instName" label="Description / Name *" placeholder="e.g. Digital Vernier Caliper" value={form.instrumentName} onChange={(e) => setVal('instrumentName', e.target.value)} error={errors.instrumentName} />
          <Input id="instMake" label="Make" placeholder="e.g. Mitutoyo" value={form.makeModel} onChange={(e) => setVal('makeModel', e.target.value)} />
          <Input id="instRange" label="Range" placeholder="e.g. 0-150 mm" value={form.range} onChange={(e) => setVal('range', e.target.value)} />
          <Input id="instLc" label="Least Count" placeholder="e.g. 0.01 mm" value={form.leastCount} onChange={(e) => setVal('leastCount', e.target.value)} />
          <FrequencySelect id="instFreq" label="Calibration Frequency" value={form.calibrationFrequency} onChange={(v) => setVal('calibrationFrequency', v)} />
          <Input id="instDop" label="Date of Purchase" type="date" value={form.dateOfPurchase} onChange={(e) => setVal('dateOfPurchase', e.target.value)} />
          <Input id="instLoc" label="Location" placeholder="e.g. Quality Lab - Shelf A" value={form.location} onChange={(e) => setVal('location', e.target.value)} />
          <Input id="instErr" label="Acceptable Error" placeholder="e.g. ±0.02 mm" value={form.acceptableError} onChange={(e) => setVal('acceptableError', e.target.value)} />
          <Input id="instRemarks" label="Remarks" placeholder="Additional notes..." value={form.remarks} onChange={(e) => setVal('remarks', e.target.value)} />
        </div>
      </SlidePanel>

      <DeleteConfirmModal open={del.showDeleteModal} onClose={del.closeDeleteModal} onConfirm={handleDelete} recordName={del.recordName} recordType={del.recordType} dependencies={del.dependencies} loading={del.loadingDeps || del.deleting} />

      {detailInstrument && (
        <InstrumentDetailOverlay
          instrument={detailInstrument}
          plan={planOf(detailInstrument)}
          onClose={() => setDetailId(null)}
          onEdit={() => { const inst = detailInstrument; setDetailId(null); if (inst) openEdit(inst) }}
        />
      )}
    </div>
  )
}