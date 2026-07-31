'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useEngineeringStore } from '@/store/engineeringStore'
import { Eye, Plus, Pencil, Trash2, Search } from 'lucide-react'
import type { ProductDetail } from '@/types'

interface FormData {
  productNo: string; name: string; revision: string; drawingNo: string
  drawingRevision: string; processSheet: string; processSheetRevision: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  productNo: '', name: '', revision: '', drawingNo: '',
  drawingRevision: '', processSheet: '', processSheetRevision: '',
}

export default function ProductDetailPage() {
  const { products, addProduct, updateProduct, deleteProduct, fetchProducts } = useEngineeringStore()
  useEffect(() => { fetchProducts() }, [])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})

  const filtered = useMemo(() => {
    if (!search) return products
    const q = search.toLowerCase()
    return products.filter(
      (p) =>
        p.productNo.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.drawingNo || '').toLowerCase().includes(q) ||
        (p.processSheet || '').toLowerCase().includes(q)
    )
  }, [products, search])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.productNo.trim()) e.productNo = 'Product No is required'
    if (!form.name.trim()) e.name = 'Name is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: ProductDetail) {
    setForm({
      productNo: item.productNo, name: item.name, revision: item.revision || '',
      drawingNo: item.drawingNo || '', drawingRevision: item.drawingRevision || '',
      processSheet: item.processSheet || '', processSheetRevision: item.processSheetRevision || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: ProductDetail) {
    setForm({
      productNo: item.productNo, name: item.name, revision: item.revision || '',
      drawingNo: item.drawingNo || '', drawingRevision: item.drawingRevision || '',
      processSheet: item.processSheet || '', processSheetRevision: item.processSheetRevision || '',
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
    if (editId) {
      updateProduct(editId, form)
    } else {
      addProduct(form)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteProduct(deleteId)
    setDeleteId(null)
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Engineering / Planning</span><span>/</span><span className="text-text-primary font-medium">Product Detail</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Product Detail</h1><p className="text-sm text-text-muted mt-0.5">Product master data</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input className="w-full pl-9 pr-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary" placeholder="Search products..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <span className="text-xs text-text-muted">{filtered.length} record{filtered.length !== 1 && 's'}</span>
          </div>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching products found' : 'No records yet. Click "Create New" to add a product.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Drawing No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Drawing Revision</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Process Sheet</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Process Sheet Revision</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.productNo}</td>
                      <td className="px-3 py-2 text-text-primary">{item.name}</td>
                      <td className="px-3 py-2 text-text-muted">{item.revision || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.drawingNo || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.drawingRevision || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.processSheet || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.processSheetRevision || '-'}</td>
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
        title={editId ? 'Edit Product' : 'Add Product'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="productNo" label="Product No *" placeholder="e.g. PRD-001" value={form.productNo} onChange={(e) => setVal('productNo', e.target.value)} error={errors.productNo} />
          <Input id="name" label="Name *" placeholder="e.g. Brake Assembly" value={form.name} onChange={(e) => setVal('name', e.target.value)} error={errors.name} />
          <Input id="revision" label="Revision" placeholder="e.g. Rev A" value={form.revision} onChange={(e) => setVal('revision', e.target.value)} />
          <Input id="drawingNo" label="Drawing No" placeholder="e.g. DWG-001" value={form.drawingNo} onChange={(e) => setVal('drawingNo', e.target.value)} />
          <Input id="drawingRevision" label="Drawing Revision" placeholder="e.g. Rev A" value={form.drawingRevision} onChange={(e) => setVal('drawingRevision', e.target.value)} />
          <Input id="processSheet" label="Process Sheet" placeholder="e.g. PS-001" value={form.processSheet} onChange={(e) => setVal('processSheet', e.target.value)} />
          <Input id="processSheetRevision" label="Process Sheet Revision" placeholder="e.g. Rev A" value={form.processSheetRevision} onChange={(e) => setVal('processSheetRevision', e.target.value)} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Product" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this product? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
