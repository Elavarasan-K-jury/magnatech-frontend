'use client'

import { useEffect, useMemo, useState } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { Table } from '@/components/ui/Table'
import { Pagination } from '@/components/ui/Pagination'
import { FilterBar } from '@/components/ui/FilterBar'
import { Badge } from '@/components/ui/Badge'
import { useAuthStore } from '@/store/authStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { toast } from '@/components/ui/Toast'
import { Plus, Pencil, Trash2 } from 'lucide-react'

export type DesignFieldType = 'text' | 'date' | 'textarea' | 'select'

export interface DesignField {
  key: string
  label: string
  type?: DesignFieldType
  options?: { value: string; label: string }[]
  required?: boolean
  placeholder?: string
  span?: 1 | 2
}

export interface DesignColumn<T> {
  key: string
  header: string
  render?: (item: T) => React.ReactNode
}

interface DesignModulePageProps<T extends { id: string }> {
  title: string
  featureKey: string
  breadcrumb: string[]
  fields: DesignField[]
  columns: DesignColumn<T>[]
  searchPlaceholder: string
  permissionPrefix: string
  deleteRecordType: string
  nameKey: (item: T) => string
  defaults?: Record<string, string>
  load: () => Promise<{ data: T[] }>
  create: (payload: Record<string, unknown>) => Promise<T>
  update: (id: string, payload: Record<string, unknown>) => Promise<T>
  remove: (id: string) => Promise<void>
}

function statusVariant(status: string): 'success' | 'danger' | 'warning' | 'info' | 'default' {
  const s = status.toLowerCase()
  if (['approved', 'released', 'closed'].includes(s)) return 'success'
  if (['rejected', 'obsolete'].includes(s)) return 'danger'
  if (['under review', 'in review'].includes(s)) return 'warning'
  if (['planned'].includes(s)) return 'info'
  return 'default'
}

export function DesignStatusBadge({ status }: { status: string | null | undefined }) {
  if (!status) return <span className="text-text-muted">—</span>
  return <Badge variant={statusVariant(status)}>{status}</Badge>
}

