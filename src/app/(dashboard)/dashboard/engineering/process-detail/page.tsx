'use client'

import { useState, useMemo, useEffect, Fragment } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { DocumentViewer } from '@/components/ui/DocumentViewer'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useMaintenanceStore } from '@/store/maintenanceStore'
import { useProductionStore } from '@/store/productionStore'
import { MultiSearchSelect } from '@/components/ui/MultiSearchSelect'
import { uploadFile } from '@/lib/api'
import { Eye, Plus, Pencil, Trash2, X, FileText, ChevronDown } from 'lucide-react'
import { inDateRange, resolveFileUrl } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import type { ProcessDetail, ProductDetail } from '@/types'

interface NewImage {
  file: File
  url: string
}

interface ProcessBox {
  id?: string
  key: string
  operationDetail: string; description: string
  ncProgram: string; fixtureUsed: string; fixtureIds: string[]; toolList: string; toolIds: string[]; machine: string; alternateMachines: string[]; notes: string
  setupTime: string; machineTime: string
  imageUrls: string[]
  newImageFiles: NewImage[]
}

interface FormData {
  productId: string
  productNumber: string
  revision: string
  boxes: ProcessBox[]
}

type Errors = Record<string, string>

const genKey = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

const emptyBox = (): ProcessBox => ({
  key: genKey(),
  operationDetail: '', description: '',
  ncProgram: '', fixtureUsed: '', fixtureIds: [], toolList: '', toolIds: [], machine: '', alternateMachines: [], notes: '',
  setupTime: '', machineTime: '',
  imageUrls: [], newImageFiles: [],
})

const emptyForm = (): FormData => ({
  productId: '', productNumber: '', revision: '', boxes: [emptyBox()],
})

interface Group {
  product: ProductDetail | undefined
  items: ProcessDetail[]
}

