'use client'

import { useState, useMemo, useEffect, Fragment } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useMaintenanceStore } from '@/store/maintenanceStore'
import { useAuthStore } from '@/store/authStore'
import { Eye, Plus, Pencil, Trash2, X, ChevronDown, Cpu } from 'lucide-react'
import { toast } from '@/components/ui/Toast'
import { inDateRange } from '@/lib/utils'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import type { ProcessMachineMapping } from '@/types'

interface AltMachine {
  name: string
  id?: string
}

interface MapBox {
  id?: string
  key: string
  processDetailId: string
  operationDetail: string
  machineName: string
  machineId: string
  alternativeMachines: AltMachine[]
}

interface FormData {
  productId: string
  productNumber: string
  revision: string
  boxes: MapBox[]
}

type Errors = Record<string, string>

const genKey = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

const emptyBox = (): MapBox => ({
  key: genKey(), processDetailId: '', operationDetail: '', machineName: '', machineId: '', alternativeMachines: [],
})

const emptyForm = (): FormData => ({ productId: '', productNumber: '', revision: '', boxes: [] })

const fallbackMachineOptions = [
  { value: 'CNC Lathe 1', label: 'CNC Lathe 1' },
  { value: 'CNC Lathe 2', label: 'CNC Lathe 2' },
  { value: 'CNC Milling 1', label: 'CNC Milling 1' },
  { value: 'CNC Milling 2', label: 'CNC Milling 2' },
  { value: 'Drill Press', label: 'Drill Press' },
  { value: 'Grinding Machine', label: 'Grinding Machine' },
  { value: 'Heat Treatment', label: 'Heat Treatment' },
  { value: 'Assembly Station', label: 'Assembly Station' },
  { value: 'Testing Rig', label: 'Testing Rig' },
  { value: 'Other', label: 'Other' },
]

