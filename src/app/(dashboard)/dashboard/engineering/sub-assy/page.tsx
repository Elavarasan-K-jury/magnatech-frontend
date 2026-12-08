'use client'

import { Fragment, useEffect, useMemo, useState } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useAuthStore } from '@/store/authStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { toast } from '@/components/ui/Toast'
import { Eye, Plus, Pencil, Trash2, ChevronDown, X, Layers, RotateCcw } from 'lucide-react'
import type { SubAssembly, SubAssemblyMaterial } from '@/types'

interface MaterialRow {
  key: string
  partId: string
  partNo: string
  partName: string
  quantityRequired: string
  unit: string
}

interface FormData {
  productId: string
  code: string
  name: string
  revision: string
  materials: MaterialRow[]
}

type Errors = Partial<Record<keyof FormData | 'materials', string>>

const units = [
  { value: 'pcs', label: 'pcs' },
  { value: 'kg', label: 'kg' },
  { value: 'g', label: 'g' },
  { value: 'mg', label: 'mg' },
  { value: 'm', label: 'm' },
  { value: 'mm', label: 'mm' },
  { value: 'l', label: 'l' },
  { value: 'ml', label: 'ml' },
  { value: 'set', label: 'set' },
]

const genKey = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

function errorMessage(err: unknown, fallback: string) {
  const error = err as { response?: { data?: { message?: string } }; message?: string }
  return error?.response?.data?.message || error?.message || fallback
}

const emptyMaterial = (): MaterialRow => ({
  key: genKey(),
  partId: '',
  partNo: '',
  partName: '',
  quantityRequired: '',
  unit: 'pcs',
})

const emptyForm = (): FormData => ({
  productId: '',
  code: '',
  name: '',
  revision: '',
  materials: [emptyMaterial()],
})

function materialToRow(material: SubAssemblyMaterial): MaterialRow {
  return {
    key: material.id || genKey(),
    partId: material.partId,
    partNo: material.partNo,
    partName: material.partName,
    quantityRequired: String(material.quantityRequired ?? ''),
    unit: material.unit || 'pcs',
  }
}

