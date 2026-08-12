'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useProductionStore } from '@/store/productionStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Eye, Plus, Pencil, Trash2 } from 'lucide-react'
import { inDateRange } from '@/lib/utils'
import { useFY } from '@/store/fyStore'
import type { LogEntry } from '@/types'

interface FormData {
  logNo: string; date: string; routeCardNo: string; operationDetail: string
  machine: string; operatorName: string; startTime: string; endTime: string
  quantityProduced: number | null; quantityRejected: number | null; rejectionReason: string; remarks: string
}
type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  logNo: '', date: '', routeCardNo: '', operationDetail: '',
  machine: '', operatorName: '', startTime: '', endTime: '',
  quantityProduced: null, quantityRejected: null, rejectionReason: '', remarks: '',
}

export default function LogEntryPage() {
  const { logEntries, addLogEntry, updateLogEntry, deleteLogEntry, fetchLogEntries } = useProductionStore()
  useEffect(() => { fetchLogEntries() }, [])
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

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return logEntries.filter(
      (e) =>
        inDateRange(e.date, dateFrom || fyStart, dateTo || fyEnd) &&
        (!q ||
          e.logNo.toLowerCase().includes(q) ||
          e.routeCardNo.toLowerCase().includes(q) ||
          (e.operatorName || '').toLowerCase().includes(q) ||
          (e.machine || '').toLowerCase().includes(q))
    )
  }, [logEntries, search, dateFrom, dateTo, fyStart, fyEnd])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.logNo.trim()) e.logNo = 'Log No is required'
    if (!form.routeCardNo.trim()) e.routeCardNo = 'Route Card No is required'
    if (!form.operatorName.trim()) e.operatorName = 'Operator Name is required'
    if (form.quantityProduced == null) e.quantityProduced = 'Quantity Produced is required'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setEditId(null)
    setShowForm(true)
  }

  function openEdit(item: LogEntry) {
    setForm({
      logNo: item.logNo, date: item.date || '', routeCardNo: item.routeCardNo,
      operationDetail: item.operationDetail || '', machine: item.machine || '',
      operatorName: item.operatorName || '', startTime: item.startTime || '',
      endTime: item.endTime || '', quantityProduced: item.quantityProduced,
      quantityRejected: item.quantityRejected, rejectionReason: item.rejectionReason || '',
      remarks: item.remarks || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }


function openView(item: LogEntry) {
    setForm({
      logNo: item.logNo, date: item.date || '', routeCardNo: item.routeCardNo,
      operationDetail: item.operationDetail || '', machine: item.machine || '',
      operatorName: item.operatorName || '', startTime: item.startTime || '',
      endTime: item.endTime || '', quantityProduced: item.quantityProduced,
      quantityRejected: item.quantityRejected, rejectionReason: item.rejectionReason || '',
      remarks: item.remarks || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('view')
    setShowForm(true)

  }
  function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    if (editId) {
      updateLogEntry(editId, {
        ...form,
        quantityProduced: form.quantityProduced!,
      })
    } else {
      addLogEntry({
        ...form,
        quantityProduced: form.quantityProduced!,
      })
    }
    setShowForm(false)
  }

  function handleDelete() {
    if (!deleteId) return
    deleteLogEntry(deleteId)
    setDeleteId(null)
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Production</span><span>/</span><span className="text-text-primary font-medium">Log Entry</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">Log Entry</h1><p className="text-sm text-text-muted mt-0.5">Production log entries</p></div>
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search log entries..."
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
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching log entries found' : 'No records yet. Click "Create New" to add a log entry.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Log No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Route Card No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Machine</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Operator</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Qty Produced</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Qty Rejected</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.logNo}</td>
                      <td className="px-3 py-2 text-text-muted">{item.date || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{item.routeCardNo}</td>
                      <td className="px-3 py-2 text-text-muted">{item.machine || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.operatorName || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quantityProduced}</td>
                      <td className="px-3 py-2 text-text-muted">{item.quantityRejected ?? '-'}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                          <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                          <button onClick={() => setDeleteId(item.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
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
        title={editId ? 'Edit Log Entry' : 'Add Log Entry'}
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="leLogNo" label="Log No *" placeholder="e.g. LOG-001" value={form.logNo} onChange={(e) => setVal('logNo', e.target.value)} error={errors.logNo} />
          <Input id="leDate" label="Date" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} />
          <Input id="leRC" label="Route Card No *" placeholder="e.g. RC-001" value={form.routeCardNo} onChange={(e) => setVal('routeCardNo', e.target.value)} error={errors.routeCardNo} />
          <Input id="leOp" label="Operation Detail" placeholder="e.g. CNC Turning" value={form.operationDetail} onChange={(e) => setVal('operationDetail', e.target.value)} />
          <Input id="leMachine" label="Machine" placeholder="e.g. CNC-01" value={form.machine} onChange={(e) => setVal('machine', e.target.value)} />
          <Input id="leOperator" label="Operator Name *" placeholder="e.g. John Doe" value={form.operatorName} onChange={(e) => setVal('operatorName', e.target.value)} error={errors.operatorName} />
          <Input id="leStart" label="Start Time" type="time" value={form.startTime} onChange={(e) => setVal('startTime', e.target.value)} />
          <Input id="leEnd" label="End Time" type="time" value={form.endTime} onChange={(e) => setVal('endTime', e.target.value)} />
          <Input id="leQtyProd" label="Quantity Produced *" type="number" placeholder="e.g. 100" value={form.quantityProduced ?? ''} onChange={(e) => setVal('quantityProduced', e.target.value ? parseInt(e.target.value) : null)} error={errors.quantityProduced} />
          <Input id="leQtyRej" label="Quantity Rejected" type="number" placeholder="e.g. 2" value={form.quantityRejected ?? ''} onChange={(e) => setVal('quantityRejected', e.target.value ? parseInt(e.target.value) : null)} />
          <Input id="leRejReason" label="Rejection Reason" placeholder="e.g. Dimensional issue" value={form.rejectionReason} onChange={(e) => setVal('rejectionReason', e.target.value)} />
          <Input id="leRemarks" label="Remarks" placeholder="Additional notes..." value={form.remarks} onChange={(e) => setVal('remarks', e.target.value)} />
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Log Entry" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this log entry? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
