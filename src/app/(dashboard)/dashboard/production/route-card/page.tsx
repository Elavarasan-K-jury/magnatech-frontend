'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useProductionStore } from '@/store/productionStore'
import { Eye, Plus, Pencil, Trash2, Search, X } from 'lucide-react'
import type { RouteCard } from '@/types'

interface LineForm {
  key: string; sequenceNo: number; operationDetail: string; machineAssigned: string; setupTime: string; machineTime: string; status: string
}

interface FormData {
  routeCardNo: string; workOrderId: string; workOrderBatchNumber: string; partNumberName: string; revision: string; dateCreated: string; lines: LineForm[]
}

type Errors = Record<string, string>

const emptyLine = (): LineForm => ({
  key: crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  sequenceNo: 0, operationDetail: '', machineAssigned: '', setupTime: '', machineTime: '', status: 'Pending',
})

const emptyForm: FormData = {
  routeCardNo: '', workOrderId: '', workOrderBatchNumber: '', partNumberName: '',
  revision: '', dateCreated: '', lines: [emptyLine()],
}

const statusOpts = [
  { value: 'Pending', label: 'Pending' },
  { value: 'In Progress', label: 'In Progress' },
  { value: 'Completed', label: 'Completed' },
  { value: 'On Hold', label: 'On Hold' },
]

