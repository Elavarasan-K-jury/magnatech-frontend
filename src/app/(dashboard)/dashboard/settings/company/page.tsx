'use client'

import { resolveFileUrl } from '@/lib/utils'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { Modal } from '@/components/ui/Modal'
import { confirmDialog } from '@/components/ui/ConfirmDialog'
import { useAuthStore } from '@/store/authStore'
import { useCapabilityStore } from '@/store/capabilityStore'
import { Save, Building2, Upload, X, AlertTriangle, Trash2, RotateCcw, Database, HardDrive } from 'lucide-react'
import { getCompany, updateCompany, uploadFile, getDataWipeStatus, performDataWipe, revertDataWipe } from '@/lib/api'
import { toast } from '@/components/ui/Toast'
import type { Company, DataWipeInfo } from '@/types'

const DELETE_PHRASE = 'DELETE ALL'

export default function CompanyPage() {
  const can = useAuthStore((s) => s.can)
  const isSuperAdmin = useAuthStore((s) => s.isSuperAdmin)
  const multiLevelOrg = useCapabilityStore((s) => s.multiLevelOrg)
  const canDanger = isSuperAdmin()
  const [company, setCompany] = useState<Company | null>(null)
  const [form, setForm] = useState({
    name: '', address: '', pincode: '', state: '', country: '', gstNumber: '', email: '', phone: '', logoUrl: '', logoUrlDark: '', facilityLabelSingular: 'Plant', facilityLabelPlural: 'Plants',
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [wipe, setWipe] = useState<DataWipeInfo | null>(null)
  const [wipeStep, setWipeStep] = useState<0 | 1 | 2 | 3 | 4>(0)
  const [typeValue, setTypeValue] = useState('')
  const [scopeChecked, setScopeChecked] = useState(false)
  const [wiping, setWiping] = useState(false)
  const [reverting, setReverting] = useState(false)

  useEffect(() => {
    (async () => {
      try {
        const data = await getCompany()
        setCompany(data)
        setForm({
          name: data.name || '', address: data.address || '', pincode: data.pincode || '',
          state: data.state || '', country: data.country || '', gstNumber: data.gstNumber || '',
          email: data.email || '', phone: data.phone || '', logoUrl: data.logoUrl || '', logoUrlDark: data.logoUrlDark || '',
          facilityLabelSingular: data.facilityLabelSingular || 'Plant', facilityLabelPlural: data.facilityLabelPlural || 'Plants',
        })
      } catch {
        toast.error('Failed to load company details')
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  useEffect(() => {
    if (!canDanger) return
    ;(async () => {
      try {
        setWipe(await getDataWipeStatus())
      } catch {
        /* not an admin or transient error — danger zone stays hidden anyway */
      }
    })()
  }, [canDanger])

  async function handleSave() {
    setSaving(true)
    try {
      const updated = await updateCompany(form)
      setCompany(updated)
      toast.success('Company details saved')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  function closeWipeFlow() {
    if (wiping) return
    setWipeStep(0)
    setTypeValue('')
    setScopeChecked(false)
  }

  async function executeWipe() {
    setWiping(true)
    try {
      const result = await performDataWipe()
      setWipe(result)
      toast.success(`All business data deleted. Restore available for ${result.daysLeft} days.`)
      closeWipeFlow()
    } catch (err) {
      const apiMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
      toast.error(apiMsg || (err instanceof Error ? err.message : 'Failed to delete data'))
    } finally {
      setWiping(false)
    }
  }

  async function handleRevert() {
    const ok = await confirmDialog.ask({
      title: 'Restore Deleted Data',
      message: 'Restore all data deleted on this date? Anything created after the deletion will be overwritten.',
      confirmLabel: 'Restore Data',
      cancelLabel: 'Cancel',
      variant: 'danger',
    })
    if (!ok) return
    setReverting(true)
    try {
      await revertDataWipe()
      setWipe(null)
      toast.success('All deleted data has been restored')
    } catch (err) {
      const apiMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
      toast.error(apiMsg || (err instanceof Error ? err.message : 'Failed to restore data'))
    } finally {
      setReverting(false)
    }
  }

  const wipeStepTitles: Record<number, string> = {
    1: 'Delete All Data — Step 1 of 4: Confirmation',
    2: 'Delete All Data — Step 2 of 4: Backup Check',
    3: 'Delete All Data — Step 3 of 4: Scope Review',
    4: 'Delete All Data — Step 4 of 4: Final Confirmation',
  }

  if (loading) {
    return <div className="flex items-center justify-center h-64"><p className="text-text-muted text-sm">Loading...</p></div>
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: 'rgba(191, 155, 81, 0.1)' }}>
              <Building2 className="w-5 h-5" style={{ color: '#bf9b51' }} />
            </div>
            <div>
              <h1 className="text-lg font-bold text-text-primary">Company Details</h1>
              <p className="text-sm text-text-muted mt-0.5">Manage your company information</p>
            </div>
          </div>
          {can('SETTINGS_COMPANY_MANAGE') && (
          <Button size="sm" onClick={handleSave} disabled={saving}>
            <Save className="w-4 h-4 mr-1" />{saving ? 'Saving...' : 'Save'}
          </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Company Name"
              placeholder="e.g. Acme Corp"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <Input
              label="Email"
              type="email"
              placeholder="e.g. info@company.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <Input
              label="Phone"
              placeholder="e.g. +91 9876543210"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            <Input
              label="GST Number"
              placeholder="e.g. 27AABCU9603R1ZM"
              value={form.gstNumber}
              onChange={(e) => setForm({ ...form, gstNumber: e.target.value })}
            />
            <Input
              label="Pincode"
              placeholder="e.g. 40001"
              value={form.pincode}
              onChange={(e) => setForm({ ...form, pincode: e.target.value })}
            />
            <Input
              label="State"
              placeholder="e.g. Maharashtra"
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
            />
            <Input
              label="Country"
              placeholder="e.g. India"
              value={form.country}
              onChange={(e) => setForm({ ...form, country: e.target.value })}
            />
            {multiLevelOrg && (
              <>
                <Input
                  label="Facility Label (Singular)"
                  placeholder="e.g. Plant or Unit"
                  value={form.facilityLabelSingular}
                  onChange={(e) => setForm({ ...form, facilityLabelSingular: e.target.value })}
                />
                <Input
                  label="Facility Label (Plural)"
                  placeholder="e.g. Plants or Units"
                  value={form.facilityLabelPlural}
                  onChange={(e) => setForm({ ...form, facilityLabelPlural: e.target.value })}
                />
              </>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-text-primary mb-1">Address</label>
            <Textarea
              placeholder="Full company address"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              rows={3}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {([['logoUrl', 'Logo — Light Theme', 'Shown on light backgrounds and printed documents.'], ['logoUrlDark', 'Logo — Dark Theme', 'Shown on the dark sidebar and dark app theme.']] as const).map(([key, label, hint]) => (
              <div key={key}>
                <label className="block text-sm font-medium text-text-primary mb-2">{label}</label>
                <div className="flex items-center gap-4">
                  {form[key] ? (
                    <div className="relative shrink-0">
                      <div className="w-24 h-24 rounded-xl bg-surface-muted border border-border flex items-center justify-center overflow-hidden p-2">
                        <img src={resolveFileUrl(form[key])} alt={label} className="max-w-full max-h-full object-contain" />
                      </div>
                      {can('SETTINGS_COMPANY_MANAGE') && (
                      <button
                        onClick={() => setForm((prev) => ({ ...prev, [key]: '' }))}
                        className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-error flex items-center justify-center"
                      >
                        <X className="w-3.5 h-3.5 text-white" />
                      </button>
                      )}
                    </div>
                  ) : (
                    can('SETTINGS_COMPANY_MANAGE') && (
                    <label className="w-24 h-24 shrink-0 rounded-xl border-2 border-dashed border-border flex flex-col items-center justify-center cursor-pointer hover:border-primary/50 transition-colors">
                      <Upload className="w-5 h-5 text-text-muted mb-1" />
                      <span className="text-[10px] text-text-muted">Upload</span>
                      <input
                        type="file"
                        className="hidden"
                        accept=".png,.jpg,.jpeg,.svg,.webp"
                        onChange={async (e) => {
                          const file = e.target.files?.[0]
                          if (!file) return
                          try {
                            const up = await uploadFile(file)
                            setForm((prev) => ({ ...prev, [key]: up.url }))
                            toast.success('Logo uploaded')
                          } catch {
                            toast.error('Failed to upload logo')
                          }
                          e.target.value = ''
                        }}
                      />
                    </label>
                    )
                  )}
                  <p className="text-xs text-text-muted">{form[key] ? 'Click the X to remove' : hint}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {canDanger && wipe && (
        <Card>
          <CardContent className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-warning/15 flex items-center justify-center shrink-0">
                <Database className="w-4.5 h-4.5 text-warning" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-text-primary">Data deletion pending — restore available</p>
                <p className="text-xs text-text-muted mt-0.5">
                  All business data was deleted on {new Date(wipe.wipedAt).toLocaleDateString()}. Permanent deletion on{' '}
                  <span className="font-semibold text-warning">{new Date(wipe.purgeAt).toLocaleDateString()}</span> ({wipe.daysLeft} day{wipe.daysLeft === 1 ? '' : 's'} left).
                  {' '}Users, roles, permissions and departments are not affected.
                </p>
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={handleRevert} disabled={reverting}>
              <RotateCcw className="w-4 h-4 mr-1" />{reverting ? 'Restoring...' : 'Restore Data'}
            </Button>
          </CardContent>
        </Card>
      )}

      {canDanger && !wipe && (
        <Card>
          <CardContent className="p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-error/10 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4.5 h-4.5 text-error" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-text-primary">Danger Zone — Delete All Data</p>
                <p className="text-xs text-text-muted mt-0.5">
                  Deletes every business record and uploaded file (orders, POs, products, quality data, reports...).
                  Users, roles, permissions and departments are kept. You can restore everything for 15 days after deletion.
                </p>
              </div>
            </div>
            <Button variant="danger" size="sm" onClick={() => setWipeStep(1)}>
              <Trash2 className="w-4 h-4 mr-1" />Delete All Data
            </Button>
          </CardContent>
        </Card>
      )}

      <Modal open={wipeStep > 0} onClose={closeWipeFlow} title={wipeStepTitles[wipeStep]}>
        {wipeStep === 1 && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-error/10 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4.5 h-4.5 text-error" />
              </div>
              <div>
                <p className="text-sm font-semibold text-text-primary">This will delete ALL business data in the ERP</p>
                <p className="text-xs text-text-muted mt-1">
                  To continue, type <span className="font-mono font-bold text-error">{DELETE_PHRASE}</span> in the box below.
                </p>
              </div>
            </div>
            <Input
              label={`Type ${DELETE_PHRASE} to continue`}
              placeholder={DELETE_PHRASE}
              value={typeValue}
              onChange={(e) => setTypeValue(e.target.value)}
            />
          </div>
        )}

        {wipeStep === 2 && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-warning/15 flex items-center justify-center shrink-0">
                <HardDrive className="w-4.5 h-4.5 text-warning" />
              </div>
              <div>
                <p className="text-sm font-semibold text-text-primary">Have you taken a backup?</p>
                <p className="text-xs text-text-muted mt-1">
                  Take a backup of your database (<span className="font-mono">pg_dump aerospace_erp</span>) and the uploads folder
                  before continuing. The built-in 15-day restore is a safety net, not a substitute for your own backup.
                </p>
              </div>
            </div>
            <div className="bg-sidebar-hover/40 rounded-lg p-3 text-xs text-text-muted">
              If you have <b className="text-text-primary">not</b> taken a backup, cancel now and create one first.
            </div>
          </div>
        )}

        {wipeStep === 3 && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-error/40 bg-error/5 p-3">
                <p className="text-[11px] font-bold text-error uppercase tracking-wide mb-2">Will be deleted</p>
                <ul className="text-xs text-text-muted space-y-1">
                  <li>All orders, quotations &amp; customers</li>
                  <li>Purchase orders, inward &amp; suppliers</li>
                  <li>Products, BOMs, ECNs &amp; route cards</li>
                  <li>Quality plans, inspections &amp; NCRs</li>
                  <li>Production, maintenance &amp; training data</li>
                  <li>All uploaded files (drawings, PDFs)</li>
                </ul>
              </div>
              <div className="rounded-lg border border-success/40 bg-success/5 p-3">
                <p className="text-[11px] font-bold text-success uppercase tracking-wide mb-2">Will be kept</p>
                <ul className="text-xs text-text-muted space-y-1">
                  <li>Users &amp; user accounts</li>
                  <li>Roles &amp; role assignments</li>
                  <li>Permissions</li>
                  <li>Departments</li>
                  <li>Login history &amp; security audit</li>
                  <li>System configuration</li>
                </ul>
              </div>
            </div>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={scopeChecked}
                onChange={(e) => setScopeChecked(e.target.checked)}
                className="mt-0.5"
              />
              <span className="text-xs text-text-muted">
                I understand all business data will be deleted. It can only be restored within <b className="text-text-primary">15 days</b>.
              </span>
            </label>
          </div>
        )}

        {wipeStep === 4 && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-error/10 flex items-center justify-center shrink-0">
                <Trash2 className="w-4.5 h-4.5 text-error" />
              </div>
              <div>
                <p className="text-sm font-semibold text-text-primary">Final confirmation</p>
                <p className="text-xs text-text-muted mt-1">
                  This is the last step. Clicking <b className="text-error">Delete All Data</b> will immediately erase everything
                  listed in step 3. You will have 15 days to restore it from this page.
                </p>
              </div>
            </div>
            <div className="bg-error/10 border border-error/30 rounded-lg p-3 text-xs text-text-primary">
              <span className="font-semibold text-error">Reminder:</span> backup taken? Restore window: 15 days from now.
            </div>
          </div>
        )}

        <div className="flex justify-between gap-3 mt-5">
          {wipeStep === 1 ? (
            <>
              <Button variant="secondary" onClick={closeWipeFlow}>Cancel</Button>
              <Button variant="danger" disabled={typeValue !== DELETE_PHRASE} onClick={() => setWipeStep(2)}>Continue</Button>
            </>
          ) : wipeStep === 2 ? (
            <>
              <Button variant="secondary" onClick={closeWipeFlow}>No — Go Back</Button>
              <Button variant="primary" onClick={() => setWipeStep(3)}>Yes, I Have Taken a Backup</Button>
            </>
          ) : wipeStep === 3 ? (
            <>
              <Button variant="secondary" onClick={closeWipeFlow}>Cancel</Button>
              <Button variant="danger" disabled={!scopeChecked} onClick={() => setWipeStep(4)}>Continue</Button>
            </>
          ) : (
            <>
              <Button variant="secondary" onClick={closeWipeFlow} disabled={wiping}>Cancel</Button>
              <Button variant="danger" onClick={executeWipe} disabled={wiping}>
                {wiping ? 'Deleting...' : 'Delete All Data'}
              </Button>
            </>
          )}
        </div>
      </Modal>
    </div>
  )
}
