'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'
import { Card, CardHeader, CardContent } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { MultiSearchSelect } from '@/components/ui/MultiSearchSelect'
import { Textarea } from '@/components/ui/Textarea'
import { useAuthStore } from '@/store/authStore'
import { useCapabilityStore } from '@/store/capabilityStore'
import { getUser, updateUser, toggleUserStatus, getDepartmentOptions, getRoleOptions, getUserPermissionActions, updateUserPermissions, resetUserPassword, getPlantOptions, updateUserPlants, cancelScheduledUserPlants, getCompany } from '@/lib/api'
import type { User, TemporaryCredential, Plant, PlantAssignment } from '@/types'
import { ArrowLeft, Save, ToggleRight, Check, KeyRound, Loader2, Copy, Building2, CalendarClock } from 'lucide-react'
import { toast } from '@/components/ui/Toast'

const ACTIONS = ['VIEW', 'CREATE', 'EDIT', 'DELETE']
const ACTION_MAP = { VIEW: 'canView', CREATE: 'canCreate', EDIT: 'canEdit', DELETE: 'canDelete' } as const

function groupPerms(perms: { slug: string; name: string; module: string; feature?: string | null; scope?: string }[]) {
  const groups: Record<string, { module: string; crud: Record<string, { slug: string; name: string; feature?: string | null }[]>; others: { slug: string; name: string; feature?: string | null }[] }> = {}
  if (!Array.isArray(perms)) return []
  for (const p of perms) {
    if (!p || typeof p.slug !== 'string' || typeof p.module !== 'string') continue
    if (p.scope === 'hidden') continue
    if (!groups[p.module]) groups[p.module] = { module: p.module, crud: {}, others: [] }
    const action = ACTIONS.find((a) => p.slug.endsWith(`_${a}`))
    if (action) {
      const base = p.slug.slice(0, -`_${action}`.length)
      if (!groups[p.module].crud[base]) groups[p.module].crud[base] = []
      groups[p.module].crud[base].push(p)
    } else {
      groups[p.module].others.push(p)
    }
  }
  return Object.values(groups)
}

