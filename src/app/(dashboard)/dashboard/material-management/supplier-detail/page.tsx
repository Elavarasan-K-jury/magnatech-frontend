'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useMaterialStore } from '@/store/materialStore'
import { uploadFile } from '@/lib/api'
import { Eye, Plus, Pencil, Trash2, Search, FileText } from 'lucide-react'
import type { SupplierDetail } from '@/types'

interface FormData {
  supplierName: string; supplierId: string; contactPerson1: string; contactPerson2: string
  phone1: string; phone2: string; addressLine1: string; addressLine2: string
  addressLine3: string; addressLine4: string; gstinNo: string; panNo: string
  isSupplierActive: boolean; supplierScope: string
  gstDocUrl: string; panDocUrl: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  supplierName: '', supplierId: '', contactPerson1: '', contactPerson2: '',
  phone1: '', phone2: '', addressLine1: '', addressLine2: '',
  addressLine3: '', addressLine4: '', gstinNo: '', panNo: '',
  isSupplierActive: true, supplierScope: '',
  gstDocUrl: '', panDocUrl: '',
}

const scopes = [
  { value: 'Raw Material', label: 'Raw Material' },
  { value: 'Components', label: 'Components' },
  { value: 'Consumables', label: 'Consumables' },
  { value: 'Services', label: 'Services' },
  { value: 'Logistics', label: 'Logistics' },
  { value: 'Other', label: 'Other' },
]

