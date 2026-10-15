'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Badge } from '@/components/ui/Badge'
import { confirmDialog } from '@/components/ui/ConfirmDialog'
import { toast } from '@/components/ui/Toast'
import { useAuthStore } from '@/store/authStore'
import {
  getBackupConfig, updateBackupConfig, getBackups, createBackup, downloadBackup, deleteBackup,
} from '@/lib/api'
import type { BackupConfigInfo, BackupInfo } from '@/types'
import { Database, FileDown, Trash2, RefreshCw, Clock, Mail, Save, AlertTriangle } from 'lucide-react'

function formatBytes(n: number) {
  if (!n) return '—'
  if (n < 1024) return `${n} B`
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1073741824) return `${(n / 1048576).toFixed(1)} MB`
  return `${(n / 1073741824).toFixed(2)} GB`
}

export default function BackupSettingsPage() {
  const can = useAuthStore((s) => s.can)
  const [config, setConfig] = useState<BackupConfigInfo | null>(null)
  const [form, setForm] = useState({ enabled: false, frequency: 'monthly' as 'monthly' | 'quarterly', emailEnabled: false, emailTo: '' })
  const [backups, setBackups] = useState<BackupInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [creating, setCreating] = useState(false)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  async function load() {
    try {
      const [cfg, list] = await Promise.all([getBackupConfig(), getBackups()])
      setConfig(cfg)
      setForm({ enabled: cfg.enabled, frequency: cfg.frequency, emailEnabled: cfg.emailEnabled, emailTo: cfg.emailTo || '' })
      setBackups(list)
    } catch {
      toast.error('Failed to load backup settings')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { Promise.resolve().then(() => load()) }, [])

  async function handleSave() {
    if (form.emailEnabled && !form.emailTo.trim()) {
      toast.error('Enter an email address to receive backups')
      return
    }
    setSaving(true)
    try {
      const cfg = await updateBackupConfig({
        enabled: form.enabled,
        frequency: form.frequency,
        emailEnabled: form.emailEnabled,
        emailTo: form.emailEnabled ? form.emailTo.trim() : null,
      })
      setConfig(cfg)
      toast.success('Backup schedule saved')
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to save'
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  async function handleTakeBackup() {
    setCreating(true)
    try {
      await createBackup()
      toast.success('Backup created')
      setBackups(await getBackups())
      setConfig(await getBackupConfig())
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Backup failed'
      toast.error(msg)
    } finally {
      setCreating(false)
    }
  }

  async function handleDownload(b: BackupInfo) {
    setDownloadingId(b.id)
    try {
      const blob = await downloadBackup(b.id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = b.fileName
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch {
      toast.error('Download failed')
    } finally {
      setDownloadingId(null)
    }
  }

  async function handleDelete(b: BackupInfo) {
    const ok = await confirmDialog.ask({
      title: 'Delete backup',
      message: `Delete ${b.fileName}? This cannot be undone.`,
      confirmLabel: 'Delete',
      variant: 'danger',
    })
    if (!ok) return
    try {
      await deleteBackup(b.id)
      toast.success('Backup deleted')
      setBackups(await getBackups())
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Delete failed'
      toast.error(msg)
    }
  }

  const activeBackups = backups.filter((b) => b.status === 'completed')

  if (loading) {
    return <div className="flex items-center justify-center py-20 text-text-muted"><RefreshCw className="w-4 h-4 animate-spin mr-2" /> Loading backup settings…</div>
  }

  return (
    <div className="space-y-4 max-w-4xl">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
          <Database className="w-4 h-4 text-primary" /> Backup
        </h2>
        {can('SETTINGS_BACKUP_MANAGE') && (
        <Button onClick={handleTakeBackup} loading={creating} disabled={creating}>
          <FileDown className="w-4 h-4 mr-2" /> Take Backup Now
        </Button>
        )}
      </div>

      {/* Automatic backup */}
      <Card>
        <CardHeader><h3 className="font-medium text-text-primary">Automatic Backup</h3></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4 p-3 rounded-lg bg-surface-muted">
            <div className="min-w-0">
              <p className="text-sm font-medium text-text-primary">Enable scheduled backups</p>
              <p className="text-xs text-text-muted mt-0.5">
                {form.enabled
                  ? 'The system will create a full backup (database + uploaded files) automatically.'
                  : 'Scheduled backups are off. You can still take manual backups any time.'}
              </p>
            </div>
            {can('SETTINGS_BACKUP_MANAGE') && (
            <button
              onClick={() => setForm({ ...form, enabled: !form.enabled })}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors flex-shrink-0 ${form.enabled ? 'bg-primary' : 'bg-sidebar-hover/60'}`}
              aria-label="Toggle scheduled backups"
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-sm ${form.enabled ? 'translate-x-[26px]' : 'translate-x-[3px]'}`} />
            </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="block text-sm font-medium text-text-primary">Frequency</label>
              <select
                value={form.frequency}
                onChange={(e) => setForm({ ...form, frequency: e.target.value as 'monthly' | 'quarterly' })}
                disabled={!form.enabled}
                className="w-full h-9 rounded-lg border border-border bg-surface px-3 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50"
              >
                <option value="monthly">Once a month</option>
                <option value="quarterly">Once every 3 months</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-sm font-medium text-text-primary">Email backup to</label>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.emailEnabled}
                  onChange={(e) => setForm({ ...form, emailEnabled: e.target.checked })}
                  className="w-4 h-4 accent-[var(--color-primary)]"
                />
                <Input
                  type="email"
                  placeholder="admin@company.com"
                  value={form.emailTo}
                  onChange={(e) => setForm({ ...form, emailTo: e.target.value })}
                  disabled={!form.emailEnabled}
                  className="flex-1"
                />
              </div>
              {form.emailEnabled && (
                <p className="text-xs text-text-muted flex items-center gap-1 pt-0.5">
                  <Mail className="w-3 h-3" /> The backup archive is attached to the email (requires SMTP in Settings → Notifications)
                </p>
              )}
            </div>
          </div>

          {config && (
            <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-text-muted pt-1 border-t border-border">
              <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> Last backup: {config.lastRunAt ? new Date(config.lastRunAt).toLocaleString() : 'never'}</span>
              {config.enabled && config.nextRunAt && (
                <span className="flex items-center gap-1"><RefreshCw className="w-3 h-3" /> Next scheduled: {new Date(config.nextRunAt).toLocaleString()}</span>
              )}
              <span className="flex items-center gap-1"><Database className="w-3 h-3" /> Keeps last {config.retainCount ?? 3} backups on disk</span>
            </div>
          )}

          <div className="flex justify-end">
            {can('SETTINGS_BACKUP_MANAGE') && (
            <Button onClick={handleSave} loading={saving}><Save className="w-4 h-4 mr-2" /> Save Schedule</Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Backup list */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <h3 className="font-medium text-text-primary">Backups</h3>
            <span className="text-xs text-text-muted">{activeBackups.length} on disk</span>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {activeBackups.length === 0 ? (
            <div className="text-center py-10 text-text-muted">
              <Database className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p className="text-xs">No backups yet — take your first one above.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border">
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Created</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Type</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">File</th>
                    <th className="px-3 py-2 text-right font-medium text-text-muted">Size</th>
                    <th className="px-3 py-2 text-center font-medium text-text-muted">Emailed</th>
                    <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {activeBackups.map((b) => (
                    <tr key={b.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary whitespace-nowrap">{new Date(b.createdAt).toLocaleString()}</td>
                      <td className="px-3 py-2">
                        <Badge variant={b.type === 'scheduled' ? 'success' : 'default'}>{b.type}</Badge>
                      </td>
                      <td className="px-3 py-2 text-text-muted font-mono text-[11px]" title={b.fileName}>{b.fileName}</td>
                      <td className="px-3 py-2 text-text-primary text-right whitespace-nowrap">{formatBytes(b.sizeBytes)}</td>
                      <td className="px-3 py-2 text-center">
                        {b.emailed ? <Badge variant="success">sent</Badge> : b.emailError ? <Badge variant="danger">failed</Badge> : <span className="text-text-muted">—</span>}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => handleDownload(b)}
                            disabled={downloadingId === b.id}
                            className="p-1.5 text-text-muted hover:text-primary rounded hover:bg-primary/10"
                            title="Download"
                          >
                            {downloadingId === b.id ? <RefreshCw className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
                          </button>
                          {can('SETTINGS_BACKUP_MANAGE') && (
                          <button
                            onClick={() => handleDelete(b)}
                            className="p-1.5 text-text-muted hover:text-error rounded hover:bg-error/10"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                          )}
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

      {/* Info */}
      <div className="flex items-start gap-2 p-3 rounded-lg bg-warning/10 border border-warning/20 text-xs text-text-muted">
        <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
        <p>
          Each backup contains a full database dump plus all uploaded files (one <span className="font-mono">.tar.gz</span> archive).
          Old backups are pruned automatically — only the newest {config?.retainCount ?? 3} are kept to save disk space.
        </p>
      </div>
    </div>
  )
}
