'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useSalesStore } from '@/store/salesStore'
import { useSettingsStore } from '@/store/settingsStore'
import { useAuthStore } from '@/store/authStore'
import { Eye, Plus, Pencil, Trash2 } from 'lucide-react'
import { toast } from '@/components/ui/Toast'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import type { SalesCustomer } from '@/types'

interface FormData {
  customerName: string; customerId: string; contactPerson1: string; contactPerson2: string
  phone1: string; phone2: string; email1: string; email2: string
  addressLine1: string; addressLine2: string; addressLine3: string; addressLine4: string
  country: string; pincode: string; state: string
  sameBillingShipping: boolean
  shippingAddressLine1: string; shippingAddressLine2: string; shippingAddressLine3: string; shippingAddressLine4: string
  shippingCountry: string; shippingPincode: string; shippingState: string
  shippingGstinNo: string
  gstinNo: string; panNo: string; isCustomerActive: boolean; customerSegment: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  customerName: '', customerId: '', contactPerson1: '', contactPerson2: '',
  phone1: '', phone2: '', email1: '', email2: '',
  addressLine1: '', addressLine2: '', addressLine3: '', addressLine4: '',
  country: '', pincode: '', state: '',
  sameBillingShipping: true,
  shippingAddressLine1: '', shippingAddressLine2: '', shippingAddressLine3: '', shippingAddressLine4: '',
  shippingCountry: '', shippingPincode: '', shippingState: '',
  shippingGstinNo: '',
  gstinNo: '', panNo: '', isCustomerActive: true, customerSegment: '',
}