export default function ProcessMachineMappingPage() {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const { products, processDetails, processMachineMappings, addProcessMachineMapping, updateProcessMachineMapping, deleteProcessMachineMapping, fetchProducts, fetchProcessDetails, fetchProcessMachineMappings } = useEngineeringStore()
  const { machines, fetchMachines } = useMaintenanceStore()
  useEffect(() => { fetchProducts(); fetchProcessDetails(); fetchProcessMachineMappings(); fetchMachines() }, [])
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())
  const [form, setForm] = useState<FormData>(emptyForm())
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const productOpts = products.filter((p) => p.status !== 'Inactive').map((p) => ({ value: p.id, label: `${p.productNo} - ${p.name}${p.revision ? ` (Rev ${p.revision})` : ''}` }))

  const productNameByKey = useMemo(() => {
    const map = new Map<string, string>()
    for (const p of products) {
      map.set(p.id, p.name)
      map.set(p.productNo, p.name)
    }
    return map
  }, [products])

  const machineOpts = useMemo(() => {
    if (machines.length > 0) {
      return machines.map((m) => ({ value: m.machineId, label: `${m.machineName} (${m.machineId})` }))
    }
    return fallbackMachineOptions.map((o) => ({ value: o.value, label: o.value }))
  }, [machines])

  const productProcessOpts = useMemo(
    () => processDetails
      .filter((pd) => pd.productId === form.productId)
      .slice()
      .sort((a, b) => {
        const sa = a.sequenceNo ?? Number.MAX_SAFE_INTEGER
        const sb = b.sequenceNo ?? Number.MAX_SAFE_INTEGER
        if (sa !== sb) return sa - sb
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      })
      .map((pd) => ({ value: pd.id, label: pd.operationDetail })),
    [processDetails, form.productId]
  )

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return processMachineMappings.filter(
      (m) =>
        inDateRange(m.createdAt, dateFrom, dateTo) &&
        (!q ||
          (m.productNumber || '').toLowerCase().includes(q) ||
          m.operationDetail.toLowerCase().includes(q) ||
          m.machineName.toLowerCase().includes(q) ||
          (m.machineId || '').toLowerCase().includes(q))
    )
  }, [processMachineMappings, search, dateFrom, dateTo])

  const groups = useMemo(() => {
    const map = new Map<string, ProcessMachineMapping[]>()
    for (const m of filtered) {
      const key = `${m.productNumber || 'unknown'}||${m.revision || ''}`
      map.set(key, [...(map.get(key) || []), m])
    }
    return [...map.entries()].map(([key, items]) => ({
      key,
      productNumber: items[0].productNumber || '',
      productName: productNameByKey.get(items[0].productNumber || '') || productNameByKey.get(items[0].productId) || '',
      revision: items[0].revision || '',
      items: [...items].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    }))
  }, [filtered, productNameByKey])

  const safePage = Math.min(page, Math.max(1, Math.ceil(groups.length / pageSize)))
  const pagedGroups = groups.slice((safePage - 1) * pageSize, safePage * pageSize)

  function toggleGroup(key: string) {
    setExpandedKeys((prev) => {
      const n = new Set(prev)
      if (n.has(key)) n.delete(key); else n.add(key)
      return n
    })
  }

  function validate(): Errors {
    const e: Errors = {}
    const boxErrors: string[] = []
    form.boxes.forEach((b, i) => {
      if (!b.machineName.trim()) boxErrors.push(`Process ${i + 1} (${b.operationDetail || 'Unnamed'}): select a machine`)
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

  function fillForm(item: ProcessMachineMapping) {
    setForm({
      productId: item.productId, productNumber: item.productNumber || '',
      revision: item.revision || '',
      boxes: [{
        id: item.id, key: item.id,
        processDetailId: item.processDetailId || '',
        operationDetail: item.operationDetail,
        machineName: item.machineName, machineId: item.machineId || '',
        alternativeMachines: Array.isArray(item.alternativeMachines) ? item.alternativeMachines : [],
      }],
    })
    setErrors({})
    setEditId(item.id)
  }

  function openEdit(item: ProcessMachineMapping) {
    fillForm(item)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: ProcessMachineMapping) {
    fillForm(item)
    setMode('view')
    setShowForm(true)
  }

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      const mapped = form.boxes.filter((b) => b.machineName.trim())
      for (const box of mapped) {
        const payload = {
          productId: form.productId, productNumber: form.productNumber,
          operationDetail: box.operationDetail, processDetailId: box.processDetailId || null,
          machineName: box.machineName, machineId: box.machineId || null,
          alternativeMachines: box.alternativeMachines.length > 0 ? box.alternativeMachines : null,
          revision: form.revision || null,
        }
        if (box.id) {
          await updateProcessMachineMapping(box.id, payload)
        } else {
          await addProcessMachineMapping(payload)
        }
      }
      toast.success(editId ? 'Mapping updated' : 'Mapping created')
      setShowForm(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save mapping')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deleteProcessMachineMapping(deleteId)
      setDeleteId(null)
      toast.success('Mapping deleted')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete mapping')
    }
  }

  function handleProductChange(id: string) {
    const p = products.find((x) => x.id === id)
    const processes = processDetails
      .filter((pd) => pd.productId === id)
      .slice()
      .sort((a, b) => {
        const sa = a.sequenceNo ?? Number.MAX_SAFE_INTEGER
        const sb = b.sequenceNo ?? Number.MAX_SAFE_INTEGER
        if (sa !== sb) return sa - sb
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      })
    const existingMappings = processMachineMappings.filter((m) => m.productId === id || (p && m.productId === p.productNo))
    setForm((prev) => ({
      ...prev,
      productId: id,
      productNumber: p ? p.productNo : '',
      revision: p && p.revision ? p.revision : '',
      boxes: processes.length > 0
        ? processes.map((pd) => {
            const existing = existingMappings.find((m) => m.processDetailId === pd.id || m.operationDetail === pd.operationDetail)
            if (existing) {
              return {
                key: genKey(), id: existing.id, processDetailId: pd.id,
                operationDetail: pd.operationDetail,
                machineName: existing.machineName, machineId: existing.machineId || '',
                alternativeMachines: Array.isArray(existing.alternativeMachines) ? existing.alternativeMachines : [],
              }
            }
            return {
              key: genKey(), processDetailId: pd.id,
              operationDetail: pd.operationDetail,
              machineName: '', machineId: '',
              alternativeMachines: [],
            }
          })
        : [],
    }))
    if (errors.productId) setErrors((prev) => { const n = { ...prev }; delete n.productId; return n })
  }

  function addBox() {
    setForm((prev) => ({ ...prev, boxes: [...prev.boxes, emptyBox()] }))
  }

  function removeBox(key: string) {
    setForm((prev) => ({ ...prev, boxes: prev.boxes.filter((b) => b.key !== key) }))
  }

  function handleMachineChange(key: string, value: string) {
    const m = machines.find((x) => x.machineId === value)
    setForm((prev) => ({
      ...prev,
      boxes: prev.boxes.map((b) =>
        b.key === key
          ? { ...b, machineName: m ? m.machineName : value, machineId: m ? m.machineId : value, alternativeMachines: b.alternativeMachines.filter((a) => a.id !== value) }
          : b
      ),
    }))
  }

  function addAltMachine(key: string) {
    setForm((prev) => ({
      ...prev,
      boxes: prev.boxes.map((b) =>
        b.key === key && b.alternativeMachines.length < 3
          ? { ...b, alternativeMachines: [...b.alternativeMachines, { name: '', id: '' }] }
          : b
      ),
    }))
  }

  function removeAltMachine(key: string, idx: number) {
    setForm((prev) => ({
      ...prev,
      boxes: prev.boxes.map((b) =>
        b.key === key
          ? { ...b, alternativeMachines: b.alternativeMachines.filter((_, i) => i !== idx) }
          : b
      ),
    }))
  }

  function handleAltMachineChange(key: string, idx: number, value: string) {
    const m = machines.find((x) => x.machineId === value)
    setForm((prev) => ({
      ...prev,
      boxes: prev.boxes.map((b) =>
        b.key === key
          ? { ...b, alternativeMachines: b.alternativeMachines.map((a, i) =>
              i === idx ? { name: m ? m.machineName : value, id: m ? m.machineId : value } : a
            ) }
          : b
      ),
    }))
  }

  function handleBoxProcessChange(key: string, pdId: string) {
    const pd = processDetails.find((x) => x.id === pdId)
    setForm((prev) => ({
      ...prev,
      boxes: prev.boxes.map((b) =>
        b.key === key
          ? { ...b, processDetailId: pdId, operationDetail: pd ? pd.operationDetail : '' }
          : b
      ),
    }))
  }

  function getAltMachineOpts(box: MapBox, excludeIdx?: number) {
    const usedIds = new Set<string>()
    if (box.machineId) usedIds.add(box.machineId)
    box.alternativeMachines.forEach((a, i) => { if (i !== excludeIdx && a.id) usedIds.add(a.id) })
    return machineOpts.filter((o) => !usedIds.has(o.value))
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Engineering / Planning</span><span>/</span><span className="text-text-primary font-medium">{getName('process_machine_mapping')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('process_machine_mapping')}</h1><p className="text-sm text-text-muted mt-0.5">Map operations to machines</p></div>
            {can('ENGINEERING_PROCESS_MACHINE_MAPPING_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search mappings..."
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
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching mappings found' : 'No records yet. Click "Create New" to add a mapping.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                   <th className="px-3 py-2 w-8"></th>
                   <th className="px-3 py-2 text-left font-medium text-text-muted">Product Number</th>
                   <th className="px-3 py-2 text-left font-medium text-text-muted">Product Name</th>
                   <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                   <th className="px-3 py-2 text-left font-medium text-text-muted">Processes</th>
                   <th className="px-3 py-2 text-left font-medium text-text-muted">Machines</th>
                   <th className="px-3 py-2 text-left font-medium text-text-muted">Alt Machines</th>
                 </tr></thead>
                <tbody className="divide-y divide-border">
                  {pagedGroups.map((group) => {
                    const open = expandedKeys.has(group.key)
                    return (
                      <Fragment key={group.key}>
                        <tr className={`transition-colors cursor-pointer ${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`} onClick={() => toggleGroup(group.key)}>
                          <td className="px-3 py-2">
                            <button onClick={(e) => { e.stopPropagation(); toggleGroup(group.key) }} className="p-1 text-text-muted hover:text-primary rounded"><ChevronDown className={`w-4 h-4 transition-transform ${open ? '' : '-rotate-90'}`} /></button>
                          </td>
                          <td className="px-3 py-2 text-text-primary font-medium">{group.productNumber || '-'}</td>
                          <td className="px-3 py-2 text-text-primary">{group.productName || '-'}</td>
                          <td className="px-3 py-2 text-text-primary">{group.revision || '-'}</td>
                          <td className="px-3 py-2">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium">{group.items.length} process{group.items.length > 1 ? 'es' : ''}</span>
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex flex-wrap gap-1">
                              {group.items.map((m) => (
                                <span key={m.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface border border-border text-text-muted text-[10px]">
                                  <Cpu className="w-3 h-3" />{m.machineName}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex flex-wrap gap-1">
                              {group.items.flatMap((m) => (m.alternativeMachines || []).map((a, i) => (
                                <span key={`${m.id}-${i}`} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success/10 text-success border border-success/20 text-[10px]">
                                  <Cpu className="w-3 h-3" />{a.name}
                                </span>
                              )))}
                              {group.items.every((m) => !m.alternativeMachines || m.alternativeMachines.length === 0) && (
                                <span className="text-[10px] text-text-muted">None</span>
                              )}
                            </div>
                          </td>
                        </tr>
                        {open && (
                          <tr>
                            <td colSpan={7} className="px-6 py-3 bg-surface-muted">
                              <table className="w-full text-xs border border-border rounded-lg overflow-hidden">
                                <thead><tr className="border-b border-border bg-surface">
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Process</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Machine</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Machine ID</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Alt Machines</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Created On</th>
                                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                                </tr></thead>
                                <tbody className="divide-y divide-border">
                                  {group.items.map((item) => (
                                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                                      <td className="px-3 py-2 text-text-primary font-medium">{item.operationDetail}</td>
                                      <td className="px-3 py-2 text-text-muted">{item.machineName}</td>
                                      <td className="px-3 py-2 text-text-muted">{item.machineId || '-'}</td>
                                      <td className="px-3 py-2">
                                        <div className="flex flex-wrap gap-1">
                                          {(item.alternativeMachines || []).map((a, i) => (
                                            <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success/10 text-success border border-success/20 text-[10px]">
                                              <Cpu className="w-3 h-3" />{a.name} {a.id ? `(${a.id})` : ''}
                                            </span>
                                          ))}
                                          {(!item.alternativeMachines || item.alternativeMachines.length === 0) && <span className="text-text-muted">-</span>}
                                        </div>
                                      </td>
                                      <td className="px-3 py-2 text-text-muted whitespace-nowrap">{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}</td>
                                      <td className="px-3 py-2 text-right">
                                        <div className="flex items-center justify-end gap-1">
                                          <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                                          {can('ENGINEERING_PROCESS_MACHINE_MAPPING_EDIT') && (
                                            <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                                          )}
                                          {can('ENGINEERING_PROCESS_MACHINE_MAPPING_DELETE') && (
                                            <button onClick={() => setDeleteId(item.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                                          )}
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
        title={editId ? 'Edit Mapping' : 'Add Mapping'}
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="space-y-5">
          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Product</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              {productOpts.length > 0 ? (
                <Select id="pmmProduct" label="Product Number *" options={productOpts} placeholder="Select product..." value={form.productId} onChange={(e) => handleProductChange(e.target.value)} error={errors.productId} />
              ) : (
                <Input id="pmmProduct" label="Product Number *" placeholder="No products yet" disabled value={form.productNumber} />
              )}
              <Input id="pmmRevision" label="Revision" placeholder="Auto-fetched from product" value={form.revision} disabled />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-text-primary">Process & Machine Mapping</h3>
              {mode !== 'view' && (
                <Button variant="secondary" size="sm" onClick={addBox}><Plus className="w-3.5 h-3.5 mr-1" />Add Process</Button>
              )}
            </div>
            {form.boxes.length === 0 && !form.productId && (
              <p className="text-xs text-text-muted mb-2">Select a product above to load its processes, or use &quot;Add Process&quot; to add one manually.</p>
            )}
            {form.boxes.length === 0 && form.productId && mode !== 'view' && (
              <p className="text-xs text-text-muted mb-2">No process details found for this product. Use &quot;Add Process&quot; to add one manually.</p>
            )}
            {errors.boxes && <p className="text-sm text-error mb-2">{errors.boxes}</p>}
            <div className="space-y-3">
              {form.boxes.map((box, idx) => {
                const selectedProcessIds = form.boxes.filter((b) => b.key !== box.key && b.processDetailId).map((b) => b.processDetailId)
                const availProcessOpts = productProcessOpts.filter((o) => !selectedProcessIds.includes(o.value) || o.value === box.processDetailId)
                return (
                  <div key={box.key} className="p-3 rounded-lg border border-border bg-background/50 relative">
                    {form.boxes.length > 1 && mode !== 'view' && (
                      <button onClick={() => removeBox(box.key)} className="absolute top-2 right-2 p-1 text-text-muted hover:text-error rounded"><X className="w-3.5 h-3.5" /></button>
                    )}
                    <div className="text-xs text-text-muted mb-2 font-medium">Process #{idx + 1}</div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                      <div className="col-span-2">
                        {form.productId && availProcessOpts.length > 0 ? (
                          <Select id={`box-op-${box.key}`} label="Process Details" options={availProcessOpts} placeholder="Select process..." value={box.processDetailId} onChange={(e) => handleBoxProcessChange(box.key, e.target.value)} disabled={!!box.processDetailId} />
                        ) : (
                          <Input id={`box-op-${box.key}`} label="Process Details" placeholder="e.g. CNC Turning" value={box.operationDetail} onChange={(e) => setForm((prev) => ({ ...prev, boxes: prev.boxes.map((b) => (b.key === box.key ? { ...b, operationDetail: e.target.value } : b)) }))} />
                        )}
                      </div>
                      <Select id={`box-machine-${box.key}`} label="Machine *" options={getAltMachineOpts(box)} placeholder="Select machine..." value={box.machineId || box.machineName} onChange={(e) => handleMachineChange(box.key, e.target.value)} />
                      <Input id={`box-machid-${box.key}`} label="Machine ID" placeholder="Auto-filled" value={box.machineId} disabled />

                      <div className="col-span-2">
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-sm font-medium text-text-primary">Alternative Machines (up to 3)</label>
                          {mode !== 'view' && box.alternativeMachines.length < 3 && (
                            <button type="button" onClick={() => addAltMachine(box.key)} className="text-xs text-primary hover:text-primary/80 flex items-center gap-1">
                              <Plus className="w-3 h-3" />Add Alt Machine
                            </button>
                          )}
                        </div>
                        {box.alternativeMachines.length === 0 && (
                          <p className="text-xs text-text-muted">No alternative machines added.</p>
                        )}
                        <div className="space-y-2">
                          {box.alternativeMachines.map((alt, altIdx) => (
                            <div key={altIdx} className="flex items-center gap-2">
                              <Select className="flex-1" options={getAltMachineOpts(box, altIdx)} placeholder={`Select alt machine ${altIdx + 1}...`} value={alt.id} onChange={(e) => handleAltMachineChange(box.key, altIdx, e.target.value)} />
                              <Input className="w-32" placeholder="ID" value={alt.id} disabled />
                              {mode !== 'view' && (
                                <button type="button" onClick={() => removeAltMachine(box.key, altIdx)} className="shrink-0 p-1 text-text-muted hover:text-error rounded" title="Remove"><X className="w-3.5 h-3.5" /></button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Mapping" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this mapping? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
