'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal'
import { DocumentViewer } from '@/components/ui/DocumentViewer'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useMaterialStore } from '@/store/materialStore'
import { useSettingsStore } from '@/store/settingsStore'
import { useAuthStore } from '@/store/authStore'
import { uploadFile } from '@/lib/api'
import { Eye, Plus, Pencil, Trash2, FileText } from 'lucide-react'
import type { SupplierDetail } from '@/types'
import { toast } from '@/components/ui/Toast'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'

interface FormData {
  supplierName: string; supplierId: string; contactPerson1: string; contactPerson2: string
  phone1: string; phone2: string; addressLine1: string; addressLine2: string
  addressLine3: string; addressLine4: string; gstinNo: string; panNo: string
  isSupplierActive: boolean; supplierScope: string
  gstDocUrl: string; panDocUrl: string; registrationFormUrl: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  supplierName: '', supplierId: '', contactPerson1: '', contactPerson2: '',
  phone1: '', phone2: '', addressLine1: '', addressLine2: '',
  addressLine3: '', addressLine4: '', gstinNo: '', panNo: '',
  isSupplierActive: true, supplierScope: '',
  gstDocUrl: '', panDocUrl: '', registrationFormUrl: '',
}

const scopes = [
  { value: 'Raw Material', label: 'Raw Material' },
  { value: 'Components', label: 'Components' },
  { value: 'Consumables', label: 'Consumables' },
  { value: 'Services', label: 'Services' },
  { value: 'Logistics', label: 'Logistics' },
  { value: 'Spares Supplier', label: 'Spares Supplier' },
  { value: 'Other', label: 'Other' },
]

