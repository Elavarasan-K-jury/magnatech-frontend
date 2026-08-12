'use client'

import { useState, useMemo, useEffect, Fragment } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useEngineeringStore } from '@/store/engineeringStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Eye, Plus, Pencil, Trash2, CheckCircle2, ChevronDown } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import type { ProductDetail } from '@/types'

interface FormData {
  productNo: string; name: string; revision: string; drawingNo: string
  drawingRevision: string; processSheet: string; processSheetRevision: string
  approvalStatus: string; sourceOrderNumber: string; sourceCustomer: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  productNo: '', name: '', revision: '', drawingNo: '',
  drawingRevision: '', processSheet: '', processSheetRevision: '',
  approvalStatus: 'Pending', sourceOrderNumber: '', sourceCustomer: '',
}

const approvalStatusOpts = [
  { value: 'Pending', label: 'Pending' },
  { value: 'Approved', label: 'Approved' },
]

export default function ProductDetailPage() {
  const { products, addProduct, updateProduct, deleteProduct, fetchProducts } = useEngineeringStore()
  useEffect(() => { fetchProducts() }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [approvalFilter, setApprovalFilter] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [viewItem, setViewItem] = useState<ProductDetail | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return products.filter(
      (p) =>
        inDateRange(p.createdAt, dateFrom || fyStart, dateTo || fyEnd) &&
        (!approvalFilter || p.approvalStatus === approvalFilter) &&
        (!q ||
          p.productNo.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          (p.drawingNo || '').toLowerCase().includes(q) ||
          (p.processSheet || '').toLowerCase().includes(q))
    )
  }, [products, search, dateFrom, dateTo, fyStart, fyEnd, approvalFilter])

  const groups = useMemo(() => {
    const map = new Map<string, ProductDetail[]>()
    for (const p of filtered) {
      map.set(p.productNo, [...(map.get(p.productNo) || []), p])
    }
    return [...map.entries()].map(([productNo, items]) => ({
      productNo,
      items: [...items].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    }))
  }, [filtered])

  function toggleGroup(key: string) {
    setExpandedKeys((prev) => {
      const n = new Set(prev)
      if (n.has(key)) n.delete(key); else n.add(key)
      return n
    })
  }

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
    setViewItem(null)
    setShowForm(true)
  }

  function openEdit(item: ProductDetail) {
    setForm({
      productNo: item.productNo, name: item.name, revision: item.revision || '',
      drawingNo: item.drawingNo || '', drawingRevision: item.drawingRevision || '',
      processSheet: item.processSheet || '', processSheetRevision: item.processSheetRevision || '',
      approvalStatus: item.approvalStatus || 'Pending', sourceOrderNumber: item.sourceOrderNumber || '', sourceCustomer: item.sourceCustomer || '',
    })
    setErrors({})
    setEditId(item.id)
    setViewItem(null)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: ProductDetail) {
    setForm({
      productNo: item.productNo, name: item.name, revision: item.revision || '',
      drawingNo: item.drawingNo || '', drawingRevision: item.drawingRevision || '',
      processSheet: item.processSheet || '', processSheetRevision: item.processSheetRevision || '',
      approvalStatus: item.approvalStatus || 'Pending', sourceOrderNumber: item.sourceOrderNumber || '', sourceCustomer: item.sourceCustomer || '',
    })
    setErrors({})
    setEditId(item.id)
    setViewItem(item)
    setMode('view')
    setShowForm(true)

  }

  async function handleApprove() {
    if (!viewItem) return
    await updateProduct(viewItem.id, { approvalStatus: 'Approved' })
    await fetchProducts()
    setForm((prev) => ({ ...prev, approvalStatus: 'Approved' }))
    setViewItem((prev) => (prev ? { ...prev, approvalStatus: 'Approved' } : prev))
  }
  function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    if (editId) {
      updateProduct(editId, form)
    } else {
      addProduct({ ...form, status: 'Active' })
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
          <FilterBar
            searchPlaceholder="Search products..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setApprovalFilter('') }}
            count={filtered.length}
          >
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Approval Status</label>
              <Select className="w-44" options={[{ value: '', label: 'All Status' }, ...approvalStatusOpts]} value={approvalFilter} onChange={(e) => setApprovalFilter(e.target.value)} />
            </div>
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching products found' : 'No records yet. Click "Create New" to add a product.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 w-8"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Product Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revisions</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {groups.map((group) => {
                    const open = expandedKeys.has(group.productNo)
                    const hasActive = group.items.some((i) => i.status !== 'Inactive')
                    const latest = group.items[0]
                    return (
                      <Fragment key={group.productNo}>
                        <tr className={`transition-colors cursor-pointer ${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`} onClick={() => toggleGroup(group.productNo)}>
                          <td className="px-3 py-2">
                            <button onClick={(e) => { e.stopPropagation(); toggleGroup(group.productNo) }} className="p-1 text-text-muted hover:text-primary rounded"><ChevronDown className={`w-4 h-4 transition-transform ${open ? '' : '-rotate-90'}`} /></button>
                          </td>
                          <td className="px-3 py-2 text-text-primary font-medium">{group.productNo}</td>
                          <td className="px-3 py-2 text-text-primary font-medium">{latest.name}</td>
                          <td className="px-3 py-2">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium">{group.items.length} revision{group.items.length > 1 ? 's' : ''}</span>
                          </td>
                          <td className="px-3 py-2">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${hasActive ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>{hasActive ? 'Active' : 'Inactive'}</span>
                          </td>
                        </tr>
                        {open && (
                          <tr>
                            <td colSpan={5} className="px-6 py-3 bg-surface-muted">
                              <table className="w-full text-xs border border-border rounded-lg overflow-hidden">
                                <thead><tr className="border-b border-border bg-surface">
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Drawing No</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Drawing Rev</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Process Sheet</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Process Sheet Rev</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Approval</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Created On</th>
                                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                                </tr></thead>
                                <tbody className="divide-y divide-border">
                                  {group.items.map((item) => (
                                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                                      <td className="px-3 py-2 text-text-primary font-medium">Rev {item.revision || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{item.drawingNo || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{item.drawingRevision || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{item.processSheet || '-'}</td>
                                      <td className="px-3 py-2 text-text-muted">{item.processSheetRevision || '-'}</td>
                                      <td className="px-3 py-2">
                                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${item.approvalStatus === 'Approved' ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'}`}>{item.approvalStatus || 'Pending'}</span>
                                      </td>
                                      <td className="px-3 py-2">
                                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${item.status === 'Inactive' ? 'bg-error/10 text-error' : 'bg-success/10 text-success'}`}>{item.status || 'Active'}</span>
                                      </td>
                                      <td className="px-3 py-2 text-text-muted whitespace-nowrap">{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}</td>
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
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Product' : 'Add Product'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode === 'view' && viewItem?.approvalStatus !== 'Approved' && <Button onClick={handleApprove}><CheckCircle2 className="w-4 h-4 mr-1" />Approve</Button>}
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
          <Select id="approvalStatus" label="Approval Status" options={approvalStatusOpts} value={form.approvalStatus} onChange={(e) => setVal('approvalStatus', e.target.value)} />
          <Input id="sourceCustomer" label="Source Customer" disabled value={form.sourceCustomer} placeholder="Auto-filled from customer order" />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Product" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this product? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
