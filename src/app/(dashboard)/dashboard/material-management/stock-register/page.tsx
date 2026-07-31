'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useMaterialStore } from '@/store/materialStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { Eye, Plus, Pencil, Trash2, Search } from 'lucide-react'
import type { StockRegister } from '@/types'

interface FormData {
  partNumber: string; description: string; revision: string
  quantityIn: number | null; quantityOut: number | null; locationBin: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  partNumber: '', description: '', revision: '',
  quantityIn: null, quantityOut: null, locationBin: '',
}

export default function StockRegisterPage() {
  const { stockRegister, addStockRegister, updateStockRegister, deleteStockRegister, fetchStockRegister } = useMaterialStore()
  const { parts, fetchParts } = useEngineeringStore()
  useEffect(() => { fetchParts(); fetchStockRegister() }, [])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})

  const partOpts = parts.map((p) => ({ value: p.partNo, label: `${p.partNo} - ${p.name}` }))

  const currentStock = useMemo(() => {
    const map = new Map<string, number>()
    stockRegister.forEach((r) => {
      const current = map.get(r.partNumber) || 0
      map.set(r.partNumber, current + (r.quantityIn || 0) - (r.quantityOut || 0))
    })
    return map
  }, [stockRegister])

  const filtered = useMemo(() => {
    if (!search) return stockRegister
    const q = search.toLowerCase()
    return stockRegister.filter(
      (r) =>
        r.partNumber.toLowerCase().includes(q) ||
        (r.description || '').toLowerCase().includes(q) ||
        (r.locationBin || '').toLowerCase().includes(q)
    )
  }, [stockRegister, search])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.partNumber.trim()) e.partNumber = 'Part Number is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: StockRegister) {
    setForm({
      partNumber: item.partNumber, description: item.description || '',
      revision: item.revision || '', quantityIn: item.quantityIn,
      quantityOut: item.quantityOut, locationBin: item.locationBin || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: StockRegister) {
    setForm({
      partNumber: item.partNumber, description: item.description || '',
      revision: item.revision || '', quantityIn: item.quantityIn,
      quantityOut: item.quantityOut, locationBin: item.locationBin || '',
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
      partNumber: form.partNumber, description: form.description || null,
      revision: form.revision || null, quantityIn: form.quantityIn,
      quantityOut: form.quantityOut, locationBin: form.locationBin || null,
    }
    if (editId) {
      updateStockRegister(editId, payload)
    } else {
      addStockRegister(payload)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteStockRegister(deleteId)
    setDeleteId(null)
  }

  function handlePartChange(val: string) {
    const p = parts.find((x) => x.partNo === val)
    setForm((prev) => ({
      ...prev, partNumber: val,
      description: p ? p.name : '',
      revision: p ? (p.revision || '') : '',
    }))
    if (errors.partNumber) setErrors((prev) => { const n = { ...prev }; delete n.partNumber; return n })
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Material Management</span><span>/</span><span className="text-text-primary font-medium">Stock Register</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Stock Register</h1><p className="text-sm text-text-muted mt-0.5">Stock movement register</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input className="w-full pl-9 pr-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary" placeholder="Search stock..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <span className="text-xs text-text-muted">{filtered.length} record{filtered.length !== 1 && 's'}</span>
          </div>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching stock entries found' : 'No records yet. Click "Create New" to add a stock entry.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Qty In</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Qty Out</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Current Stock</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Last Updated</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.partNumber}</td>
                      <td className="px-3 py-2 text-text-muted">{item.description || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.revision || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quantityIn ?? '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quantityOut ?? '-'}</td>
                      <td className="px-3 py-2 text-text-primary font-medium">{currentStock.get(item.partNumber) || 0}</td>
                      <td className="px-3 py-2 text-text-muted">{new Date(item.updatedAt).toLocaleDateString()}</td>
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
        title={editId ? 'Edit Stock Entry' : 'Add Stock Entry'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          {partOpts.length > 0 ? (
            <Select id="srPart" label="Part Number *" options={partOpts} placeholder="Select part..." value={form.partNumber} onChange={(e) => handlePartChange(e.target.value)} error={errors.partNumber} />
          ) : (
            <Input id="srPart" label="Part Number *" placeholder="No parts in Engineering module; type manually" value={form.partNumber} onChange={(e) => setVal('partNumber', e.target.value)} error={errors.partNumber} />
          )}
          <Input id="srDesc" label="Description" placeholder="e.g. Bolt M10" value={form.description} onChange={(e) => setVal('description', e.target.value)} />
          <Input id="srRevision" label="Revision" placeholder="e.g. Rev A" value={form.revision} onChange={(e) => setVal('revision', e.target.value)} />
          <Input id="srQtyIn" label="Quantity In" type="number" placeholder="e.g. 1000" value={form.quantityIn ?? ''} onChange={(e) => setVal('quantityIn', e.target.value ? parseFloat(e.target.value) : null)} />
          <Input id="srQtyOut" label="Quantity Out" type="number" placeholder="e.g. 200" value={form.quantityOut ?? ''} onChange={(e) => setVal('quantityOut', e.target.value ? parseFloat(e.target.value) : null)} />
          <Input id="srBin" label="Location / Bin" placeholder="e.g. BIN-A-01" value={form.locationBin} onChange={(e) => setVal('locationBin', e.target.value)} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Stock Entry" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this stock entry? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
