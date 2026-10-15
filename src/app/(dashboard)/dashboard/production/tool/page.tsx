'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { DocumentViewer } from '@/components/ui/DocumentViewer'
import { FilterBar } from '@/components/ui/FilterBar'
import { useProductionStore } from '@/store/productionStore'
import { useAuthStore } from '@/store/authStore'
import { uploadFile } from '@/lib/api'
import { Eye, Plus, Pencil, Trash2, X, FileText } from 'lucide-react'
import { inDateRange, resolveFileUrl } from '@/lib/utils'
import { toast } from '@/components/ui/Toast'
import { useFY } from '@/store/fyStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import type { Tool } from '@/types'
import { Pagination } from '@/components/ui/Pagination'

interface NewImage {
  file: File
  url: string
}

interface FormData {
  partNumber: string; description: string; preferredHolder: string; operation: string
  overhang: string; cuttingMinutes: string; toolLife: string
  imageUrls: string[]; newImageFiles: NewImage[]
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  partNumber: '', description: '', preferredHolder: '', operation: '',
  overhang: '', cuttingMinutes: '', toolLife: '',
  imageUrls: [], newImageFiles: [],
}

const fmtDate = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }) : '-')
const fmtTime = (d: string | null | undefined) => (d ? new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '')

export default function ToolPage() {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const { tools, addTool, updateTool, deleteTool, fetchTools } = useProductionStore()
  useEffect(() => { fetchTools() }, [])
  const [search, setSearch] = useState('')
  const { start: fyStart, end: fyEnd } = useFY()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [uploading, setUploading] = useState(false)
  const [preview, setPreview] = useState<{ url: string | null; title: string } | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return tools.filter(
      (t) =>
        inDateRange(t.createdAt, dateFrom || fyStart, dateTo || fyEnd) &&
        (!q ||
          t.partNumber.toLowerCase().includes(q) ||
          (t.description || '').toLowerCase().includes(q) ||
          (t.preferredHolder || '').toLowerCase().includes(q) ||
          (t.operation || '').toLowerCase().includes(q))
    )
  }, [tools, search, dateFrom, dateTo, fyStart, fyEnd])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function validate(): Errors {
    const e: Errors = {}
    if (!form.partNumber.trim()) e.partNumber = 'Tool Part Number is required'
    return e
  }

  function fillForm(item: Tool): FormData {
    return {
      partNumber: item.partNumber, description: item.description || '',
      preferredHolder: item.preferredHolder || '', operation: item.operation || '',
      overhang: item.overhang || '', cuttingMinutes: item.cuttingMinutes || '',
      toolLife: item.toolLife || '',
      imageUrls: item.images || [], newImageFiles: [],
    }
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(item: Tool) {
    setForm(fillForm(item))
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: Tool) {
    setForm(fillForm(item))
    setErrors({})
    setEditId(item.id)
    setMode('view')
    setShowForm(true)
  }

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setUploading(true)
    try {
      const urls = [...form.imageUrls]
      for (const img of form.newImageFiles) {
        const uploaded = await uploadFile(img.file)
        urls.push(uploaded.url)
      }
      const payload = {
        partNumber: form.partNumber.trim(),
        description: form.description.trim() || null,
        preferredHolder: form.preferredHolder.trim() || null,
        operation: form.operation.trim() || null,
        overhang: form.overhang.trim() || null,
        cuttingMinutes: form.cuttingMinutes.trim() || null,
        toolLife: form.toolLife.trim() || null,
        images: urls.length > 0 ? urls : null,
      }
      if (editId) {
        await updateTool(editId, payload)
      } else {
        await addTool(payload)
      }
      setShowForm(false)
      toast.success(editId ? 'Tool updated' : 'Tool created')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save tool')
    } finally {
      setUploading(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deleteTool(deleteId)
      setDeleteId(null)
      toast.success('Tool deleted')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete tool')
    }
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  function addImages(files: File[]) {
    const mapped: NewImage[] = files.map((f) => ({ file: f, url: URL.createObjectURL(f) }))
    setForm((prev) => ({ ...prev, newImageFiles: [...prev.newImageFiles, ...mapped] }))
  }

  function removeImage(idx: number) {
    if (idx < form.imageUrls.length) {
      const url = form.imageUrls[idx]
      setForm((prev) => ({ ...prev, imageUrls: prev.imageUrls.filter((_, i) => i !== idx) }))
      URL.revokeObjectURL(url)
    } else {
      const i = idx - form.imageUrls.length
      const img = form.newImageFiles[i]
      if (img) URL.revokeObjectURL(img.url)
      setForm((prev) => ({ ...prev, newImageFiles: prev.newImageFiles.filter((_, j) => j !== i) }))
    }
  }

  function renderImageGrid() {
    const all = [...form.imageUrls.map((u) => ({ url: u })), ...form.newImageFiles.map((n) => ({ url: n.url }))]
    if (all.length === 0) return null
    return (
      <div className="flex flex-wrap gap-2 mt-2">
        {all.map((img, idx) => (
          <div key={img.url + idx} className="relative">
            <button onClick={() => setPreview({ url: img.url, title: `Tool Image ${idx + 1}` })} className="w-16 h-16 rounded-lg border border-border overflow-hidden hover:border-primary">
              <img src={resolveFileUrl(img.url)} alt={`Tool ${idx + 1}`} className="w-full h-full object-cover" />
            </button>
            {mode !== 'view' && (
              <button onClick={() => removeImage(idx)} className="absolute -top-1.5 -right-1.5 p-0.5 bg-background border border-border rounded-full text-text-muted hover:text-error"><X className="w-3 h-3" /></button>
            )}
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Production</span><span>/</span><span className="text-text-primary font-medium">{getName('tools')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('tools')}</h1><p className="text-sm text-text-muted mt-0.5">Cutting tool master - part number, holder, life, and images</p></div>
            {can('PRODUCTION_TOOL_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search tools..."
            searchValue={search}
            onSearchChange={(v: string) => { setSearch(v); setPage(1) }}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo(''); setPage(1) }}
            count={filtered.length}
          />

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching tools found' : 'No records yet. Click "Create New" to add a tool.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Tool Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Preferred Holder</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Operation</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Overhang</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Cutting Mins</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Tool Life</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Images</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Created</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium whitespace-nowrap">{item.partNumber}</td>
                      <td className="px-3 py-2 text-text-muted max-w-[200px] truncate" title={item.description || ''}>{item.description || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.preferredHolder || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.operation || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.overhang || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.cuttingMinutes || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.toolLife || '-'}</td>
                      <td className="px-3 py-2">
                        {item.images && item.images.length > 0 ? (
                          <button onClick={() => setPreview({ url: item.images![0], title: `${item.partNumber} - Image` })} className="inline-flex items-center gap-1 text-primary hover:underline">
                            <FileText className="w-3.5 h-3.5" />{item.images.length}
                          </button>
                        ) : '-'}
                      </td>
                      <td className="px-3 py-2 text-text-muted whitespace-nowrap" title={item.createdAt}>{fmtDate(item.createdAt)} {fmtTime(item.createdAt)}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                          {can('PRODUCTION_TOOL_EDIT') && (
                            <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                          )}
                          {can('PRODUCTION_TOOL_DELETE') && (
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
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? 'Edit Tool' : 'Add Tool'}
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave} disabled={uploading}>{uploading ? 'Saving...' : (editId ? 'Update' : 'Create')}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="tlPartNo" label="Tool Part Number *" placeholder="e.g. T01-EM-10MM" value={form.partNumber} onChange={(e) => setVal('partNumber', e.target.value)} error={errors.partNumber} />
          <Input id="tlHolder" label="Preferred Holder" placeholder="e.g. BT40 ER32 Collet" value={form.preferredHolder} onChange={(e) => setVal('preferredHolder', e.target.value)} />
          <div className="col-span-2"><Input id="tlDesc" label="Tool Description" placeholder="e.g. End Mill 10mm, 4-flute, carbide" value={form.description} onChange={(e) => setVal('description', e.target.value)} /></div>
          <Input id="tlOp" label="Operation" placeholder="e.g. CNC Milling" value={form.operation} onChange={(e) => setVal('operation', e.target.value)} />
          <Input id="tlOverhang" label="Tool Overhang" placeholder="e.g. 35mm" value={form.overhang} onChange={(e) => setVal('overhang', e.target.value)} />
          <Input id="tlCutting" label="Cutting Minutes" placeholder="e.g. 120" value={form.cuttingMinutes} onChange={(e) => setVal('cuttingMinutes', e.target.value)} />
          <Input id="tlLife" label="Tool Life" placeholder="e.g. 500 mins" value={form.toolLife} onChange={(e) => setVal('toolLife', e.target.value)} />

          <div className="col-span-2 space-y-1">
            <label className="block text-sm font-medium text-text-primary">Images</label>
            {mode === 'view' ? (
              renderImageGrid() || <p className="text-sm text-text-muted">No images uploaded</p>
            ) : (
              <>
                <input
                  type="file"
                  multiple
                  accept=".jpg,.jpeg,.png,.pdf"
                  className="block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary file:mr-3 file:rounded file:border-0 file:bg-primary/10 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-primary"
                  onChange={(e) => addImages(Array.from(e.target.files || []))}
                />
                {renderImageGrid()}
              </>
            )}
          </div>

          {editId && (() => {
            const t = tools.find((x) => x.id === editId)
            if (!t) return null
            return (
              <div className="col-span-2 grid grid-cols-2 gap-x-4 gap-y-1 border-t border-border pt-3 text-xs">
                <div className="text-text-muted">Created: <span className="text-text-primary font-medium">{fmtDate(t.createdAt)} {fmtTime(t.createdAt)}</span></div>
                <div className="text-text-muted">Last Updated: <span className="text-text-primary font-medium">{fmtDate(t.updatedAt)} {fmtTime(t.updatedAt)}</span></div>
              </div>
            )
          })()}
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Tool" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this tool? This action cannot be undone.</p>
      </Modal>

      <DocumentViewer
        open={!!preview}
        url={preview?.url}
        title={preview?.title}
        onClose={() => setPreview(null)}
      />
    </div>
  )
}