export function DesignModulePage<T extends { id: string }>({
  title, featureKey, breadcrumb, fields, columns, searchPlaceholder,
  permissionPrefix, deleteRecordType, nameKey, defaults,
  load, create, update, remove,
}: DesignModulePageProps<T>) {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const [items, setItems] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<'create' | 'edit' | 'view'>('create')
  const [current, setCurrent] = useState<T | null>(null)
  const [form, setForm] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<T | null>(null)
  const [deleting, setDeleting] = useState(false)

  const canCreate = can(`${permissionPrefix}_CREATE`)
  const canEdit = can(`${permissionPrefix}_EDIT`)
  const canDelete = can(`${permissionPrefix}_DELETE`)

  async function refresh() {
    setLoading(true)
    try {
      const res = await load()
      setItems(res.data)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Failed to load ${title}`)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await load()
        if (!cancelled) setItems(res.data)
      } catch (err) {
        if (!cancelled) toast.error(err instanceof Error ? err.message : `Failed to load ${title}`)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    if (!q) return items
    return items.filter((item) =>
      fields.some((field) => String((item as Record<string, unknown>)[field.key] ?? '').toLowerCase().includes(q))
    )
  }, [items, search, fields])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function emptyForm(): Record<string, string> {
    const next: Record<string, string> = {}
    for (const field of fields) next[field.key] = defaults?.[field.key] ?? ''
    return next
  }

  function openCreate() {
    setForm(emptyForm())
    setErrors({})
    setCurrent(null)
    setMode('create')
    setOpen(true)
  }

  function openRecord(item: T, nextMode: 'edit' | 'view') {
    const next: Record<string, string> = {}
    for (const field of fields) {
      const value = (item as Record<string, unknown>)[field.key]
      next[field.key] = value === null || value === undefined ? '' : String(value)
    }
    setForm(next)
    setErrors({})
    setCurrent(item)
    setMode(nextMode)
    setOpen(true)
  }

  function setValue(key: string, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }))
    if (errors[key]) setErrors((prev) => { const n = { ...prev }; delete n[key]; return n })
  }

  async function handleSave() {
    const nextErrors: Record<string, string> = {}
    for (const field of fields) {
      if (field.required && !(form[field.key] ?? '').trim()) nextErrors[field.key] = `${field.label} is required`
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {}
      for (const field of fields) {
        const value = (form[field.key] ?? '').trim()
        payload[field.key] = value === '' ? null : value
      }
      if (mode === 'create') {
        await create(payload)
        toast.success(`${title} created`)
      } else if (current) {
        await update(current.id, payload)
        toast.success(`${title} updated`)
      }
      setOpen(false)
      await refresh()
    } catch (err) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
        || (err instanceof Error ? err.message : `Failed to save ${title}`)
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await remove(deleteTarget.id)
      toast.success(`${title} deleted`)
      setDeleteTarget(null)
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Failed to delete ${title}`)
    } finally {
      setDeleting(false)
    }
  }

  const tableColumns = [
    ...columns,
    {
      key: '__actions',
      header: 'Actions',
      render: (item: T) => (
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          {canEdit && (
            <button onClick={() => openRecord(item, 'edit')} className="p-1 rounded hover:bg-sidebar-hover text-text-muted hover:text-primary" title="Edit">
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}
          {canDelete && (
            <button onClick={() => setDeleteTarget(item)} className="p-1 rounded hover:bg-sidebar-hover text-text-muted hover:text-error" title="Delete">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        {breadcrumb.map((part, index) => (
          <span key={part} className="flex items-center gap-2">
            {index > 0 && <span>/</span>}
            <span className={index === breadcrumb.length - 1 ? 'text-text-primary font-medium' : undefined}>{part}</span>
          </span>
        ))}
      </div>

      <Card>
        <CardHeader className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-text-primary">{getName(featureKey)}</h2>
            <p className="text-xs text-text-muted mt-0.5">{filtered.length} {filtered.length === 1 ? 'record' : 'records'}</p>
          </div>
          {canCreate && (
            <Button onClick={openCreate}>
              <Plus className="w-3.5 h-3.5 mr-1" />
              Add
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder={searchPlaceholder}
            searchValue={search}
            onSearchChange={(value) => { setSearch(value); setPage(1) }}
            onReset={() => setSearch('')}
            count={filtered.length}
          />
          {loading ? (
            <div className="text-center py-8 text-xs text-text-muted">Loading...</div>
          ) : (
            <Table columns={tableColumns} data={paged} onRowClick={(item) => openRecord(item, 'view')} />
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
        open={open}
        onClose={() => setOpen(false)}
        title={`${mode === 'create' ? 'New' : mode === 'edit' ? 'Edit' : ''} ${getName(featureKey)}`.trim()}
        mode={mode}
        width="lg"
        footer={mode === 'view' ? (
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setOpen(false)}>Close</Button>
          </div>
        ) : (
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save'}</Button>
          </div>
        )}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {fields.map((field) => {
            const common = {
              label: field.label,
              error: errors[field.key],
              value: form[field.key] ?? '',
            }
            return (
              <div key={field.key} className={field.span === 2 ? 'md:col-span-2' : undefined}>
                {field.type === 'textarea' ? (
                  <Textarea
                    {...common}
                    rows={3}
                    placeholder={field.placeholder}
                    onChange={(e) => setValue(field.key, e.target.value)}
                  />
                ) : field.type === 'select' ? (
                  <Select
                    {...common}
                    options={field.options ?? []}
                    placeholder={field.placeholder ?? 'Select'}
                    onChange={(e) => setValue(field.key, e.target.value)}
                  />
                ) : (
                  <Input
                    {...common}
                    type={field.type === 'date' ? 'date' : 'text'}
                    placeholder={field.placeholder}
                    onChange={(e) => setValue(field.key, e.target.value)}
                  />
                )}
              </div>
            )
          })}
        </div>
      </SlidePanel>

      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title={`Delete ${deleteRecordType}`}
        footer={(
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)} disabled={deleting}>Cancel</Button>
            <Button variant="danger" onClick={handleDelete} disabled={deleting}>
              <Trash2 className="w-3.5 h-3.5 mr-1" />
              {deleting ? 'Deleting...' : 'Delete'}
            </Button>
          </div>
        )}
      >
        <p className="text-sm text-text-primary">
          Are you sure you want to delete <span className="font-semibold">{deleteTarget ? nameKey(deleteTarget) : ''}</span>?
        </p>
        <p className="text-xs text-text-muted mt-2">This is a soft delete.</p>
      </Modal>
    </div>
  )
}
