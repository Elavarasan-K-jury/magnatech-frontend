'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useEngineeringStore } from '@/store/engineeringStore'
import { Eye, Plus, Pencil, Trash2, Search } from 'lucide-react'
import type { ProcessMachineMapping } from '@/types'

interface FormData {
  productId: string; productNumber: string; operationDetail: string
  processDetailId: string; machineName: string; machineId: string; revision: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  productId: '', productNumber: '', operationDetail: '',
  processDetailId: '', machineName: '', machineId: '', revision: '',
}

const machineOptions = [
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
  const { products, processDetails, processMachineMappings, addProcessMachineMapping, updateProcessMachineMapping, deleteProcessMachineMapping, fetchProducts, fetchProcessDetails, fetchProcessMachineMappings } = useEngineeringStore()
  useEffect(() => { fetchProducts(); fetchProcessDetails(); fetchProcessMachineMappings() }, [])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [customMachine, setCustomMachine] = useState(false)

  const productOpts = products.map((p) => ({ value: p.id, label: `${p.productNo} - ${p.name}` }))
  const operationOpts = processDetails.map((pd) => ({ value: pd.id, label: `${pd.operationDetail} (${pd.productNumber || '-'})` }))

  const filtered = useMemo(() => {
    if (!search) return processMachineMappings
    const q = search.toLowerCase()
    return processMachineMappings.filter(
      (m) =>
        (m.productNumber || '').toLowerCase().includes(q) ||
        m.operationDetail.toLowerCase().includes(q) ||
        m.machineName.toLowerCase().includes(q) ||
        (m.machineId || '').toLowerCase().includes(q)
    )
  }, [processMachineMappings, search])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.productId) e.productId = 'Product Number is required'
    if (!form.operationDetail.trim()) e.operationDetail = 'Operation Detail is required'
    if (!form.machineName.trim()) e.machineName = 'Machine Name is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setCustomMachine(false)
    setShowForm(true)
  }

  function openEdit(item: ProcessMachineMapping) {
    const isCustom = !machineOptions.some((o) => o.value === item.machineName)
    setForm({
      productId: item.productId, productNumber: item.productNumber || '',
      operationDetail: item.operationDetail, processDetailId: item.processDetailId || '',
      machineName: item.machineName, machineId: item.machineId || '',
      revision: item.revision || '',
    })
    setErrors({})
    setEditId(item.id)
    setCustomMachine(isCustom)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: ProcessMachineMapping) {
    const isCustom = !machineOptions.some((o) => o.value === item.machineName)
    setForm({
      productId: item.productId, productNumber: item.productNumber || '',
      operationDetail: item.operationDetail, processDetailId: item.processDetailId || '',
      machineName: item.machineName, machineId: item.machineId || '',
      revision: item.revision || '',
    })
    setErrors({})
    setEditId(item.id)
    setCustomMachine(isCustom)
    setMode('view')
    setShowForm(true)

  }
  function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    const payload = {
      productId: form.productId, productNumber: form.productNumber,
      operationDetail: form.operationDetail, processDetailId: form.processDetailId || null,
      machineName: form.machineName, machineId: form.machineId || null,
      revision: form.revision || null,
    }
    if (editId) {
      updateProcessMachineMapping(editId, payload)
    } else {
      addProcessMachineMapping(payload)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteProcessMachineMapping(deleteId)
    setDeleteId(null)
  }

  function handleProductChange(id: string) {
    const p = products.find((x) => x.id === id)
    setForm((prev) => ({
      ...prev, productId: id,
      productNumber: p ? p.productNo : '',
    }))
    if (errors.productId) setErrors((prev) => { const n = { ...prev }; delete n.productId; return n })
  }

  function handleOperationChange(pdId: string) {
    const pd = processDetails.find((x) => x.id === pdId)
    setForm((prev) => ({
      ...prev, processDetailId: pdId,
      operationDetail: pd ? pd.operationDetail : '',
    }))
    if (errors.operationDetail) setErrors((prev) => { const n = { ...prev }; delete n.operationDetail; return n })
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Engineering / Planning</span><span>/</span><span className="text-text-primary font-medium">Process & Machine Mapping</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Process & Machine Mapping</h1><p className="text-sm text-text-muted mt-0.5">Map operations to machines</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input className="w-full pl-9 pr-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary" placeholder="Search mappings..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <span className="text-xs text-text-muted">{filtered.length} record{filtered.length !== 1 && 's'}</span>
          </div>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching mappings found' : 'No records yet. Click "Create New" to add a mapping.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Operation Detail</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Machine Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Machine ID</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.productNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{item.operationDetail}</td>
                      <td className="px-3 py-2 text-text-muted">{item.machineName}</td>
                      <td className="px-3 py-2 text-text-muted">{item.machineId || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.revision || '-'}</td>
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
          )}
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Mapping' : 'Add Mapping'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          {productOpts.length > 0 ? (
            <Select id="pmmProduct" label="Product Number *" options={productOpts} placeholder="Select product..." value={form.productId} onChange={(e) => handleProductChange(e.target.value)} error={errors.productId} />
          ) : (
            <Input id="pmmProduct" label="Product Number *" placeholder="No products yet" disabled value={form.productNumber} />
          )}
          {operationOpts.length > 0 ? (
            <Select id="pmmOperation" label="Operation Detail *" options={operationOpts} placeholder="Select operation..." value={form.processDetailId} onChange={(e) => handleOperationChange(e.target.value)} error={errors.operationDetail} />
          ) : (
            <Input id="pmmOperation" label="Operation Detail *" placeholder="No process details yet" disabled value={form.operationDetail} />
          )}
          {customMachine ? (
            <Input id="pmmMachineName" label="Machine Name *" placeholder="Type machine name..." value={form.machineName} onChange={(e) => setVal('machineName', e.target.value)} error={errors.machineName} />
          ) : (
            <Select id="pmmMachineName" label="Machine Name *" options={machineOptions} placeholder="Select machine..." value={form.machineName} onChange={(e) => {
              if (e.target.value === 'Other') {
                setCustomMachine(true)
                setVal('machineName', '')
              } else {
                setVal('machineName', e.target.value)
              }
            }} error={errors.machineName} />
          )}
          <Input id="pmmMachineId" label="Machine ID" placeholder="e.g. MCH-001" value={form.machineId} onChange={(e) => setVal('machineId', e.target.value)} />
          <Input id="pmmRevision" label="Revision" placeholder="e.g. Rev A" value={form.revision} onChange={(e) => setVal('revision', e.target.value)} />
          {customMachine && (
            <div className="col-span-2 flex justify-end">
              <Button variant="ghost" size="sm" onClick={() => { setCustomMachine(false); setVal('machineName', '') }}>Pick from list instead</Button>
            </div>
          )}
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Mapping" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this mapping? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
