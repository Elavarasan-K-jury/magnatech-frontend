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
import type { BOM } from '@/types'

interface FormData {
  productPartId: string; productPartNo: string; productPartType: string
  componentPartId: string; componentPartNo: string; componentPartName: string
  quantityRequired: number | null; unit: string; revision: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  productPartId: '', productPartNo: '', productPartType: '',
  componentPartId: '', componentPartNo: '', componentPartName: '',
  quantityRequired: null, unit: '', revision: '',
}

export default function BOMPage() {
  const { products, parts, boms, addBOM, updateBOM, deleteBOM, fetchProducts, fetchParts, fetchBoms } = useEngineeringStore()
  useEffect(() => { fetchProducts(); fetchParts(); fetchBoms() }, [])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})

  const productPartOpts = useMemo(() => {
    const opts: { value: string; label: string }[] = []
    products.forEach((p) => opts.push({ value: `product:${p.id}`, label: `[Product] ${p.productNo} - ${p.name}` }))
    parts.forEach((p) => opts.push({ value: `part:${p.id}`, label: `[Part] ${p.partNo} - ${p.name}` }))
    return opts
  }, [products, parts])

  const partOpts = parts.map((p) => ({ value: p.id, label: `${p.partNo} - ${p.name}` }))

  const filtered = useMemo(() => {
    if (!search) return boms
    const q = search.toLowerCase()
    return boms.filter(
      (b) =>
        (b.productPartNo || '').toLowerCase().includes(q) ||
        (b.componentPartNo || '').toLowerCase().includes(q) ||
        (b.componentPartName || '').toLowerCase().includes(q)
    )
  }, [boms, search])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.productPartId) e.productPartId = 'Product / Part is required'
    if (!form.componentPartId) e.componentPartId = 'Component Part is required'
    if (form.quantityRequired == null) e.quantityRequired = 'Quantity Required is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: BOM) {
    setForm({
      productPartId: item.productPartId, productPartNo: item.productPartNo || '',
      productPartType: item.productPartType || '',
      componentPartId: item.componentPartId, componentPartNo: item.componentPartNo || '',
      componentPartName: item.componentPartName || '',
      quantityRequired: item.quantityRequired, unit: item.unit || '',
      revision: item.revision || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: BOM) {
    setForm({
      productPartId: item.productPartId, productPartNo: item.productPartNo || '',
      productPartType: item.productPartType || '',
      componentPartId: item.componentPartId, componentPartNo: item.componentPartNo || '',
      componentPartName: item.componentPartName || '',
      quantityRequired: item.quantityRequired, unit: item.unit || '',
      revision: item.revision || '',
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
      productPartId: form.productPartId,
      productPartNo: form.productPartNo,
      productPartType: form.productPartType,
      componentPartId: form.componentPartId,
      componentPartNo: form.componentPartNo,
      componentPartName: form.componentPartName,
      quantityRequired: form.quantityRequired!,
      unit: form.unit || null,
      revision: form.revision || null,
    }
    if (editId) {
      updateBOM(editId, payload)
    } else {
      addBOM(payload)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteBOM(deleteId)
    setDeleteId(null)
  }

  function handleProductPartChange(val: string) {
    const [type, id] = val.split(':')
    let display = ''
    if (type === 'product') {
      const p = products.find((x) => x.id === id)
      display = p ? `${p.productNo} - ${p.name}` : ''
    } else {
      const p = parts.find((x) => x.id === id)
      display = p ? `${p.partNo} - ${p.name}` : ''
    }
    setForm((prev) => ({ ...prev, productPartId: val, productPartNo: display, productPartType: type }))
    if (errors.productPartId) setErrors((prev) => { const n = { ...prev }; delete n.productPartId; return n })
  }

  function handleComponentPartChange(id: string) {
    const p = parts.find((x) => x.id === id)
    setForm((prev) => ({
      ...prev, componentPartId: id,
      componentPartNo: p ? p.partNo : '',
      componentPartName: p ? p.name : '',
    }))
    if (errors.componentPartId) setErrors((prev) => { const n = { ...prev }; delete n.componentPartId; return n })
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Engineering / Planning</span><span>/</span><span className="text-text-primary font-medium">BOM</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Bill of Materials</h1><p className="text-sm text-text-muted mt-0.5">BOM records</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input className="w-full pl-9 pr-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary" placeholder="Search BOM..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <span className="text-xs text-text-muted">{filtered.length} record{filtered.length !== 1 && 's'}</span>
          </div>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching BOM records found' : 'No records yet. Click "Create New" to add a BOM entry.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product/Part No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Component Part No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Component Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Qty Required</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.productPartNo || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{item.componentPartNo || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.componentPartName || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quantityRequired}</td>
                      <td className="px-3 py-2 text-text-muted">{item.unit || '-'}</td>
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
        title={editId ? 'Edit BOM' : 'Add BOM Entry'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          {productPartOpts.length > 0 ? (
            <Select id="bomProductPart" label="Product / Part *" options={productPartOpts} placeholder="Select product or part..." value={form.productPartId} onChange={(e) => handleProductPartChange(e.target.value)} error={errors.productPartId} />
          ) : (
            <Input id="bomProductPart" label="Product / Part *" placeholder="No products or parts yet" disabled value={form.productPartNo} />
          )}
          {partOpts.length > 0 ? (
            <Select id="bomComponentPart" label="Component Part *" options={partOpts} placeholder="Select component part..." value={form.componentPartId} onChange={(e) => handleComponentPartChange(e.target.value)} error={errors.componentPartId} />
          ) : (
            <Input id="bomComponentPart" label="Component Part *" placeholder="No parts yet" disabled value={form.componentPartNo} />
          )}
          <Input id="bomQty" label="Quantity Required *" type="number" placeholder="e.g. 4" value={form.quantityRequired ?? ''} onChange={(e) => setVal('quantityRequired', e.target.value ? parseFloat(e.target.value) : null)} error={errors.quantityRequired} />
          <Input id="bomUnit" label="Unit" placeholder="e.g. pcs, kg, m" value={form.unit} onChange={(e) => setVal('unit', e.target.value)} />
          <Input id="bomRevision" label="Revision" placeholder="e.g. Rev A" value={form.revision} onChange={(e) => setVal('revision', e.target.value)} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete BOM Entry" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this BOM entry? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
