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
import type { ProcessDetail } from '@/types'

interface FormData {
  productId: string; productNumber: string; operationDetail: string
  revision: string; programNumber: string; setupTime: string; machineTime: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  productId: '', productNumber: '', operationDetail: '',
  revision: '', programNumber: '', setupTime: '', machineTime: '',
}

export default function ProcessDetailPage() {
  const { products, processDetails, addProcessDetail, updateProcessDetail, deleteProcessDetail, fetchProducts, fetchProcessDetails } = useEngineeringStore()
  useEffect(() => { fetchProducts(); fetchProcessDetails() }, [])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})

  const productOpts = products.map((p) => ({ value: p.id, label: `${p.productNo} - ${p.name}` }))

  const filtered = useMemo(() => {
    if (!search) return processDetails
    const q = search.toLowerCase()
    return processDetails.filter(
      (p) =>
        (p.productNumber || '').toLowerCase().includes(q) ||
        p.operationDetail.toLowerCase().includes(q) ||
        (p.programNumber || '').toLowerCase().includes(q)
    )
  }, [processDetails, search])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.productId) e.productId = 'Product Number is required'
    if (!form.operationDetail.trim()) e.operationDetail = 'Operation Detail is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: ProcessDetail) {
    setForm({
      productId: item.productId, productNumber: item.productNumber || '',
      operationDetail: item.operationDetail, revision: item.revision || '',
      programNumber: item.programNumber || '', setupTime: item.setupTime || '',
      machineTime: item.machineTime || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: ProcessDetail) {
    setForm({
      productId: item.productId, productNumber: item.productNumber || '',
      operationDetail: item.operationDetail, revision: item.revision || '',
      programNumber: item.programNumber || '', setupTime: item.setupTime || '',
      machineTime: item.machineTime || '',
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
      productId: form.productId, productNumber: form.productNumber,
      operationDetail: form.operationDetail, revision: form.revision || null,
      programNumber: form.programNumber || null, setupTime: form.setupTime || null,
      machineTime: form.machineTime || null,
    }
    if (editId) {
      updateProcessDetail(editId, payload)
    } else {
      addProcessDetail(payload)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteProcessDetail(deleteId)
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

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Engineering / Planning</span><span>/</span><span className="text-text-primary font-medium">Process Detail</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Process Detail</h1><p className="text-sm text-text-muted mt-0.5">Process/operation details</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input className="w-full pl-9 pr-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary" placeholder="Search process details..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <span className="text-xs text-text-muted">{filtered.length} record{filtered.length !== 1 && 's'}</span>
          </div>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching process details found' : 'No records yet. Click "Create New" to add process details.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Operation Detail</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Program Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Setup Time</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Machine Time</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.productNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{item.operationDetail}</td>
                      <td className="px-3 py-2 text-text-muted">{item.revision || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.programNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.setupTime || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.machineTime || '-'}</td>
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
        title={editId ? 'Edit Process Detail' : 'Add Process Detail'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          {productOpts.length > 0 ? (
            <Select id="pdProduct" label="Product Number *" options={productOpts} placeholder="Select product..." value={form.productId} onChange={(e) => handleProductChange(e.target.value)} error={errors.productId} />
          ) : (
            <Input id="pdProduct" label="Product Number *" placeholder="No products yet" disabled value={form.productNumber} />
          )}
          <Input id="pdOperation" label="Operation Detail *" placeholder="e.g. CNC Turning" value={form.operationDetail} onChange={(e) => setVal('operationDetail', e.target.value)} error={errors.operationDetail} />
          <Input id="pdRevision" label="Revision" placeholder="e.g. Rev A" value={form.revision} onChange={(e) => setVal('revision', e.target.value)} />
          <Input id="pdProgramNo" label="Program Number" placeholder="e.g. CNC-PRG-001" value={form.programNumber} onChange={(e) => setVal('programNumber', e.target.value)} />
          <Input id="pdSetupTime" label="Setup Time" placeholder="e.g. 30 min" value={form.setupTime} onChange={(e) => setVal('setupTime', e.target.value)} />
          <Input id="pdMachineTime" label="Machine Time" placeholder="e.g. 15 min" value={form.machineTime} onChange={(e) => setVal('machineTime', e.target.value)} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Process Detail" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this process detail? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