export default function SalesCustomerDetailPage() {
  const can = useAuthStore((s) => s.can)
  const { customers, addCustomer, updateCustomer, deleteCustomer, fetchCustomers } = useSalesStore()
  const { customerSegments, fetchCustomerSegments } = useSettingsStore()
  useEffect(() => { fetchCustomers(); fetchCustomerSegments() }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const { getName } = useFeatureNames()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [segmentFilter, setSegmentFilter] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  const activeSegments = customerSegments.filter((s) => s.isActive)
  const segmentOpts = activeSegments.map((s) => ({ value: s.name, label: s.name }))

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return customers.filter(
      (c) =>
        inDateRange(c.createdAt, dateFrom || fyStart, dateTo || fyEnd) &&
        (!segmentFilter || c.customerSegment === segmentFilter) &&
        (!q ||
          c.customerName.toLowerCase().includes(q) ||
          c.customerId.toLowerCase().includes(q) ||
          c.contactPerson1.toLowerCase().includes(q) ||
          c.phone1.includes(q) ||
          (c.addressLine1 || '').toLowerCase().includes(q) ||
          c.customerSegment.toLowerCase().includes(q))
    )
  }, [customers, search, dateFrom, dateTo, fyStart, fyEnd, segmentFilter])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.customerName.trim()) e.customerName = 'Customer Name is required'
    if (!form.customerId.trim()) e.customerId = 'Customer ID is required'
    if (!form.contactPerson1.trim()) e.contactPerson1 = 'Contact Person 1 is required'
    if (!form.phone1.trim()) e.phone1 = 'Phone 1 is required'
    if (!form.addressLine1.trim()) e.addressLine1 = 'Address Line 1 is required'
    if (!form.addressLine2.trim()) e.addressLine2 = 'Address Line 2 is required'
    if (!form.sameBillingShipping) {
      if (!form.shippingAddressLine1.trim()) e.shippingAddressLine1 = 'Shipping Address Line 1 is required'
      if (!form.shippingAddressLine2.trim()) e.shippingAddressLine2 = 'Shipping Address Line 2 is required'
    }
    if (form.email1.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email1)) e.email1 = 'Enter a valid email address'
    if (form.email2.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email2)) e.email2 = 'Enter a valid email address'
    if (!form.customerSegment.trim()) e.customerSegment = 'Customer Segment is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: SalesCustomer) {
    setForm({
      customerName: item.customerName, customerId: item.customerId,
      contactPerson1: item.contactPerson1, contactPerson2: item.contactPerson2 || '',
      phone1: item.phone1, phone2: item.phone2 || '',
      email1: item.email1 || '', email2: item.email2 || '',
      addressLine1: item.addressLine1 || '', addressLine2: item.addressLine2 || '',
      addressLine3: item.addressLine3 || '', addressLine4: item.addressLine4 || '',
      country: item.country || '', pincode: item.pincode || '', state: item.state || '',
      sameBillingShipping: item.sameBillingShipping ?? true,
      shippingAddressLine1: item.shippingAddressLine1 || '',
      shippingAddressLine2: item.shippingAddressLine2 || '',
      shippingAddressLine3: item.shippingAddressLine3 || '',
      shippingAddressLine4: item.shippingAddressLine4 || '',
      shippingCountry: item.shippingCountry || '',
      shippingPincode: item.shippingPincode || '',
      shippingState: item.shippingState || '',
      shippingGstinNo: item.shippingGstinNo || '',
      gstinNo: item.gstinNo || '', panNo: item.panNo || '',
      isCustomerActive: item.isCustomerActive, customerSegment: item.customerSegment,
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: SalesCustomer) {
    setForm({
      customerName: item.customerName, customerId: item.customerId,
      contactPerson1: item.contactPerson1, contactPerson2: item.contactPerson2 || '',
      phone1: item.phone1, phone2: item.phone2 || '',
      email1: item.email1 || '', email2: item.email2 || '',
      addressLine1: item.addressLine1 || '', addressLine2: item.addressLine2 || '',
      addressLine3: item.addressLine3 || '', addressLine4: item.addressLine4 || '',
      country: item.country || '', pincode: item.pincode || '', state: item.state || '',
      sameBillingShipping: item.sameBillingShipping ?? true,
      shippingAddressLine1: item.shippingAddressLine1 || '',
      shippingAddressLine2: item.shippingAddressLine2 || '',
      shippingAddressLine3: item.shippingAddressLine3 || '',
      shippingAddressLine4: item.shippingAddressLine4 || '',
      shippingCountry: item.shippingCountry || '',
      shippingPincode: item.shippingPincode || '',
      shippingState: item.shippingState || '',
      shippingGstinNo: item.shippingGstinNo || '',
      gstinNo: item.gstinNo || '', panNo: item.panNo || '',
      isCustomerActive: item.isCustomerActive, customerSegment: item.customerSegment,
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
    setSaving(true)
    try {
      const payload: FormData = form.sameBillingShipping
        ? {
            ...form,
            shippingAddressLine1: '', shippingAddressLine2: '',
            shippingAddressLine3: '', shippingAddressLine4: '',
            shippingCountry: '', shippingPincode: '', shippingState: '',
            shippingGstinNo: '',
          }
        : form
      if (editId) {
        await updateCustomer(editId, payload)
      } else {
        await addCustomer(payload)
      }
      toast.success(editId ? 'Customer updated' : 'Customer created')
      setShowForm(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save customer')
    } finally {
      setSaving(false)
    }
  }

  function handleDelete() {
    if (!deleteId) return
    deleteCustomer(deleteId)
    setDeleteId(null)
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
        <span>Dashboard</span><span>/</span><span>Sales / Marketing</span><span>/</span><span className="text-text-primary font-medium">{getName('customer_detail')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('customer_detail')}</h1><p className="text-sm text-text-muted mt-0.5">Sales customer master list</p></div>
            {can('SALES_CUSTOMER_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search customers..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setSegmentFilter('') }}
            count={filtered.length}
          >
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">Segment</label>
              <Select className="w-44" options={[{ value: '', label: 'All Segments' }, ...segmentOpts]} value={segmentFilter} onChange={(e) => setSegmentFilter(e.target.value)} />
            </div>
          </FilterBar>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching customers found' : 'No records yet. Click "Create New" to add a customer.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Customer Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Customer ID</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Contact Person</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Phone</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Address</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Segment</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Created</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.customerName}</td>
                      <td className="px-3 py-2 text-text-primary">{item.customerId}</td>
                      <td className="px-3 py-2 text-text-muted">{item.contactPerson1}</td>
                      <td className="px-3 py-2 text-text-muted">{item.phone1}</td>
                      <td className="px-3 py-2 text-text-muted">{[item.addressLine1, item.addressLine2, item.addressLine3, item.addressLine4].filter(Boolean).join(', ') || '-'}</td>
                      <td className="px-3 py-2"><span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-primary/10 text-primary">{item.customerSegment}</span></td>
                      <td className="px-3 py-2 text-text-muted whitespace-nowrap">{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                          {can('SALES_CUSTOMER_EDIT') && (
                            <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                          )}
                          {can('SALES_CUSTOMER_DELETE') && (
                            <button onClick={() => setDeleteId(item.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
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
        title={editId ? 'Edit Customer' : 'Add Customer'}
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            <Input id="customerName" label="Customer Name *" placeholder="e.g. Acme Corp" value={form.customerName} onChange={(e) => setVal('customerName', e.target.value)} error={errors.customerName} />
            <Input id="customerId" label="Customer ID *" placeholder="e.g. CUST-001" value={form.customerId} onChange={(e) => setVal('customerId', e.target.value)} error={errors.customerId} />
            <Input id="contactPerson1" label="Contact Person 1 *" placeholder="e.g. John Doe" value={form.contactPerson1} onChange={(e) => setVal('contactPerson1', e.target.value)} error={errors.contactPerson1} />
            <Input id="contactPerson2" label="Contact Person 2" placeholder="e.g. Jane Doe" value={form.contactPerson2} onChange={(e) => setVal('contactPerson2', e.target.value)} />
            <Input id="phone1" label="Phone 1 *" placeholder="e.g. +91-9876543210" value={form.phone1} onChange={(e) => setVal('phone1', e.target.value)} error={errors.phone1} />
            <Input id="phone2" label="Phone 2" placeholder="e.g. +91-9876543211" value={form.phone2} onChange={(e) => setVal('phone2', e.target.value)} />
            <Input id="email1" label="e-Mail 1" type="email" placeholder="e.g. john@acme.com" value={form.email1} onChange={(e) => setVal('email1', e.target.value)} error={errors.email1} />
            <Input id="email2" label="e-Mail 2" type="email" placeholder="e.g. jane@acme.com" value={form.email2} onChange={(e) => setVal('email2', e.target.value)} error={errors.email2} />
            <Input id="addressLine1" label="Address Line 1 *" placeholder="e.g. 123 Main Street" value={form.addressLine1} onChange={(e) => setVal('addressLine1', e.target.value)} error={errors.addressLine1} />
            <Input id="addressLine2" label="Address Line 2 *" placeholder="e.g. Andheri East" value={form.addressLine2} onChange={(e) => setVal('addressLine2', e.target.value)} error={errors.addressLine2} />
            <Input id="addressLine3" label="Address Line 3" placeholder="e.g. Mumbai" value={form.addressLine3} onChange={(e) => setVal('addressLine3', e.target.value)} />
            <Input id="addressLine4" label="Address Line 4" placeholder="e.g. Maharashtra" value={form.addressLine4} onChange={(e) => setVal('addressLine4', e.target.value)} />
            <Input id="country" label="Country" placeholder="e.g. India" value={form.country} onChange={(e) => setVal('country', e.target.value)} />
            <Input id="pincode" label="Pincode" placeholder="e.g. 400001" value={form.pincode} onChange={(e) => setVal('pincode', e.target.value)} />
            <Input id="state" label="State" placeholder="e.g. Maharashtra" value={form.state} onChange={(e) => setVal('state', e.target.value)} />
            <Input id="gstinNo" label="GSTIN No" placeholder="e.g. 27AABCU9603R1ZN" value={form.gstinNo} onChange={(e) => setVal('gstinNo', e.target.value)} />
            <Input id="panNo" label="PAN No" placeholder="e.g. ABCDE1234F" value={form.panNo} onChange={(e) => setVal('panNo', e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            <Select id="isCustomerActive" label="Is Customer Active" options={[{ value: 'true', label: 'Yes' }, { value: 'false', label: 'No' }]} value={form.isCustomerActive ? 'true' : 'false'} onChange={(e) => setVal('isCustomerActive', e.target.value === 'true')} />
            <Select id="customerSegment" label="Customer Segment *" options={segmentOpts} placeholder="Select segment..." value={form.customerSegment} onChange={(e) => setVal('customerSegment', e.target.value)} error={errors.customerSegment} />
          </div>
          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Shipping Address</h3>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.sameBillingShipping}
                onChange={(e) => {
                  const checked = e.target.checked
                  setVal('sameBillingShipping', checked)
                  if (checked) {
                    setForm((prev) => ({
                      ...prev,
                      sameBillingShipping: true,
                      shippingAddressLine1: '',
                      shippingAddressLine2: '',
                      shippingAddressLine3: '',
                      shippingAddressLine4: '',
                      shippingCountry: '',
                      shippingPincode: '',
                      shippingState: '',
                      shippingGstinNo: '',
                    }))
                  }
                }}
                disabled={mode === 'view'}
                className="w-4 h-4 accent-[var(--color-primary)]"
              />
              <span className="text-xs text-text-primary font-medium">Billing address as shipping address</span>
            </label>
            {form.sameBillingShipping ? (
              <div className="mt-3 p-3 rounded-lg border border-border bg-surface-muted text-xs text-text-muted space-y-1">
                {[form.addressLine1, form.addressLine2, form.addressLine3, form.addressLine4].filter((l) => l && l.trim()).map((line) => (
                  <p key={line}>{line}</p>
                ))}
                {!form.addressLine1.trim() && <p>Fill billing address above — shipping will match billing.</p>}
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-4">
                <Input id="custShipAddr1" label="Shipping Address Line 1 *" placeholder="e.g. 456 Warehouse Road" value={form.shippingAddressLine1} onChange={(e) => setVal('shippingAddressLine1', e.target.value)} error={errors.shippingAddressLine1} />
                <Input id="custShipAddr2" label="Shipping Address Line 2 *" placeholder="e.g. Pune Hadapsar" value={form.shippingAddressLine2} onChange={(e) => setVal('shippingAddressLine2', e.target.value)} error={errors.shippingAddressLine2} />
                <Input id="custShipAddr3" label="Shipping Address Line 3" placeholder="e.g. Pune" value={form.shippingAddressLine3} onChange={(e) => setVal('shippingAddressLine3', e.target.value)} />
                <Input id="custShipAddr4" label="Shipping Address Line 4" placeholder="e.g. Maharashtra" value={form.shippingAddressLine4} onChange={(e) => setVal('shippingAddressLine4', e.target.value)} />
                <Input id="custShipCountry" label="Shipping Country" placeholder="e.g. India" value={form.shippingCountry} onChange={(e) => setVal('shippingCountry', e.target.value)} />
                <Input id="custShipPincode" label="Shipping Pincode" placeholder="e.g. 411013" value={form.shippingPincode} onChange={(e) => setVal('shippingPincode', e.target.value)} />
                <Input id="custShipState" label="Shipping State" placeholder="e.g. Maharashtra" value={form.shippingState} onChange={(e) => setVal('shippingState', e.target.value)} />
                <Input id="custShipGstin" label="Shipping GSTIN" placeholder="e.g. 27AABCU9603R1ZN" value={form.shippingGstinNo} onChange={(e) => setVal('shippingGstinNo', e.target.value)} />
              </div>
            )}
          </div>
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Customer" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this customer? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
