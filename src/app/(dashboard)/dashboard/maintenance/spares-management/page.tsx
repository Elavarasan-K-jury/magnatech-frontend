'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useMaintenanceStore } from '@/store/maintenanceStore'
import { useMaterialStore } from '@/store/materialStore'
import { useAuthStore } from '@/store/authStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Eye, Plus, Pencil, Trash2 } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { toast } from '@/components/ui/Toast'
import { useFeatureNames } from '@/hooks/useFeatureNames'

interface FormData {
  sparePartId: string; sparePartName: string; linkedMachineId: string; linkedMachineName: string
  quantityInStock: string; unit: string; reorderLevel: string; supplierName: string
  lastPurchaseDate: string; storageLocation: string; remarks: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  sparePartId: '', sparePartName: '', linkedMachineId: '', linkedMachineName: '',
  quantityInStock: '', unit: 'Nos', reorderLevel: '', supplierName: '',
  lastPurchaseDate: '', storageLocation: '', remarks: '',
}

function errorMessage(err: unknown, fallback: string) {
  const error = err as { response?: { data?: { message?: string } }; message?: string }
  return error?.response?.data?.message || error?.message || fallback
}

const unitOpts = [
  { value: 'Nos', label: 'Nos' },
  { value: 'Set', label: 'Set' },
  { value: 'Meter', label: 'Meter' },
  { value: 'Liter', label: 'Liter' },
  { value: 'Kg', label: 'Kg' },
  { value: 'mg', label: 'mg' },
  { value: 'ml', label: 'ml' },
  { value: 'Other', label: 'Other' },
]