export default function SupplierDetailPage() {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const { suppliers, addSupplier, updateSupplier, deleteSupplier, fetchSuppliers } = useMaterialStore()
  const { supplierScopes, fetchSupplierScopes } = useSettingsStore()
  useEffect(() => { fetchSuppliers(); fetchSupplierScopes() }, [])
  const [search, setSearch] = useState('')
  const [supplierTab, setSupplierTab] = useState<'all' | 'approved' | 'inactive'>('all')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const del = useDeleteConfirmation({ service: 'materials', model: 'supplier', recordName: 'Supplier', recordType: 'Supplier' })
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [gstDoc, setGstDoc] = useState<File | null>(null)
  const [panDoc, setPanDoc] = useState<File | null>(null)
  const [regDoc, setRegDoc] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [preview, setPreview] = useState<{ url: string | null; title: string } | null>(null)

  const approvedCount = suppliers.filter((s) => s.isSupplierActive).length
  const inactiveCount = suppliers.length - approvedCount

  const activeScopes = supplierScopes.filter((s) => s.isActive)
  const scopeOpts = activeScopes.length > 0
    ? activeScopes.map((s) => ({ value: s.name, label: s.name }))
    : scopes

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    const list = suppliers.filter(
      (s) =>
        (supplierTab === 'all' ? true : supplierTab === 'approved' ? s.isSupplierActive : !s.isSupplierActive) &&
        (!q ||
          s.supplierName.toLowerCase().includes(q) ||
          s.supplierId.toLowerCase().includes(q) ||
          s.contactPerson1.toLowerCase().includes(q) ||
          s.phone1.includes(q) ||
          (s.addressLine1 || '').toLowerCase().includes(q) ||
          s.supplierScope.toLowerCase().includes(q))
    )
    return list.sort((a, b) => (a.isSupplierActive === b.isSupplierActive ? 0 : a.isSupplierActive ? -1 : 1))
  }, [suppliers, search, supplierTab])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.supplierName.trim()) e.supplierName = 'Supplier Name is required'
    if (!form.supplierId.trim()) e.supplierId = 'Supplier ID is required'
    if (!form.contactPerson1.trim()) e.contactPerson1 = 'Contact Person 1 is required'
    if (!form.phone1.trim()) e.phone1 = 'Phone 1 is required'
    if (!form.addressLine1.trim()) e.addressLine1 = 'Address Line 1 is required'
    if (!form.addressLine2.trim()) e.addressLine2 = 'Address Line 2 is required'
    if (!form.gstinNo.trim()) e.gstinNo = 'GSTIN No is required'
    if (!form.supplierScope.trim()) e.supplierScope = 'Supplier Scope is required'
    if (!form.registrationFormUrl.trim() && !regDoc) e.registrationFormUrl = 'Vendor/Supplier Registration Form is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setGstDoc(null)
    setPanDoc(null)
    setRegDoc(null)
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
      registrationFormUrl: item.registrationFormUrl || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setGstDoc(null)
    setPanDoc(null)
    setRegDoc(null)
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
      registrationFormUrl: item.registrationFormUrl || '',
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
      let registrationFormUrl = form.registrationFormUrl
      if (gstDoc) {
        const uploaded = await uploadFile(gstDoc)
        gstDocUrl = uploaded.url
      }
      if (panDoc) {
        const uploaded = await uploadFile(panDoc)
        panDocUrl = uploaded.url
      }
      if (regDoc) {
        const uploaded = await uploadFile(regDoc)
        registrationFormUrl = uploaded.url
      }
      const payload = { ...form, gstDocUrl, panDocUrl, registrationFormUrl }
      if (editId) {
        await updateSupplier(editId, payload)
      } else {
        await addSupplier(payload)
      }
      toast.success(editId ? 'Supplier updated successfully' : 'Supplier created successfully')
      setShowForm(false)
    } catch (err: any) {
      console.error('Failed to save supplier:', err)
      toast.error('Failed to save supplier. Please try again.')
    } finally {
      setUploading(false)
    }
  }

  async function handleDelete() {
    await del.confirmDelete(async (id) => {
      await deleteSupplier(id)
      toast.success('Supplier deleted successfully')
    })
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Material Management</span><span>/</span><span className="text-text-primary font-medium">{getName('supplier_detail')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('supplier_detail')}</h1><p className="text-sm text-text-muted mt-0.5">Supplier master list</p></div>
            {can('VENDORS_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-1 mb-3 p-1 rounded-lg border border-border bg-surface-muted w-fit">
            <button
              onClick={() => setSupplierTab('approved')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${supplierTab === 'approved' ? 'bg-primary/10 text-primary' : 'text-text-muted hover:text-text-primary hover:bg-sidebar-hover'}`}
            >
              Approved Suppliers/Vendors ({approvedCount})
            </button>
            <button
              onClick={() => setSupplierTab('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${supplierTab === 'all' ? 'bg-primary/10 text-primary' : 'text-text-muted hover:text-text-primary hover:bg-sidebar-hover'}`}
            >
              All ({suppliers.length})
            </button>
            <button
              onClick={() => setSupplierTab('inactive')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${supplierTab === 'inactive' ? 'bg-primary/10 text-primary' : 'text-text-muted hover:text-text-primary hover:bg-sidebar-hover'}`}
            >
              Inactive Suppliers ({inactiveCount})
            </button>
          </div>
          <FilterBar
            searchPlaceholder="Search suppliers..."
            searchValue={search}
            onSearchChange={setSearch}
            onReset={() => { setSearch('') }}
            count={filtered.length}
          />

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? `No matching ${supplierTab === 'all' ? '' : supplierTab + ' '}suppliers found` : `No ${supplierTab === 'all' ? '' : supplierTab + ' '}suppliers yet. Click "Create New" to add a supplier.`}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Supplier Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Supplier ID</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Contact Person</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Phone</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Address</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Scope</th>
                  <th className="px-3 py-2 text-center font-medium text-text-muted">Vendor/Supplier Registration Form</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Created</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.supplierName}</td>
                      <td className="px-3 py-2 text-text-primary">{item.supplierId}</td>
                      <td className="px-3 py-2 text-text-muted">{item.contactPerson1}</td>
                      <td className="px-3 py-2 text-text-muted">{item.phone1}</td>
                      <td className="px-3 py-2 text-text-muted">{[item.addressLine1, item.addressLine2, item.addressLine3, item.addressLine4].filter(Boolean).join(', ') || '-'}</td>
                      <td className="px-3 py-2"><span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-primary/10 text-primary">{item.supplierScope}</span></td>
                      <td className="px-3 py-2 text-center">
                        {item.registrationFormUrl ? (
                          <button onClick={() => setPreview({ url: item.registrationFormUrl, title: 'Vendor/Supplier Registration Form' })} className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
                            <FileText className="w-3.5 h-3.5" />View Document
                          </button>
                        ) : (
                          <span className="text-xs text-text-muted">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-text-muted whitespace-nowrap">{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                          {supplierTab !== 'approved' && (
                            <>
                              {can('VENDORS_EDIT') && (
                                <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                              )}
                              {can('VENDORS_DELETE') && (
                                <button onClick={() => del.openDeleteModal(item.id, item.supplierName)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} /></>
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
            <Input id="addressLine1" label="Address Line 1 *" placeholder="e.g. 123 Industrial Area" value={form.addressLine1} onChange={(e) => setVal('addressLine1', e.target.value)} error={errors.addressLine1} />
            <Input id="addressLine2" label="Address Line 2 *" placeholder="e.g. Phase 2" value={form.addressLine2} onChange={(e) => setVal('addressLine2', e.target.value)} error={errors.addressLine2} />
            <Input id="addressLine3" label="Address Line 3" placeholder="e.g. Pune" value={form.addressLine3} onChange={(e) => setVal('addressLine3', e.target.value)} />
            <Input id="addressLine4" label="Address Line 4" placeholder="e.g. Maharashtra" value={form.addressLine4} onChange={(e) => setVal('addressLine4', e.target.value)} />
            <Input id="gstinNo" label="GSTIN No *" placeholder="e.g. 27AABCU9603R1ZN" value={form.gstinNo} onChange={(e) => setVal('gstinNo', e.target.value)} error={errors.gstinNo} />
            <Input id="panNo" label="PAN No" placeholder="e.g. ABCDE1234F" value={form.panNo} onChange={(e) => setVal('panNo', e.target.value)} />
          </div>
          <div>
            <p className="text-sm font-medium text-text-primary mb-2">Documents</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <div className="space-y-1">
                <label htmlFor="gstDoc" className="block text-sm font-medium text-text-primary">GST Certificate</label>
                {mode === 'view' ? (
                  form.gstDocUrl ? (
                    <button onClick={() => setPreview({ url: form.gstDocUrl, title: 'GST Certificate' })} className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
                      <FileText className="w-4 h-4" />View GST Document
                    </button>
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
                  <p className="text-xs text-text-muted">Current: <button onClick={() => setPreview({ url: form.gstDocUrl, title: 'GST Certificate' })} className="text-primary hover:underline">view file</button></p>
                )}
              </div>
              <div className="space-y-1">
                <label htmlFor="panDoc" className="block text-sm font-medium text-text-primary">PAN Card</label>
                {mode === 'view' ? (
                  form.panDocUrl ? (
                    <button onClick={() => setPreview({ url: form.panDocUrl, title: 'PAN Card' })} className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
                      <FileText className="w-4 h-4" />View PAN Document
                    </button>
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
                  <p className="text-xs text-text-muted">Current: <button onClick={() => setPreview({ url: form.panDocUrl, title: 'PAN Card' })} className="text-primary hover:underline">view file</button></p>
                )}
              </div>
              <div className="space-y-1 col-span-2">
                <label htmlFor="regDoc" className="block text-sm font-medium text-text-primary">Vendor/Supplier Registration Form *</label>
                {mode === 'view' ? (
                  form.registrationFormUrl ? (
                    <button onClick={() => setPreview({ url: form.registrationFormUrl, title: 'Vendor/Supplier Registration Form' })} className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
                      <FileText className="w-4 h-4" />View Registration Form
                    </button>
                  ) : (
                    <p className="text-sm text-text-muted">No registration form uploaded</p>
                  )
                ) : (
                  <input
                    id="regDoc"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    className="block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary file:mr-3 file:rounded file:border-0 file:bg-primary/10 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-primary"
                    onChange={(e) => setRegDoc(e.target.files?.[0] || null)}
                  />
                )}
                {form.registrationFormUrl && mode !== 'view' && (
                  <p className="text-xs text-text-muted">Current: <button onClick={() => setPreview({ url: form.registrationFormUrl, title: 'Vendor/Supplier Registration Form' })} className="text-primary hover:underline">view file</button></p>
                )}
                {errors.registrationFormUrl && <p className="text-xs text-error">{errors.registrationFormUrl}</p>}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            <Select id="isSupplierActive" label="Is Supplier Active" options={[{ value: 'true', label: 'Yes' }, { value: 'false', label: 'No' }]} value={form.isSupplierActive ? 'true' : 'false'} onChange={(e) => setVal('isSupplierActive', e.target.value === 'true')} />
            <Select id="supplierScope" label="Supplier Scope *" options={scopeOpts} placeholder="Select scope..." value={form.supplierScope} onChange={(e) => setVal('supplierScope', e.target.value)} error={errors.supplierScope} />
          </div>
        </div>
      </SlidePanel>

      <DeleteConfirmModal
        open={del.showDeleteModal}
        onClose={del.closeDeleteModal}
        onConfirm={handleDelete}
        recordName={del.recordName}
        recordType={del.recordType}
        dependencies={del.dependencies}
        loading={del.loadingDeps}
      />

      <DocumentViewer
        open={!!preview}
        url={preview?.url}
        title={preview?.title}
        onClose={() => setPreview(null)}
      />
    </div>
  )
}
