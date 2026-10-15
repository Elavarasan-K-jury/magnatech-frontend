'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useAuthStore } from '@/store/authStore'
import { Plus, Pencil, Trash2, CheckCircle2 } from 'lucide-react'
import { getPOTerms, createPOTerm, updatePOTerm } from '@/lib/api'
import { toast } from '@/components/ui/Toast'
import type { POTerm } from '@/types'

interface FormData {
  text: string
  isDefault: boolean
  isActive: boolean
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = { text: '', isDefault: false, isActive: true }

export default function PurchaseOrderTermsPage() {
  const can = useAuthStore((s) => s.can)
  const [terms, setTerms] = useState<POTerm[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  async function load() {
    setLoading(true)
    try {
      const res = await getPOTerms()
      setTerms(res.data as unknown as POTerm[])
    } catch {
      setTerms([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const filtered = terms.filter((t) =>
    !search.trim() || t.text.toLowerCase().includes(search.toLowerCase().trim())
  )

  function validate(): Errors {
    const e: Errors = {}
    if (!form.text.trim()) e.text = 'Term text is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(item: POTerm) {
    setForm({ text: item.text, isDefault: item.isDefault, isActive: item.isActive })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      const payload = { text: form.text.trim(), isDefault: form.isDefault, isActive: form.isActive }
      if (editId) await updatePOTerm(editId, payload)
      else await createPOTerm(payload)
      setShowForm(false)
      await load()
      toast.success(editId ? 'Term updated' : 'Term created')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save term')
    } finally {
      setSaving(false)
    }
  }

  function handleToggle(term: POTerm) {
    updatePOTerm(term.id, { isActive: !term.isActive }).then(load).catch(() => {})
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await updatePOTerm(deleteId, { isActive: false })
      setDeleteId(null)
      await load()
      toast.success('Term deleted')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete term')
    }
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
        <span>Dashboard</span><span>/</span><span>Setting</span><span>/</span><span className="text-text-primary font-medium">Purchase Order Terms</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Purchase Order Terms</h1><p className="text-sm text-text-muted mt-0.5">Master list of terms & conditions selectable on purchase orders</p></div>
            {can('MATERIAL_PO_MANAGE') && (
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search terms..."
            searchValue={search}
            onSearchChange={setSearch}
            onReset={() => setSearch('')}
            count={filtered.length}
            countLabel="term"
          />

          {loading ? (
            <p className="text-xs text-text-muted py-4 text-center">Loading...</p>
          ) : filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching terms found' : 'No terms yet. Click "Create New" to add a term.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Term</th>
                  <th className="px-3 py-2 text-center font-medium text-text-muted">Default</th>
                  <th className="px-3 py-2 text-center font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Created</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary">{item.text}</td>
                      <td className="px-3 py-2 text-center">
                        {item.isDefault ? <CheckCircle2 className="w-4 h-4 text-success inline" /> : <span className="text-text-muted">-</span>}
                      </td>
                      <td className="px-3 py-2 text-center">
                        {can('MATERIAL_PO_MANAGE') && (
                        <button onClick={() => handleToggle(item)} className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${item.isActive ? 'bg-success/10 text-success' : 'bg-muted/50 text-text-muted'}`}>
                          {item.isActive ? 'Active' : 'Inactive'}
                        </button>
                        )}
                      </td>
                      <td className="px-3 py-2 text-text-muted whitespace-nowrap">{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {can('MATERIAL_PO_MANAGE') && (
                          <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                          )}
                          {can('MATERIAL_PO_MANAGE') && (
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
        title={editId ? 'Edit Term' : 'Add Term'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="space-y-4">
          <Input id="termText" label="Term & Condition *" placeholder="e.g. Payment within 30 days of invoice" value={form.text} onChange={(e) => setVal('text', e.target.value)} error={errors.text} />
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input type="checkbox" checked={form.isDefault} onChange={(e) => setVal('isDefault', e.target.checked)} className="w-4 h-4 accent-[var(--color-primary)]" />
            <span className="text-sm text-text-primary">Mark as default (pre-selected on new POs)</span>
          </label>
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Term" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this term? It will be marked inactive and removed from new purchase orders.</p>
      </Modal>
    </div>
  )
}