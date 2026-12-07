'use client'

import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Badge } from '@/components/ui/Badge'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useAuthStore } from '@/store/authStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { toast } from '@/components/ui/Toast'
import { confirmDialog } from '@/components/ui/ConfirmDialog'
import { getSalesCustomerOptions, getProductOptions } from '@/lib/api'
import { ChevronDown, Eye, FolderOpen, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import type { Project, ProjectInput, ProjectProduct } from '@/types'

type PanelMode = 'create' | 'edit' | 'view'

interface CustomerOption {
  id: string
  customerId: string
  customerName: string
}

interface ProductOption {
  id: string
  productNo: string
  internalPn?: string | null
  name: string
  status?: string
  approvalStatus?: string
  revision?: string
  drawingNo?: string | null
}

interface ProjectForm {
  name: string
  customerId: string
  customerName: string
  productIds: string[]
}

const emptyForm = (): ProjectForm => ({ name: '', customerId: '', customerName: '', productIds: [] })

function errorMessage(err: unknown, fallback: string) {
  const error = err as { response?: { data?: { message?: string } }; message?: string }
  return error?.response?.data?.message || error?.message || fallback
}

function approvalVariant(value?: string | null) {
  if (value === 'Approved') return 'success' as const
  if (value === 'Closed') return 'danger' as const
  return value ? 'warning' as const : 'default' as const
}

function statusVariant(value?: string | null) {
  if (value === 'Inactive') return 'danger' as const
  if (value === 'Active') return 'success' as const
  return 'default' as const
}

function formatDate(value: string) {
  if (!value) return '-'
  return new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

function ProductDetailsTable({ products }: { products: ProjectProduct[] }) {
  const sorted = useMemo(
    () => products.slice().sort((a, b) =>
      `${a.productNo} ${a.revision || ''}`.localeCompare(`${b.productNo} ${b.revision || ''}`)
    ),
    [products]
  )

  if (sorted.length === 0) {
    return <p className="text-xs text-text-muted py-2">No products assigned to this project.</p>
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-surface">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-border">
            <th className="px-3 py-2 text-left font-medium text-text-muted whitespace-nowrap">Product Number</th>
            <th className="px-3 py-2 text-left font-medium text-text-muted whitespace-nowrap">Internal P/N</th>
            <th className="px-3 py-2 text-left font-medium text-text-muted">Product Name</th>
            <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
            <th className="px-3 py-2 text-left font-medium text-text-muted whitespace-nowrap">Drawing No</th>
            <th className="px-3 py-2 text-left font-medium text-text-muted whitespace-nowrap">Drawing Rev</th>
            <th className="px-3 py-2 text-left font-medium text-text-muted whitespace-nowrap">Process Sheet</th>
            <th className="px-3 py-2 text-left font-medium text-text-muted whitespace-nowrap">PS Rev</th>
            <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
            <th className="px-3 py-2 text-left font-medium text-text-muted">Approval</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {sorted.map((product) => (
            <tr key={product.id} className="hover:bg-sidebar-hover transition-colors">
              <td className="px-3 py-2 text-text-primary font-medium whitespace-nowrap">{product.productNo}</td>
              <td className="px-3 py-2 text-text-muted whitespace-nowrap">{product.internalPn || '-'}</td>
              <td className="px-3 py-2 text-text-primary">{product.name}</td>
              <td className="px-3 py-2 text-text-muted whitespace-nowrap">{product.revision || '-'}</td>
              <td className="px-3 py-2 text-text-muted whitespace-nowrap">{product.drawingNo || '-'}</td>
              <td className="px-3 py-2 text-text-muted whitespace-nowrap">{product.drawingRevision || '-'}</td>
              <td className="px-3 py-2 text-text-muted whitespace-nowrap">{product.processSheet || '-'}</td>
              <td className="px-3 py-2 text-text-muted whitespace-nowrap">{product.processSheetRevision || '-'}</td>
              <td className="px-3 py-2">
                <Badge variant={statusVariant(product.status)}>{product.status || 'Unknown'}</Badge>
              </td>
              <td className="px-3 py-2">
                <Badge variant={approvalVariant(product.approvalStatus)}>{product.approvalStatus || 'Pending'}</Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ProductMultiSelect({
  products,
  value,
  onChange,
  error,
}: {
  products: ProductOption[]
  value: string[]
  onChange: (ids: string[]) => void
  error?: string
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [pos, setPos] = useState<{ left: number; width: number; top: number | null; bottom: number | null } | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const productById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products]
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return products
      .filter((product) => {
        if (!q) return true
        return (
          product.productNo.toLowerCase().includes(q) ||
          (product.internalPn || '').toLowerCase().includes(q) ||
          product.name.toLowerCase().includes(q) ||
          (product.revision || '').toLowerCase().includes(q) ||
          (product.drawingNo || '').toLowerCase().includes(q)
        )
      })
      .slice()
      .sort((a, b) => {
        const activeDiff = (b.status === 'Active' ? 1 : 0) - (a.status === 'Active' ? 1 : 0)
        if (activeDiff !== 0) return activeDiff
        return `${a.productNo} ${a.revision || ''}`.localeCompare(`${b.productNo} ${b.revision || ''}`)
      })
  }, [products, query])

  const selected: ProductOption[] = value.map(
    (id) => productById.get(id) ?? { id, productNo: 'Unknown product', name: '' }
  )

  function updatePos() {
    const el = triggerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const dropdownHeight = 360
    const spaceBelow = window.innerHeight - rect.bottom
    const spaceAbove = rect.top
    const openUp = spaceBelow < dropdownHeight && spaceAbove > spaceBelow
    setPos({
      left: rect.left,
      width: rect.width,
      top: openUp ? null : rect.bottom + 4,
      bottom: openUp ? window.innerHeight - rect.top + 4 : null,
    })
  }

  function openDropdown() {
    updatePos()
    setQuery('')
    setOpen(true)
  }

  function toggle(productId: string) {
    onChange(
      value.includes(productId)
        ? value.filter((id) => id !== productId)
        : [...value, productId]
    )
  }

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const target = event.target as Node
      if (containerRef.current?.contains(target) || panelRef.current?.contains(target)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  useEffect(() => {
    if (open) searchRef.current?.focus()
  }, [open])

  // Keep the menu anchored while the panel scrolls or the window resizes.
  useEffect(() => {
    if (!open) return
    function onMove() {
      const el = triggerRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      if (rect.bottom < 0 || rect.top > window.innerHeight) { setOpen(false); return }
      updatePos()
    }
    window.addEventListener('scroll', onMove, true)
    window.addEventListener('resize', onMove)
    return () => {
      window.removeEventListener('scroll', onMove, true)
      window.removeEventListener('resize', onMove)
    }
  }, [open])

  return (
    <div ref={containerRef} className="space-y-1">
      <div className="flex items-center justify-between">
        <label htmlFor="projectProducts" className="block text-sm font-medium text-text-primary">Products *</label>
        <span className="text-xs text-text-muted">{value.length} selected</span>
      </div>
      <button
        ref={triggerRef}
        id="projectProducts"
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => (open ? setOpen(false) : openDropdown())}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border bg-surface px-3 py-2 text-left text-sm shadow-sm transition-colors ${
          error ? 'border-error' : 'border-border'
        } ${open ? 'border-primary ring-1 ring-primary' : ''}`}
      >
        <span className={value.length === 0 ? 'text-text-muted/40' : 'text-text-primary'}>
          {value.length === 0 ? 'Select products...' : `${value.length} product${value.length === 1 ? '' : 's'} selected`}
        </span>
        <ChevronDown className={`w-4 h-4 shrink-0 text-text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && pos && (
        <div
          ref={panelRef}
          style={{ position: 'fixed', left: pos.left, width: pos.width, top: pos.top ?? undefined, bottom: pos.bottom ?? undefined }}
          className="z-[100] overflow-hidden rounded-lg border border-border bg-surface shadow-lg"
        >
          <div className="relative border-b border-border p-2">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-muted pointer-events-none" />
            <input
              ref={searchRef}
              id="projectProductSearch"
              aria-label="Search products"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  setOpen(false)
                  triggerRef.current?.focus()
                }
              }}
              placeholder="Search by product number, name, revision or drawing..."
              className="w-full rounded-md border border-border bg-surface py-1.5 pl-8 pr-3 text-xs text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>
          <div className="max-h-72 overflow-y-auto overscroll-contain p-1.5" role="group" aria-label="Product options">
            {filtered.length === 0 ? (
              <p className="py-3 text-center text-xs text-text-muted">
                {products.length === 0 ? 'No products available.' : 'No matching products.'}
              </p>
            ) : filtered.map((product) => {
              const checked = value.includes(product.id)
              return (
                <label
                  key={product.id}
                  className={`flex items-start gap-2 rounded-md px-2 py-2 cursor-pointer transition-colors ${checked ? 'bg-primary/10' : 'hover:bg-sidebar-hover'}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(product.id)}
                    className="mt-0.5"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-medium text-text-primary truncate">
                      {product.productNo}{product.internalPn ? ` · ${product.internalPn}` : ''} · {product.name}
                    </span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-text-muted">
                      {product.revision ? `Rev ${product.revision}` : 'No revision'}
                      {product.drawingNo ? ` · ${product.drawingNo}` : ''}
                      <Badge variant={statusVariant(product.status)} className="text-[10px]">
                        {product.status || 'Unknown'}
                      </Badge>
                      {product.approvalStatus && (
                        <Badge variant={approvalVariant(product.approvalStatus)} className="text-[10px]">
                          {product.approvalStatus}
                        </Badge>
                      )}
                    </span>
                  </span>
                </label>
              )
            })}
          </div>
          <div className="flex items-center justify-between border-t border-border bg-surface-muted px-3 py-1.5 text-[11px] text-text-muted">
            <span>{filtered.length} of {products.length} product{products.length === 1 ? '' : 's'}</span>
            <span>{value.length} selected</span>
          </div>
        </div>
      )}

      {value.length > 0 && (
        <div className="mt-2 flex items-start justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {selected.map((product) => (
              <span
                key={product.id}
                className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-2 py-1 text-[10px] font-medium"
              >
                {product.productNo}{product.revision ? ` Rev ${product.revision}` : ''}
                <button
                  type="button"
                  onClick={() => toggle(product.id)}
                  className="hover:text-error"
                  title={`Remove ${product.productNo}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onChange([])}
            className="shrink-0 text-[11px] font-medium text-text-muted hover:text-error"
          >
            Clear all
          </button>
        </div>
      )}
      {error && <p className="text-sm text-error mt-1">{error}</p>}
    </div>
  )
}

export default function ProjectsPage() {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const {
    projects, fetchProjects, addProject, updateProject, deleteProject,
  } = useEngineeringStore()

  const [customers, setCustomers] = useState<CustomerOption[]>([])
  const [products, setProducts] = useState<ProductOption[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set())

  const [showForm, setShowForm] = useState(false)
  const [mode, setMode] = useState<PanelMode>('create')
  const [editId, setEditId] = useState<string | null>(null)
  const [viewItem, setViewItem] = useState<Project | null>(null)
  const [form, setForm] = useState<ProjectForm>(emptyForm())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let mounted = true
    async function load() {
      setLoading(true)
      const [projectsResult, customersResult, productsResult] = await Promise.allSettled([
        fetchProjects(),
        getSalesCustomerOptions(),
        getProductOptions(),
      ])
      if (!mounted) return
      if (projectsResult.status === 'rejected') {
        toast.error(errorMessage(projectsResult.reason, 'Failed to load projects'))
      }
      if (customersResult.status === 'fulfilled') {
        setCustomers(customersResult.value)
      } else {
        toast.error(errorMessage(customersResult.reason, 'Failed to load customers'))
      }
      if (productsResult.status === 'fulfilled') {
        setProducts(productsResult.value)
      } else {
        toast.error(errorMessage(productsResult.reason, 'Failed to load products'))
      }
      setLoading(false)
    }
    load()
    return () => { mounted = false }
  }, [fetchProjects])

  const customerNameById = useMemo(
    () => new Map(customers.map((customer) => [customer.id, customer.customerName])),
    [customers]
  )

  const displayCustomerName = (project: Project) =>
    customerNameById.get(project.customerId) || project.customerName || '-'

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase()
    return projects
      .filter((project) => {
        if (!q) return true
        const customerName = customerNameById.get(project.customerId) || project.customerName || ''
        return project.name.toLowerCase().includes(q) || customerName.toLowerCase().includes(q)
      })
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  }, [projects, search, customerNameById])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filteredProjects.length / pageSize)))
  const pagedProjects = filteredProjects.slice((safePage - 1) * pageSize, safePage * pageSize)

  const customerOptions = useMemo(() => {
    const options = customers.map((customer) => ({
      value: customer.id,
      label: `${customer.customerName}${customer.customerId ? ` (${customer.customerId})` : ''}`,
    }))
    if (form.customerId && !customers.some((customer) => customer.id === form.customerId)) {
      options.unshift({
        value: form.customerId,
        label: `${form.customerName || 'Unknown customer'} (unavailable)`,
      })
    }
    return options
  }, [customers, form.customerId, form.customerName])

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function clearError(key: string) {
    setErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  function projectForm(project: Project): ProjectForm {
    return {
      name: project.name,
      customerId: project.customerId,
      customerName: project.customerName,
      productIds: (project.products || []).map((product) => product.id),
    }
  }

  function openCreate() {
    setMode('create')
    setEditId(null)
    setViewItem(null)
    setForm(emptyForm())
    setErrors({})
    setShowForm(true)
  }

  function openEdit(project: Project) {
    setMode('edit')
    setEditId(project.id)
    setViewItem(null)
    setForm(projectForm(project))
    setErrors({})
    setShowForm(true)
  }

  function openView(project: Project) {
    setMode('view')
    setEditId(null)
    setViewItem(project)
    setForm(projectForm(project))
    setErrors({})
    setShowForm(true)
  }

  function handleCustomerChange(customerId: string) {
    const customer = customers.find((item) => item.id === customerId)
    setForm((prev) => ({
      ...prev,
      customerId,
      customerName: customer?.customerName || (prev.customerId === customerId ? prev.customerName : ''),
    }))
    clearError('customerId')
  }

  async function handleSave() {
    const nextErrors: Record<string, string> = {}
    if (!form.name.trim()) nextErrors.name = 'Project name is required'
    if (!form.customerId) nextErrors.customerId = 'Customer is required'
    else if (!form.customerName.trim()) nextErrors.customerId = 'Customer name is unavailable. Please reselect the customer.'
    if (form.productIds.length === 0) nextErrors.productIds = 'Select at least one product'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSaving(true)
    try {
      const payload: ProjectInput = {
        name: form.name.trim(),
        customerId: form.customerId,
        customerName: form.customerName.trim(),
        productIds: form.productIds,
      }
      let saved: Project
      if (editId) {
        saved = await updateProject(editId, payload)
        toast.success('Project updated')
      } else {
        saved = await addProject(payload)
        setSearch('')
        setPage(1)
        toast.success('Project created')
      }
      setExpandedIds((prev) => new Set(prev).add(saved.id))
      setShowForm(false)
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to save project'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(project: Project) {
    const confirmed = await confirmDialog.ask({
      title: 'Delete Project',
      message: `Are you sure you want to delete "${project.name}"? Its product assignments will also be removed.`,
      confirmLabel: 'Delete',
      variant: 'danger',
    })
    if (!confirmed) return
    try {
      await deleteProject(project.id)
      setExpandedIds((prev) => {
        const next = new Set(prev)
        next.delete(project.id)
        return next
      })
      toast.success('Project deleted')
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to delete project'))
    }
  }

  const isView = mode === 'view'
  const panelTitle = isView ? `${getName('projects')} Details` : editId ? 'Edit Project' : 'Add Project'

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Engineering / Planning</span><span>/</span>
        <span className="text-text-primary font-medium">{getName('projects')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-bold text-text-primary">{getName('projects')}</h1>
              <p className="text-sm text-text-muted mt-0.5">Customer projects and their assigned products</p>
            </div>
            {can('ENGINEERING_PROJECT_CREATE') && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="w-4 h-4 mr-1" />Add Project
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search by project or customer..."
            searchValue={search}
            onSearchChange={(value) => { setSearch(value); setPage(1) }}
            onReset={() => { setSearch(''); setPage(1) }}
            count={filteredProjects.length}
            countLabel="project"
          />

          {loading ? (
            <p className="text-xs text-text-muted py-8 text-center">Loading projects...</p>
          ) : filteredProjects.length === 0 ? (
            <div className="py-10 text-center">
              <FolderOpen className="w-8 h-8 text-text-muted/40 mx-auto mb-2" />
              <p className="text-xs text-text-muted">
                {search ? 'No matching projects found.' : 'No projects yet.'}
              </p>
              {!search && can('ENGINEERING_PROJECT_CREATE') && (
                <Button size="sm" className="mt-3" onClick={openCreate}>
                  <Plus className="w-4 h-4 mr-1" />Add Project
                </Button>
              )}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="px-3 py-2 w-8"></th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Project Name</th>
                      <th className="px-3 py-2 text-left font-medium text-text-muted">Customer Name</th>
                      <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {pagedProjects.map((project) => {
                      const open = expandedIds.has(project.id)
                      const productCount = project.products?.length || 0
                      return (
                        <Fragment key={project.id}>
                          <tr
                            className={`transition-colors cursor-pointer ${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`}
                            onClick={() => toggleExpanded(project.id)}
                          >
                            <td className="px-3 py-2">
                              <button
                                onClick={(event) => { event.stopPropagation(); toggleExpanded(project.id) }}
                                className="p-1 text-text-muted hover:text-primary rounded"
                                title={open ? 'Collapse project' : 'Expand project'}
                              >
                                <ChevronDown className={`w-4 h-4 transition-transform ${open ? '' : '-rotate-90'}`} />
                              </button>
                            </td>
                            <td className="px-3 py-2">
                              <div className="text-text-primary font-medium">{project.name}</div>
                              <div className="text-[10px] text-text-muted mt-0.5">
                                {productCount} product{productCount === 1 ? '' : 's'}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-text-primary">{displayCustomerName(project)}</td>
                            <td className="px-3 py-2">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  onClick={(event) => { event.stopPropagation(); openView(project) }}
                                  className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"
                                  title="View project"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                {can('ENGINEERING_PROJECT_EDIT') && (
                                  <button
                                    onClick={(event) => { event.stopPropagation(); openEdit(project) }}
                                    className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"
                                    title="Edit project"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {can('ENGINEERING_PROJECT_DELETE') && (
                                  <button
                                    onClick={(event) => { event.stopPropagation(); handleDelete(project) }}
                                    className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"
                                    title="Delete project"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                          {open && (
                            <tr>
                              <td colSpan={4} className="px-6 py-3 bg-surface-muted">
                                <ProductDetailsTable products={project.products || []} />
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination
                total={filteredProjects.length}
                page={safePage}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={(size) => { setPageSize(size); setPage(1) }}
              />
            </>
          )}
        </CardContent>
      </Card>

      <SlidePanel
        open={showForm}
        onClose={() => setShowForm(false)}
        title={panelTitle}
        width="lg"
        mode={mode}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>{isView ? 'Close' : 'Cancel'}</Button>
            {!isView && (
              <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>
            )}
          </div>
        }
      >
        {isView ? (
          viewItem ? (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input label="Project Name" value={viewItem.name} disabled readOnly />
                <Input label="Customer" value={displayCustomerName(viewItem)} disabled readOnly />
                <Input label="Created" value={formatDate(viewItem.createdAt)} disabled readOnly />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-text-primary mb-2">
                  Assigned Products ({viewItem.products?.length || 0})
                </h3>
                <ProductDetailsTable products={viewItem.products || []} />
              </div>
            </div>
          ) : null
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SearchableSelect
                id="projectCustomer"
                label="Customer *"
                options={customerOptions}
                placeholder="Type to search customers..."
                value={form.customerId}
                onChange={handleCustomerChange}
                error={errors.customerId}
                entity="customer"
                maxResults={20}
              />
              <Input
                id="projectName"
                label="Project Name *"
                placeholder="e.g. GAN Power Amplifier Program"
                value={form.name}
                maxLength={200}
                onChange={(event) => {
                  setForm((prev) => ({ ...prev, name: event.target.value }))
                  clearError('name')
                }}
                error={errors.name}
              />
            </div>

            <ProductMultiSelect
              products={products}
              value={form.productIds}
              onChange={(productIds) => {
                setForm((prev) => ({ ...prev, productIds }))
                clearError('productIds')
              }}
              error={errors.productIds}
            />
          </div>
        )}
      </SlidePanel>
    </div>
  )
}