export default function SupplierDetailPage() {
  const { suppliers, addSupplier, updateSupplier, deleteSupplier, fetchSuppliers } = useMaterialStore()
  useEffect(() => { fetchSuppliers() }, [])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [gstDoc, setGstDoc] = useState<File | null>(null)
  const [panDoc, setPanDoc] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)

  const filtered = useMemo(() => {
    if (!search) return suppliers
    const q = search.toLowerCase()
    return suppliers.filter(
      (s) =>
        s.supplierName.toLowerCase().includes(q) ||
        s.supplierId.toLowerCase().includes(q) ||
        s.contactPerson1.toLowerCase().includes(q) ||
        s.phone1.includes(q) ||
        (s.addressLine1 || '').toLowerCase().includes(q) ||
        s.supplierScope.toLowerCase().includes(q)
    )
  }, [suppliers, search])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.supplierName.trim()) e.supplierName = 'Supplier Name is required'
    if (!form.supplierId.trim()) e.supplierId = 'Supplier ID is required'
    if (!form.contactPerson1.trim()) e.contactPerson1 = 'Contact Person 1 is required'
    if (!form.phone1.trim()) e.phone1 = 'Phone 1 is required'
    if (!form.supplierScope.trim()) e.supplierScope = 'Supplier Scope is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setGstDoc(null)
    setPanDoc(null)
    setShowForm(true)
  }

  function openEdit(item: SupplierDetail) {
    setForm({
      supplierName: item.supplierName, supplierId: item.supplierId,
      contactPerson1: item.contactPerson1, contactPerson2: item.contactPerson2 || '',
      phone1: item.phone1, phone2: item.phone2 || '',
      addressLine1: item.addressLine1 || '', addressLine2: item.addressLine2 || '',
      addressLine3: item.addressLine3 || '', addressLine4: item.addressLine4 || '',
      gstinNo: item.gstinNo || '', panNo: item.panNo || '',
      isSupplierActive: item.isSupplierActive, supplierScope: item.supplierScope,
      gstDocUrl: item.gstDocUrl || '', panDocUrl: item.panDocUrl || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setGstDoc(null)
    setPanDoc(null)
    setShowForm(true)
  }


function openView(item: SupplierDetail) {
    setForm({
      supplierName: item.supplierName, supplierId: item.supplierId,
      contactPerson1: item.contactPerson1, contactPerson2: item.contactPerson2 || '',
      phone1: item.phone1, phone2: item.phone2 || '',
      addressLine1: item.addressLine1 || '', addressLine2: item.addressLine2 || '',
      addressLine3: item.addressLine3 || '', addressLine4: item.addressLine4 || '',
      gstinNo: item.gstinNo || '', panNo: item.panNo || '',
      isSupplierActive: item.isSupplierActive, supplierScope: item.supplierScope,
      gstDocUrl: item.gstDocUrl || '', panDocUrl: item.panDocUrl || '',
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
    try {
      setUploading(true)
      let gstDocUrl = form.gstDocUrl
      let panDocUrl = form.panDocUrl
      if (gstDoc) {
        const uploaded = await uploadFile(gstDoc)
        gstDocUrl = uploaded.url
      }
      if (panDoc) {
        const uploaded = await uploadFile(panDoc)
        panDocUrl = uploaded.url
      }
      const payload = { ...form, gstDocUrl, panDocUrl }
      if (editId) {
        updateSupplier(editId, payload)
      } else {
        addSupplier(payload)
      }
      setShowForm(false)
    } catch (err) {
      console.error('Failed to save supplier:', err)
    } finally {
      setUploading(false)
    }
  }

  function handleDelete() {
    if (!deleteId) return
    deleteSupplier(deleteId)
    setDeleteId(null)
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Material Management</span><span>/</span><span className="text-text-primary font-medium">Supplier Detail</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Supplier Detail</h1><p className="text-sm text-text-muted mt-0.5">Supplier master list</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input className="w-full pl-9 pr-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary" placeholder="Search suppliers..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <span className="text-xs text-text-muted">{filtered.length} record{filtered.length !== 1 && 's'}</span>
          </div>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching suppliers found' : 'No records yet. Click "Create New" to add a supplier.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Supplier Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Supplier ID</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Contact Person</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Phone</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Address</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Scope</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.supplierName}</td>
                      <td className="px-3 py-2 text-text-primary">{item.supplierId}</td>
                      <td className="px-3 py-2 text-text-muted">{item.contactPerson1}</td>
                      <td className="px-3 py-2 text-text-muted">{item.phone1}</td>
                      <td className="px-3 py-2 text-text-muted">{[item.addressLine1, item.addressLine2, item.addressLine3, item.addressLine4].filter(Boolean).join(', ') || '-'}</td>
                      <td className="px-3 py-2"><span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-primary/10 text-primary">{item.supplierScope}</span></td>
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
        title={editId ? 'Edit Supplier' : 'Add Supplier'}
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} disabled={uploading}>{uploading ? 'Uploading...' : (editId ? 'Update' : 'Create')}</Button>}
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            <Input id="supplierName" label="Supplier Name *" placeholder="e.g. Acme Supplies" value={form.supplierName} onChange={(e) => setVal('supplierName', e.target.value)} error={errors.supplierName} />
            <Input id="supplierId" label="Supplier ID *" placeholder="e.g. SUP-001" value={form.supplierId} onChange={(e) => setVal('supplierId', e.target.value)} error={errors.supplierId} />
            <Input id="contactPerson1" label="Contact Person 1 *" placeholder="e.g. John Doe" value={form.contactPerson1} onChange={(e) => setVal('contactPerson1', e.target.value)} error={errors.contactPerson1} />
            <Input id="contactPerson2" label="Contact Person 2" placeholder="e.g. Jane Doe" value={form.contactPerson2} onChange={(e) => setVal('contactPerson2', e.target.value)} />
            <Input id="phone1" label="Phone 1 *" placeholder="e.g. +91-9876543210" value={form.phone1} onChange={(e) => setVal('phone1', e.target.value)} error={errors.phone1} />
            <Input id="phone2" label="Phone 2" placeholder="e.g. +91-9876543211" value={form.phone2} onChange={(e) => setVal('phone2', e.target.value)} />
            <Input id="addressLine1" label="Address Line 1" placeholder="e.g. 123 Industrial Area" value={form.addressLine1} onChange={(e) => setVal('addressLine1', e.target.value)} />
            <Input id="addressLine2" label="Address Line 2" placeholder="e.g. Phase 2" value={form.addressLine2} onChange={(e) => setVal('addressLine2', e.target.value)} />
            <Input id="addressLine3" label="Address Line 3" placeholder="e.g. Pune" value={form.addressLine3} onChange={(e) => setVal('addressLine3', e.target.value)} />
            <Input id="addressLine4" label="Address Line 4" placeholder="e.g. Maharashtra" value={form.addressLine4} onChange={(e) => setVal('addressLine4', e.target.value)} />
            <Input id="gstinNo" label="GSTIN No" placeholder="e.g. 27AABCU9603R1ZN" value={form.gstinNo} onChange={(e) => setVal('gstinNo', e.target.value)} />
            <Input id="panNo" label="PAN No" placeholder="e.g. ABCDE1234F" value={form.panNo} onChange={(e) => setVal('panNo', e.target.value)} />
          </div>
          <div>
            <p className="text-sm font-medium text-text-primary mb-2">Documents</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <div className="space-y-1">
                <label htmlFor="gstDoc" className="block text-sm font-medium text-text-primary">GST Certificate</label>
                {mode === 'view' ? (
                  form.gstDocUrl ? (
                    <a href={form.gstDocUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
                      <FileText className="w-4 h-4" />View GST Document
                    </a>
                  ) : (
                    <p className="text-sm text-text-muted">No GST document uploaded</p>
                  )
                ) : (
                  <input
                    id="gstDoc"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    className="block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary file:mr-3 file:rounded file:border-0 file:bg-primary/10 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-primary"
                    onChange={(e) => setGstDoc(e.target.files?.[0] || null)}
                  />
                )}
                {form.gstDocUrl && mode !== 'view' && (
                  <p className="text-xs text-text-muted">Current: <a href={form.gstDocUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">view file</a></p>
                )}
              </div>
              <div className="space-y-1">
                <label htmlFor="panDoc" className="block text-sm font-medium text-text-primary">PAN Card</label>
                {mode === 'view' ? (
                  form.panDocUrl ? (
                    <a href={form.panDocUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
                      <FileText className="w-4 h-4" />View PAN Document
                    </a>
                  ) : (
                    <p className="text-sm text-text-muted">No PAN document uploaded</p>
                  )
                ) : (
                  <input
                    id="panDoc"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    className="block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary file:mr-3 file:rounded file:border-0 file:bg-primary/10 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-primary"
                    onChange={(e) => setPanDoc(e.target.files?.[0] || null)}
                  />
                )}
                {form.panDocUrl && mode !== 'view' && (
                  <p className="text-xs text-text-muted">Current: <a href={form.panDocUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">view file</a></p>
                )}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            <Select id="isSupplierActive" label="Is Supplier Active" options={[{ value: 'true', label: 'Yes' }, { value: 'false', label: 'No' }]} value={form.isSupplierActive ? 'true' : 'false'} onChange={(e) => setVal('isSupplierActive', e.target.value === 'true')} />
            <Select id="supplierScope" label="Supplier Scope *" options={scopes} placeholder="Select scope..." value={form.supplierScope} onChange={(e) => setVal('supplierScope', e.target.value)} error={errors.supplierScope} />
          </div>
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Supplier" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this supplier? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
