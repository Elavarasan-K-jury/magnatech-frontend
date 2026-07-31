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
import type { EngineeringChangeNote } from '@/types'

interface FormData {
  ecnNo: string; date: string; productId: string; productNo: string
  name: string; revision: string; ecnDetails: string; partNumber: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  ecnNo: '', date: '', productId: '', productNo: '',
  name: '', revision: '', ecnDetails: '', partNumber: '',
}

export default function EngineeringChangeNotePage() {
  const { products, parts, ecns, addECN, updateECN, deleteECN, fetchProducts, fetchParts, fetchEcns } = useEngineeringStore()
  useEffect(() => { fetchProducts(); fetchParts(); fetchEcns() }, [])
  const [search, setSearch] = useState('')
  const [searchProduct, setSearchProduct] = useState('')
  const [searchPart, setSearchPart] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})

  const productOpts = products.map((p) => ({ value: p.id, label: `${p.productNo} - ${p.name}` }))
  const partOpts = parts.map((p) => ({ value: p.partNo, label: `${p.partNo} - ${p.name}` }))

  const filtered = useMemo(() => {
    let data = ecns
    if (search) {
      const q = search.toLowerCase()
      data = data.filter(
        (e) =>
          e.ecnNo.toLowerCase().includes(q) ||
          (e.productNo || '').toLowerCase().includes(q) ||
          (e.name || '').toLowerCase().includes(q) ||
          (e.ecnDetails || '').toLowerCase().includes(q)
      )
    }
    if (searchProduct) {
      data = data.filter((e) => e.productId === searchProduct)
    }
    if (searchPart) {
      data = data.filter((e) => e.partNumber === searchPart)
    }
    return data
  }, [ecns, search, searchProduct, searchPart])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.ecnNo.trim()) e.ecnNo = 'ECN No is required'
    if (!form.productId) e.productId = 'Product No is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: EngineeringChangeNote) {
    setForm({
      ecnNo: item.ecnNo, date: item.date || '',
      productId: item.productId, productNo: item.productNo || '',
      name: item.name || '', revision: item.revision || '',
      ecnDetails: item.ecnDetails || '', partNumber: item.partNumber || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: EngineeringChangeNote) {
    setForm({
      ecnNo: item.ecnNo, date: item.date || '',
      productId: item.productId, productNo: item.productNo || '',
      name: item.name || '', revision: item.revision || '',
      ecnDetails: item.ecnDetails || '', partNumber: item.partNumber || '',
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
      ecnNo: form.ecnNo, date: form.date || null,
      productId: form.productId, productNo: form.productNo,
      name: form.name || null, revision: form.revision || null,
      ecnDetails: form.ecnDetails || null, partNumber: form.partNumber || null,
    }
    if (editId) {
      updateECN(editId, payload)
    } else {
      addECN(payload)
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteECN(deleteId)
    setDeleteId(null)
  }

  function handleProductChange(id: string) {
    const p = products.find((x) => x.id === id)
    setForm((prev) => ({
      ...prev, productId: id,
      productNo: p ? p.productNo : '',
      name: p ? p.name : '',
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
        <span>Dashboard</span><span>/</span><span>Engineering / Planning</span><span>/</span><span className="text-text-primary font-medium">Engineering Change Note</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Engineering Change Note</h1><p className="text-sm text-text-muted mt-0.5">ECN records</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3 mb-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input className="w-full pl-9 pr-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary" placeholder="Search ECNs..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Select id="filterProduct" label="" options={productOpts} placeholder="Filter by Product No..." value={searchProduct} onChange={(e) => setSearchProduct(e.target.value)} />
            <Select id="filterPart" label="" options={partOpts} placeholder="Filter by Part Number..." value={searchPart} onChange={(e) => setSearchPart(e.target.value)} />
            <span className="text-xs text-text-muted whitespace-nowrap">{filtered.length} record{filtered.length !== 1 && 's'}</span>
          </div>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search || searchProduct || searchPart ? 'No matching ECNs found' : 'No records yet. Click "Create New" to add an ECN.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">ECN No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">ECN Details</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.ecnNo}</td>
                      <td className="px-3 py-2 text-text-muted">{item.date || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{item.productNo || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.name || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.revision || '-'}</td>
                      <td className="px-3 py-2 text-text-muted max-w-[200px] truncate" title={item.ecnDetails || ''}>{item.ecnDetails || '-'}</td>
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
        title={editId ? 'Edit ECN' : 'Add ECN'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="ecnNo" label="ECN No *" placeholder="e.g. ECN-001" value={form.ecnNo} onChange={(e) => setVal('ecnNo', e.target.value)} error={errors.ecnNo} />
          <Input id="ecnDate" label="Date" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} />
          {productOpts.length > 0 ? (
            <Select id="ecnProduct" label="Product No *" options={productOpts} placeholder="Select product..." value={form.productId} onChange={(e) => handleProductChange(e.target.value)} error={errors.productId} />
          ) : (
            <Input id="ecnProduct" label="Product No *" placeholder="No products yet" disabled value={form.productNo} />
          )}
          <Input id="ecnName" label="Name" placeholder="e.g. Brake Assembly" value={form.name} onChange={(e) => setVal('name', e.target.value)} />
          <Input id="ecnRevision" label="Revision" placeholder="e.g. Rev A" value={form.revision} onChange={(e) => setVal('revision', e.target.value)} />
          {partOpts.length > 0 ? (
            <Select id="ecnPart" label="Part Number" options={partOpts} placeholder="Select part..." value={form.partNumber} onChange={(e) => setVal('partNumber', e.target.value)} />
          ) : (
            <Input id="ecnPart" label="Part Number" placeholder="e.g. PRT-001" value={form.partNumber} onChange={(e) => setVal('partNumber', e.target.value)} />
          )}
          <div className="col-span-2">
            <label htmlFor="ecnDetails" className="block text-sm font-medium text-text-primary mb-1">ECN Details</label>
            <textarea
              id="ecnDetails"
              className="block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm shadow-sm transition-colors text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary resize-y min-h-[80px]"
              placeholder="Describe the engineering change..."
              value={form.ecnDetails}
              onChange={(e) => setVal('ecnDetails', e.target.value)}
            />
          </div>
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete ECN" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this ECN? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