export default function SparesManagementPage() {
  const can = useAuthStore((s) => s.can)
  const { machines, spares, addSpare, updateSpare, deleteSpare, fetchMachines, fetchSpares } = useMaintenanceStore()
  const { suppliers, fetchSuppliers } = useMaterialStore()
  const { getName } = useFeatureNames()
  useEffect(() => { fetchSuppliers(); fetchMachines(); fetchSpares() }, [])
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  const machineOpts = machines.map((m) => ({ value: m.id, label: m.machineName }))
  const sparesSuppliers = suppliers.filter((s) => s.isSupplierActive && s.supplierScope === 'Spares Supplier')
  const supplierOpts = sparesSuppliers.map((s) => ({ value: s.supplierName, label: `${s.supplierName} (${s.supplierId})` }))

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return spares.filter(
      (s) =>
        inDateRange(s.lastPurchaseDate || '', dateFrom, dateTo) &&
        (!q ||
          s.sparePartId.toLowerCase().includes(q) ||
          s.sparePartName.toLowerCase().includes(q) ||
          (s.linkedMachineName || '').toLowerCase().includes(q))
    )
  }, [spares, search, dateFrom, dateTo])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.sparePartId.trim()) e.sparePartId = 'Spare Part ID is required'
    if (!form.sparePartName.trim()) e.sparePartName = 'Spare Part Name is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: typeof spares[0]) {
    setForm({
      sparePartId: item.sparePartId, sparePartName: item.sparePartName,
      linkedMachineId: item.linkedMachineId || '', linkedMachineName: item.linkedMachineName || '',
      quantityInStock: item.quantityInStock?.toString() || '',
      unit: item.unit, reorderLevel: item.reorderLevel?.toString() || '',
      supplierName: item.supplierName || '', lastPurchaseDate: item.lastPurchaseDate || '',
      storageLocation: item.storageLocation || '', remarks: item.remarks || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: typeof spares[0]) {
    setForm({
      sparePartId: item.sparePartId, sparePartName: item.sparePartName,
      linkedMachineId: item.linkedMachineId || '', linkedMachineName: item.linkedMachineName || '',
      quantityInStock: item.quantityInStock?.toString() || '',
      unit: item.unit, reorderLevel: item.reorderLevel?.toString() || '',
      supplierName: item.supplierName || '', lastPurchaseDate: item.lastPurchaseDate || '',
      storageLocation: item.storageLocation || '', remarks: item.remarks || '',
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
      const payload = {
        sparePartId: form.sparePartId, sparePartName: form.sparePartName,
        linkedMachineId: form.linkedMachineId || null,
        linkedMachineName: form.linkedMachineName || null,
        quantityInStock: form.quantityInStock ? parseInt(form.quantityInStock) : null,
        unit: form.unit, reorderLevel: form.reorderLevel ? parseInt(form.reorderLevel) : null,
        supplierName: form.supplierName || null, lastPurchaseDate: form.lastPurchaseDate || null,
        storageLocation: form.storageLocation || null, remarks: form.remarks || null,
      }
      if (editId) {
        await updateSpare(editId, payload)
      } else {
        await addSpare(payload)
      }
      setShowForm(false)
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to save'))
    } finally {
      setSaving(false)
    }
  }

  function handleDelete() {
    if (!deleteId) return
    deleteSpare(deleteId)
    setDeleteId(null)
  }

  function handleMachineChange(id: string) {
    const m = machines.find((x) => x.id === id)
    setForm((prev) => ({
      ...prev, linkedMachineId: id,
      linkedMachineName: m ? m.machineName : '',
    }))
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Maintenance</span><span>/</span><span className="text-text-primary font-medium">{getName('spares_management')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('spares_management')}</h1><p className="text-sm text-text-muted mt-0.5">Maintenance spare parts inventory</p></div>
            {can('MAINTENANCE_SPARE_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search spares..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo('') }}
            count={filtered.length}
          />

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching spares found' : 'No records yet. Click "Create New" to add a spare part.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Spare Part ID</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Spare Part Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Linked Machine</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Qty In Stock</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Reorder Level</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Last Purchase Date</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.sparePartId}</td>
                      <td className="px-3 py-2 text-text-primary">{item.sparePartName}</td>
                      <td className="px-3 py-2 text-text-muted">{item.linkedMachineName || '-'}</td>
                      <td className={`px-3 py-2 ${(item.reorderLevel != null && item.quantityInStock != null && item.quantityInStock <= item.reorderLevel) ? 'text-error font-medium' : 'text-text-muted'}`}>{item.quantityInStock ?? '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.reorderLevel ?? '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.unit}</td>
                      <td className="px-3 py-2 text-text-muted">{item.lastPurchaseDate || '-'}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                          {can('MAINTENANCE_SPARE_EDIT') && (
                          <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                          )}
                          {can('MAINTENANCE_SPARE_DELETE') && (
                          <button onClick={() => setDeleteId(item.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                          )}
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
        title={editId ? 'Edit Spare Part' : 'Add Spare Part'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="spSpareId" label="Spare Part ID *" placeholder="e.g. SPS-001" value={form.sparePartId} onChange={(e) => setVal('sparePartId', e.target.value)} error={errors.sparePartId} />
          <Input id="spSpareName" label="Spare Part Name *" placeholder="e.g. Bearing 6205" value={form.sparePartName} onChange={(e) => setVal('sparePartName', e.target.value)} error={errors.sparePartName} />
          {machineOpts.length > 0 ? (
            <Select id="spLinkedMachine" label="Linked Machine" options={machineOpts} placeholder="Select machine..." value={form.linkedMachineId} onChange={(e) => handleMachineChange(e.target.value)} />
          ) : (
            <Input id="spLinkedMachine" label="Linked Machine" placeholder="No machines yet" disabled value={form.linkedMachineName} />
          )}
          <Input id="spQtyStock" label="Quantity In Stock" type="number" placeholder="e.g. 50" value={form.quantityInStock} onChange={(e) => setVal('quantityInStock', e.target.value)} />
          <Select id="spUnit" label="Unit" options={unitOpts} value={form.unit} onChange={(e) => setVal('unit', e.target.value)} />
          <Input id="spReorder" label="Reorder Level" type="number" placeholder="e.g. 10" value={form.reorderLevel} onChange={(e) => setVal('reorderLevel', e.target.value)} />
          <div className="col-span-2">
            <SearchableSelect
              id="spSupplier"
              label="Supplier Name"
              placeholder={sparesSuppliers.length > 0 ? 'Type at least 1 letter to search spares suppliers...' : 'No spares suppliers yet. Create a supplier with "Spares Supplier" scope in Supplier Detail.'}
              options={supplierOpts}
              value={form.supplierName}
              onChange={(v) => setVal('supplierName', v)}
              maxResults={20}
            />
            {supplierOpts.length > 0 && (
              <p className="text-[11px] text-text-muted mt-1">Only suppliers created with the <span className="text-primary">&quot;Spares Supplier&quot;</span> scope are listed.</p>
            )}
          </div>
          <Input id="spLastPurchase" label="Last Purchase Date" type="date" value={form.lastPurchaseDate} onChange={(e) => setVal('lastPurchaseDate', e.target.value)} />
          <Input id="spLocation" label="Storage Location" placeholder="e.g. Rack B2" value={form.storageLocation} onChange={(e) => setVal('storageLocation', e.target.value)} />
          <Input id="spRemarks" label="Remarks" placeholder="Additional notes..." value={form.remarks} onChange={(e) => setVal('remarks', e.target.value)} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Spare Part" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this spare part? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
