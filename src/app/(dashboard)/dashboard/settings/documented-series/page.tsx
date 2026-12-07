'use client'

import { useEffect, useMemo, useState } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { FilterBar } from '@/components/ui/FilterBar'
import { Badge } from '@/components/ui/Badge'
import { useSettingsStore } from '@/store/settingsStore'
import { useAuthStore } from '@/store/authStore'
import { toast } from '@/components/ui/Toast'
import type { DocumentSeries } from '@/types'
import { Pencil, RotateCcw } from 'lucide-react'

interface FormData {
  prefix: string
  number: string
  suffix: string
}

const emptyForm: FormData = { prefix: '', number: '', suffix: '' }

function formatSeries(prefix: string, number: string, suffix: string) {
  return [prefix, number, suffix]
    .map((part) => part.trim().replace(/^-+|-+$/g, ''))
    .filter(Boolean)
    .join('-')
}

export default function DocumentedSeriesPage() {
  const can = useAuthStore((s) => s.can)
  const { documentSeries, fetchDocumentSeries, updateDocumentSeries, resetDocumentSeries } = useSettingsStore()
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editKey, setEditKey] = useState<string | null>(null)
  const [resetItem, setResetItem] = useState<DocumentSeries | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => { fetchDocumentSeries().catch(() => toast.error('Failed to load document series')) }, [fetchDocumentSeries])

  const canManage = can('SETTINGS_DOCUMENT_SERIES_MANAGE')

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return documentSeries.filter((item) =>
      !q || item.moduleName.toLowerCase().includes(q) || item.moduleKey.toLowerCase().includes(q) || item.section.toLowerCase().includes(q) || item.series.toLowerCase().includes(q)
    )
  }, [documentSeries, search])

  const editItem = documentSeries.find((item) => item.moduleKey === editKey) || null
  const preview = formatSeries(form.prefix, form.number, form.suffix)

  function openEdit(item: DocumentSeries) {
    setForm({ prefix: item.prefix || '', number: item.number, suffix: item.suffix || '' })
    setEditKey(item.moduleKey)
    setError('')
    setShowForm(true)
  }

  function setVal(key: keyof FormData, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }))
    if (error) setError('')
  }

  async function handleSave() {
    if (!editItem) return
    const number = form.number.trim()
    if (!number) return setError('Number is required')
    if (!/^[0-9]+$/.test(number)) return setError('Number must contain digits only')
    const invalid = /[^A-Za-z0-9._/-]/
    if (invalid.test(form.prefix.trim())) return setError('Prefix can contain letters, numbers, ., _, / and - only')
    if (invalid.test(form.suffix.trim())) return setError('Suffix can contain letters, numbers, ., _, / and - only')
    setSaving(true)
    try {
      await updateDocumentSeries(editItem.moduleKey, {
        prefix: form.prefix.trim() || null,
        number,
        suffix: form.suffix.trim() || null,
      })
      toast.success('Document series updated')
      setShowForm(false)
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } }; message?: string }
      toast.error(e?.response?.data?.message || e?.message || 'Failed to update document series')
    } finally {
      setSaving(false)
    }
  }

  async function handleReset() {
    if (!resetItem) return
    try {
      await resetDocumentSeries(resetItem.moduleKey)
      toast.success('Document series reset to default')
      setResetItem(null)
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } }; message?: string }
      toast.error(e?.response?.data?.message || e?.message || 'Failed to reset document series')
    }
  }

  const sections = new Set(documentSeries.map((item) => item.section))
  const configured = documentSeries.filter((item) => item.prefix || item.suffix || item.number !== '001').length

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Setting</span><span>/</span><span className="text-text-primary font-medium">Documented Series</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-sm font-semibold text-text-primary">Documented Series</h1>
              <p className="text-xs text-text-muted mt-0.5">One fixed document number series for each export. Shown as Doc No on every printed or exported file.</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="info">{sections.size} sections</Badge>
              <Badge variant="default">{documentSeries.length} modules</Badge>
              <Badge variant={configured > 0 ? 'success' : 'default'}>{configured} customised</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search module, section or Doc No..."
            searchValue={search}
            onSearchChange={setSearch}
            onReset={() => setSearch('')}
            count={filtered.length}
            countLabel="module"
          />

          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-xs">
              <thead className="bg-surface-muted text-text-muted">
                <tr>
                  <th className="text-left px-3 py-2 font-medium">Module</th>
                  <th className="text-left px-3 py-2 font-medium">Section</th>
                  <th className="text-left px-3 py-2 font-medium">Prefix</th>
                  <th className="text-left px-3 py-2 font-medium">Number</th>
                  <th className="text-left px-3 py-2 font-medium">Suffix</th>
                  <th className="text-left px-3 py-2 font-medium">Doc No</th>
                  <th className="text-right px-3 py-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.moduleKey} className="border-t border-border hover:bg-sidebar-hover/50">
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-text-primary">{item.moduleName}</div>
                      <div className="text-[10px] text-text-muted font-mono">{item.moduleKey}</div>
                    </td>
                    <td className="px-3 py-2.5 text-text-muted">{item.section}</td>
                    <td className="px-3 py-2.5 font-mono text-text-muted">{item.prefix || '—'}</td>
                    <td className="px-3 py-2.5 font-mono text-text-primary">{item.number}</td>
                    <td className="px-3 py-2.5 font-mono text-text-muted">{item.suffix || '—'}</td>
                    <td className="px-3 py-2.5">
                      <span className="inline-flex rounded-md bg-primary/10 px-2 py-1 font-mono text-primary">Doc No: {item.series}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(item)} disabled={!canManage} title="Edit series">
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setResetItem(item)} disabled={!canManage} title="Reset to default">
                          <RotateCcw className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr><td colSpan={7} className="px-3 py-10 text-center text-text-muted">No document series found</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <SlidePanel
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editItem ? `Edit ${editItem.moduleName}` : 'Edit Document Series'}
        mode="edit"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            <Button onClick={handleSave} loading={saving}>Save Changes</Button>
          </div>
        }
      >
        {editItem && (
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-surface-muted p-3">
              <div className="text-[11px] text-text-muted">Module</div>
              <div className="text-sm font-medium text-text-primary">{editItem.moduleName}</div>
              <div className="text-[10px] font-mono text-text-muted mt-0.5">{editItem.moduleKey}</div>
            </div>
            <Input label="Prefix" value={form.prefix} onChange={(e) => setVal('prefix', e.target.value)} placeholder="e.g. RM-PL-OS" helperText="Optional. Letters, numbers, ., _, / and - only." />
            <Input label="Number" value={form.number} onChange={(e) => setVal('number', e.target.value)} placeholder="e.g. 001" helperText="Required. Digits only; leading zeros are preserved." required />
            <Input label="Suffix" value={form.suffix} onChange={(e) => setVal('suffix', e.target.value)} placeholder="e.g. A" helperText="Optional." />
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
              <div className="text-[11px] text-text-muted mb-1">Footer preview</div>
              <div className="font-mono text-sm text-primary">Doc No: {preview || '—'}</div>
            </div>
            {error && <p className="text-sm text-error">{error}</p>}
          </div>
        )}
      </SlidePanel>

      <Modal
        open={!!resetItem}
        onClose={() => setResetItem(null)}
        title="Reset Document Series"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setResetItem(null)}>Cancel</Button>
            <Button variant="danger" onClick={handleReset}>Reset</Button>
          </div>
        }
      >
        <p className="text-sm text-text-secondary">
          Reset <span className="font-medium text-text-primary">{resetItem?.moduleName}</span> to the default series?
        </p>
      </Modal>
    </div>
  )
}
