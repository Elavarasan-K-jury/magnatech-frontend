'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useQualityStore } from '@/store/qualityStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { Eye, Plus, Pencil, Trash2 } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'

interface FormData {
  planId: string; productPartNo: string; revision: string; characteristic: string
  specification: string; tolerance: string; inspectionStage: string; instrumentRequired: string
  samplingPlan: string; remarks: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  planId: '', productPartNo: '', revision: '', characteristic: '',
  specification: '', tolerance: '', inspectionStage: '', instrumentRequired: '',
  samplingPlan: '', remarks: '',
}

const stageOpts = [
  { value: 'Incoming', label: 'Incoming' },
  { value: 'In-process', label: 'In-process' },
  { value: 'Final', label: 'Final' },
]

export default function QualityPlanPage() {
  const { qualityPlans, instruments, addQualityPlan, updateQualityPlan, deleteQualityPlan, fetchQualityPlans, fetchInstruments } = useQualityStore()
  const { products, parts, fetchProducts, fetchParts } = useEngineeringStore()
  useEffect(() => { fetchProducts(); fetchParts(); fetchQualityPlans(); fetchInstruments() }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [stage, setStage] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})

  const productPartOpts = useMemo(() => {
    const opts: { value: string; label: string }[] = []
    products.forEach((p) => opts.push({ value: p.productNo, label: `[Product] ${p.productNo} - ${p.name}` }))
    parts.forEach((p) => opts.push({ value: p.partNo, label: `[Part] ${p.partNo} - ${p.name}` }))
    return opts
  }, [products, parts])

  const instOpts = instruments.map((i) => ({ value: i.instrumentId, label: `${i.instrumentId} - ${i.instrumentName}` }))

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return qualityPlans.filter(
      (p) =>
        inDateRange(p.createdAt, dateFrom || fyStart, dateTo || fyEnd) &&
        (!stage || p.inspectionStage === stage) &&
        (!q ||
          p.planId.toLowerCase().includes(q) ||
          p.productPartNo.toLowerCase().includes(q) ||
          p.characteristic.toLowerCase().includes(q))
    )
  }, [qualityPlans, search, dateFrom, dateTo, fyStart, fyEnd, stage])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.planId.trim()) e.planId = 'Plan ID is required'
    if (!form.productPartNo.trim()) e.productPartNo = 'Product / Part No is required'
    if (!form.characteristic.trim()) e.characteristic = 'Characteristic is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: typeof qualityPlans[0]) {
    setForm({
      planId: item.planId, productPartNo: item.productPartNo,
      revision: item.revision || '', characteristic: item.characteristic,
      specification: item.specification || '', tolerance: item.tolerance || '',
      inspectionStage: item.inspectionStage, instrumentRequired: item.instrumentRequired || '',
      samplingPlan: item.samplingPlan || '', remarks: item.remarks || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: typeof qualityPlans[0]) {
    setForm({
      planId: item.planId, productPartNo: item.productPartNo,
      revision: item.revision || '', characteristic: item.characteristic,
      specification: item.specification || '', tolerance: item.tolerance || '',
      inspectionStage: item.inspectionStage, instrumentRequired: item.instrumentRequired || '',
      samplingPlan: item.samplingPlan || '', remarks: item.remarks || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('view')
    setShowForm(true)

  }
  function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    const payload = {
      planId: form.planId, productPartNo: form.productPartNo,
      revision: form.revision || null, characteristic: form.characteristic,
      specification: form.specification || null, tolerance: form.tolerance || null,
      inspectionStage: form.inspectionStage, instrumentRequired: form.instrumentRequired || null,
      samplingPlan: form.samplingPlan || null, remarks: form.remarks || null,
    }
    if (editId) {
      updateQualityPlan(editId, payload)
    } else {
      addQualityPlan(payload)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteQualityPlan(deleteId)
    setDeleteId(null)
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
        <span>Dashboard</span><span>/</span><span>Quality</span><span>/</span><span className="text-text-primary font-medium">Quality Plan</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Quality Plan</h1><p className="text-sm text-text-muted mt-0.5">Master inspection plan</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search quality plans..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setStage('') }}
            count={filtered.length}
          >
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Stage</label>
              <Select className="w-44" options={[{ value: '', label: 'All Stages' }, ...stageOpts]} value={stage} onChange={(e) => setStage(e.target.value)} />
            </div>
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching plans found' : 'No records yet. Click "Create New" to add a quality plan.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Plan ID</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product/Part No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Characteristic</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Specification</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Tolerance</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Stage</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Instrument</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.planId}</td>
                      <td className="px-3 py-2 text-text-primary">{item.productPartNo}</td>
                      <td className="px-3 py-2 text-text-primary">{item.characteristic}</td>
                      <td className="px-3 py-2 text-text-muted">{item.specification || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.tolerance || '-'}</td>
                      <td className="px-3 py-2"><span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-primary/10 text-primary">{item.inspectionStage}</span></td>
                      <td className="px-3 py-2 text-text-muted">{item.instrumentRequired || '-'}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                          <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                          <button onClick={() => setDeleteId(item.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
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
        title={editId ? 'Edit Quality Plan' : 'Add Quality Plan'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="qpPlanId" label="Plan ID *" placeholder="e.g. QP-001" value={form.planId} onChange={(e) => setVal('planId', e.target.value)} error={errors.planId} />
          {productPartOpts.length > 0 ? (
            <Select id="qpProduct" label="Product / Part No *" options={productPartOpts} placeholder="Select product or part..." value={form.productPartNo} onChange={(e) => setVal('productPartNo', e.target.value)} error={errors.productPartNo} />
          ) : (
            <Input id="qpProduct" label="Product / Part No *" placeholder="No products or parts yet" disabled value={form.productPartNo} />
          )}
          <Input id="qpRevision" label="Revision" placeholder="e.g. Rev A" value={form.revision} onChange={(e) => setVal('revision', e.target.value)} />
          <Input id="qpChar" label="Characteristic / Parameter *" placeholder="e.g. Outer Diameter" value={form.characteristic} onChange={(e) => setVal('characteristic', e.target.value)} error={errors.characteristic} />
          <Input id="qpSpec" label="Specification / Nominal Value" placeholder="e.g. 50.00 mm" value={form.specification} onChange={(e) => setVal('specification', e.target.value)} />
          <Input id="qpTol" label="Tolerance (+/-)" placeholder="e.g. 0.05" value={form.tolerance} onChange={(e) => setVal('tolerance', e.target.value)} />
          <Select id="qpStage" label="Inspection Stage" options={stageOpts} placeholder="Select stage..." value={form.inspectionStage} onChange={(e) => setVal('inspectionStage', e.target.value)} />
          {instOpts.length > 0 ? (
            <Select id="qpInst" label="Instrument Required" options={instOpts} placeholder="Select instrument..." value={form.instrumentRequired} onChange={(e) => setVal('instrumentRequired', e.target.value)} />
          ) : (
            <Input id="qpInst" label="Instrument Required" placeholder="No instruments yet" disabled value={form.instrumentRequired} />
          )}
          <Input id="qpSampling" label="Sampling Plan / AQL" placeholder="e.g. AQL 1.0" value={form.samplingPlan} onChange={(e) => setVal('samplingPlan', e.target.value)} />
          <Input id="qpRemarks" label="Remarks" placeholder="Additional notes..." value={form.remarks} onChange={(e) => setVal('remarks', e.target.value)} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Quality Plan" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this quality plan? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
