'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useTrainingStore } from '@/store/trainingStore'
import { useAuthStore } from '@/store/authStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { getTrainingCategoryOptions, getTrainingItemOptions } from '@/lib/api'
import { toast } from '@/components/ui/Toast'
import { Plus, Pencil, Trash2, GripVertical, X } from 'lucide-react'
import { Pagination } from '@/components/ui/Pagination'

interface PlanItemRow {
  trainingItemId: string
  isRequired: boolean
}

interface FormData {
  name: string
  description: string
  categoryId: string
  targetAudience: string
  validityDays: string
  status: string
  items: PlanItemRow[]
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  name: '', description: '', categoryId: '', targetAudience: '',
  validityDays: '', status: 'draft', items: [],
}

const statusOpts = [
  { value: 'active', label: 'Active' },
  { value: 'draft', label: 'Draft' },
  { value: 'Archived', label: 'Archived' },
]

export default function TrainingPlansPage() {
  const can = useAuthStore((s) => s.can)
  const { plans, fetchPlans, addPlan, updatePlan, deletePlan } = useTrainingStore()
  const { getName } = useFeatureNames()
  const [catOpts, setCatOpts] = useState<{ value: string; label: string }[]>([])
  const [itemOpts, setItemOpts] = useState<{ value: string; label: string }[]>([])
  useEffect(() => {
    fetchPlans()
    getTrainingCategoryOptions().then((cs) => setCatOpts(cs.map((c) => ({ value: c.id, label: c.name })))).catch(() => setCatOpts([]))
    getTrainingItemOptions().then((is) => setItemOpts(is.map((i) => ({ value: i.id, label: i.name })))).catch(() => setItemOpts([]))
  }, [])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  useEffect(() => { setPage(1) }, [search])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return plans.filter((p) =>
      !q ||
      p.planId.toLowerCase().includes(q) ||
      p.name.toLowerCase().includes(q) ||
      (p.description || '').toLowerCase().includes(q)
    )
  }, [plans, search])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function validate(): Errors {
    const e: Errors = {}
    if (!form.name.trim()) e.name = 'Name is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(plan: typeof plans[0]) {
    setForm({
      name: plan.name || '',
      description: plan.description || '',
      categoryId: plan.categoryId || '',
      targetAudience: plan.targetAudience || '',
      validityDays: plan.validityDays ? String(plan.validityDays) : '',
      status: plan.status || 'Draft',
      items: (plan.planItems || []).map((pi) => ({
        trainingItemId: pi.trainingItemId,
        isRequired: pi.isRequired,
      })),
    })
    setEditId(plan.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(plan: typeof plans[0]) {
    setForm({
      name: plan.name || '',
      description: plan.description || '',
      categoryId: plan.categoryId || '',
      targetAudience: plan.targetAudience || '',
      validityDays: plan.validityDays ? String(plan.validityDays) : '',
      status: plan.status || 'Draft',
      items: (plan.planItems || []).map((pi) => ({
        trainingItemId: pi.trainingItemId,
        isRequired: pi.isRequired,
      })),
    })
    setMode('view')
    setShowForm(true)
  }

  function addPlanItem() {
    setForm((f) => ({ ...f, items: [...f.items, { trainingItemId: '', isRequired: false }] }))
  }

  function removePlanItem(idx: number) {
    setForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }))
  }

  function updatePlanItem(idx: number, field: keyof PlanItemRow, value: unknown) {
    setForm((f) => {
      const items = [...f.items]
      items[idx] = { ...items[idx], [field]: value }
      return { ...f, items }
    })
  }

  async function handleSave() {
    const v = validate()
    setErrors(v)
    if (Object.keys(v).length > 0) return
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        categoryId: form.categoryId || null,
        targetAudience: form.targetAudience.trim() || null,
        validityDays: form.validityDays ? parseInt(form.validityDays) : null,
        status: form.status,
        items: form.items.filter((i) => i.trainingItemId).map((i, idx) => ({
          trainingItemId: i.trainingItemId,
          sortOrder: idx + 1,
          isRequired: i.isRequired,
        })),
      }
      if (editId) {
        await updatePlan(editId, payload)
      } else {
        await addPlan(payload)
      }
      setShowForm(false)
      setEditId(null)
      toast.success(editId ? 'Training plan updated' : 'Training plan created')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save training plan')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deletePlan(deleteId)
      setDeleteId(null)
      toast.success('Training plan deleted')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete training plan')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{getName('training_plans')}</h1>
        {can('TRAINING_PLAN_CREATE') && (
        <Button onClick={openCreate} size="sm"><Plus className="w-4 h-4 mr-1" />Add Training Plan</Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-4">
            <Input placeholder="Search training plans..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />
            <span className="text-sm text-text-muted">{filtered.length} plans</span>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase">Plan ID</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase">Name</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase">Items</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase">Status</th>
                <th className="px-4 py-3">Created</th>
<th className="px-4 py-3 text-right text-xs font-medium text-text-muted uppercase">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.map((plan) => (
                <tr key={plan.id} className="border-b border-border hover:bg-surface-secondary/50 cursor-pointer" onClick={() => openView(plan)}>
                  <td className="px-4 py-3 text-sm font-mono text-text-muted">{plan.planId}</td>
                  <td className="px-4 py-3 text-sm font-medium">{plan.name}</td>
                  <td className="px-4 py-3 text-sm text-text-muted">{plan.planItems?.length || 0}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${plan.status === 'active' ? 'bg-success/10 text-success' : plan.status === 'draft' ? 'bg-warning/10 text-warning' : 'bg-text-muted/10 text-text-muted'}`}>
                      {plan.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-text-muted whitespace-nowrap">{plan.createdAt ? new Date(plan.createdAt).toLocaleDateString() : '-'}</td>
<td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                      {can('TRAINING_PLAN_EDIT') && (
                      <Button variant="ghost" size="sm" onClick={() => openEdit(plan)}><Pencil className="w-4 h-4" /></Button>
                      )}
                      {can('TRAINING_PLAN_DELETE') && (
                      <Button variant="ghost" size="sm" onClick={() => setDeleteId(plan.id)}><Trash2 className="w-4 h-4 text-error" /></Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-12 text-center text-text-muted">No training plans found</td></tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />

      <SlidePanel open={showForm} onClose={() => setShowForm(false)} title={mode === 'create' ? 'Add Training Plan' : mode === 'edit' ? 'Edit Training Plan' : 'View Training Plan'}>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Name *</label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} disabled={mode === 'view'} />
            {errors.name && <p className="text-error text-xs mt-1">{errors.name}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Description</label>
            <textarea className="w-full border border-border rounded-lg px-3 py-2 text-sm" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} disabled={mode === 'view'} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Category</label>
              <Select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} options={[{ value: '', label: 'None' }, ...catOpts]} disabled={mode === 'view'} />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Validity (days)</label>
              <Input type="number" value={form.validityDays} onChange={(e) => setForm({ ...form, validityDays: e.target.value })} disabled={mode === 'view'} placeholder="365" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Target Audience</label>
              <Input value={form.targetAudience} onChange={(e) => setForm({ ...form, targetAudience: e.target.value })} disabled={mode === 'view'} placeholder="All employees, CNC operators, etc." />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Status</label>
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} options={statusOpts} disabled={mode === 'view'} />
            </div>
          </div>

          {/* Plan Items */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-medium">Training Items</label>
              {mode !== 'view' && <Button variant="secondary" size="sm" onClick={addPlanItem}><Plus className="w-3.5 h-3.5 mr-1" />Add Item</Button>}
            </div>
            {form.items.length === 0 && <p className="text-xs text-text-muted">No items added to this plan</p>}
            {form.items.map((pi, idx) => (
              <div key={idx} className="flex items-center gap-2 mb-2 p-2 bg-surface-secondary/50 rounded-lg">
                <GripVertical className="w-4 h-4 text-text-muted" />
                <div className="flex-1">
                  <Select
                    value={pi.trainingItemId}
                    onChange={(e) => updatePlanItem(idx, 'trainingItemId', e.target.value)}
                    options={itemOpts}
                    disabled={mode === 'view'}
                  />
                </div>
                <label className="flex items-center gap-1 text-xs whitespace-nowrap">
                  <input type="checkbox" checked={pi.isRequired} onChange={(e) => updatePlanItem(idx, 'isRequired', e.target.checked)} disabled={mode === 'view'} />
                  Required
                </label>
                {mode !== 'view' && (
                  <button onClick={() => removePlanItem(idx)} className="p-1 hover:bg-surface-tertiary rounded"><X className="w-4 h-4 text-error" /></button>
                )}
              </div>
            ))}
          </div>

          {mode !== 'view' && (
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save'}</Button>
            </div>
          )}
          {mode === 'view' && (
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="secondary" onClick={() => setShowForm(false)}>Close</Button>
              <Button onClick={() => { setMode('edit') }}>Edit</Button>
            </div>
          )}
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Training Plan">
        <p className="text-sm text-text-muted mb-4">Are you sure you want to delete this training plan?</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button>
          <Button variant="danger" onClick={handleDelete}>Delete</Button>
        </div>
      </Modal>
    </div>
  )
}