export default function RouteCardPage() {
  const { routeCards, routeCardLines, addRouteCard, updateRouteCard, deleteRouteCard, fetchRouteCards } = useProductionStore()
  useEffect(() => { fetchRouteCards() }, [])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm, lines: [emptyLine()] })
  const [errors, setErrors] = useState<Errors>({})

  const tableRows = useMemo(() => {
    if (!routeCards.length) return []
    const rows: (RouteCard & { line: typeof routeCardLines[0] | null })[] = []
    routeCards.forEach((rc) => {
      const lines = routeCardLines.filter((l) => l.routeCardId === rc.id)
      if (lines.length > 0) {
        lines.forEach((l) => rows.push({ ...rc, line: l }))
      } else {
        rows.push({ ...rc, line: null })
      }
    })
    return rows
  }, [routeCards, routeCardLines])

  const filtered = useMemo(() => {
    if (!search) return tableRows
    const q = search.toLowerCase()
    return tableRows.filter(
      (r) =>
        r.routeCardNo.toLowerCase().includes(q) ||
        (r.workOrderBatchNumber || '').toLowerCase().includes(q) ||
        (r.partNumberName || '').toLowerCase().includes(q) ||
        (r.line?.operationDetail || '').toLowerCase().includes(q)
    )
  }, [tableRows, search])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.routeCardNo.trim()) e.routeCardNo = 'Route Card No is required'
    const lineErrors: string[] = []
    form.lines.forEach((line, i) => {
      if (!line.operationDetail.trim()) lineErrors.push(`Line ${i + 1}: Operation Detail is required`)
    })
    if (lineErrors.length > 0) e.lines = lineErrors.join('; ')
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm, lines: [emptyLine()] })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: RouteCard & { line?: typeof routeCardLines[0] | null }) {
    setMode('edit')
    const lines = routeCardLines.filter((l) => l.routeCardId === item.id)
    setForm({
      routeCardNo: item.routeCardNo, workOrderId: item.workOrderId,
      workOrderBatchNumber: item.workOrderBatchNumber || '',
      partNumberName: item.partNumberName || '', revision: item.revision || '',
      dateCreated: item.dateCreated || '',
      lines: lines.length > 0
        ? lines.map((l) => ({
            key: l.id, sequenceNo: l.sequenceNo, operationDetail: l.operationDetail,
            machineAssigned: l.machineAssigned || '', setupTime: l.setupTime || '',
            machineTime: l.machineTime || '', status: l.status,
          }))
        : [emptyLine()],
    })
    setErrors({})
    setEditId(item.id)
    setShowForm(true)
  }

  function openView(item: RouteCard & { line?: typeof routeCardLines[0] | null }) {
    setMode('view')
    const lines = routeCardLines.filter((l) => l.routeCardId === item.id)
    setForm({
      routeCardNo: item.routeCardNo, workOrderId: item.workOrderId,
      workOrderBatchNumber: item.workOrderBatchNumber || '',
      partNumberName: item.partNumberName || '', revision: item.revision || '',
      dateCreated: item.dateCreated || '',
      lines: lines.length > 0
        ? lines.map((l) => ({
            key: l.id, sequenceNo: l.sequenceNo, operationDetail: l.operationDetail,
            machineAssigned: l.machineAssigned || '', setupTime: l.setupTime || '',
            machineTime: l.machineTime || '', status: l.status,
          }))
        : [emptyLine()],
    })
    setErrors({})
    setEditId(item.id)
    setShowForm(true)
  }

  function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    const header = {
      routeCardNo: form.routeCardNo, workOrderId: form.workOrderId,
      workOrderBatchNumber: form.workOrderBatchNumber || null,
      partNumberName: form.partNumberName || null, revision: form.revision || null,
      dateCreated: form.dateCreated || null, totalOperations: form.lines.length,
      status: form.lines.every((l) => l.status === 'Completed') ? 'Completed' : (form.lines.some((l) => l.status === 'In Progress') ? 'In Progress' : 'Pending'),
    }
    const lines = form.lines.map((l, i) => ({
      sequenceNo: i + 1, operationDetail: l.operationDetail, machineAssigned: l.machineAssigned || null,
      setupTime: l.setupTime || null, machineTime: l.machineTime || null, status: l.status,
    }))
    if (editId) {
      updateRouteCard(editId, { header, lines })
    } else {
      addRouteCard({ header, lines })
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteRouteCard(deleteId)
    setDeleteId(null)
  }

  function addLine() {
    setForm((prev) => ({ ...prev, lines: [...prev.lines, emptyLine()] }))
  }

  function removeLine(key: string) {
    setForm((prev) => ({ ...prev, lines: prev.lines.filter((l) => l.key !== key) }))
  }

  function updateLine(key: string, field: keyof LineForm, value: string) {
    setForm((prev) => ({
      ...prev,
      lines: prev.lines.map((l) => (l.key === key ? { ...l, [field]: value } : l)),
    }))
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Production</span><span>/</span><span className="text-text-primary font-medium">Route Card</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Route Card</h1><p className="text-sm text-text-muted mt-0.5">Route card / operation routing records</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input className="w-full pl-9 pr-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary" placeholder="Search route cards..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <span className="text-xs text-text-muted">{filtered.length} record{filtered.length !== 1 && 's'}</span>
          </div>

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching route cards found' : 'No records yet. Click "Create New" to add a route card.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Route Card No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Work Order Batch</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number / Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Operation</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Machine</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((r) => (
                    <tr key={`${r.id}-${r.line?.id || 'header'}`} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{r.routeCardNo}</td>
                      <td className="px-3 py-2 text-text-muted">{r.workOrderBatchNumber || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{r.partNumberName || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{r.line?.operationDetail || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{r.line?.machineAssigned || '-'}</td>
                      <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${r.line?.status === 'Completed' ? 'bg-success/10 text-success' : r.line?.status === 'In Progress' ? 'bg-warning/10 text-warning' : 'bg-text-muted/10 text-text-muted'}`}>{r.line?.status || r.status}</span></td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openView(r)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                          <button onClick={() => openEdit(r)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                          <button onClick={() => setDeleteId(r.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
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
        title={editId ? 'Edit Route Card' : 'Add Route Card'}
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="space-y-5">
          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Header</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Input id="rcNo" label="Route Card No *" placeholder="e.g. RC-001" value={form.routeCardNo} onChange={(e) => setVal('routeCardNo', e.target.value)} error={errors.routeCardNo} />
              <Input id="rcWorkOrder" label="Work Order ID" placeholder="e.g. WO-001" value={form.workOrderId} onChange={(e) => setVal('workOrderId', e.target.value)} />
              <Input id="rcBatch" label="Work Order Batch Number" placeholder="e.g. BATCH-001" value={form.workOrderBatchNumber} onChange={(e) => setVal('workOrderBatchNumber', e.target.value)} />
              <Input id="rcPart" label="Part Number / Name" placeholder="e.g. PRT-001 - Bolt M10" value={form.partNumberName} onChange={(e) => setVal('partNumberName', e.target.value)} />
              <Input id="rcRevision" label="Revision" placeholder="e.g. Rev A" value={form.revision} onChange={(e) => setVal('revision', e.target.value)} />
              <Input id="rcDate" label="Date Created" type="date" value={form.dateCreated} onChange={(e) => setVal('dateCreated', e.target.value)} />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-text-primary">Operations / Lines</h3>
              <Button variant="secondary" size="sm" onClick={addLine}><Plus className="w-3.5 h-3.5 mr-1" />Add Operation</Button>
            </div>
            {errors.lines && <p className="text-sm text-error mb-2">{errors.lines}</p>}
            <div className="space-y-3">
              {form.lines.map((line, idx) => (
                <div key={line.key} className="p-3 rounded-lg border border-border bg-background/50 relative">
                  {form.lines.length > 1 && (
                    <button onClick={() => removeLine(line.key)} className="absolute top-2 right-2 p-1 text-text-muted hover:text-error rounded"><X className="w-3.5 h-3.5" /></button>
                  )}
                  <div className="text-xs text-text-muted mb-2 font-medium">Operation #{idx + 1}</div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <Input id={`line-op-${line.key}`} label="Operation Detail *" placeholder="e.g. CNC Turning" value={line.operationDetail} onChange={(e) => updateLine(line.key, 'operationDetail', e.target.value)} />
                    <Input id={`line-mc-${line.key}`} label="Machine Assigned" placeholder="e.g. CNC-01" value={line.machineAssigned} onChange={(e) => updateLine(line.key, 'machineAssigned', e.target.value)} />
                    <Input id={`line-setup-${line.key}`} label="Setup Time" placeholder="e.g. 30 min" value={line.setupTime} onChange={(e) => updateLine(line.key, 'setupTime', e.target.value)} />
                    <Input id={`line-mt-${line.key}`} label="Machine Time" placeholder="e.g. 15 min" value={line.machineTime} onChange={(e) => updateLine(line.key, 'machineTime', e.target.value)} />
                    <Select id={`line-status-${line.key}`} label="Status" options={statusOpts} value={line.status} onChange={(e) => updateLine(line.key, 'status', e.target.value)} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Route Card" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this route card? All operations will also be deleted.</p>
      </Modal>
    </div>
  )
}