export default function ProcessDetailPage() {
  const { getName } = useFeatureNames()
  const { products, processDetails, addProcessDetail, updateProcessDetail, deleteProcessDetail, fetchProducts, fetchProcessDetails } = useEngineeringStore()
  const { machines, fetchMachines } = useMaintenanceStore()
  const { tools, fetchTools } = useProductionStore()
  const { fixtureDetails, fetchFixtureDetails } = useProductionStore()
  useEffect(() => { fetchProducts(); fetchProcessDetails(); fetchMachines(); fetchTools(); fetchFixtureDetails() }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())
  const [form, setForm] = useState<FormData>(emptyForm())
  const [errors, setErrors] = useState<Errors>({})
  const [uploading, setUploading] = useState(false)
  const [preview, setPreview] = useState<{ url: string | null; title: string } | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const productOpts = products.filter((p) => p.status !== 'Inactive').map((p) => ({ value: p.id, label: `${p.productNo} - ${p.name}${p.revision ? ` (Rev ${p.revision})` : ''}` }))

  const UNAVAILABLE_STATUSES = ['Breakdown', 'Under Maintenance', 'Under Repair']
  const machineOpts = machines
    .filter((m) => !UNAVAILABLE_STATUSES.includes(m.status) || form.boxes.some((b) => b.machine === m.machineName || b.alternateMachines.includes(m.machineName)))
    .map((m) => ({ value: m.machineName, label: `${m.machineName}${m.machineType ? ` | ${m.machineType}` : ''}${m.makeModel ? ` | ${m.makeModel}` : ''}` }))

  const toolOpts = tools.map((t) => ({ value: t.id, label: `${t.partNumber}${t.description ? ` - ${t.description}` : ''}` }))

  const fixtureOpts = fixtureDetails.map((f) => ({ value: f.id, label: `${f.fixtureId} - ${f.fixtureName}${f.linkedMachine ? ` | ${f.linkedMachine}` : ''}` }))

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return processDetails.filter(
      (p) =>
        inDateRange(p.createdAt, dateFrom || fyStart, dateTo || fyEnd) &&
        (!q ||
          (p.productNumber || '').toLowerCase().includes(q) ||
          p.operationDetail.toLowerCase().includes(q) ||
          (p.ncProgram || '').toLowerCase().includes(q) ||
          (p.machine || '').toLowerCase().includes(q))
    )
  }, [processDetails, search, dateFrom, dateTo, fyStart, fyEnd])

  const groups = useMemo<Group[]>(() => {
    const map = new Map<string, Group>()
    for (const item of filtered) {
      const existing = map.get(item.productId)
      if (existing) {
        existing.items.push(item)
      } else {
        map.set(item.productId, {
          product: products.find((p) => p.id === item.productId),
          items: [item],
        })
      }
    }
    return [...map.values()]
  }, [filtered, products])

  const safePage = Math.min(page, Math.max(1, Math.ceil(groups.length / pageSize)))
  const pagedGroups = groups.slice((safePage - 1) * pageSize, safePage * pageSize)

  function validate(): Errors {
    const e: Errors = {}
    const boxErrors: string[] = []
    form.boxes.forEach((b, i) => {
      if (!b.operationDetail.trim()) boxErrors.push(`Process ${i + 1}: Process Details is required`)
    })
    if (!form.productId) e.productId = 'Product Number is required'
    if (boxErrors.length > 0) e.boxes = boxErrors.join('; ')
    return e
  }

  function openCreate() {
    setForm(emptyForm())
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function fillBox(item: ProcessDetail): ProcessBox {
    return {
      id: item.id, key: item.id,
      operationDetail: item.operationDetail, description: item.description || '',
      ncProgram: item.ncProgram || '', fixtureUsed: item.fixtureUsed || '', fixtureIds: item.fixtureIds || [],
      toolList: item.toolList || '', toolIds: item.toolIds || [], machine: item.machine || '', alternateMachines: item.alternateMachines || [], notes: item.notes || '',
      setupTime: item.setupTime || '',
      machineTime: item.machineTime || '',
      imageUrls: item.operationImages || [], newImageFiles: [],
    }
  }

  function openEdit(item: ProcessDetail) {
    setForm({
      productId: item.productId, productNumber: item.productNumber || '',
      revision: item.revision || '', boxes: [fillBox(item)],
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: ProcessDetail) {
    setForm({
      productId: item.productId, productNumber: item.productNumber || '',
      revision: item.revision || '', boxes: [fillBox(item)],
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
    setUploading(true)
    try {
      for (const box of form.boxes) {
        const urls = [...box.imageUrls]
        for (const img of box.newImageFiles) {
          const uploaded = await uploadFile(img.file)
          urls.push(uploaded.url)
        }
        const selectedTools = tools.filter((t) => box.toolIds.includes(t.id))
        const selectedFixtures = fixtureDetails.filter((f) => box.fixtureIds.includes(f.id))
        const payload = {
          productId: form.productId, productNumber: form.productNumber,
          operationDetail: box.operationDetail, description: box.description || null,
          revision: form.revision || null, ncProgram: box.ncProgram || null,
          fixtureUsed: selectedFixtures.length > 0 ? selectedFixtures.map((f) => f.fixtureName).join(', ') : (box.fixtureUsed || null),
          fixtureIds: box.fixtureIds.length > 0 ? box.fixtureIds : null,
          toolList: selectedTools.length > 0 ? selectedTools.map((t) => t.partNumber).join(', ') : (box.toolList || null),
          toolIds: box.toolIds.length > 0 ? box.toolIds : null,
          machine: box.machine || null, alternateMachines: box.alternateMachines.filter(Boolean).length > 0 ? box.alternateMachines.filter(Boolean) : null, notes: box.notes || null,
          operationImages: urls,
          setupTime: box.setupTime || null, machineTime: box.machineTime || null,
        }
        if (box.id) {
          await updateProcessDetail(box.id, payload)
        } else {
          await addProcessDetail(payload)
        }
      }
      setShowForm(false)
    } catch (err) {
      console.error('Failed to save process details:', err)
    } finally {
      setUploading(false)
    }
  }

  function handleDelete() {
    if (!deleteId) return
    deleteProcessDetail(deleteId)
    setDeleteId(null)
  }

  function toggleGroup(key: string) {
    setExpandedKeys((prev) => {
      const n = new Set(prev)
      if (n.has(key)) n.delete(key); else n.add(key)
      return n
    })
  }

  function handleProductChange(id: string) {
    const p = products.find((x) => x.id === id)
    setForm((prev) => ({
      ...prev,
      productId: id,
      productNumber: p ? p.productNo : '',
      revision: p && p.revision ? p.revision : '',
    }))
    if (errors.productId) setErrors((prev) => { const n = { ...prev }; delete n.productId; return n })
  }

  function addBox() {
    setForm((prev) => ({ ...prev, boxes: [...prev.boxes, emptyBox()] }))
  }

  function removeBox(key: string) {
    setForm((prev) => ({ ...prev, boxes: prev.boxes.filter((b) => b.key !== key) }))
  }

  function updateBox(key: string, field: keyof ProcessBox, value: string | string[]) {
    setForm((prev) => ({
      ...prev,
      boxes: prev.boxes.map((b) => (b.key === key ? { ...b, [field]: value } : b)),
    }))
  }

  function addAlternateMachine(key: string) {
    setForm((prev) => ({
      ...prev,
      boxes: prev.boxes.map((b) => (b.key === key && b.alternateMachines.length < 2 ? { ...b, alternateMachines: [...b.alternateMachines, ''] } : b)),
    }))
  }

  function setAlternateMachine(key: string, idx: number, value: string) {
    setForm((prev) => ({
      ...prev,
      boxes: prev.boxes.map((b) => (b.key === key ? { ...b, alternateMachines: b.alternateMachines.map((m, i) => (i === idx ? value : m)) } : b)),
    }))
  }

  function removeAlternateMachine(key: string, idx: number) {
    setForm((prev) => ({
      ...prev,
      boxes: prev.boxes.map((b) => (b.key === key ? { ...b, alternateMachines: b.alternateMachines.filter((_, i) => i !== idx) } : b)),
    }))
  }

  function addBoxImages(key: string, files: File[]) {
    const mapped: NewImage[] = files.map((f) => ({ file: f, url: URL.createObjectURL(f) }))
    setForm((prev) => ({
      ...prev,
      boxes: prev.boxes.map((b) => (b.key === key ? { ...b, newImageFiles: [...b.newImageFiles, ...mapped] } : b)),
    }))
  }

  function removeBoxImage(box: ProcessBox, idx: number) {
    if (idx < box.imageUrls.length) {
      const url = box.imageUrls[idx]
      setForm((prev) => ({
        ...prev,
        boxes: prev.boxes.map((b) => (b.key === box.key ? { ...b, imageUrls: b.imageUrls.filter((u) => u !== url) } : b)),
      }))
    } else {
      const removeIdx = idx - box.imageUrls.length
      setForm((prev) => ({
        ...prev,
        boxes: prev.boxes.map((b) => (b.key === box.key ? { ...b, newImageFiles: b.newImageFiles.filter((_, i) => i !== removeIdx) } : b)),
      }))
    }
  }

  function renderImageGrid(box: ProcessBox) {
    const combined: { url: string; isNew: boolean }[] = [
      ...box.imageUrls.map((url) => ({ url, isNew: false })),
      ...box.newImageFiles.map((img) => ({ url: img.url, isNew: true })),
    ]
    return (
      <div className="flex flex-wrap gap-2 pt-2">
        {combined.map((img, idx) => (
          <div key={img.url + idx} className="relative group">
            {mode === 'view' ? (
              <div onClick={() => setPreview({ url: img.url, title: 'Operation Image' })} className="w-16 h-16 rounded-lg border border-border overflow-hidden hover:border-primary cursor-pointer">
                <img src={resolveFileUrl(img.url)} alt="Operation" className="w-full h-full object-cover" />
              </div>
            ) : (
              <>
                <button onClick={() => setPreview({ url: img.url, title: 'Operation Image' })} className="w-16 h-16 rounded-lg border border-border overflow-hidden hover:border-primary">
                  <img src={resolveFileUrl(img.url)} alt="Operation" className="w-full h-full object-cover" />
                </button>
                <button onClick={() => removeBoxImage(box, idx)} className="absolute -top-1.5 -right-1.5 p-0.5 rounded-full bg-error text-white opacity-70 hover:opacity-100"><X className="w-3 h-3" /></button>
              </>
            )}
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Engineering / Planning</span><span>/</span><span className="text-text-primary font-medium">{getName('process_detail')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('process_detail')}</h1><p className="text-sm text-text-muted mt-0.5">Process/operation details grouped by product</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search process details..."
            searchValue={search}
            onSearchChange={(v) => { setSearch(v); setPage(1) }}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setPage(1) }}
            count={filtered.length}
          />

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching process details found' : 'No records yet. Click "Create New" to add process details.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 w-8"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Processes</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {pagedGroups.map((group) => {
                    const key = group.product?.id || `unknown-${group.items[0].id}`
                    const open = expandedKeys.has(key)
                    return (
                      <Fragment key={key}>
                        <tr className={`transition-colors cursor-pointer ${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`} onClick={() => toggleGroup(key)}>
                          <td className="px-3 py-2">
                            <button onClick={(e) => { e.stopPropagation(); toggleGroup(key) }} className="p-1 text-text-muted hover:text-primary rounded"><ChevronDown className={`w-4 h-4 transition-transform ${open ? '' : '-rotate-90'}`} /></button>
                          </td>
                          <td className="px-3 py-2 text-text-primary font-medium">{group.product?.productNo || group.items[0].productNumber || '-'}</td>
                          <td className="px-3 py-2 text-text-primary font-medium">{group.product?.name || '-'}</td>
                          <td className="px-3 py-2 text-text-primary">{group.product?.revision || group.items[0].revision || '-'}</td>
                          <td className="px-3 py-2 text-text-muted text-right">{group.items.length}</td>
                        </tr>
                        {open && (
                          <tr>
                            <td colSpan={5} className="px-6 py-3 bg-surface-muted">
                              <table className="w-full text-xs border border-border rounded-lg overflow-hidden">
                                <thead><tr className="border-b border-border bg-surface">
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Process Details</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">NC Program</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Fixture Used</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Tool List</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Machine</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Setup Time</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Machine Time</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Created On</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Images</th>
                                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                                </tr></thead>
                                <tbody className="divide-y divide-border">
                                  {group.items.map((item) => (
                                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                                      <td className="px-3 py-2 text-text-primary font-medium">{item.operationDetail}</td>
                                      <td className="px-3 py-2 text-text-muted max-w-[160px] truncate" title={item.description || ''}>{item.description || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{item.ncProgram || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{item.fixtureUsed || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted max-w-[160px] truncate" title={item.toolList || ''}>{item.toolList || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{item.machine || '-'}{(item.alternateMachines || []).filter(Boolean).length > 0 && <span className="text-[10px] text-text-muted/70"> +{(item.alternateMachines || []).filter(Boolean).length} alt</span>}</td>
                                      <td className="px-3 py-2 text-text-muted">{item.setupTime || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{item.machineTime || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted whitespace-nowrap">{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}</td>
                                      <td className="px-3 py-2">
                                        {item.operationImages && item.operationImages.length > 0 ? (
                                          <button onClick={() => setPreview({ url: item.operationImages![0], title: `${item.operationDetail} - Operation Image` })} className="inline-flex items-center gap-1 text-primary hover:underline">
                                            <FileText className="w-3.5 h-3.5" />{item.operationImages.length}
                                          </button>
                                        ) : '-'}
                                      </td>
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
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          <Pagination total={groups.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Process Detail' : 'Add Process Details'}
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} disabled={uploading}>{uploading ? 'Saving...' : (editId ? 'Update' : 'Create')}</Button>}
          </div>
        }
      >
        <div className="space-y-5">
          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Product</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              {productOpts.length > 0 ? (
                <Select id="pdProduct" label="Product Number *" options={productOpts} placeholder="Select product..." value={form.productId} onChange={(e) => handleProductChange(e.target.value)} error={errors.productId} />
              ) : (
                <Input id="pdProduct" label="Product Number *" placeholder="No products yet" disabled value={form.productNumber} />
              )}
              <Input id="pdRevision" label="Revision No" placeholder="Auto-fetched from product" value={form.revision} disabled />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-text-primary">Process Details</h3>
              {mode !== 'view' && (
                <Button variant="secondary" size="sm" onClick={addBox}><Plus className="w-3.5 h-3.5 mr-1" />Add Process</Button>
              )}
            </div>
            {errors.boxes && <p className="text-sm text-error mb-2">{errors.boxes}</p>}
            <div className="space-y-3">
              {form.boxes.map((box, idx) => (
                <div key={box.key} className="p-3 rounded-lg border border-border bg-background/50 relative">
                  {form.boxes.length > 1 && mode !== 'view' && (
                    <button onClick={() => removeBox(box.key)} className="absolute top-2 right-2 p-1 text-text-muted hover:text-error rounded"><X className="w-3.5 h-3.5" /></button>
                  )}
                  <div className="text-xs text-text-muted mb-2 font-medium">Process #{idx + 1}</div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <Input id={`box-op-${box.key}`} label="Process Details *" placeholder="e.g. CNC Turning" value={box.operationDetail} onChange={(e) => updateBox(box.key, 'operationDetail', e.target.value)} />
                    <Input id={`box-nc-${box.key}`} label="NC Program" placeholder="e.g. O1001" value={box.ncProgram} onChange={(e) => updateBox(box.key, 'ncProgram', e.target.value)} />
                    <div className="col-span-2"><Input id={`box-desc-${box.key}`} label="Description" placeholder="Brief description of the operation" value={box.description} onChange={(e) => updateBox(box.key, 'description', e.target.value)} /></div>
                    <Input id={`box-fixture-${box.key}`} label="Fixture Used" placeholder="e.g. VMC-3Jaw Chuck" value={box.fixtureUsed} disabled />
                    <div className="col-span-2">
                      <MultiSearchSelect
                        id={`box-fixtures-${box.key}`}
                        label="Fixtures (select from Fixture Details)"
                        options={fixtureOpts}
                        value={box.fixtureIds}
                        onChange={(ids) => updateBox(box.key, 'fixtureIds', ids)}
                        placeholder="Search and select fixtures..."
                        searchPlaceholder="Search by fixture ID / name / machine..."
                        disabled={mode === 'view'}
                      />
                    </div>
                    <div className="col-span-2">
                      <MultiSearchSelect
                        id={`box-tools-${box.key}`}
                        label="Tools (select from Tool master)"
                        options={toolOpts}
                        value={box.toolIds}
                        onChange={(ids) => updateBox(box.key, 'toolIds', ids)}
                        placeholder="Search and select tools..."
                        searchPlaceholder="Search by tool part number / description..."
                        disabled={mode === 'view'}
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-sm font-medium text-text-primary mb-1">Machine <span className="text-text-muted font-normal">(main + up to 2 alternates · machines under maintenance/breakdown hidden)</span></label>
                      {mode === 'view' ? (
                        <div className="flex flex-wrap gap-1.5">
                          {(box.machine ? [box.machine, ...box.alternateMachines.filter(Boolean)] : box.alternateMachines.filter(Boolean)).length === 0 ? (
                            <span className="text-sm text-text-muted">-</span>
                          ) : (
                            [box.machine, ...box.alternateMachines.filter(Boolean)].filter(Boolean).map((m, i) => (
                              <span key={m + i} className={`inline-flex items-center px-2 py-0.5 rounded text-xs ${i === 0 ? 'bg-primary/10 text-primary font-medium' : 'bg-text-muted/10 text-text-muted'}`}>{i === 0 ? 'Main: ' : `Alt ${i}: `}{m}</span>
                            ))
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <Select id={`box-machine-${box.key}`} placeholder="Select main machine..." options={machineOpts} value={box.machine} onChange={(e) => updateBox(box.key, 'machine', e.target.value)} />
                          {box.alternateMachines.map((m, altIdx) => (
                            <div key={altIdx} className="flex items-center gap-2">
                              <Select className="flex-1" placeholder={`Select alternate ${altIdx + 1}...`} options={machineOpts} value={m} onChange={(e) => setAlternateMachine(box.key, altIdx, e.target.value)} />
                              <button onClick={() => removeAlternateMachine(box.key, altIdx)} className="shrink-0 p-1 text-text-muted hover:text-error rounded" title="Remove alternate machine"><X className="w-3.5 h-3.5" /></button>
                            </div>
                          ))}
                          {box.alternateMachines.length < 2 && (
                            <Button variant="secondary" size="sm" type="button" onClick={() => addAlternateMachine(box.key)}><Plus className="w-3.5 h-3.5 mr-1" />Add Alternate Machine</Button>
                          )}
                        </div>
                      )}
                    </div>
                    <Input id={`box-setup-${box.key}`} label="Setup Time" placeholder="e.g. 30 min" value={box.setupTime} onChange={(e) => updateBox(box.key, 'setupTime', e.target.value)} />
                    <Input id={`box-machtime-${box.key}`} label="Machine Time" placeholder="e.g. 15 min" value={box.machineTime} onChange={(e) => updateBox(box.key, 'machineTime', e.target.value)} />
                    <Input id={`box-notes-${box.key}`} label="Notes" placeholder="Any additional notes" value={box.notes} onChange={(e) => updateBox(box.key, 'notes', e.target.value)} />

                    <div className="col-span-2 space-y-1">
                      <label htmlFor={`box-images-${box.key}`} className="block text-sm font-medium text-text-primary">Operation Images</label>
                      {mode === 'view' ? (
                        box.imageUrls.length > 0 ? renderImageGrid(box) : <p className="text-sm text-text-muted">No images uploaded</p>
                      ) : (
                        <>
                          <input
                            id={`box-images-${box.key}`}
                            type="file"
                            multiple
                            accept=".jpg,.jpeg,.png,.pdf"
                            className="block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary file:mr-3 file:rounded file:border-0 file:bg-primary/10 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-primary"
                            onChange={(e) => addBoxImages(box.key, Array.from(e.target.files || []))}
                          />
                          {renderImageGrid(box)}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Process Detail" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this process detail? This action cannot be undone.</p>
      </Modal>

      <DocumentViewer
        open={!!preview}
        url={preview?.url}
        title={preview?.title}
        onClose={() => setPreview(null)}
      />
    </div>
  )
}