export default function EditUserPage() {
  const params = useParams()
  const router = useRouter()
  const id = params.id as string
  const canEdit = useAuthStore((s) => s.can)('USERS_EDIT')
  const multiLevelOrg = useCapabilityStore((s) => s.multiLevelOrg)
  const [user, setUser] = useState<User | null>(null)
  const [permData, setPermData] = useState<{ allAccess: boolean; permissions: { permissionId: string; slug: string; name: string; module: string; feature?: string | null; scope?: string; actions: { canCreate: boolean; canView: boolean; canEdit: boolean; canDelete: boolean } }[] } | null>(null)
  const [actionSelections, setActionSelections] = useState<Record<string, { canCreate: boolean; canView: boolean; canEdit: boolean; canDelete: boolean }>>({})
  const [savingPerms, setSavingPerms] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [showResetPwd, setShowResetPwd] = useState(false)
  const [resettingPwd, setResettingPwd] = useState(false)
  const [tempCredential, setTempCredential] = useState<TemporaryCredential | null>(null)
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', employeeCode: '', level: '', departmentId: '', roleId: '', whatsappSupportVisible: false })
  const [depts, setDepts] = useState<{ value: string; label: string }[]>([])
  const [roles, setRoles] = useState<{ value: string; label: string }[]>([])
  const [plantOptions, setPlantOptions] = useState<Plant[]>([])
  const [plantLabelSingular, setPlantLabelSingular] = useState('Plant')
  const [plantLabelPlural, setPlantLabelPlural] = useState('Plants')
  const [selectedPlantIds, setSelectedPlantIds] = useState<string[]>([])
  const [primaryPlantId, setPrimaryPlantId] = useState('')
  const [effectiveAt, setEffectiveAt] = useState('')
  const [transferReason, setTransferReason] = useState('')
  const [savingPlants, setSavingPlants] = useState(false)
  const [plantAssignments, setPlantAssignments] = useState<PlantAssignment[]>([])
  const [scheduledAssignments, setScheduledAssignments] = useState<PlantAssignment[]>([])

  useEffect(() => {
    getUser(id).then((u) => {
      setUser(u)
      setForm({ firstName: u.firstName, lastName: u.lastName, email: u.email, employeeCode: u.employeeCode || '', level: u.level || '', departmentId: u.departmentId, roleId: u.roleId, whatsappSupportVisible: u.whatsappSupportVisible ?? false })
      setSelectedPlantIds((u.plants || []).map((plant) => plant.id))
      setPrimaryPlantId(u.primaryPlantId || '')
      setPlantAssignments(u.plantAssignments || [])
      setScheduledAssignments(u.scheduledPlantAssignments || [])
      setLoading(false)
    }).catch(() => setLoading(false))
  }, [id])

  useEffect(() => {
    getUserPermissionActions(id).then((res) => {
      const data = res && !Array.isArray(res) && typeof res === 'object'
        ? { allAccess: !!res.allAccess, permissions: Array.isArray(res.permissions) ? res.permissions : [] }
        : { allAccess: false, permissions: [] }
      setPermData(data)
      if (!data.allAccess) {
        const init: Record<string, { canCreate: boolean; canView: boolean; canEdit: boolean; canDelete: boolean }> = {}
        for (const p of data.permissions) {
          init[p.permissionId] = { ...p.actions }
        }
        setActionSelections(init)
      }
    }).catch(() => {})
  }, [id])

  useEffect(() => {
    getDepartmentOptions().then((d) => setDepts(d.map(x => ({ value: x.id, label: x.name })))).catch(() => {})
    getRoleOptions().then((r) => setRoles(r.map(x => ({ value: x.id, label: x.name })))).catch(() => {})
    if (multiLevelOrg) {
      getPlantOptions().then(setPlantOptions).catch(() => {})
    }
    getCompany().then((company) => {
      setPlantLabelSingular(company.facilityLabelSingular || 'Plant')
      setPlantLabelPlural(company.facilityLabelPlural || 'Plants')
    }).catch(() => {})
  }, [multiLevelOrg])

  useEffect(() => {
    const root = document.documentElement
    const previousOverflow = root.style.overflow
    root.style.overflow = 'hidden'
    return () => {
      root.style.overflow = previousOverflow
    }
  }, [])

  function setAction(permId: string, key: string, value: boolean) {
    setActionSelections(prev => ({
      ...prev,
      [permId]: { ...prev[permId], [key]: value },
    }))
  }

  function setAllPermActions(permId: string, value: boolean) {
    setActionSelections(prev => ({
      ...prev,
      [permId]: { canCreate: value, canView: value, canEdit: value, canDelete: value },
    }))
  }

  function toggleAllPerms(permIds: string[], checked: boolean) {
    setActionSelections(prev => {
      const next = { ...prev }
      for (const id of permIds) {
        next[id] = { canCreate: checked, canView: checked, canEdit: checked, canDelete: checked }
      }
      return next
    })
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      const { employeeCode, ...rest } = form
      const updated = await updateUser(id, { ...rest, employeeCode: employeeCode || undefined, level: rest.level || null })
      setUser(updated)
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to update'
      setError(msg)
    } finally {
      setSaving(false)
    }
  }

  async function handleSavePlants() {
    if (!user || selectedPlantIds.length === 0) {
      toast.error(`Select at least one ${plantLabelSingular.toLowerCase()}`)
      return
    }
    setSavingPlants(true)
    try {
      const access = await updateUserPlants(id, {
        plantIds: selectedPlantIds,
        primaryPlantId: primaryPlantId || selectedPlantIds[0],
        effectiveAt: effectiveAt ? new Date(effectiveAt).toISOString() : null,
        reason: transferReason || null,
      })
      setUser({
        ...user,
        plants: access.plants,
        primaryPlantId: access.primaryPlantId,
        plantAssignments: access.assignments,
        scheduledPlantAssignments: access.scheduledAssignments,
      })
      setPlantAssignments(access.assignments)
      setScheduledAssignments(access.scheduledAssignments)
      setPrimaryPlantId(access.primaryPlantId || selectedPlantIds[0])
      setEffectiveAt('')
      setTransferReason('')
      toast.success(effectiveAt ? `${plantLabelSingular} transfer scheduled` : `${plantLabelSingular} access updated`)
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message
        || (err as { message?: string })?.message
        || `Failed to update ${plantLabelSingular.toLowerCase()} access`
      toast.error(msg)
    } finally {
      setSavingPlants(false)
    }
  }

  async function handleCancelScheduled() {
    if (!user) return
    try {
      const access = await cancelScheduledUserPlants(id)
      setUser({
        ...user,
        plants: access.plants,
        primaryPlantId: access.primaryPlantId,
        plantAssignments: access.assignments,
        scheduledPlantAssignments: access.scheduledAssignments,
      })
      setPlantAssignments(access.assignments)
      setScheduledAssignments(access.scheduledAssignments)
      toast.success('Scheduled transfer cancelled')
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message
        || (err as { message?: string })?.message
        || 'Failed to cancel transfer'
      toast.error(msg)
    }
  }

  async function handleToggle() {
    try {
      const updated = await toggleUserStatus(id)
      setUser(updated)
      toast.success('User status updated')
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
      toast.error(msg || 'Failed to toggle status')
    }
  }

  async function handleResetPassword() {
    setResettingPwd(true)
    try {
      const result = await resetUserPassword(id)
      setShowResetPwd(false)
      if (result.temporaryPassword) {
        setTempCredential({ email: result.email, temporaryPassword: result.temporaryPassword })
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
      toast.error(msg || 'Failed to reset password')
    } finally {
      setResettingPwd(false)
    }
  }

  const slugToPermId: Record<string, string> = {}
  for (const p of permData?.permissions || []) {
    slugToPermId[p.slug] = p.permissionId
  }

  async function handleSavePerms() {
    setSavingPerms(true)
    try {
      const permissionActions = Object.entries(actionSelections).map(([permissionId, actions]) => ({ permissionId, ...actions }))
      await updateUserPermissions(id, { permissionActions } as never)
      const updated = await getUser(id)
      setUser(updated)
      toast.success('Permissions saved. This user must sign out and back in to pick up the change.')
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to update permissions'
      setError(msg)
    } finally {
      setSavingPerms(false)
    }
  }

  if (loading) return (
    <div className="flex items-center justify-center py-20">
      <Loader2 className="w-6 h-6 animate-spin text-primary" />
      <span className="ml-3 text-sm text-text-muted">Loading user...</span>
    </div>
  )
  if (!user) return <div className="text-error">User not found</div>

  return (
    <div className="max-w-3xl mx-auto flex h-full flex-col">
      <div className="flex shrink-0 items-center justify-between mb-4">
        <div>
          <button onClick={() => router.back()} className="flex items-center gap-2 text-sm text-text-muted hover:text-text-primary mb-2 transition-colors">
            <ArrowLeft className="w-4 h-4" /> Back
          </button>
          <h2 className="text-base font-bold text-text-primary">{user.firstName} {user.lastName}</h2>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant={user.isActive ? 'success' : 'danger'}>{user.isActive ? 'Active' : 'Inactive'}</Badge>
          {canEdit && (
            <>
              <Button variant="secondary" size="sm" onClick={() => setShowResetPwd(true)}>
                <KeyRound className="w-4 h-4 mr-1" /> Reset Password
              </Button>
              <Button variant="secondary" size="sm" onClick={handleToggle}>
                <ToggleRight className="w-4 h-4 mr-1" /> Toggle Status
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1 pb-1">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader><h3 className="font-medium text-text-primary">Details</h3></CardHeader>
          <CardContent>
            <table className="w-full text-xs">
              <tbody>
                {[
                  ['Email', user.email],
                  ['Employee Code', user.employeeCode || '-'],
                  ['Level', user.level || '-'],
                  ['Department', user.department?.name || '-'],
                  ['Role', user.role?.name || '-'],
                  ['Verified', user.isVerified ? 'Yes' : 'No'],
                  ['Last Login', user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : 'Never'],
                  ['WhatsApp Support', user.whatsappSupportVisible ? 'Visible' : 'Hidden'],
                ].map(([label, value]) => (
                  <tr key={label as string} className="border-b border-border last:border-b-0">
                    <td className="py-2 pr-4 text-text-muted whitespace-nowrap w-32 align-top">{label as string}</td>
                    <td className="py-2 text-text-primary break-all">{value as string}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><h3 className="font-medium text-text-primary">Edit</h3></CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-3">
              {error && (
                <div className="p-3 text-xs text-error bg-error/10 rounded-lg border border-error/30">{error}</div>
              )}
              <Input label="First Name" value={form.firstName}
                onChange={e => setForm({ ...form, firstName: e.target.value })} />
              <Input label="Last Name" value={form.lastName}
                onChange={e => setForm({ ...form, lastName: e.target.value })} />
              <Input label="Email" value={form.email}
                onChange={e => setForm({ ...form, email: e.target.value })} />
              <Input label="Employee Code" value={form.employeeCode}
                onChange={e => setForm({ ...form, employeeCode: e.target.value })} />
              <Input label="Level" value={form.level}
                onChange={e => setForm({ ...form, level: e.target.value })} placeholder="e.g. L1, L2" />
              <Select label="Department" options={depts} placeholder="Select department"
                value={form.departmentId} onChange={e => setForm({ ...form, departmentId: e.target.value })} />
              <Select label="Role" options={roles} placeholder="Select role"
                value={form.roleId} onChange={e => setForm({ ...form, roleId: e.target.value })} />
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input type="checkbox" checked={form.whatsappSupportVisible}
                  onChange={e => setForm({ ...form, whatsappSupportVisible: e.target.checked })}
                  className="w-4 h-4 accent-[var(--color-primary)]" />
                <span className="text-sm text-text-primary">Show WhatsApp support button for this user</span>
              </label>
              <Button type="submit" loading={saving}><Save className="w-4 h-4 mr-2" /> Save</Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {multiLevelOrg && (
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-primary" />
              <h3 className="font-medium text-text-primary">{plantLabelPlural} Access</h3>
            </div>
            {scheduledAssignments.length > 0 && canEdit && (
              <Button variant="secondary" size="sm" onClick={handleCancelScheduled}>
                Cancel Scheduled Transfer
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(user.plants || []).length === 0 ? (
              <p className="text-xs text-text-muted">No {plantLabelPlural.toLowerCase()} assigned.</p>
            ) : (
              (user.plants || []).map((plant) => (
                <Badge key={plant.id} variant={plant.id === user.primaryPlantId ? 'success' : 'default'}>
                  {plant.name} ({plant.code}){plant.id === user.primaryPlantId ? ' · Primary' : ''}
                </Badge>
              ))
            )}
          </div>

          {scheduledAssignments.length > 0 && (
            <div className="p-3 rounded-lg border border-warning/30 bg-warning/10 text-xs text-text-primary flex items-start gap-2">
              <CalendarClock className="w-4 h-4 text-warning shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">Scheduled transfer</p>
                <p className="text-text-muted mt-0.5">
                  Effective {new Date(scheduledAssignments[0].validFrom).toLocaleString()}: {scheduledAssignments.map((a) => a.plant?.name || a.plantId).join(', ')}
                </p>
              </div>
            </div>
          )}

          {canEdit && (
            <>
              <MultiSearchSelect
                label={`Assigned ${plantLabelPlural}`}
                options={plantOptions.map((plant) => ({ value: plant.id, label: `${plant.name} (${plant.code})` }))}
                value={selectedPlantIds}
                onChange={(ids) => {
                  setSelectedPlantIds(ids)
                  if (!ids.includes(primaryPlantId)) setPrimaryPlantId(ids[0] || '')
                }}
                placeholder={`Select ${plantLabelPlural.toLowerCase()}`}
              />
              {selectedPlantIds.length > 1 && (
                <Select
                  label={`Primary ${plantLabelSingular}`}
                  options={selectedPlantIds.map((plantId) => {
                    const plant = plantOptions.find((x) => x.id === plantId)
                    return { value: plantId, label: plant ? `${plant.name} (${plant.code})` : plantId }
                  })}
                  value={primaryPlantId}
                  onChange={(e) => setPrimaryPlantId(e.target.value)}
                />
              )}
              <Input
                label="Effective From (leave blank for immediate)"
                type="datetime-local"
                value={effectiveAt}
                onChange={(e) => setEffectiveAt(e.target.value)}
              />
              <div>
                <label className="block text-sm font-medium text-text-primary mb-1">Transfer Reason</label>
                <Textarea rows={2} value={transferReason} onChange={(e) => setTransferReason(e.target.value)} placeholder="Optional" />
              </div>
              <Button onClick={handleSavePlants} loading={savingPlants}>
                <Save className="w-4 h-4 mr-2" /> Save {plantLabelSingular} Access
              </Button>
            </>
          )}

          {plantAssignments.length > 0 && (
            <div className="pt-2 border-t border-border">
              <p className="text-xs font-medium text-text-muted mb-2">Assignment History</p>
              <div className="space-y-1.5">
                {[...plantAssignments].reverse().map((assignment) => (
                  <div key={assignment.id} className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-text-primary">
                      {assignment.plant?.name || assignment.plantId} {assignment.isPrimary ? '· Primary' : ''}
                    </span>
                    <span className="text-text-muted">
                      {new Date(assignment.validFrom).toLocaleDateString()}
                      {assignment.validTo ? ` → ${new Date(assignment.validTo).toLocaleDateString()}` : ' → present'}
                      {' · '}{assignment.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
      )}

      {permData && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <h3 className="font-medium text-text-primary">Permissions</h3>
              {canEdit && !permData.allAccess && (
                <Button size="sm" onClick={handleSavePerms} loading={savingPerms}>
                  <Save className="w-4 h-4 mr-1" /> Save Permissions
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {permData.allAccess ? (
              <div className="p-4 bg-primary/5 border border-primary/20 rounded-lg text-center">
                <Badge variant="success">Administrator Access</Badge>
                <p className="text-xs text-text-muted mt-2">This user has full Administrator access via their role.</p>
              </div>
            ) : (
              <>
                <p className="text-xs text-text-muted mb-4">
                  Configure action-level permissions for this user.
                </p>
                <div className="space-y-2">
                  {groupPerms(permData.permissions).map((g) => {
                    const hasCrud = Object.keys(g.crud).length > 0
                    if (!hasCrud && g.others.length === 0) return null
                    const allPermIds = permData.permissions.filter(p => p.module === g.module).map(p => p.permissionId)
                    const allChecked = allPermIds.every(id => {
                      const a = actionSelections[id]
                      return a && a.canCreate && a.canView && a.canEdit && a.canDelete
                    })
                    return (
                      <div key={g.module} className="border border-border rounded-lg overflow-hidden bg-surface">
                        <div className="flex items-center justify-between px-4 py-2 bg-background border-b border-border">
                          <h4 className="text-xs font-semibold text-text-muted uppercase tracking-wider">{g.module}</h4>
                          <label className={`relative flex items-center gap-1.5 text-xs text-text-muted ${canEdit ? 'cursor-pointer hover:text-text-primary' : 'cursor-default'}`}>
                            <input type="checkbox" checked={allChecked} disabled={!canEdit} onChange={() => toggleAllPerms(allPermIds, !allChecked)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                            <span className={`w-3.5 h-3.5 rounded border-2 flex items-center justify-center ${allChecked ? 'border-primary bg-primary' : 'border-border'}`}>
                              {allChecked && <Check className="w-2 h-2 text-white" />}
                            </span>
                            ALL
                          </label>
                        </div>
                        <div className="p-3">
                          {hasCrud && (
                            <div className="overflow-x-auto">
                              <table className="w-full text-xs">
                                <thead>
                                  <tr className="border-b border-border text-text-muted text-xs uppercase tracking-wider">
                                    <th className="text-left py-1.5 pr-3 font-medium">Module</th>
                                    {ACTIONS.map((a) => (
                                      <th key={a} className="text-center py-1.5 px-2 font-medium w-14">{a}</th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                  {Object.keys(g.crud).sort().map((base) => (
                                    <tr key={base} className="hover:bg-sidebar-hover/50">
                                      <td className="py-1.5 pr-3 font-medium text-text-primary text-xs">{g.crud[base][0]?.feature || base.replace(/_/g, ' ')}</td>
                                      {ACTIONS.map((action) => {
                                        const p = g.crud[base].find((x) => x.slug.endsWith(`_${action}`))
                                        if (!p) return <td key={action} className="text-center py-1.5 px-2" />
                                        const key = ACTION_MAP[action as keyof typeof ACTION_MAP]
                                        const permId = slugToPermId[p.slug]
                                        const checked = permId ? (actionSelections[permId]?.[key] ?? false) : false
                                        return (
                                          <td key={action} className="text-center py-1.5 px-2">
                                            <label className={`relative inline-flex items-center justify-center ${canEdit ? 'cursor-pointer' : 'cursor-default'}`}>
                                              <input type="checkbox" checked={checked}
                                                disabled={!canEdit}
                                                onChange={() => permId && setAction(permId, key, !checked)}
                                                className="absolute inset-0 h-full w-full cursor-pointer opacity-0 peer" />
                                              <span className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-all ${
                                                checked ? 'border-primary bg-primary' : 'border-border peer-hover:border-primary/50'
                                              }`}>
                                                {checked && <Check className="w-2.5 h-2.5 text-white" />}
                                              </span>
                                            </label>
                                          </td>
                                        )
                                      })}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                          {g.others.map((p) => {
                            const perm = permData.permissions.find(x => x.slug === p.slug)
                            if (!perm) return null
                            const checked = actionSelections[perm.permissionId]?.canCreate && actionSelections[perm.permissionId]?.canView && actionSelections[perm.permissionId]?.canEdit && actionSelections[perm.permissionId]?.canDelete
                            return (
                              <div key={perm.permissionId} className="flex items-center justify-between px-2 py-1.5 hover:bg-sidebar-hover/50 rounded">
                                <span className="text-xs font-medium text-text-primary">{perm.name}</span>
                                <label className={`relative flex items-center gap-1.5 text-xs text-text-muted ${canEdit ? 'cursor-pointer' : 'cursor-default'}`}>
                                  <input type="checkbox" checked={!!checked} disabled={!canEdit}
                                    onChange={() => setAllPermActions(perm.permissionId, !checked)}
                                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                                  <span className={`w-3.5 h-3.5 rounded border-2 flex items-center justify-center ${
                                    checked ? 'border-primary bg-primary' : 'border-border'
                                  }`}>
                                    {checked && <Check className="w-2 h-2 text-white" />}
                                  </span>
                                  All Actions
                                </label>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      </div>

      <Modal open={showResetPwd} onClose={() => setShowResetPwd(false)} title="Reset Password">
        <div className="space-y-4">
          <div className="p-3 text-xs text-warning bg-warning/10 rounded-lg border border-warning/30 flex items-start gap-2">
            <KeyRound className="w-4 h-4 shrink-0 mt-0.5" />
            A new random temporary password will be generated, the user will be signed out everywhere, and they must change it at next sign-in.
          </div>
          <div className="flex justify-end gap-3 pt-2 border-t border-border">
            <Button variant="secondary" onClick={() => setShowResetPwd(false)}>Cancel</Button>
            <Button onClick={handleResetPassword} loading={resettingPwd}>
              <KeyRound className="w-4 h-4 mr-1" /> Generate & Reset
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={!!tempCredential} onClose={() => setTempCredential(null)} title="Temporary Password">
        {tempCredential && (
          <div className="space-y-4">
            <div className="p-3 text-xs text-warning bg-warning/10 rounded-lg border border-warning/30 flex items-start gap-2">
              <KeyRound className="w-4 h-4 shrink-0 mt-0.5" />
              This password is shown only once. Share it securely; the user must change it at first sign-in.
            </div>
            <div>
              <p className="text-xs text-text-muted mb-1">Email</p>
              <p className="text-sm text-text-primary break-all">{tempCredential.email}</p>
            </div>
            <div>
              <p className="text-xs text-text-muted mb-1">Temporary Password</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 px-3 py-2 rounded-lg bg-surface-muted border border-border text-sm text-text-primary break-all">
                  {tempCredential.temporaryPassword}
                </code>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    navigator.clipboard.writeText(tempCredential.temporaryPassword)
                    toast.success('Temporary password copied')
                  }}
                >
                  <Copy className="w-4 h-4" />
                </Button>
              </div>
            </div>
            <div className="flex justify-end pt-2 border-t border-border">
              <Button onClick={() => setTempCredential(null)}>Done</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}