export default function SubAssemblyPage() {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const {
    products, parts, subAssemblies,
    addSubAssembly, updateSubAssembly, activateSubAssemblyRevision, deleteSubAssembly,
    fetchProducts, fetchParts, fetchSubAssemblies,
  } = useEngineeringStore()

  useEffect(() => {
    fetchProducts({ limit: '500' })
    fetchParts({ limit: '500' })
    fetchSubAssemblies({ limit: '500', includeInactive: 'true' })
  }, [])

  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [mode, setMode] = useState<'create' | 'edit' | 'view'>('create')
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>(emptyForm())
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [deleteItem, setDeleteItem] = useState<SubAssembly | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [activateItem, setActivateItem] = useState<SubAssembly | null>(null)
  const [activating, setActivating] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const productOpts = useMemo(
    () => products.map((p) => ({ value: p.id, label: `${p.productNo} - ${p.name}` })),
    [products]
  )

  const partOpts = useMemo(
    () => parts.map((p) => ({ value: p.id, label: `${p.partNo} - ${p.name}` })),
    [parts]
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return subAssemblies
    return subAssemblies.filter((row) =>
      row.code.toLowerCase().includes(q) ||
      row.name.toLowerCase().includes(q) ||
      (row.revision || '').toLowerCase().includes(q) ||
      (row.product?.productNo || '').toLowerCase().includes(q) ||
      (row.product?.name || '').toLowerCase().includes(q) ||
      (row.materials || []).some((m) =>
        (m.partNo || '').toLowerCase().includes(q) ||
        (m.partName || '').toLowerCase().includes(q)
      )
    )
  }, [subAssemblies, search])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function toggleExpanded(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function openCreate() {
    setForm(emptyForm())
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function fillForm(row: SubAssembly) {
    setForm({
      productId: row.productId,
      code: row.code,
      name: row.name,
      revision: row.revision || '',
      materials: (row.materials || []).length ? row.materials.map(materialToRow) : [emptyMaterial()],
    })
    setErrors({})
    setEditId(row.id)
  }

  function openView(row: SubAssembly) {
    fillForm(row)
    setMode('view')
    setShowForm(true)
  }

  function openEdit(row: SubAssembly) {
    fillForm(row)
    setMode('edit')
    setShowForm(true)
  }

  function setValue<K extends keyof FormData>(key: K, value: FormData[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
    if (errors[key]) setErrors((prev) => { const next = { ...prev }; delete next[key]; return next })
  }

  function setMaterial(key: string, patch: Partial<MaterialRow>) {
    setForm((prev) => ({
      ...prev,
      materials: prev.materials.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    }))
    if (errors.materials) setErrors((prev) => { const next = { ...prev }; delete next.materials; return next })
  }

  function handlePartChange(key: string, partId: string) {
    const part = parts.find((p) => p.id === partId)
    setMaterial(key, {
      partId,
      partNo: part?.partNo || '',
      partName: part?.name || '',
    })
  }

  function addMaterial() {
    setForm((prev) => ({ ...prev, materials: [...prev.materials, emptyMaterial()] }))
  }

  function removeMaterial(key: string) {
    setForm((prev) => ({
      ...prev,
      materials: prev.materials.length > 1 ? prev.materials.filter((row) => row.key !== key) : prev.materials,
    }))
  }

  function validate(): Errors {
    const next: Errors = {}
    if (!form.productId) next.productId = 'Product is required'
    if (!form.code.trim()) next.code = 'Sub Assy Code is required'
    if (!form.name.trim()) next.name = 'Sub Assy Name is required'

    const materialErrors: string[] = []
    const seen = new Set<string>()
    form.materials.forEach((row, index) => {
      if (!row.partId) {
        materialErrors.push(`Raw Material ${index + 1}: select a raw material`)
        return
      }
      if (seen.has(row.partId)) {
        materialErrors.push(`Raw Material ${index + 1}: duplicate raw material`)
      }
      seen.add(row.partId)
      if (!(Number(row.quantityRequired) > 0)) {
        materialErrors.push(`Raw Material ${index + 1}: quantity must be greater than 0`)
      }
      if (!row.unit.trim()) {
        materialErrors.push(`Raw Material ${index + 1}: unit is required`)
      }
    })
    if (materialErrors.length > 0) next.materials = materialErrors.join('; ')
    return next
  }

  async function handleSave() {
    const next = validate()
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setSaving(true)
    try {
      const payload = {
        productId: form.productId,
        code: form.code.trim(),
        name: form.name.trim(),
        revision: form.revision.trim() || null,
        materials: form.materials.map((row, index) => ({
          partId: row.partId,
          partNo: row.partNo || null,
          partName: row.partName || null,
          quantityRequired: Number(row.quantityRequired),
          unit: row.unit.trim(),
          sequenceNo: index,
        })),
      }

      let saved: SubAssembly
      if (editId) {
        saved = await updateSubAssembly(editId, payload)
        toast.success('Sub Assy updated')
      } else {
        saved = await addSubAssembly(payload)
        toast.success('Sub Assy created')
      }
      await fetchSubAssemblies({ limit: '500', includeInactive: 'true' })
      setShowForm(false)
      setExpanded((prev) => new Set(prev).add(saved.id))
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to save Sub Assy'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteItem) return
    setDeleting(true)
    try {
      await deleteSubAssembly(deleteItem.id)
      await fetchSubAssemblies({ limit: '500', includeInactive: 'true' })
      toast.success('Sub Assy deleted')
      setDeleteItem(null)
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to delete Sub Assy'))
    } finally {
      setDeleting(false)
    }
  }

  async function handleActivate() {
    if (!activateItem) return
    setActivating(true)
    try {
      await activateSubAssemblyRevision(activateItem.id)
      toast.success(`Sub Assy revision ${activateItem.revision || '-'} activated — the previous revision is now inactive`)
      setActivateItem(null)
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to activate Sub Assy revision'))
    } finally {
      setActivating(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Engineering / Planning</span><span>/</span>
        <span className="text-text-primary font-medium">{getName('sub_assy')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-bold text-text-primary">{getName('sub_assy')}</h1>
              <p className="text-sm text-text-muted mt-0.5">Product-linked sub assemblies and their raw materials</p>
            </div>
            {can('ENGINEERING_SUB_ASSY_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search sub Assy, product or raw material..."
            searchValue={search}
            onSearchChange={(value) => { setSearch(value); setPage(1) }}
            onReset={() => { setSearch(''); setPage(1) }}
            count={filtered.length}
            countLabel="sub Assy"
          />

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-6 text-center">
              {search ? 'No matching Sub Assemblies found' : 'No Sub Assemblies yet. Click "Create New" to add one.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border">
                    <th className="px-3 py-2 w-8"></th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Sub Assy Code</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Sub Assy Name</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Product</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Raw Materials</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Created</th>
                    <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paged.map((row) => {
                    const open = expanded.has(row.id)
                    const materials = row.materials || []
                    return (
                      <Fragment key={row.id}>
                        <tr className={`${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'} transition-colors`}>
                          <td className="px-3 py-2 w-8">
                            <button
                              onClick={() => toggleExpanded(row.id)}
                              className="p-1 text-text-muted hover:text-primary rounded"
                            >
                              <ChevronDown className={`w-4 h-4 transition-transform ${open ? '' : '-rotate-90'}`} />
                            </button>
                          </td>
                          <td className="px-3 py-2 font-semibold text-text-primary whitespace-nowrap">{row.code}</td>
                          <td className="px-3 py-2 text-text-muted whitespace-nowrap">{row.revision || '-'}</td>
                          <td className="px-3 py-2">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${row.status === 'Inactive' ? 'bg-error/10 text-error' : 'bg-success/10 text-success'}`}>{row.status || 'Active'}</span>
                          </td>
                          <td className="px-3 py-2 text-text-primary">{row.name}</td>
                          <td className="px-3 py-2 text-text-muted">
                            {row.product ? (
                              <>
                                <span className="block font-medium text-text-primary">{row.product.productNo}</span>
                                <span className="block text-[10px]">{row.product.name}</span>
                              </>
                            ) : '-'}
                          </td>
                          <td className="px-3 py-2">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium">
                              <Layers className="w-3 h-3" />{materials.length} material{materials.length !== 1 ? 's' : ''}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-text-muted whitespace-nowrap">
                            {row.createdAt ? new Date(row.createdAt).toLocaleDateString() : '-'}
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center justify-end gap-1">
                              <button onClick={() => openView(row)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="View">
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {can('ENGINEERING_SUB_ASSY_EDIT') && (
                                <button onClick={() => openEdit(row)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Edit">
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {row.status === 'Inactive' && can('ENGINEERING_SUB_ASSY_EDIT') && (
                                <button onClick={() => setActivateItem(row)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Activate this revision">
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {can('ENGINEERING_SUB_ASSY_DELETE') && (
                                <button onClick={() => setDeleteItem(row)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover" title="Delete">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {open && (
                          <tr>
                            <td colSpan={9} className="px-6 py-3 bg-surface-muted">
                              {materials.length === 0 ? (
                                <p className="text-xs text-text-muted text-center py-2">No raw materials linked.</p>
                              ) : (
                                <div className="overflow-x-auto border border-border rounded-lg bg-surface">
                                  <table className="w-full text-xs">
                                    <thead>
                                      <tr className="border-b border-border">
                                        <th className="px-3 py-2 text-left font-medium text-text-muted">#</th>
                                        <th className="px-3 py-2 text-left font-medium text-text-muted">Raw Material No</th>
                                        <th className="px-3 py-2 text-left font-medium text-text-muted">Raw Material Name</th>
                                        <th className="px-3 py-2 text-right font-medium text-text-muted">Qty per Sub Assy</th>
                                        <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border">
                                      {materials.map((material, index) => (
                                        <tr key={material.id || `${material.partId}-${index}`}>
                                          <td className="px-3 py-2 text-text-muted">{index + 1}</td>
                                          <td className="px-3 py-2 font-medium text-text-primary">{material.partNo}</td>
                                          <td className="px-3 py-2 text-text-muted">{material.partName || '-'}</td>
                                          <td className="px-3 py-2 text-right text-text-primary">{Number(material.quantityRequired)}</td>
                                          <td className="px-3 py-2 text-text-muted">{material.unit || '-'}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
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

          <Pagination
            total={filtered.length}
            page={safePage}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(size) => { setPageSize(size); setPage(1) }}
          />
        </CardContent>
      </Card>

      <SlidePanel
        open={showForm}
        onClose={() => setShowForm(false)}
        title={mode === 'create' ? 'Add Sub Assy' : mode === 'edit' ? `Edit Sub Assy - ${form.code}` : `View Sub Assy - ${form.code}`}
        mode={mode}
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && (
              <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>
            )}
          </div>
        }
      >
        <div className="space-y-5">
          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Sub Assy Details</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <div className="col-span-2">
                <SearchableSelect
                  id="subAssyProduct"
                  label="Product *"
                  placeholder={productOpts.length ? 'Search & select product...' : 'No products yet'}
                  options={productOpts}
                  value={form.productId}
                  onChange={(value) => setValue('productId', value)}
                  error={errors.productId}
                  disabled={mode !== 'create'}
                  maxResults={20}
                />
              </div>
              <Input
                id="subAssyCode"
                label="Sub Assy Code *"
                placeholder="e.g. 3-290-0001"
                value={form.code}
                onChange={(e) => setValue('code', e.target.value)}
                error={errors.code}
              />
              <Input
                id="subAssyRevision"
                label="Revision"
                placeholder="e.g. A"
                value={form.revision}
                onChange={(e) => setValue('revision', e.target.value)}
              />
              <div className="col-span-2">
                <Input
                  id="subAssyName"
                  label="Sub Assy Name *"
                  placeholder="e.g. Mother Board"
                  value={form.name}
                  onChange={(e) => setValue('name', e.target.value)}
                  error={errors.name}
                />
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-text-primary">Raw Materials</h3>
              {mode !== 'view' && (
                <Button variant="secondary" size="sm" onClick={addMaterial}>
                  <Plus className="w-3.5 h-3.5 mr-1" />Add Raw Material
                </Button>
              )}
            </div>
            {errors.materials && <p className="text-sm text-error mb-2">{errors.materials}</p>}
            <div className="space-y-3">
              {form.materials.map((row, index) => (
                <div key={row.key} className="p-3 rounded-lg border border-border bg-background/50 relative">
                  {form.materials.length > 1 && mode !== 'view' && (
                    <button
                      onClick={() => removeMaterial(row.key)}
                      className="absolute top-2 right-2 p-1 text-text-muted hover:text-error rounded"
                      title="Remove raw material"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <div className="text-xs text-text-muted mb-2 font-medium">Raw Material #{index + 1}</div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <div className="col-span-2">
                      <SearchableSelect
                        id={`subAssyPart-${row.key}`}
                        label="Raw Material *"
                        placeholder={partOpts.length ? 'Search & select raw material...' : 'No raw materials yet'}
                        options={partOpts}
                        value={row.partId}
                        onChange={(value) => handlePartChange(row.key, value)}
                        maxResults={20}
                      />
                    </div>
                    <Input label="Description" value={row.partName} disabled placeholder="Auto-fetched from raw material" />
                    <Input
                      label="Quantity per Sub Assy *"
                      type="number"
                      min="0"
                      step="any"
                      value={row.quantityRequired}
                      onChange={(e) => setMaterial(row.key, { quantityRequired: e.target.value })}
                    />
                    <Select
                      label="Unit *"
                      options={units}
                      value={row.unit}
                      onChange={(e) => setMaterial(row.key, { unit: e.target.value })}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <p className="text-[11px] text-text-muted">
            Sub Assy raw materials are maintained here. BOMs copy these lines and can refresh them later.
          </p>
        </div>
      </SlidePanel>

      <Modal
        open={!!deleteItem}
        onClose={() => setDeleteItem(null)}
        title="Delete Sub Assy"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setDeleteItem(null)}>Cancel</Button>
            <Button variant="danger" onClick={handleDelete} loading={deleting}>Delete</Button>
          </div>
        }
      >
        <p className="text-xs text-text-muted">
          Are you sure you want to delete <span className="font-semibold text-text-primary">{deleteItem?.code} - {deleteItem?.name}</span>?
          Its raw material links will be removed. Sub Assemblies already used in a BOM cannot be deleted.
        </p>
      </Modal>

      <Modal
        open={!!activateItem}
        onClose={() => setActivateItem(null)}
        title="Activate Sub Assy Revision"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setActivateItem(null)}>Cancel</Button>
            <Button onClick={handleActivate} loading={activating}>Activate</Button>
          </div>
        }
      >
        <p className="text-xs text-text-muted">
          Activate <span className="font-semibold text-text-primary">{activateItem?.code}</span> revision{' '}
          <span className="font-semibold text-text-primary">{activateItem?.revision || '-'}</span>?
        </p>
        <p className="text-xs text-text-muted mt-2">
          Other revisions with the same code for this product will be set inactive. Continue?
        </p>
      </Modal>
    </div>
  )
}
